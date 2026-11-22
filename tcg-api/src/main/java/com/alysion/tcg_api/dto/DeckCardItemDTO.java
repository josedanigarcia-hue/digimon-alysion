package com.alysion.tcg_api.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

public record DeckCardItemDTO(
        @NotNull(message = "Cada carta del mazo debe incluir un cardId válido.")
        @Positive(message = "El cardId debe ser un entero positivo.")
        Integer cardId,

        @NotNull(message = "La cantidad de copias es obligatoria.")
        @Min(value = 1, message = "La cantidad de copias debe ser al menos 1.")
        @Max(value = 4, message = "No se pueden incluir más de 4 copias por carta.")
        Integer quantity
) {
}
