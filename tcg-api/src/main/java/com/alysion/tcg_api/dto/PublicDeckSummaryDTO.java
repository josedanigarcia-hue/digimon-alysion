package com.alysion.tcg_api.dto;

import java.time.LocalDateTime;
import java.util.List;

public record PublicDeckSummaryDTO(
        String shareCode,
        String alysionDeckCode,
        String name,
        String authorUsername,
        int mainCount,
        int eggCount,
        List<String> colors,
        String coverImageUrl,
        long voteCount,
        boolean votedByMe,
        LocalDateTime updatedAt
) {
}
