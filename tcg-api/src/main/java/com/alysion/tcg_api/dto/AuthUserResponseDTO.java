package com.alysion.tcg_api.dto;

import com.alysion.tcg_api.model.User;
import com.alysion.tcg_api.security.AuthenticatedUser;

public record AuthUserResponseDTO(
        Integer id,
        String username,
        String email
) {
    public static AuthUserResponseDTO from(User user) {
        return new AuthUserResponseDTO(
                user.getId(),
                user.getUsername(),
                user.getEmail()
        );
    }

    public static AuthUserResponseDTO from(AuthenticatedUser user) {
        return new AuthUserResponseDTO(
                user.id(),
                user.username(),
                user.email()
        );
    }
}
