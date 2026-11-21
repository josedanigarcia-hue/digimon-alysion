package com.alysion.tcg_api.dto;

import java.util.List;

public record CollectionImportResponseDTO(
        int importedCount,
        int removedCount,
        List<String> ignoredCardNumbers,
        List<CollectionItemResponseDTO> collection
) {
}
