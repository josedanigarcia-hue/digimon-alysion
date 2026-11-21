package com.alysion.tcg_api.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record CollectionImportItemDTO(
        @NotBlank(message = "El código de carta es obligatorio.")
        @Size(max = 32, message = "El código de carta no puede superar los 32 caracteres.")
        String cardNumber,

        @Size(max = 32, message = "El código de variante no puede superar los 32 caracteres.")
        @Pattern(
                regexp = "^$|^[A-Za-z0-9_-]+$",
                message = "El código de variante solo puede contener letras, números, guiones o guiones bajos."
        )
        String variantCode,

        @NotNull(message = "La cantidad es obligatoria.")
        @Min(value = 0, message = "La cantidad no puede ser negativa.")
        @Max(value = 999, message = "La cantidad máxima permitida por carta es 999.")
        Integer quantity
) {
}
