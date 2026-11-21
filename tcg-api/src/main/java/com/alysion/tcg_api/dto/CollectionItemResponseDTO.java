package com.alysion.tcg_api.dto;

import com.alysion.tcg_api.model.UserCard;
import java.time.LocalDateTime;

public record CollectionItemResponseDTO(
        Integer cardId,
        Integer quantity,
        LocalDateTime updatedAt
) {
    public static CollectionItemResponseDTO from(UserCard userCard) {
        return new CollectionItemResponseDTO(
                userCard.getId().getCardId(),
                userCard.getQuantity(),
                userCard.getUpdatedAt()
        );
    }
}
