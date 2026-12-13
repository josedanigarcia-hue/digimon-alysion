package com.alysion.tcg_api.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;

public record DeckRequestDTO(
        @NotBlank(message = "El nombre del mazo es obligatorio.")
        @Size(max = 100, message = "El nombre del mazo no puede superar los 100 caracteres.")
        String name,

        Boolean isPublic,

        @Size(max = 32, message = "El código de mazo de Alysion no puede superar los 32 caracteres.")
        String alysionDeckCode,

        @Size(max = 100, message = "El mazo no puede incluir más de 100 entradas de carta.")
        List<@NotNull(message = "Cada carta del mazo debe ser un objeto válido.") @Valid DeckCardItemDTO> cards
) {
}
