package com.alysion.tcg_api.dto;

import jakarta.validation.constraints.NotNull;

public record DeckVisibilityRequestDTO(
        @NotNull(message = "El campo isPublic es obligatorio.")
        Boolean isPublic
) {
}
