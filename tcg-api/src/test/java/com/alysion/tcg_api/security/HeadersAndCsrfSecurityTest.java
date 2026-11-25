package com.alysion.tcg_api.security;

import com.alysion.tcg_api.model.User;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.security.web.firewall.RequestRejectedException;
import org.springframework.test.web.servlet.MvcResult;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.head;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class HeadersAndCsrfSecurityTest extends AbstractSecurityIntegrationTest {

    @Value("${alysion.storage.cards-dir}")
    private String testCardsDir;

    @Test
    void mutatingRequest_withDisallowedOriginRefererOrCrossSiteSecFetch_returns403() throws Exception {
        User user = createUser("tk", "tk@alysion.test", "StrongPass1");
        Cookie cookie = authCookieFor(user);

        // Origin no permitido
        mockMvc.perform(post("/api/decks")
                        .cookie(cookie)
                        .header("Origin", "https://evil.example")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Evil\",\"cards\":[]}"))
                .andExpect(status().isForbidden());

        // Origin: null
        mockMvc.perform(post("/api/decks")
                        .cookie(cookie)
                        .header("Origin", "null")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"EvilNull\",\"cards\":[]}"))
                .andExpect(status().isForbidden());

        // Referer engañoso que empieza por el origen permitido (prueba que no se usa startsWith)
        mockMvc.perform(delete("/api/decks/1")
                        .cookie(cookie)
                        .header("Referer", "http://localhost:5173.evil.com/x"))
                .andExpect(status().isForbidden());

        // Sec-Fetch-Site: cross-site
        mockMvc.perform(delete("/api/decks/1")
                        .cookie(cookie)
                        .header("Sec-Fetch-Site", "cross-site"))
                .andExpect(status().isForbidden());

        // Origen legítimo permitido pasa el filtro
        mockMvc.perform(post("/api/decks")
                        .cookie(cookie)
                        .header("Origin", "http://localhost:5173")
                        .header("Sec-Fetch-Site", "same-origin")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Legit Deck\",\"cards\":[]}"))
                .andExpect(status().isCreated());
    }

    @Test
    void responses_includeAllRequiredSecurityHeaders() throws Exception {
        mockMvc.perform(get("/api/cards"))
                .andExpect(status().isOk())
                .andExpect(header().string("X-Content-Type-Options", "nosniff"))
                .andExpect(header().string("X-Frame-Options", "DENY"))
                .andExpect(header().string("Referrer-Policy", "strict-origin-when-cross-origin"))
                .andExpect(header().string("Content-Security-Policy",
                        "default-src 'none'; img-src 'self'; frame-ancestors 'none'"))
                .andExpect(header().string("Permissions-Policy",
                        "camera=(), microphone=(), geolocation=()"));
    }

    @Test
    void healthEndpoint_isPublicForGetAndHead_andReturnsOkJson() throws Exception {
        mockMvc.perform(get("/api/health"))
                .andExpect(status().isOk())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.status").value("ok"));

        mockMvc.perform(head("/api/health"))
                .andExpect(status().isOk());
    }

    @Test
    void staticImagesEndpoint_servesExistingWebpForGetAndHead_andReturns404Never401ForMissing() throws Exception {
        Path setDir = Paths.get(testCardsDir).toAbsolutePath().normalize().resolve("BD-04");
        Path sampleWebp = setDir.resolve("TEST-001.webp");
        byte[] fakeWebpBytes = "RIFF\0\0\0\0WEBP".getBytes();

        Files.createDirectories(setDir);
        Files.write(sampleWebp, fakeWebpBytes);

        try {
            // GET sin cookie -> 200 con contenido real
            mockMvc.perform(get("/images/cards/BD-04/TEST-001.webp"))
                    .andExpect(status().isOk())
                    .andExpect(content().bytes(fakeWebpBytes));

            // HEAD sin cookie -> 200
            mockMvc.perform(head("/images/cards/BD-04/TEST-001.webp"))
                    .andExpect(status().isOk());

            // Archivo inexistente -> 404 real (nunca 401 enmascarado por Spring Security)
            mockMvc.perform(get("/images/cards/BD-04/NO-EXISTE.webp"))
                    .andExpect(status().isNotFound());

            mockMvc.perform(head("/images/cards/BD-04/NO-EXISTE.webp"))
                    .andExpect(status().isNotFound());
        } finally {
            Files.deleteIfExists(sampleWebp);
        }
    }

    @Test
    void staticImagesEndpoint_blocksPathTraversal() throws Exception {
        String[] traversalPaths = {
                "/images/cards/../../pom.xml",
                "/images/cards/%2e%2e/%2e%2e/pom.xml"
        };

        for (String path : traversalPaths) {
            try {
                MvcResult result = mockMvc.perform(get(path)).andReturn();
                int status = result.getResponse().getStatus();
                assertThat(status).isIn(400, 404);
                assertThat(result.getResponse().getContentAsString()).doesNotContain("<project");
            } catch (RequestRejectedException rejectedByFirewall) {
                // StrictHttpFirewall de Spring Security bloquea correctamente el path traversal antes de MVC
                assertThat(rejectedByFirewall.getMessage()).isNotBlank();
            }
        }
    }
}
