package com.alysion.tcg_api.security;

import com.alysion.tcg_api.model.User;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jws;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.io.Decoders;
import io.jsonwebtoken.security.Keys;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseCookie;
import org.springframework.stereotype.Service;
import javax.crypto.SecretKey;
import java.time.Duration;
import java.time.Instant;
import java.util.Date;
import java.util.Optional;
import java.util.UUID;

@Service
public class JwtService {

    public static final String EXPECTED_ISSUER = "alysion-tcg-api";
    public static final String EXPECTED_ALGORITHM = "HS256";
    private static final int MIN_SECRET_BYTES = 32;

    public record ParsedToken(Integer userId, String jti, Instant expiresAt) {
    }

    private final SecretKey signingKey;
    private final long expirationMs;
    private final String cookieName;
    private final boolean cookieSecure;

    public JwtService(
            @Value("${app.jwt.secret}") String base64Secret,
            @Value("${app.jwt.expiration-ms:86400000}") long expirationMs,
            @Value("${app.jwt.cookie-name:alysion_token}") String cookieName,
            @Value("${app.jwt.cookie-secure:false}") boolean cookieSecure
    ) {
        byte[] keyBytes;
        try {
            keyBytes = Decoders.BASE64.decode(base64Secret.trim());
        } catch (IllegalArgumentException ex) {
            throw new IllegalStateException(
                    "La propiedad app.jwt.secret debe estar codificada en Base64 válido.", ex
            );
        }

        if (keyBytes.length < MIN_SECRET_BYTES) {
            throw new IllegalStateException(
                    "La propiedad app.jwt.secret debe tener al menos 256 bits (32 bytes) una vez decodificada de Base64."
            );
        }

        this.signingKey = Keys.hmacShaKeyFor(keyBytes);
        this.expirationMs = expirationMs;
        this.cookieName = cookieName;
        this.cookieSecure = cookieSecure;
    }

    public String getCookieName() {
        return cookieName;
    }

    public String generateToken(User user) {
        Date now = new Date();
        Date expiresAt = new Date(now.getTime() + expirationMs);

        return Jwts.builder()
                .issuer(EXPECTED_ISSUER)
                .id(UUID.randomUUID().toString())
                .subject(String.valueOf(user.getId()))
                .claim("username", user.getUsername())
                .issuedAt(now)
                .expiration(expiresAt)
                .signWith(signingKey, Jwts.SIG.HS256)
                .compact();
    }

    public Optional<ParsedToken> parseToken(String token) {
        if (token == null || token.isBlank()) {
            return Optional.empty();
        }

        try {
            Jws<Claims> jws = Jwts.parser()
                    .verifyWith(signingKey)
                    .requireIssuer(EXPECTED_ISSUER)
                    .build()
                    .parseSignedClaims(token);

            // Verificación explícita de algoritmo HS256 (rechaza HS384/HS512 aunque compartan clave)
            if (!EXPECTED_ALGORITHM.equals(jws.getHeader().getAlgorithm())) {
                return Optional.empty();
            }

            Claims claims = jws.getPayload();
            String subject = claims.getSubject();
            String jti = claims.getId();
            Date expiration = claims.getExpiration();
            if (subject == null || subject.isBlank() || jti == null || jti.isBlank() || expiration == null) {
                return Optional.empty();
            }

            return Optional.of(new ParsedToken(Integer.valueOf(subject), jti, expiration.toInstant()));
        } catch (JwtException | IllegalArgumentException ex) {
            return Optional.empty();
        }
    }

    public Optional<Integer> extractUserId(String token) {
        return parseToken(token).map(ParsedToken::userId);
    }

    public ResponseCookie buildAuthCookie(String token) {
        return buildCookie(token, Duration.ofMillis(expirationMs));
    }

    public ResponseCookie buildLogoutCookie() {
        return buildCookie("", Duration.ZERO);
    }

    // Mismo builder para login y logout garantizando atributos idénticos (Path, HttpOnly, SameSite, Secure)
    private ResponseCookie buildCookie(String value, Duration maxAge) {
        return ResponseCookie.from(cookieName, value)
                .httpOnly(true)
                .secure(cookieSecure)
                .sameSite("Strict")
                .path("/")
                .maxAge(maxAge)
                .build();
    }
}
