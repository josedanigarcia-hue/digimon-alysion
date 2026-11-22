package com.alysion.tcg_api.service;

import com.alysion.tcg_api.dto.AuthUserResponseDTO;
import com.alysion.tcg_api.dto.LoginRequestDTO;
import com.alysion.tcg_api.dto.RegisterRequestDTO;
import com.alysion.tcg_api.exception.ConflictException;
import com.alysion.tcg_api.exception.InvalidCredentialsException;
import com.alysion.tcg_api.exception.TooManyRequestsException;
import com.alysion.tcg_api.model.User;
import com.alysion.tcg_api.repository.UserRepository;
import com.alysion.tcg_api.security.ApiRateLimiter;
import com.alysion.tcg_api.security.JwtService;
import com.alysion.tcg_api.security.LoginRateLimiter;
import com.alysion.tcg_api.security.TokenRevocationService;
import org.springframework.http.ResponseCookie;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AuthService {

    private static final String REGISTER_CONFLICT_MESSAGE =
            "No se pudo completar el registro con los datos proporcionados.";

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final LoginRateLimiter loginRateLimiter;
    private final ApiRateLimiter apiRateLimiter;
    private final TokenRevocationService tokenRevocationService;
    private final String dummyPasswordHash;

    public AuthService(
            UserRepository userRepository,
            PasswordEncoder passwordEncoder,
            JwtService jwtService,
            LoginRateLimiter loginRateLimiter,
            ApiRateLimiter apiRateLimiter,
            TokenRevocationService tokenRevocationService
    ) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.loginRateLimiter = loginRateLimiter;
        this.apiRateLimiter = apiRateLimiter;
        this.tokenRevocationService = tokenRevocationService;
        // Hash dummy precalculado para igualar tiempos de respuesta cuando el usuario no existe
        this.dummyPasswordHash = passwordEncoder.encode("AlysionDummyTimingPassword1");
    }

    public record LoginResult(AuthUserResponseDTO user, ResponseCookie authCookie) {
    }

    public String getAuthCookieName() {
        return jwtService.getCookieName();
    }

    @Transactional
    public AuthUserResponseDTO register(RegisterRequestDTO request, String clientIp) {
        apiRateLimiter.checkRegister(clientIp);

        String username = request.username().trim();
        String email = request.email().trim().toLowerCase();

        // Mensaje unificado para evitar enumeración de correos o usuarios existentes
        if (userRepository.existsByUsernameIgnoreCase(username)
                || userRepository.existsByEmailIgnoreCase(email)) {
            throw new ConflictException(REGISTER_CONFLICT_MESSAGE);
        }

        User user = new User();
        user.setUsername(username);
        user.setEmail(email);
        user.setPasswordHash(passwordEncoder.encode(request.password()));

        User saved = userRepository.save(user);
        return AuthUserResponseDTO.from(saved);
    }

    @Transactional(readOnly = true)
    public LoginResult login(LoginRequestDTO request, String clientIp) {
        String identifier = request.identifier().trim();

        if (loginRateLimiter.isBlocked(clientIp, identifier)) {
            throw new TooManyRequestsException(
                    "Demasiados intentos fallidos. Inténtalo de nuevo en 15 minutos."
            );
        }

        User user = userRepository
                .findByUsernameIgnoreCaseOrEmailIgnoreCase(identifier, identifier)
                .orElse(null);

        if (user == null) {
            // Ejecuta BCrypt contra un hash dummy para evitar enumeración por tiempo de respuesta
            passwordEncoder.matches(request.password(), dummyPasswordHash);
            loginRateLimiter.recordFailure(clientIp, identifier);
            throw new InvalidCredentialsException();
        }

        if (!passwordEncoder.matches(request.password(), user.getPasswordHash())) {
            loginRateLimiter.recordFailure(clientIp, identifier);
            throw new InvalidCredentialsException();
        }

        loginRateLimiter.recordSuccess(clientIp, identifier);
        String token = jwtService.generateToken(user);
        ResponseCookie cookie = jwtService.buildAuthCookie(token);

        return new LoginResult(AuthUserResponseDTO.from(user), cookie);
    }

    public ResponseCookie logout(String rawToken) {
        if (rawToken != null && !rawToken.isBlank()) {
            jwtService.parseToken(rawToken)
                    .ifPresent(parsed -> tokenRevocationService.revoke(parsed.jti(), parsed.expiresAt()));
        }
        return jwtService.buildLogoutCookie();
    }
}
