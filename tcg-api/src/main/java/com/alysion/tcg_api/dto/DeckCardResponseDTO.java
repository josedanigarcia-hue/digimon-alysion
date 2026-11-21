package com.alysion.tcg_api.dto;

import com.alysion.tcg_api.model.Card;
import com.alysion.tcg_api.model.DeckCard;

public record DeckCardResponseDTO(
        Integer cardId,
        String cardNumber,
        String variantCode,
        String variantLabel,
        boolean isAltArt,
        String name,
        String color,
        String cardType,
        Integer level,
        String imageUrl,
        Integer quantity
) {
    public static DeckCardResponseDTO from(DeckCard deckCard) {
        Card card = deckCard.getCard();
        String variantCode = (card.getVariantCode() == null || card.getVariantCode().isBlank())
                ? "NORMAL"
                : card.getVariantCode();
        return new DeckCardResponseDTO(
                card.getId(),
                card.getCardNumber(),
                variantCode,
                card.getVariantLabel(),
                card.isAltArt(),
                card.getName(),
                card.getColor(),
                card.getCardType(),
                card.getLevel(),
                card.getImageUrl(),
                deckCard.getQuantity()
        );
    }
}
