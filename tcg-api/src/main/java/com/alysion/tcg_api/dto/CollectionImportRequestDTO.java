package com.alysion.tcg_api.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;

public record CollectionImportRequestDTO(
        @NotNull(message = "El modo de importación (MERGE o REPLACE) es obligatorio.")
        CollectionImportMode mode,

        @NotNull(message = "La lista de cartas es obligatoria.")
        @Size(max = 5000, message = "No se pueden importar más de 5000 filas por petición.")
        List<@NotNull(message = "Cada elemento de items debe ser un objeto válido.") @Valid CollectionImportItemDTO> items
) {
}
