package com.alysion.tcg_api.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record LoginRequestDTO(
        @NotBlank(message = "Debes introducir tu usuario o correo electrónico.")
        @Size(max = 100, message = "El usuario o correo no puede superar los 100 caracteres.")
        String identifier,

        @NotBlank(message = "Debes introducir tu contraseña.")
        @Size(max = 72, message = "La contraseña no puede superar los 72 caracteres.")
        String password
) {
}
