package com.alysion.tcg_api.dto;

import com.alysion.tcg_api.model.Card;
import com.alysion.tcg_api.model.CardSet;

public record CardResponse(
        Integer id,
        String cardNumber,
        Integer setId,
        String setCode,
        String setName,
        String name,
        String color,
        String color2,
        String cardType,
        String rarity,
        Integer level,
        Integer playCost,
        Integer dp,
        Integer evolutionCost,
        Integer evolutionLevel,
        String evolutionColor,
        String form,
        String attribute,
        String traits,
        String effect,
        String inheritedEffect,
        String imageUrl
) {
    public static CardResponse from(Card card) {
        CardSet cardSet = card.getCardSet();
        return new CardResponse(
                card.getId(),
                card.getCardNumber(),
                cardSet != null ? cardSet.getId() : null,
                cardSet != null ? cardSet.getSetCode() : null,
                cardSet != null ? cardSet.getName() : null,
                card.getName(),
                card.getColor(),
                card.getColor2(),
                card.getCardType(),
                card.getRarity(),
                card.getLevel(),
                card.getPlayCost(),
                card.getDp(),
                card.getEvolutionCost(),
                card.getEvolutionLevel(),
                card.getEvolutionColor(),
                card.getForm(),
                card.getAttribute(),
                card.getTraits(),
                card.getEffect(),
                card.getInheritedEffect(),
                card.getImageUrl()
        );
    }
}
