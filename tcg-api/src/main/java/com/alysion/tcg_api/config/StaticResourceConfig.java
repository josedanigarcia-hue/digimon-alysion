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
import java.util.stream.Stream;

@Configuration
public class StaticResourceConfig implements WebMvcConfigurer {

    private static final Logger log = LoggerFactory.getLogger(StaticResourceConfig.class);
    private static final String DEFAULT_CARDS_DIR = "../storage/cards";

    private final String cardsDir;

    public StaticResourceConfig(
            @Value("${alysion.storage.cards-dir:${ALYSION_CARDS_DIR:../storage/cards}}") String cardsDir) {
        this.cardsDir = cardsDir;
    }

    @Override
    public void addResourceHandlers(ResourceHandlerRegistry registry) {
        Path resolvedPath = resolveCardsDirectory(cardsDir);

        try {
            Files.createDirectories(resolvedPath);
        } catch (IOException ex) {
            log.warn("No se pudo crear automáticamente el directorio de imágenes {}: {}", resolvedPath,
                    ex.getMessage());
        }

        String locationUri = resolvedPath.toUri().toString();
        if (!locationUri.endsWith("/")) {
            locationUri += "/";
        }

        DirectorySummary summary = inspectDirectory(resolvedPath);
        log.info(
                "Sirviendo imágenes estáticas de cartas en /images/cards/** desde: {} ({} subcarpetas, {} archivos .webp detectados)",
                resolvedPath,
                summary.subdirectories(),
                summary.webpFiles());

        registry.addResourceHandler("/images/cards/**")
                .addResourceLocations(locationUri)
                .setCacheControl(CacheControl.maxAge(30, TimeUnit.DAYS).cachePublic());
    }

    private Path resolveCardsDirectory(String configuredDir) {
        String normalizedConfigured = configuredDir == null ? DEFAULT_CARDS_DIR : configuredDir.trim();
        Path primary = Paths.get(normalizedConfigured).toAbsolutePath().normalize();

        // Si se arranca desde la raíz del monorepo (ej. D:\Proyectos\Alysion) con la
        // ruta por defecto
        // ../storage/cards, fallback automático a ./storage/cards cuando el primero no
        // tiene contenido.
        boolean isDefaultRelative = DEFAULT_CARDS_DIR.equals(normalizedConfigured.replace('\\', '/'));
        if (isDefaultRelative && !hasAnyEntries(primary)) {
            Path monorepoRootCandidate = Paths.get("storage", "cards").toAbsolutePath().normalize();
            if (Files.isDirectory(monorepoRootCandidate) && hasAnyEntries(monorepoRootCandidate)) {
                log.info(
                        "Ruta por defecto '{}' sin contenido; usando carpeta detectada en raíz del monorepo: {}",
                        primary,
                        monorepoRootCandidate);
                return monorepoRootCandidate;
            }
        }

        return primary;
    }

    private boolean hasAnyEntries(Path directory) {
        if (!Files.isDirectory(directory)) {
            return false;
        }
        try (Stream<Path> stream = Files.list(directory)) {
            return stream.findAny().isPresent();
        } catch (IOException ex) {
            return false;
        }
    }

    private record DirectorySummary(long subdirectories, long webpFiles) {
    }

    private DirectorySummary inspectDirectory(Path root) {
        if (!Files.isDirectory(root)) {
            return new DirectorySummary(0L, 0L);
        }
        long subdirs = 0L;
        long webps = 0L;
        try (Stream<Path> stream = Files.walk(root, 2)) {
            for (Path entry : (Iterable<Path>) stream::iterator) {
                if (entry.equals(root)) {
                    continue;
                }
                if (Files.isDirectory(entry)) {
                    subdirs++;
                } else if (Files.isRegularFile(entry)
                        && entry.getFileName().toString().toLowerCase().endsWith(".webp")) {
                    webps++;
                }
            }
        } catch (IOException ex) {
            log.debug("No se pudo inspeccionar el contenido de {}: {}", root, ex.getMessage());
        }
        return new DirectorySummary(subdirs, webps);
    }
}
