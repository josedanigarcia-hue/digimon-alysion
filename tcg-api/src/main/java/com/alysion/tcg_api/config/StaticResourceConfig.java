package com.alysion.tcg_api.config;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.CacheControl;
import org.springframework.web.servlet.config.annotation.ResourceHandlerRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.concurrent.TimeUnit;

@Configuration
public class StaticResourceConfig implements WebMvcConfigurer {

    private static final Logger log = LoggerFactory.getLogger(StaticResourceConfig.class);

    private final String cardsDir;

    public StaticResourceConfig(
            @Value("${alysion.storage.cards-dir:${ALYSION_CARDS_DIR:../storage/cards}}") String cardsDir
    ) {
        this.cardsDir = cardsDir;
    }

    @Override
    public void addResourceHandlers(ResourceHandlerRegistry registry) {
        Path resolvedPath = Paths.get(cardsDir).toAbsolutePath().normalize();

        try {
            Files.createDirectories(resolvedPath);
        } catch (IOException ex) {
            log.warn("No se pudo crear automáticamente el directorio de imágenes {}: {}", resolvedPath, ex.getMessage());
        }

        String locationUri = resolvedPath.toUri().toString();
        if (!locationUri.endsWith("/")) {
            locationUri += "/";
        }

        log.info("Sirviendo imágenes estáticas de cartas en /images/cards/** desde: {}", resolvedPath);

        registry.addResourceHandler("/images/cards/**")
                .addResourceLocations(locationUri)
                .setCacheControl(CacheControl.maxAge(30, TimeUnit.DAYS).cachePublic());
    }
}
