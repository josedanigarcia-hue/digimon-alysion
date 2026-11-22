package com.alysion.tcg_api.security;

import com.alysion.tcg_api.exception.TooManyRequestsException;
import org.springframework.stereotype.Component;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicLong;

@Component
public class ApiRateLimiter {

    public static final int MAX_ENTRIES = 10_000;
    private static final int MAX_KEY_PART_LENGTH = 128;
    private static final long CLEANUP_INTERVAL_MILLIS = 60_000L;

    private static final int REGISTER_MAX_REQUESTS = 5;
    private static final long REGISTER_WINDOW_MILLIS = Duration.ofHours(1).toMillis();

    private static final int COLLECTION_IMPORT_MAX_REQUESTS = 5;
    private static final long COLLECTION_IMPORT_WINDOW_MILLIS = Duration.ofMinutes(1).toMillis();

    private static final int DECK_MUTATION_MAX_REQUESTS = 30;
    private static final long DECK_MUTATION_WINDOW_MILLIS = Duration.ofMinutes(1).toMillis();

    private static final int VOTE_MUTATION_MAX_REQUESTS = 30;
    private static final long VOTE_MUTATION_WINDOW_MILLIS = Duration.ofMinutes(1).toMillis();

    private record RateWindow(int count, long windowStartMillis, long windowDurationMillis) {
        boolean isExpired(long now) {
            return now - windowStartMillis >= windowDurationMillis;
        }
    }

    private final ConcurrentHashMap<String, RateWindow> buckets = new ConcurrentHashMap<>();
    private final AtomicLong lastCleanupMillis = new AtomicLong(0L);

    public void checkRegister(String clientIp) {
        consumeOrThrow(
                "register:ip:" + normalizeKeyPart(clientIp),
                REGISTER_MAX_REQUESTS,
                REGISTER_WINDOW_MILLIS,
                "Demasiados intentos de registro desde tu IP. Inténtalo de nuevo más tarde."
        );
    }

    public void checkCollectionImport(Integer userId) {
        consumeOrThrow(
                "collection-import:user:" + normalizeUserId(userId),
                COLLECTION_IMPORT_MAX_REQUESTS,
                COLLECTION_IMPORT_WINDOW_MILLIS,
                "Demasiadas importaciones en poco tiempo. Espera un minuto e inténtalo de nuevo."
        );
    }

    public void checkDeckMutation(Integer userId) {
        consumeOrThrow(
                "deck-write:user:" + normalizeUserId(userId),
                DECK_MUTATION_MAX_REQUESTS,
                DECK_MUTATION_WINDOW_MILLIS,
                "Has realizado demasiadas operaciones sobre mazos en el último minuto. Espera unos segundos."
        );
    }

    public void checkVoteMutation(Integer userId) {
        consumeOrThrow(
                "vote-write:user:" + normalizeUserId(userId),
                VOTE_MUTATION_MAX_REQUESTS,
                VOTE_MUTATION_WINDOW_MILLIS,
                "Has realizado demasiados cambios de voto en el último minuto. Espera unos segundos."
        );
    }

    public void clear() {
        buckets.clear();
        lastCleanupMillis.set(0L);
    }

    public void consumeOrThrow(String key, int maxRequests, long windowDurationMillis, String errorMessage) {
        long now = Instant.now().toEpochMilli();
        cleanupExpiredIfNeeded(now);

        // Si el mapa alcanzó el límite para una clave nueva, purga expirados antes de aceptar
        if (!buckets.containsKey(key) && buckets.size() >= MAX_ENTRIES) {
            purgeExpired(now);
            if (buckets.size() >= MAX_ENTRIES) {
                evictOldestEntry();
            }
            if (buckets.size() >= MAX_ENTRIES && !buckets.containsKey(key)) {
                throw new TooManyRequestsException(errorMessage);
            }
        }

        AtomicBoolean exceeded = new AtomicBoolean(false);
        buckets.compute(key, (k, existing) -> {
            if (existing == null || existing.isExpired(now)) {
                return new RateWindow(1, now, windowDurationMillis);
            }
            if (existing.count() >= maxRequests) {
                exceeded.set(true);
                return existing;
            }
            return new RateWindow(existing.count() + 1, existing.windowStartMillis(), windowDurationMillis);
        });

        if (exceeded.get()) {
            throw new TooManyRequestsException(errorMessage);
        }
    }

    private void cleanupExpiredIfNeeded(long now) {
        long previous = lastCleanupMillis.get();
        if (now - previous < CLEANUP_INTERVAL_MILLIS) {
            return;
        }
        if (lastCleanupMillis.compareAndSet(previous, now)) {
            purgeExpired(now);
        }
    }

    private void purgeExpired(long now) {
        buckets.entrySet().removeIf(entry -> entry.getValue().isExpired(now));
    }

    private void evictOldestEntry() {
        String oldestKey = null;
        long oldestStart = Long.MAX_VALUE;
        for (Map.Entry<String, RateWindow> entry : buckets.entrySet()) {
            long start = entry.getValue().windowStartMillis();
            if (start < oldestStart) {
                oldestStart = start;
                oldestKey = entry.getKey();
            }
        }
        if (oldestKey != null) {
            buckets.remove(oldestKey);
        }
    }

    private String normalizeUserId(Integer userId) {
        return userId == null ? "anonymous" : String.valueOf(userId);
    }

    private String normalizeKeyPart(String raw) {
        if (raw == null || raw.isBlank()) {
            return "unknown";
        }
        String trimmed = raw.trim().toLowerCase();
        return trimmed.length() > MAX_KEY_PART_LENGTH
                ? trimmed.substring(0, MAX_KEY_PART_LENGTH)
                : trimmed;
    }
}
