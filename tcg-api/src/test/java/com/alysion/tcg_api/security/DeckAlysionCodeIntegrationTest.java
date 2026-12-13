package com.alysion.tcg_api.security;

import com.alysion.tcg_api.model.Card;
import com.alysion.tcg_api.model.User;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class DeckAlysionCodeIntegrationTest extends AbstractSecurityIntegrationTest {

    private final ObjectMapper objectMapper = new ObjectMapper();

    @Test
    void createDeck_withoutCodeOrBlankCode_storesNull() throws Exception {
        User user = createUser("taichi", "taichi@alysion.test", "StrongPass1");
        Cookie cookie = authCookieFor(user);
        Card card = createCard("BT1-010", "NORMAL", false, "Agumon", "Digimon");

        // 1) Sin campo alysionDeckCode -> null
        mockMvc.perform(post("/api/decks")
                        .cookie(cookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Deck Sin Codigo\",\"cards\":[{\"cardId\":" + card.getId() + ",\"quantity\":2}]}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.alysionDeckCode").value(nullValue()));

        // 2) Solo espacios -> normalizado a null
        mockMvc.perform(post("/api/decks")
                        .cookie(cookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Deck Espacios\",\"alysionDeckCode\":\"   \",\"cards\":[{\"cardId\":" + card.getId() + ",\"quantity\":2}]}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.alysionDeckCode").value(nullValue()));
    }

    @Test
    void createAndUpdateDeck_withValidCode_persistsAndAppearsInPublicEndpoints() throws Exception {
        User user = createUser("yamato", "yamato@alysion.test", "StrongPass1");
        Cookie cookie = authCookieFor(user);
        Card card = createCard("BT1-029", "NORMAL", false, "Gabumon", "Digimon");

        // Crear público con espacios externos alrededor del código válido de 9 dígitos
        MvcResult createResult = mockMvc.perform(post("/api/decks")
                        .cookie(cookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Blue Garuru\",\"isPublic\":true,\"alysionDeckCode\":\" 101262878 \","
                                + "\"cards\":[{\"cardId\":" + card.getId() + ",\"quantity\":4}]}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.alysionDeckCode").value("101262878"))
                .andReturn();

        JsonNode createdJson = objectMapper.readTree(createResult.getResponse().getContentAsString());
        int deckId = createdJson.get("id").asInt();
        String shareCode = createdJson.get("shareCode").asText();

        // Confirmar en listado público (GET /api/public/decks)
        mockMvc.perform(get("/api/public/decks"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].shareCode").value(shareCode))
                .andExpect(jsonPath("$[0].alysionDeckCode").value("101262878"));

        // Confirmar en detalle público (GET /api/public/decks/{shareCode})
        mockMvc.perform(get("/api/public/decks/" + shareCode))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.shareCode").value(shareCode))
                .andExpect(jsonPath("$.alysionDeckCode").value("101262878"));

        // Actualizar código a otro válido y luego vaciarlo a null
        mockMvc.perform(put("/api/decks/" + deckId)
                        .cookie(cookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Blue Garuru v2\",\"isPublic\":true,\"alysionDeckCode\":\"987654321\","
                                + "\"cards\":[{\"cardId\":" + card.getId() + ",\"quantity\":4}]}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.alysionDeckCode").value("987654321"));

        mockMvc.perform(put("/api/decks/" + deckId)
                        .cookie(cookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Blue Garuru v3\",\"isPublic\":true,\"alysionDeckCode\":\"\","
                                + "\"cards\":[{\"cardId\":" + card.getId() + ",\"quantity\":4}]}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.alysionDeckCode").value(nullValue()));
    }

    @Test
    void createAndUpdateDeck_rejectsInvalidAlysionDeckCodesWith400() throws Exception {
        User user = createUser("sora", "sora@alysion.test", "StrongPass1");
        Cookie cookie = authCookieFor(user);
        Card card = createCard("BT1-011", "NORMAL", false, "Biyomon", "Digimon");

        String[] invalidCodes = {"12345", "10126287a", "1234567890"};
        for (String invalidCode : invalidCodes) {
            mockMvc.perform(post("/api/decks")
                            .cookie(cookie)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"name\":\"Bad Code\",\"alysionDeckCode\":\"" + invalidCode + "\","
                                    + "\"cards\":[{\"cardId\":" + card.getId() + ",\"quantity\":1}]}"))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.message", containsString("9 dígitos")));
        }

        // Crear uno válido y confirmar que PUT también rechaza códigos inválidos con 400
        MvcResult validCreated = mockMvc.perform(post("/api/decks")
                        .cookie(cookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Valid Deck\",\"alysionDeckCode\":\"101262878\","
                                + "\"cards\":[{\"cardId\":" + card.getId() + ",\"quantity\":1}]}"))
                .andExpect(status().isCreated())
                .andReturn();

        int deckId = objectMapper.readTree(validCreated.getResponse().getContentAsString()).get("id").asInt();

        mockMvc.perform(put("/api/decks/" + deckId)
                        .cookie(cookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Valid Deck\",\"alysionDeckCode\":\"10126287a\","
                                + "\"cards\":[{\"cardId\":" + card.getId() + ",\"quantity\":1}]}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message", containsString("9 dígitos")));
    }
}
