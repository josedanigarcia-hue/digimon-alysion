package com.alysion.tcg_api.security;

import com.alysion.tcg_api.model.User;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.io.Decoders;
import io.jsonwebtoken.security.Keys;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;
import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.Date;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class AuthSecurityTest extends AbstractSecurityIntegrationTest {

    @Value("${app.jwt.secret}")
    private String base64Secret;

    @Test
    void login_setsHttpOnlySameSiteStrictCookie() throws Exception {
        createUser("tai", "tai@alysion.test", "StrongPass1");

        MvcResult result = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"identifier":"tai","password":"StrongPass1"}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.username").value("tai"))
                .andReturn();

        String setCookie = result.getResponse().getHeader(HttpHeaders.SET_COOKIE);
        assertThat(setCookie)
                .isNotNull()
                .contains("alysion_token=")
                .contains("HttpOnly")
                .contains("SameSite=Strict")
                .contains("Path=/");
    }

    @Test
    void jwt_rejectsTamperedExpiredWrongIssuerAndAlgNone() throws Exception {
        User user = createUser("matt", "matt@alysion.test", "StrongPass1");
        SecretKey key = Keys.hmacShaKeyFor(Decoders.BASE64.decode(base64Secret.trim()));

        // 1) Firma alterada
        String validToken = jwtService.generateToken(user);
        String tamperedToken = validToken.substring(0, validToken.length() - 4) + "AAAA";

        // 2) Expirado
        String expiredToken = Jwts.builder()
                .issuer(JwtService.EXPECTED_ISSUER)
                .id(UUID.randomUUID().toString())
                .subject(String.valueOf(user.getId()))
                .issuedAt(new Date(System.currentTimeMillis() - 120_000))
                .expiration(new Date(System.currentTimeMillis() - 60_000))
                .signWith(key, Jwts.SIG.HS256)
                .compact();

        // 3) Issuer erróneo
        String wrongIssuerToken = Jwts.builder()
                .issuer("evil-issuer")
                .id(UUID.randomUUID().toString())
                .subject(String.valueOf(user.getId()))
                .issuedAt(new Date())
                .expiration(new Date(System.currentTimeMillis() + 60_000))
                .signWith(key, Jwts.SIG.HS256)
                .compact();

        // 4) Algoritmo none sin firma
        String headerNone = Base64.getUrlEncoder().withoutPadding()
                .encodeToString("{\"alg\":\"none\",\"typ\":\"JWT\"}".getBytes(StandardCharsets.UTF_8));
        String payload = Base64.getUrlEncoder().withoutPadding()
                .encodeToString(("{\"iss\":\"alysion-tcg-api\",\"sub\":\"" + user.getId()
                        + "\",\"jti\":\"fake-jti\",\"exp\":4102444800}").getBytes(StandardCharsets.UTF_8));
        String algNoneToken = headerNone + "." + payload + ".";

        for (String badToken : new String[]{tamperedToken, expiredToken, wrongIssuerToken, algNoneToken}) {
            Cookie badCookie = new Cookie(jwtService.getCookieName(), badToken);
            mockMvc.perform(get("/api/auth/me").cookie(badCookie))
                    .andExpect(status().isUnauthorized());
            mockMvc.perform(get("/api/decks").cookie(badCookie))
                    .andExpect(status().isUnauthorized());
        }
    }

    @Test
    void logout_revokesTokenImmediately() throws Exception {
        User user = createUser("sora", "sora@alysion.test", "StrongPass1");
        Cookie cookie = authCookieFor(user);

        // Antes de logout: token válido
        mockMvc.perform(get("/api/auth/me").cookie(cookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.username").value("sora"));

        // Logout revoca el jti
        mockMvc.perform(post("/api/auth/logout").cookie(cookie))
                .andExpect(status().isOk());

        // Reutilizar exactamente la misma cookie devuelve 401
        mockMvc.perform(get("/api/auth/me").cookie(cookie))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void login_validatesFieldLengthsAndRateLimitsFailures() throws Exception {
        createUser("izzy", "izzy@alysion.test", "StrongPass1");

        // password > 72 -> 400
        String longPassword = "A".repeat(73);
        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"identifier\":\"izzy\",\"password\":\"" + longPassword + "\"}"))
                .andExpect(status().isBadRequest());

        // identifier > 100 -> 400
        String longIdentifier = "a".repeat(101);
        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"identifier\":\"" + longIdentifier + "\",\"password\":\"StrongPass1\"}"))
                .andExpect(status().isBadRequest());

        // 5 intentos fallidos -> 401; el 6º -> 429 Too Many Requests
        for (int i = 0; i < 5; i++) {
            mockMvc.perform(post("/api/auth/login")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"identifier\":\"izzy\",\"password\":\"WrongPass1\"}"))
                    .andExpect(status().isUnauthorized());
        }

        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"identifier\":\"izzy\",\"password\":\"WrongPass1\"}"))
                .andExpect(status().isTooManyRequests());
    }

    @Test
    void register_preventsAccountEnumerationAndRateLimitsByIp() throws Exception {
        createUser("existingUser", "existing@alysion.test", "StrongPass1");

        // Conflicto por username duplicado
        MvcResult dupUsername = mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"username":"existingUser","email":"other@alysion.test","password":"StrongPass1"}
                                """))
                .andExpect(status().isConflict())
                .andReturn();

        // Conflicto por email duplicado
        MvcResult dupEmail = mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"username":"brandNewUser","email":"existing@alysion.test","password":"StrongPass1"}
                                """))
                .andExpect(status().isConflict())
                .andReturn();

        // Mismo mensaje genérico exacto (sin revelar si chocó el correo o el usuario)
        assertThat(dupUsername.getResponse().getContentAsString())
                .isEqualTo(dupEmail.getResponse().getContentAsString())
                .contains("No se pudo completar el registro");

        // Rate limit de registro por IP: llevamos 2 intentos; 3 más permitidos y el 6º -> 429
        for (int i = 1; i <= 3; i++) {
            mockMvc.perform(post("/api/auth/register")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"username\":\"newuser" + i + "\",\"email\":\"new" + i
                                    + "@alysion.test\",\"password\":\"StrongPass1\"}"))
                    .andExpect(status().isCreated());
        }

        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"username":"newuser6","email":"new6@alysion.test","password":"StrongPass1"}
                                """))
                .andExpect(status().isTooManyRequests());
    }
}
