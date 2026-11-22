package com.alysion.tcg_api.security;

import com.alysion.tcg_api.model.Card;
import com.alysion.tcg_api.model.Deck;
import com.alysion.tcg_api.model.User;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.RequestBuilder;
import java.nio.charset.StandardCharsets;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class AbuseAndValidationSecurityTest extends AbstractSecurityIntegrationTest {

    @Test
    void createDeck_rejectsInvalidQuantitiesOversizedCardListAndCombinedAltArtOver4() throws Exception {
        User user = createUser("kari", "kari@alysion.test", "StrongPass1");
        Cookie cookie = authCookieFor(user);
        Card normal = createCard("BT1-025", "NORMAL", false, "WarGreymon", "Digimon");
        Card alt = createCard("BT1-025", "ALT_1", true, "WarGreymon", "Digimon");

        // quantity > 4 -> 400
        mockMvc.perform(post("/api/decks")
                        .cookie(cookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"BadQtyHigh\",\"cards\":[{\"cardId\":" + normal.getId() + ",\"quantity\":5}]}"))
                .andExpect(status().isBadRequest());

        // quantity < 1 -> 400
        mockMvc.perform(post("/api/decks")
                        .cookie(cookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"BadQtyZero\",\"cards\":[{\"cardId\":" + normal.getId() + ",\"quantity\":0}]}"))
                .andExpect(status().isBadRequest());

        // Lista con > 100 entradas -> 400 (@Size(max = 100))
        StringBuilder oversizedCards = new StringBuilder("[");
        for (int i = 0; i < 101; i++) {
            if (i > 0) oversizedCards.append(',');
            oversizedCards.append("{\"cardId\":").append(normal.getId()).append(",\"quantity\":1}");
        }
        oversizedCards.append("]");
        mockMvc.perform(post("/api/decks")
                        .cookie(cookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"TooManyRows\",\"cards\":" + oversizedCards + "}"))
                .andExpect(status().isBadRequest());

        // 2 copias NORMAL + 3 copias ALT_1 del mismo cardNumber -> 400
        mockMvc.perform(post("/api/decks")
                        .cookie(cookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"CombinedOver4\",\"cards\":["
                                + "{\"cardId\":" + normal.getId() + ",\"quantity\":2},"
                                + "{\"cardId\":" + alt.getId() + ",\"quantity\":3}]}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void createAndCloneDeck_enforcesMaxDecksPerUser() throws Exception {
        User owner = createUser("davis", "davis@alysion.test", "StrongPass1");
        User other = createUser("ken", "ken@alysion.test", "StrongPass1");
        Card card = createCard("BT1-010", "NORMAL", false, "Agumon", "Digimon");
        Deck publicDeck = createDeckEntity(other, "Mazo Clonable", true, card, 2);

        Cookie ownerCookie = authCookieFor(owner);

        // En application-test.properties: alysion.limits.max-decks-per-user=3
        for (int i = 1; i <= 3; i++) {
            mockMvc.perform(post("/api/decks")
                            .cookie(ownerCookie)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"name\":\"Deck " + i + "\",\"cards\":[]}"))
                    .andExpect(status().isCreated());
        }

        // 4º mazo creado -> 400
        mockMvc.perform(post("/api/decks")
                        .cookie(ownerCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Deck 4\",\"cards\":[]}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.containsString("límite máximo")));

        // Clonar cuando ya se alcanzó el tope -> 400
        mockMvc.perform(post("/api/public/decks/" + publicDeck.getShareCode() + "/clone")
                        .cookie(ownerCookie))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.containsString("límite máximo")));
    }

    @Test
    void payloadSizeLimit_rejectsOver64KbWithAndWithoutContentLength_andCollectionImportRateLimits() throws Exception {
        User user = createUser("yolei", "yolei@alysion.test", "StrongPass1");
        Cookie cookie = authCookieFor(user);

        String oversizedJson = "{\"name\":\"" + "x".repeat(70_000) + "\",\"cards\":[]}";

        // 1) Con Content-Length > 64 KB -> 413
        mockMvc.perform(post("/api/decks")
                        .cookie(cookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(oversizedJson))
                .andExpect(status().isContentTooLarge())
                .andExpect(jsonPath("$.message").exists());

        // 2) Simulando Transfer-Encoding: chunked (getContentLengthLong() == -1) -> 413 vía CountingServletInputStream
        byte[] chunkedBytes = oversizedJson.getBytes(StandardCharsets.UTF_8);
        RequestBuilder chunkedPost = servletContext -> {
            MockHttpServletRequest req = new MockHttpServletRequest(servletContext, "POST", "/api/decks") {
                @Override
                public int getContentLength() {
                    return -1;
                }

                @Override
                public long getContentLengthLong() {
                    return -1L;
                }
            };
            req.setContentType(MediaType.APPLICATION_JSON_VALUE);
            req.addHeader("Transfer-Encoding", "chunked");
            req.setCookies(cookie);
            req.setContent(chunkedBytes);
            return req;
        };

        mockMvc.perform(chunkedPost)
                .andExpect(status().isContentTooLarge())
                .andExpect(jsonPath("$.message").exists());

        // 3) Rate limit en /api/collection/import (5 req/min permitidas, 6ª -> 429)
        String importPayload = "{\"mode\":\"MERGE\",\"items\":[]}";
        for (int i = 0; i < 5; i++) {
            mockMvc.perform(post("/api/collection/import")
                            .cookie(cookie)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(importPayload))
                    .andExpect(status().isOk());
        }

        mockMvc.perform(post("/api/collection/import")
                        .cookie(cookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(importPayload))
                .andExpect(status().isTooManyRequests());
    }

    @Test
    void publicDecksSearch_escapesLikeWildcardsAndCapsPageSize() throws Exception {
        User author = createUser("cody", "cody@alysion.test", "StrongPass1");
        Card card = createCard("BT1-001", "NORMAL", false, "Yokomon", "Digi-Egg");

        createDeckEntity(author, "Red Aggro 100% Win", true, card, 1);
        createDeckEntity(author, "Blue Control", true, card, 1);

        // search=% solo debe devolver el mazo que contiene '%' literal (no "Blue Control")
        mockMvc.perform(get("/api/public/decks").param("search", "%"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].name").value("Red Aggro 100% Win"));

        // Crear 53 mazos públicos adicionales (total 55) para comprobar tope máximo size=50 aunque se pida size=9999
        for (int i = 1; i <= 53; i++) {
            createDeckEntity(author, "Public Deck #" + i, true, card, 1);
        }

        mockMvc.perform(get("/api/public/decks").param("page", "0").param("size", "9999"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(50));

        // Página 1 devuelve los 5 restantes
        mockMvc.perform(get("/api/public/decks").param("page", "1").param("size", "9999"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(5));
    }

    @Test
    void typeMismatchErrors_returnClean400JsonWithoutStackTrace() throws Exception {
        User user = createUser("ruli", "ruli@alysion.test", "StrongPass1");
        Cookie cookie = authCookieFor(user);

        // 1) Autenticado: GET /api/decks/not-an-int -> 400 limpio
        MvcResult deckMismatch = mockMvc.perform(get("/api/decks/not-an-int").cookie(cookie))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").exists())
                .andReturn();

        // 2) Anónimo: GET /api/public/decks?page=not-an-int -> 400 limpio
        MvcResult pageMismatch = mockMvc.perform(get("/api/public/decks").param("page", "not-an-int"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").exists())
                .andReturn();

        for (String body : new String[]{
                deckMismatch.getResponse().getContentAsString(),
                pageMismatch.getResponse().getContentAsString()
        }) {
            assertThat(body)
                    .doesNotContain("java.lang.")
                    .doesNotContain("Exception")
                    .doesNotContain("org.springframework.");
        }
    }
}
