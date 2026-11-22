package com.alysion.tcg_api.security;

import org.springframework.stereotype.Component;
import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;

@Component
public class LoginRateLimiter {

    public static final int MAX_ENTRIES = 10_000;
    private static final int MAX_IP_LENGTH = 64;
    private static final int MAX_IDENTIFIER_LENGTH = 100;
    private static final int MAX_ATTEMPTS_PER_ACCOUNT = 5;
    private static final int MAX_ATTEMPTS_PER_IP = 25;
    private static final long WINDOW_MILLIS = 15L * 60L * 1000L; // 15 minutos
    private static final long CLEANUP_INTERVAL_MILLIS = 5L * 60L * 1000L; // Limpieza cada 5 minutos

    private record AttemptWindow(int count, long windowStartMillis) {
    }

    private final ConcurrentHashMap<String, AttemptWindow> accountAttempts = new ConcurrentHashMap<>();
    private final ConcurrentHashMap<String, AttemptWindow> ipAttempts = new ConcurrentHashMap<>();
    private final AtomicLong lastCleanupMillis = new AtomicLong(0L);

    public boolean isBlocked(String clientIp, String identifier) {
        long now = Instant.now().toEpochMilli();
        cleanupExpiredEntriesIfNeeded(now);

        String normalizedIp = normalizeIp(clientIp);
        String accountKey = buildAccountKey(normalizedIp, identifier);

        return isLimitReached(accountAttempts, accountKey, MAX_ATTEMPTS_PER_ACCOUNT, now)
                || isLimitReached(ipAttempts, normalizedIp, MAX_ATTEMPTS_PER_IP, now);
    }

    public void recordFailure(String clientIp, String identifier) {
        long now = Instant.now().toEpochMilli();
        cleanupExpiredEntriesIfNeeded(now);

        String normalizedIp = normalizeIp(clientIp);
        String accountKey = buildAccountKey(normalizedIp, identifier);

        incrementAttempt(accountAttempts, accountKey, now);
        incrementAttempt(ipAttempts, normalizedIp, now);
    }

    public void recordSuccess(String clientIp, String identifier) {
        String normalizedIp = normalizeIp(clientIp);
        String accountKey = buildAccountKey(normalizedIp, identifier);
        // Solo reiniciamos el contador específico de la cuenta; el límite global por IP sigue protegiendo frente a spraying
        accountAttempts.remove(accountKey);
    }

    public void clear() {
        accountAttempts.clear();
        ipAttempts.clear();
        lastCleanupMillis.set(0L);
    }

    private boolean isLimitReached(
            ConcurrentHashMap<String, AttemptWindow> store,
            String key,
            int maxAttempts,
            long now
    ) {
        AttemptWindow window = store.get(key);
        if (window == null) {
            return false;
        }
        if (now - window.windowStartMillis() >= WINDOW_MILLIS) {
            store.remove(key, window);
            return false;
        }
        return window.count() >= maxAttempts;
    }

    private void incrementAttempt(
            ConcurrentHashMap<String, AttemptWindow> store,
            String key,
            long now
    ) {
        if (!store.containsKey(key) && store.size() >= MAX_ENTRIES) {
            purgeExpired(store, now);
            if (store.size() >= MAX_ENTRIES) {
                evictOldest(store);
            }
        }

        store.compute(key, (k, existing) -> {
            if (existing == null || now - existing.windowStartMillis() >= WINDOW_MILLIS) {
                return new AttemptWindow(1, now);
            }
            return new AttemptWindow(existing.count() + 1, existing.windowStartMillis());
        });
    }

    private void cleanupExpiredEntriesIfNeeded(long now) {
        long previous = lastCleanupMillis.get();
        if (now - previous < CLEANUP_INTERVAL_MILLIS) {
            return;
        }
        if (lastCleanupMillis.compareAndSet(previous, now)) {
            purgeExpired(accountAttempts, now);
            purgeExpired(ipAttempts, now);
        }
    }

    private void purgeExpired(ConcurrentHashMap<String, AttemptWindow> store, long now) {
        store.entrySet().removeIf(e -> now - e.getValue().windowStartMillis() >= WINDOW_MILLIS);
    }

    private void evictOldest(ConcurrentHashMap<String, AttemptWindow> store) {
        String oldestKey = null;
        long oldestStart = Long.MAX_VALUE;
        for (Map.Entry<String, AttemptWindow> entry : store.entrySet()) {
            long start = entry.getValue().windowStartMillis();
            if (start < oldestStart) {
                oldestStart = start;
                oldestKey = entry.getKey();
            }
        }
        if (oldestKey != null) {
            store.remove(oldestKey);
        }
    }

    private String normalizeIp(String clientIp) {
        if (clientIp == null || clientIp.isBlank()) {
            return "unknown";
        }
        String trimmed = clientIp.trim();
        return trimmed.length() > MAX_IP_LENGTH ? trimmed.substring(0, MAX_IP_LENGTH) : trimmed;
    }

    private String buildAccountKey(String normalizedIp, String identifier) {
        String normalizedId = (identifier == null) ? "" : identifier.trim().toLowerCase();
        if (normalizedId.length() > MAX_IDENTIFIER_LENGTH) {
            normalizedId = normalizedId.substring(0, MAX_IDENTIFIER_LENGTH);
        }
        return normalizedIp + ":" + normalizedId;
    }
}
