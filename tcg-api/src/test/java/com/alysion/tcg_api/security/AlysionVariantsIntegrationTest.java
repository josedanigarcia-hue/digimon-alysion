package com.alysion.tcg_api.security;

import com.alysion.tcg_api.model.Card;
import com.alysion.tcg_api.model.User;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

import static org.hamcrest.Matchers.containsInAnyOrder;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class AlysionVariantsIntegrationTest extends AbstractSecurityIntegrationTest {

    @Test
    void cardsApiAndDeckBuilder_supportAllSixAlysionVariantsAndEnforceCombined4CopyLimit() throws Exception {
        User user = createUser("mimi", "mimi@alysion.test", "StrongPass1");
        Cookie cookie = authCookieFor(user);

        Card normal = createCard("BT1-025", "NORMAL", false, "WarGreymon", "Digimon");
        Card shiny = createCard("BT1-025", "SHINY", true, "WarGreymon", "Digimon");
        Card shinyPlus = createCard("BT1-025", "SHINY_PLUS", true, "WarGreymon", "Digimon");
        Card altArt = createCard("BT1-025", "ALT_ART", true, "WarGreymon", "Digimon");
        Card deluxe = createCard("BT1-025", "DELUXE_ALT_ART", true, "WarGreymon", "Digimon");
        Card premium = createCard("BT1-025", "PREMIUM_ALT_ART", true, "WarGreymon", "Digimon");

        // 1) GET /api/cards expone las 6 variantes sin restricciones y con isAltArt coherente
        mockMvc.perform(get("/api/cards"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(6)))
                .andExpect(jsonPath("$[*].variantCode", containsInAnyOrder(
                        "NORMAL",
                        "SHINY",
                        "SHINY_PLUS",
                        "ALT_ART",
                        "DELUXE_ALT_ART",
                        "PREMIUM_ALT_ART"
                )))
                .andExpect(jsonPath("$[?(@.variantCode=='NORMAL')].isAltArt").value(containsInAnyOrder(false)))
                .andExpect(jsonPath("$[?(@.variantCode!='NORMAL')].isAltArt").value(
                        containsInAnyOrder(true, true, true, true, true)
                ));

        // 2) Combinar exactamente 4 copias entre distintas variantes de Alysion del mismo cardNumber -> 201
        mockMvc.perform(post("/api/decks")
                        .cookie(cookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Alysion Variants Legal\",\"cards\":["
                                + "{\"cardId\":" + normal.getId() + ",\"quantity\":1},"
                                + "{\"cardId\":" + shiny.getId() + ",\"quantity\":1},"
                                + "{\"cardId\":" + deluxe.getId() + ",\"quantity\":1},"
                                + "{\"cardId\":" + premium.getId() + ",\"quantity\":1}]}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.cards", hasSize(4)));

        // 3) Superar las 4 copias combinadas entre variantes (1+1+1+1+1 = 5) -> 400 Bad Request
        mockMvc.perform(post("/api/decks")
                        .cookie(cookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Alysion Variants Over Limit\",\"cards\":["
                                + "{\"cardId\":" + normal.getId() + ",\"quantity\":1},"
                                + "{\"cardId\":" + shiny.getId() + ",\"quantity\":1},"
                                + "{\"cardId\":" + shinyPlus.getId() + ",\"quantity\":1},"
                                + "{\"cardId\":" + altArt.getId() + ",\"quantity\":1},"
                                + "{\"cardId\":" + deluxe.getId() + ",\"quantity\":1}]}"))
                .andExpect(status().isBadRequest());
    }
}
