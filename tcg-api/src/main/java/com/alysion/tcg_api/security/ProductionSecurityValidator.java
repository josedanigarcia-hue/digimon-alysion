package com.alysion.tcg_api.security;

import jakarta.annotation.PostConstruct;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;
import java.util.Arrays;

/**
 * Guardrail de arranque: impide iniciar la API con el perfil 'prod' si app.jwt.cookie-secure es false.
 */
@Component
public class ProductionSecurityValidator {

    private final Environment environment;
    private final boolean cookieSecure;

    public ProductionSecurityValidator(
            Environment environment,
            @Value("${app.jwt.cookie-secure:false}") boolean cookieSecure
    ) {
        this.environment = environment;
        this.cookieSecure = cookieSecure;
    }

    @PostConstruct
    public void validateProductionSettings() {
        boolean isProdProfile = Arrays.stream(environment.getActiveProfiles())
                .anyMatch(profile -> "prod".equalsIgnoreCase(profile));

        if (isProdProfile && !cookieSecure) {
            throw new IllegalStateException(
                    "Configuración insegura detectada en perfil 'prod': app.jwt.cookie-secure debe ser true."
            );
        }
    }
}
