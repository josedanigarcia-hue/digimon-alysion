package com.alysion.tcg_api.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

public record CollectionUpdateRequestDTO(
        @NotNull(message = "La cantidad es obligatoria.")
        @Min(value = 0, message = "La cantidad no puede ser negativa.")
        @Max(value = 999, message = "La cantidad máxima permitida por carta es 999.")
        Integer quantity
) {
}
