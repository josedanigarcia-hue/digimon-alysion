package com.alysion.tcg_api.security;

import com.alysion.tcg_api.model.User;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.security.web.firewall.RequestRejectedException;
import org.springframework.test.web.servlet.MvcResult;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class HeadersAndCsrfSecurityTest extends AbstractSecurityIntegrationTest {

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
