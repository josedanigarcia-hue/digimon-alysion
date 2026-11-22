package com.alysion.tcg_api.controller;

import com.alysion.tcg_api.dto.AuthUserResponseDTO;
import com.alysion.tcg_api.dto.LoginRequestDTO;
import com.alysion.tcg_api.dto.RegisterRequestDTO;
import com.alysion.tcg_api.security.AuthenticatedUser;
import com.alysion.tcg_api.service.AuthService;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import java.util.Map;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final AuthService authService;

    public AuthController(AuthService authService) {
        this.authService = authService;
    }

    // POST http://localhost:8080/api/auth/register
    @PostMapping("/register")
    public ResponseEntity<AuthUserResponseDTO> register(
            @Valid @RequestBody RegisterRequestDTO request,
            HttpServletRequest httpRequest
    ) {
        String clientIp = httpRequest.getRemoteAddr();
        AuthUserResponseDTO created = authService.register(request, clientIp);
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    // POST http://localhost:8080/api/auth/login
    @PostMapping("/login")
    public ResponseEntity<AuthUserResponseDTO> login(
            @Valid @RequestBody LoginRequestDTO request,
            HttpServletRequest httpRequest
    ) {
        // Usamos exclusivamente getRemoteAddr() (resuelto por ForwardedHeaderFilter solo si el proxy es de confianza)
        String clientIp = httpRequest.getRemoteAddr();
        AuthService.LoginResult result = authService.login(request, clientIp);

        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, result.authCookie().toString())
                .body(result.user());
    }

    // POST http://localhost:8080/api/auth/logout
    @PostMapping("/logout")
    public ResponseEntity<Map<String, String>> logout(HttpServletRequest httpRequest) {
        String rawToken = extractAuthCookieValue(httpRequest);
        ResponseCookie clearCookie = authService.logout(rawToken);
        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, clearCookie.toString())
                .body(Map.of("message", "Sesión cerrada correctamente."));
    }

    // GET http://localhost:8080/api/auth/me
    @GetMapping("/me")
    public ResponseEntity<AuthUserResponseDTO> me(@AuthenticationPrincipal AuthenticatedUser currentUser) {
        if (currentUser == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }
        return ResponseEntity.ok(AuthUserResponseDTO.from(currentUser));
    }

    private String extractAuthCookieValue(HttpServletRequest request) {
        Cookie[] cookies = request.getCookies();
        if (cookies == null) {
            return null;
        }
        String cookieName = authService.getAuthCookieName();
        for (Cookie cookie : cookies) {
            if (cookieName.equals(cookie.getName())) {
                return cookie.getValue();
            }
        }
        return null;
    }
}
