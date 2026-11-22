package com.alysion.tcg_api.security;

import com.alysion.tcg_api.model.Card;
import com.alysion.tcg_api.model.Deck;
import com.alysion.tcg_api.model.User;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class AccessControlSecurityTest extends AbstractSecurityIntegrationTest {

    @Test
    void privateEndpoints_requireAuthentication() throws Exception {
        mockMvc.perform(get("/api/decks")).andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/decks")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Test\",\"cards\":[]}"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/collection")).andExpect(status().isUnauthorized());
        mockMvc.perform(put("/api/public/decks/ANYCODE/vote")).andExpect(status().isUnauthorized());
        mockMvc.perform(delete("/api/public/decks/ANYCODE/vote")).andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/public/decks/ANYCODE/clone")).andExpect(status().isUnauthorized());
    }

    @Test
    void deckIdor_userBCannotAccessModifyPublishOrDeleteUserADeck() throws Exception {
        User userA = createUser("userA", "usera@alysion.test", "StrongPass1");
        User userB = createUser("userB", "userb@alysion.test", "StrongPass1");
        Card card = createCard("BT1-025", "NORMAL", false, "WarGreymon", "Digimon");
        Deck deckA = createDeckEntity(userA, "Mazo Secreto A", false, card, 2);

        Cookie cookieB = authCookieFor(userB);

        mockMvc.perform(get("/api/decks/" + deckA.getId()).cookie(cookieB))
                .andExpect(status().isNotFound());

        mockMvc.perform(put("/api/decks/" + deckA.getId())
                        .cookie(cookieB)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Hackeado\",\"cards\":[]}"))
                .andExpect(status().isNotFound());

        mockMvc.perform(put("/api/decks/" + deckA.getId() + "/visibility")
                        .cookie(cookieB)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"isPublic\":true}"))
                .andExpect(status().isNotFound());

        mockMvc.perform(delete("/api/decks/" + deckA.getId()).cookie(cookieB))
                .andExpect(status().isNotFound());

        // El mazo de userA sigue intacto y privado en BD
        Deck persisted = deckRepository.findById(deckA.getId()).orElseThrow();
        assertThat(persisted.getName()).isEqualTo("Mazo Secreto A");
        assertThat(persisted.getIsPublic()).isFalse();
    }

    @Test
    void privateDeckShareCode_cannotBeViewedVotedOrCloned() throws Exception {
        User userA = createUser("ownerA", "ownera@alysion.test", "StrongPass1");
        User userB = createUser("otherB", "otherb@alysion.test", "StrongPass1");
        Card card = createCard("BT1-084", "NORMAL", false, "Omnimon", "Digimon");
        Deck privateDeck = createDeckEntity(userA, "Privado", false, card, 1);
        String code = privateDeck.getShareCode();
        Cookie cookieB = authCookieFor(userB);

        // Anónimo y userB -> 404 en lectura
        mockMvc.perform(get("/api/public/decks/" + code))
                .andExpect(status().isNotFound());
        mockMvc.perform(get("/api/public/decks/" + code).cookie(cookieB))
                .andExpect(status().isNotFound());

        // userB -> 404 en votar, quitar voto y clonar
        mockMvc.perform(put("/api/public/decks/" + code + "/vote").cookie(cookieB))
                .andExpect(status().isNotFound());
        mockMvc.perform(delete("/api/public/decks/" + code + "/vote").cookie(cookieB))
                .andExpect(status().isNotFound());
        mockMvc.perform(post("/api/public/decks/" + code + "/clone").cookie(cookieB))
                .andExpect(status().isNotFound());
    }

    @Test
    void publicDecks_neverExposeSensitiveUserFieldsAndVoteIsIdempotentUnderH2MySqlMode() throws Exception {
        User author = createUser("mimi", "mimi-secret@alysion.test", "StrongPass1");
        User voter = createUser("joe", "joe-secret@alysion.test", "StrongPass1");
        Card card = createCard("BT1-082", "NORMAL", false, "Rosemon", "Digimon");
        Deck publicDeck = createDeckEntity(author, "Green Control", true, card, 4);
        String shareCode = publicDeck.getShareCode();

        // Verifica idempotencia de INSERT IGNORE en H2 MODE=MySQL: dos votos seguidos dejan voteCount = 1
        Cookie voterCookie = authCookieFor(voter);
        mockMvc.perform(put("/api/public/decks/" + shareCode + "/vote").cookie(voterCookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.voteCount").value(1))
                .andExpect(jsonPath("$.votedByMe").value(true));

        mockMvc.perform(put("/api/public/decks/" + shareCode + "/vote").cookie(voterCookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.voteCount").value(1))
                .andExpect(jsonPath("$.votedByMe").value(true));

        // Comprueba que ni el listado ni el detalle filtran email, passwordHash ni userId
        MvcResult listResult = mockMvc.perform(get("/api/public/decks"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].authorUsername").value("mimi"))
                .andReturn();

        MvcResult detailResult = mockMvc.perform(get("/api/public/decks/" + shareCode))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.authorUsername").value("mimi"))
                .andReturn();

        for (String body : new String[]{
                listResult.getResponse().getContentAsString(),
                detailResult.getResponse().getContentAsString()
        }) {
            assertThat(body)
                    .doesNotContain("mimi-secret@alysion.test")
                    .doesNotContain("\"email\"")
                    .doesNotContain("passwordHash")
                    .doesNotContain("userId");
        }
    }
}
