package com.alysion.tcg_api.security;

import org.springframework.stereotype.Service;
import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;

@Service
public class TokenRevocationService {

    public static final int MAX_ENTRIES = 20_000;
    private static final int MAX_JTI_LENGTH = 64;
    private static final long CLEANUP_INTERVAL_MILLIS = 5L * 60L * 1000L;

    private final ConcurrentHashMap<String, Instant> revokedTokens = new ConcurrentHashMap<>();
    private final AtomicLong lastCleanupMillis = new AtomicLong(0L);

    public void revoke(String jti, Instant expiresAt) {
        if (jti == null || jti.isBlank() || expiresAt == null) {
            return;
        }

        Instant now = Instant.now();
        if (!expiresAt.isAfter(now)) {
            return;
        }

        String normalizedJti = normalizeJti(jti);
        purgeExpiredIfNeeded(now);

        if (!revokedTokens.containsKey(normalizedJti) && revokedTokens.size() >= MAX_ENTRIES) {
            purgeExpired(now);
            if (revokedTokens.size() >= MAX_ENTRIES) {
                evictEarliestExpiring();
            }
        }

        revokedTokens.put(normalizedJti, expiresAt);
    }

    public boolean isRevoked(String jti) {
        if (jti == null || jti.isBlank()) {
            return false;
        }

        String normalizedJti = normalizeJti(jti);
        Instant expiresAt = revokedTokens.get(normalizedJti);
        if (expiresAt == null) {
            return false;
        }

        Instant now = Instant.now();
        if (!expiresAt.isAfter(now)) {
            revokedTokens.remove(normalizedJti, expiresAt);
            return false;
        }
        return true;
    }

    public void clear() {
        revokedTokens.clear();
        lastCleanupMillis.set(0L);
    }

    private void purgeExpiredIfNeeded(Instant now) {
        long nowMillis = now.toEpochMilli();
        long previous = lastCleanupMillis.get();
        if (nowMillis - previous < CLEANUP_INTERVAL_MILLIS) {
            return;
        }
        if (lastCleanupMillis.compareAndSet(previous, nowMillis)) {
            purgeExpired(now);
        }
    }

    private void purgeExpired(Instant now) {
        revokedTokens.entrySet().removeIf(entry -> !entry.getValue().isAfter(now));
    }

    private void evictEarliestExpiring() {
        String candidateKey = null;
        Instant earliestExpiry = null;
        for (Map.Entry<String, Instant> entry : revokedTokens.entrySet()) {
            if (earliestExpiry == null || entry.getValue().isBefore(earliestExpiry)) {
                earliestExpiry = entry.getValue();
                candidateKey = entry.getKey();
            }
        }
        if (candidateKey != null) {
            revokedTokens.remove(candidateKey);
        }
    }

    private String normalizeJti(String jti) {
        String trimmed = jti.trim();
        return trimmed.length() > MAX_JTI_LENGTH ? trimmed.substring(0, MAX_JTI_LENGTH) : trimmed;
    }
}
