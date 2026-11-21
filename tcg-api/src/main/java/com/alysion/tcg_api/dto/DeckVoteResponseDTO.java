package com.alysion.tcg_api.dto;

public record DeckVoteResponseDTO(
        String shareCode,
        long voteCount,
        boolean votedByMe
) {
}
