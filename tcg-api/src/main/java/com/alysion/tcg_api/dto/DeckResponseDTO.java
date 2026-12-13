package com.alysion.tcg_api.dto;

import com.alysion.tcg_api.model.Deck;
import java.time.LocalDateTime;
import java.util.List;

public record DeckResponseDTO(
        Integer id,
        Integer userId,
        String name,
        Boolean isPublic,
        String shareCode,
        String alysionDeckCode,
        long voteCount,
        LocalDateTime createdAt,
        LocalDateTime updatedAt,
        List<DeckCardResponseDTO> cards
) {
    public static DeckResponseDTO from(Deck deck) {
        return from(deck, 0L);
    }

    public static DeckResponseDTO from(Deck deck, long voteCount) {
        List<DeckCardResponseDTO> cardItems = deck.getDeckCards() == null
                ? List.of()
                : deck.getDeckCards()
                        .stream()
                        .map(DeckCardResponseDTO::from)
                        .toList();

        return new DeckResponseDTO(
                deck.getId(),
                deck.getUser() != null ? deck.getUser().getId() : null,
                deck.getName(),
                deck.getIsPublic(),
                deck.getShareCode(),
                deck.getAlysionDeckCode(),
                voteCount,
                deck.getCreatedAt(),
                deck.getUpdatedAt(),
                cardItems
        );
    }
}
