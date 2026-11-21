package com.alysion.tcg_api.dto;

import jakarta.validation.constraints.NotBlank;

public record LoginRequestDTO(
        @NotBlank(message = "Debes introducir tu usuario o correo electrónico.")
        String identifier,

        @NotBlank(message = "Debes introducir tu contraseña.")
        String password
) {
}
