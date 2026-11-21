import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { fetchCollection, updateCardQuantity } from '../services/collectionApi';

export const MIN_COLLECTION_QTY = 0;
export const MAX_COLLECTION_QTY = 999;
export const PLAYSET_QTY = 4;

const DEBOUNCE_MS = 250;

function clampQuantity(value) {
  if (!Number.isFinite(value)) return MIN_COLLECTION_QTY;
  return Math.min(MAX_COLLECTION_QTY, Math.max(MIN_COLLECTION_QTY, Math.trunc(value)));
}

function buildQuantitiesMap(items) {
  const map = {};
  if (!Array.isArray(items)) return map;

  for (const item of items) {
    if (item && item.cardId != null && item.quantity > 0) {
      map[item.cardId] = item.quantity;
    }
  }
  return map;
}

export function useCollection(
  cards,
  { isAuthenticated = false, onSessionExpired } = {}
) {
  const [quantitiesByCardId, setQuantitiesByCardId] = useState({});
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);

  // Referencias para debounce por carta, rollback al último valor confirmado e invalidación de sesión
  const timersRef = useRef(new Map());
  const confirmedQuantitiesRef = useRef({});
  const requestVersionRef = useRef(new Map());
  const sessionGenerationRef = useRef(0);

  const clearAllTimers = useCallback(() => {
    for (const timerId of timersRef.current.values()) {
      window.clearTimeout(timerId);
    }
    timersRef.current.clear();
  }, []);

  // Limpia timers, refs e invalida cualquier petición en vuelo (usado en logout y 401)
  const resetCollection = useCallback(() => {
    sessionGenerationRef.current += 1;
    clearAllTimers();
    confirmedQuantitiesRef.current = {};
    requestVersionRef.current.clear();
    setQuantitiesByCardId({});
    setError(null);
    setIsLoading(false);
  }, [clearAllTimers]);

  // Limpieza garantizada al desmontar
  useEffect(() => {
    const timersMap = timersRef.current;
    return () => {
      sessionGenerationRef.current += 1;
      for (const timerId of timersMap.values()) {
        window.clearTimeout(timerId);
      }
      timersMap.clear();
    };
  }, []);

  const handleUnauthorized = useCallback(() => {
    resetCollection();
    onSessionExpired?.();
  }, [resetCollection, onSessionExpired]);

  const reloadCollection = useCallback(async () => {
    if (!isAuthenticated) return;

    const generation = sessionGenerationRef.current;
    setIsLoading(true);
    setError(null);

    try {
      const items = await fetchCollection();
      if (generation !== sessionGenerationRef.current) return;

      clearAllTimers();
      requestVersionRef.current.clear();
      const map = buildQuantitiesMap(items);
      confirmedQuantitiesRef.current = { ...map };
      setQuantitiesByCardId(map);
    } catch (err) {
      if (generation !== sessionGenerationRef.current) return;
      if (err.status === 401) {
        handleUnauthorized();
      } else {
        setError(err.message || 'No se pudo cargar tu colección.');
      }
    } finally {
      if (generation === sessionGenerationRef.current) {
        setIsLoading(false);
      }
    }
  }, [isAuthenticated, clearAllTimers, handleUnauthorized]);

  // Carga automática al autenticar
  useEffect(() => {
    if (!isAuthenticated) {
      return undefined;
    }

    const generation = sessionGenerationRef.current;
    let cancelled = false;

    async function loadInitialCollection() {
      setIsLoading(true);
      setError(null);
      try {
        const items = await fetchCollection();
        if (cancelled || generation !== sessionGenerationRef.current) return;

        const map = buildQuantitiesMap(items);
        confirmedQuantitiesRef.current = { ...map };
        setQuantitiesByCardId(map);
      } catch (err) {
        if (cancelled || generation !== sessionGenerationRef.current) return;
        if (err.status === 401) {
          handleUnauthorized();
        } else {
          setError(err.message || 'No se pudo cargar tu colección.');
        }
      } finally {
        if (!cancelled && generation === sessionGenerationRef.current) {
          setIsLoading(false);
        }
      }
    }

    loadInitialCollection();

    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, handleUnauthorized]);

  const dismissError = useCallback(() => {
    setError(null);
  }, []);

  const getOwnedQuantity = useCallback(
    (cardId) => quantitiesByCardId[cardId] ?? 0,
    [quantitiesByCardId]
  );

  // Actualización optimista con debounce por carta, control de secuencia y rollback seguro
  const setCardQuantity = useCallback(
    (cardId, rawNextQuantity) => {
      if (!isAuthenticated || cardId == null) return;

      const nextQty = clampQuantity(rawNextQuantity);
      const generation = sessionGenerationRef.current;

      setError(null);
      setQuantitiesByCardId((prev) => {
        const currentQty = prev[cardId] ?? 0;
        if (currentQty === nextQty) return prev;

        const next = { ...prev };
        if (nextQty === 0) {
          delete next[cardId];
        } else {
          next[cardId] = nextQty;
        }
        return next;
      });

      const existingTimer = timersRef.current.get(cardId);
      if (existingTimer) {
        window.clearTimeout(existingTimer);
      }

      const nextVersion = (requestVersionRef.current.get(cardId) ?? 0) + 1;
      requestVersionRef.current.set(cardId, nextVersion);

      const timerId = window.setTimeout(async () => {
        timersRef.current.delete(cardId);
        if (generation !== sessionGenerationRef.current) return;

        try {
          const response = await updateCardQuantity(cardId, nextQty);
          if (generation !== sessionGenerationRef.current) return;

          const latestVersion = requestVersionRef.current.get(cardId);
          if (nextVersion !== latestVersion) return;

          const confirmedQty = response?.quantity ?? nextQty;
          if (confirmedQty <= 0) {
            delete confirmedQuantitiesRef.current[cardId];
          } else {
            confirmedQuantitiesRef.current[cardId] = confirmedQty;
          }

          setQuantitiesByCardId((prev) => {
            const currentQty = prev[cardId] ?? 0;
            if (currentQty === confirmedQty) return prev;
            const next = { ...prev };
            if (confirmedQty <= 0) {
              delete next[cardId];
            } else {
              next[cardId] = confirmedQty;
            }
            return next;
          });
        } catch (err) {
          if (generation !== sessionGenerationRef.current) return;

          if (err.status === 401) {
            handleUnauthorized();
            return;
          }

          const latestVersion = requestVersionRef.current.get(cardId);
          if (nextVersion !== latestVersion) return;

          // Rollback al último valor confirmado en servidor para esta carta
          const confirmedQty = confirmedQuantitiesRef.current[cardId] ?? 0;
          setQuantitiesByCardId((prev) => {
            const next = { ...prev };
            if (confirmedQty <= 0) {
              delete next[cardId];
            } else {
              next[cardId] = confirmedQty;
            }
            return next;
          });
          setError(
            err.message || 'No se pudo actualizar la cantidad en el servidor.'
          );
        }
      }, DEBOUNCE_MS);

      timersRef.current.set(cardId, timerId);
    },
    [isAuthenticated, handleUnauthorized]
  );

  // Estadísticas globales y progreso por set
  const stats = useMemo(() => {
    let ownedUniqueCount = 0;
    let totalCopiesCount = 0;
    let playsetsCount = 0;

    const setsMap = new Map();

    for (const card of cards) {
      const owned = quantitiesByCardId[card.id] ?? 0;
      const setCode = card.setCode || 'Sin set';
      const setName = card.setName || '';

      if (!setsMap.has(setCode)) {
        setsMap.set(setCode, {
          setCode,
          setName,
          ownedUnique: 0,
          totalCards: 0,
          playsets: 0,
          totalCopies: 0,
        });
      }

      const setEntry = setsMap.get(setCode);
      setEntry.totalCards += 1;

      if (owned > 0) {
        ownedUniqueCount += 1;
        totalCopiesCount += owned;
        setEntry.ownedUnique += 1;
        setEntry.totalCopies += owned;
      }

      if (owned >= PLAYSET_QTY) {
        playsetsCount += 1;
        setEntry.playsets += 1;
      }
    }

    const totalCardsCount = cards.length;
    const completionPercent =
      totalCardsCount > 0
        ? Math.round((ownedUniqueCount / totalCardsCount) * 100)
        : 0;

    const setProgress = [...setsMap.values()]
      .sort((a, b) => a.setCode.localeCompare(b.setCode))
      .map((entry) => ({
        ...entry,
        percent:
          entry.totalCards > 0
            ? Math.round((entry.ownedUnique / entry.totalCards) * 100)
            : 0,
      }));

    return {
      ownedUniqueCount,
      totalCardsCount,
      completionPercent,
      totalCopiesCount,
      playsetsCount,
      setProgress,
    };
  }, [cards, quantitiesByCardId]);

  return {
    quantitiesByCardId,
    isLoading,
    error,
    stats,
    getOwnedQuantity,
    setCardQuantity,
    reloadCollection,
    resetCollection,
    dismissError,
  };
}
