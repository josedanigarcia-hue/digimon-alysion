package com.alysion.tcg_api.dto;

import java.util.List;

public record DeckRequestDTO(
        String name,
        Boolean isPublic,
        List<DeckCardItemDTO> cards
) {
}
