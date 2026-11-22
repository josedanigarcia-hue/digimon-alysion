package com.alysion.tcg_api.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.MediaType;
import org.springframework.web.filter.OncePerRequestFilter;
import java.io.IOException;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.Collection;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Defensa CSRF/Origin para peticiones mutadoras sobre /api/**.
 * No se anota con @Component para evitar doble registro con SecurityConfig.
 */
public class OriginValidationFilter extends OncePerRequestFilter {

    private static final Set<String> MUTATING_METHODS = Set.of("POST", "PUT", "DELETE", "PATCH");

    private final Set<String> allowedOrigins;

    public OriginValidationFilter(Collection<String> configuredOrigins) {
        this.allowedOrigins = configuredOrigins.stream()
                .map(OriginValidationFilter::extractNormalizedOrigin)
                .flatMap(Optional::stream)
                .collect(Collectors.toUnmodifiableSet());
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain
    ) throws ServletException, IOException {
        if (!isMutatingApiRequest(request)) {
            filterChain.doFilter(request, response);
            return;
        }

        String secFetchSite = request.getHeader("Sec-Fetch-Site");
        if (secFetchSite != null && "cross-site".equalsIgnoreCase(secFetchSite.trim())) {
            writeForbidden(response);
            return;
        }

        String originHeader = request.getHeader("Origin");
        if (originHeader != null && !originHeader.isBlank()) {
            Optional<String> normalizedOrigin = extractNormalizedOrigin(originHeader);
            if (normalizedOrigin.isEmpty() || !allowedOrigins.contains(normalizedOrigin.get())) {
                writeForbidden(response);
                return;
            }
            filterChain.doFilter(request, response);
            return;
        }

        String refererHeader = request.getHeader("Referer");
        if (refererHeader != null && !refererHeader.isBlank()) {
            Optional<String> normalizedRefererOrigin = extractNormalizedOrigin(refererHeader);
            if (normalizedRefererOrigin.isEmpty() || !allowedOrigins.contains(normalizedRefererOrigin.get())) {
                writeForbidden(response);
                return;
            }
        }

        filterChain.doFilter(request, response);
    }

    private boolean isMutatingApiRequest(HttpServletRequest request) {
        String method = request.getMethod();
        if (method == null || !MUTATING_METHODS.contains(method.toUpperCase(Locale.ROOT))) {
            return false;
        }
        String path = request.getRequestURI();
        return path != null && path.startsWith("/api/");
    }

    static Optional<String> extractNormalizedOrigin(String rawUri) {
        if (rawUri == null || rawUri.isBlank()) {
            return Optional.empty();
        }
        String trimmed = rawUri.trim();
        if ("null".equalsIgnoreCase(trimmed)) {
            return Optional.empty();
        }

        final URI uri;
        try {
            uri = URI.create(trimmed);
        } catch (IllegalArgumentException ex) {
            return Optional.empty();
        }

        String scheme = uri.getScheme();
        String host = uri.getHost();
        if (scheme == null || host == null || host.isBlank()) {
            return Optional.empty();
        }

        String normalizedScheme = scheme.toLowerCase(Locale.ROOT);
        if (!"http".equals(normalizedScheme) && !"https".equals(normalizedScheme)) {
            return Optional.empty();
        }

        String normalizedHost = host.toLowerCase(Locale.ROOT);
        int port = uri.getPort();
        boolean isDefaultPort = (port == -1)
                || ("http".equals(normalizedScheme) && port == 80)
                || ("https".equals(normalizedScheme) && port == 443);

        if (isDefaultPort) {
            return Optional.of(normalizedScheme + "://" + normalizedHost);
        }
        return Optional.of(normalizedScheme + "://" + normalizedHost + ":" + port);
    }

    private void writeForbidden(HttpServletResponse response) throws IOException {
        response.setStatus(HttpServletResponse.SC_FORBIDDEN);
        response.setCharacterEncoding(StandardCharsets.UTF_8.name());
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        response.getWriter().write("{\"message\":\"Origen de petición no permitido.\"}");
    }
}
