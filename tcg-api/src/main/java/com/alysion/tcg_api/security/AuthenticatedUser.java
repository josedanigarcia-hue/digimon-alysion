package com.alysion.tcg_api.security;

import com.alysion.tcg_api.model.User;

public record AuthenticatedUser(
        Integer id,
        String username,
        String email
) {
    public static AuthenticatedUser from(User user) {
        return new AuthenticatedUser(
                user.getId(),
                user.getUsername(),
                user.getEmail()
        );
    }
}
