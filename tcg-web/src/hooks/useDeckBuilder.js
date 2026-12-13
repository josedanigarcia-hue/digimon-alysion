import { useState, useEffect, useMemo, useCallback } from 'react';
import {
  fetchDecks,
  fetchDeckById,
  createDeck,
  updateDeck,
  updateDeckVisibility,
  deleteDeck,
} from '../services/deckApi';

export const MAX_EGG_CARDS = 5;
export const MAX_MAIN_CARDS = 50;
export const MAX_COPIES_PER_CARD = 4;
export const ALYSION_DECK_CODE_LENGTH = 9;
export const ALYSION_DECK_CODE_REGEX = /^\d{9}$/;

export function sanitizeAlysionDeckCodeInput(rawValue) {
  return String(rawValue ?? '')
    .replace(/\D/g, '')
    .slice(0, ALYSION_DECK_CODE_LENGTH);
}

export function isValidAlysionDeckCode(rawValue) {
  const trimmed = String(rawValue ?? '').trim();
  return trimmed === '' || ALYSION_DECK_CODE_REGEX.test(trimmed);
}

const MAIN_TYPE_ORDER = ['Digimon', 'Tamer', 'Option'];

function createEmptyDeck(name = '') {
  return {
    id: null,
    name,
    alysionDeckCode: '',
    isPublic: false,
    shareCode: null,
    voteCount: 0,
    entries: {},
    updatedAt: null,
  };
}

function normalizeCardNumber(cardNumber) {
  return typeof cardNumber === 'string' ? cardNumber.trim().toUpperCase() : '';
}

function compareVariantOrder(a, b) {
  const altDiff = (a.card.isAltArt ? 1 : 0) - (b.card.isAltArt ? 1 : 0);
  if (altDiff !== 0) return altDiff;
  return (a.card.variantCode ?? 'NORMAL').localeCompare(
    b.card.variantCode ?? 'NORMAL'
  );
}

function deckDtoToActiveDeck(deckDto) {
  const entries = {};
  for (const item of deckDto.cards ?? []) {
    if (item.quantity > 0) {
      // Identidad física por cardId (tolera claves antiguas por cardNumber si faltase cardId)
      const entryKey = item.cardId != null ? item.cardId : item.cardNumber;
      if (entryKey != null) {
        entries[entryKey] = (entries[entryKey] ?? 0) + item.quantity;
      }
    }
  }

  return {
    id: deckDto.id,
    name: deckDto.name ?? '',
    alysionDeckCode: deckDto.alysionDeckCode ?? '',
    isPublic: Boolean(deckDto.isPublic),
    shareCode: deckDto.shareCode ?? null,
    voteCount: deckDto.voteCount ?? 0,
    entries,
    updatedAt: deckDto.updatedAt ?? null,
  };
}

function sortMainEntries(a, b) {
  const typeA = MAIN_TYPE_ORDER.indexOf(a.card.cardType);
  const typeB = MAIN_TYPE_ORDER.indexOf(b.card.cardType);
  const orderA = typeA === -1 ? MAIN_TYPE_ORDER.length : typeA;
  const orderB = typeB === -1 ? MAIN_TYPE_ORDER.length : typeB;

  if (orderA !== orderB) return orderA - orderB;

  const levelA = a.card.level ?? 99;
  const levelB = b.card.level ?? 99;
  if (levelA !== levelB) return levelA - levelB;

  const numDiff = (a.card.cardNumber ?? '').localeCompare(
    b.card.cardNumber ?? ''
  );
  if (numDiff !== 0) return numDiff;

  return compareVariantOrder(a, b);
}

export function useDeckBuilder(
  cards,
  { isAuthenticated = false, onSessionExpired, onRequireAuth } = {}
) {
  const [savedDecks, setSavedDecks] = useState([]);
  const [activeDeck, setActiveDeck] = useState(() => createEmptyDeck());
  const [isLoadingDecks, setIsLoadingDecks] = useState(false);
  const [loadingDeckId, setLoadingDeckId] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isUpdatingVisibility, setIsUpdatingVisibility] = useState(false);
  const [deletingDeckId, setDeletingDeckId] = useState(null);
  const [apiError, setApiError] = useState(null);
  const [feedback, setFeedback] = useState(null);

  // En expiración 401: limpia sesión y mazos guardados pero conserva el borrador activo (id: null)
  const handleUnauthorized = useCallback(() => {
    setSavedDecks([]);
    setApiError(null);
    setActiveDeck((prev) => ({
      ...prev,
      id: null,
      isPublic: false,
      shareCode: null,
      voteCount: 0,
      updatedAt: null,
    }));
    onSessionExpired?.();
  }, [onSessionExpired]);

  // En cierre de sesión manual: limpia también el borrador activo y errores en pantalla
  const resetForLogout = useCallback(() => {
    setSavedDecks([]);
    setActiveDeck(createEmptyDeck());
    setApiError(null);
    setFeedback(null);
    setIsLoadingDecks(false);
    setLoadingDeckId(null);
    setIsUpdatingVisibility(false);
    setDeletingDeckId(null);
  }, []);

  const reloadDecks = useCallback(async () => {
    if (!isAuthenticated) return;

    setIsLoadingDecks(true);
    setApiError(null);
    try {
      const decks = await fetchDecks();
      setSavedDecks(Array.isArray(decks) ? decks : []);
    } catch (err) {
      if (err.status === 401) {
        handleUnauthorized();
      } else {
        setApiError(err.message || { key: 'deck.errors.loadDecks' });
      }
    } finally {
      setIsLoadingDecks(false);
    }
  }, [isAuthenticated, handleUnauthorized]);

  // Carga automática de mazos cuando hay sesión iniciada
  useEffect(() => {
    if (!isAuthenticated) {
      return undefined;
    }

    let cancelled = false;

    async function loadUserDecks() {
      setIsLoadingDecks(true);
      setApiError(null);
      try {
        const decks = await fetchDecks();
        if (!cancelled) {
          setSavedDecks(Array.isArray(decks) ? decks : []);
        }
      } catch (err) {
        if (!cancelled) {
          if (err.status === 401) {
            handleUnauthorized();
          } else {
            setApiError(err.message || { key: 'deck.errors.loadDecks' });
          }
        }
      } finally {
        if (!cancelled) {
          setIsLoadingDecks(false);
        }
      }
    }

    loadUserDecks();

    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, handleUnauthorized]);

  // Limpieza automática del aviso discreto
  useEffect(() => {
    if (!feedback) return undefined;
    const timerId = window.setTimeout(() => {
      setFeedback(null);
    }, 3500);

    return () => {
      window.clearTimeout(timerId);
    };
  }, [feedback]);

  const showFeedback = useCallback((type, descriptor) => {
    if (typeof descriptor === 'string') {
      setFeedback({ type, message: descriptor });
    } else if (descriptor && typeof descriptor === 'object') {
      setFeedback({ type, ...descriptor });
    }
  }, []);

  const dismissFeedback = useCallback(() => {
    setFeedback(null);
  }, []);

  const dismissError = useCallback(() => {
    setApiError(null);
  }, []);

  // Índices O(1): por card.id (identidad física) y respaldo por cardNumber NORMAL (tolerancia legacy)
  const { cardsById, normalCardByNumber } = useMemo(() => {
    const byId = new Map();
    const byNumber = new Map();
    for (const card of cards) {
      if (card.id != null) {
        byId.set(card.id, card);
      }
      const normNum = normalizeCardNumber(card.cardNumber);
      if (normNum) {
        const existing = byNumber.get(normNum);
        if (!existing || (existing.isAltArt && !card.isAltArt)) {
          byNumber.set(normNum, card);
        }
      }
    }
    return { cardsById: byId, normalCardByNumber: byNumber };
  }, [cards]);

  const resolveCardFromEntryKey = useCallback(
    (rawKey) => {
      const numericId = Number(rawKey);
      if (Number.isInteger(numericId) && cardsById.has(numericId)) {
        return cardsById.get(numericId);
      }
      const normNum = normalizeCardNumber(String(rawKey));
      return normNum ? normalCardByNumber.get(normNum) ?? null : null;
    },
    [cardsById, normalCardByNumber]
  );

  // Hidrata por card.id y agrega copias combinadas por cardNumber (regla oficial de 4 copias)
  const {
    eggEntries,
    mainEntries,
    eggCount,
    mainCount,
    copiesByCardNumber,
    quantitiesByCardId,
  } = useMemo(() => {
    const aggregatedById = new Map();
    const copiesByNumber = new Map();

    for (const [rawKey, quantity] of Object.entries(activeDeck.entries)) {
      if (quantity <= 0) continue;
      const card = resolveCardFromEntryKey(rawKey);
      if (!card) continue;

      const prevEntry = aggregatedById.get(card.id);
      if (prevEntry) {
        prevEntry.quantity += quantity;
      } else {
        aggregatedById.set(card.id, { card, quantity });
      }

      const normNum = normalizeCardNumber(card.cardNumber);
      if (normNum) {
        copiesByNumber.set(normNum, (copiesByNumber.get(normNum) ?? 0) + quantity);
      }
    }

    const eggs = [];
    const main = [];
    const byIdQty = new Map();
    let eggsTotal = 0;
    let mainTotal = 0;

    for (const entry of aggregatedById.values()) {
      byIdQty.set(entry.card.id, entry.quantity);
      if (entry.card.cardType === 'Digi-Egg') {
        eggs.push(entry);
        eggsTotal += entry.quantity;
      } else {
        main.push(entry);
        mainTotal += entry.quantity;
      }
    }

    eggs.sort((a, b) => {
      const numDiff = (a.card.cardNumber ?? '').localeCompare(
        b.card.cardNumber ?? ''
      );
      if (numDiff !== 0) return numDiff;
      return compareVariantOrder(a, b);
    });
    main.sort(sortMainEntries);

    return {
      eggEntries: eggs,
      mainEntries: main,
      eggCount: eggsTotal,
      mainCount: mainTotal,
      copiesByCardNumber: copiesByNumber,
      quantitiesByCardId: byIdQty,
    };
  }, [activeDeck.entries, resolveCardFromEntryKey]);

  const isDeckValid = mainCount === MAX_MAIN_CARDS && eggCount <= MAX_EGG_CARDS;
  const isAlysionCodeValid = isValidAlysionDeckCode(activeDeck.alysionDeckCode);

  // Detecta cambios sin guardar comparando el borrador activo frente al mazo persistido
  const hasUnsavedChanges = useMemo(() => {
    const normalizedName = (activeDeck.name ?? '').trim();
    const normalizedCode = (activeDeck.alysionDeckCode ?? '').trim();

    if (activeDeck.id == null) {
      return (
        normalizedName.length > 0 ||
        normalizedCode.length > 0 ||
        quantitiesByCardId.size > 0
      );
    }

    const saved = savedDecks.find((deck) => deck.id === activeDeck.id);
    if (!saved) return false;

    if (normalizedName !== (saved.name ?? '').trim()) return true;
    if (normalizedCode !== (saved.alysionDeckCode ?? '').trim()) return true;

    const savedQtyById = new Map();
    for (const item of saved.cards ?? []) {
      if (item.cardId != null && item.quantity > 0) {
        savedQtyById.set(
          item.cardId,
          (savedQtyById.get(item.cardId) ?? 0) + item.quantity
        );
      }
    }

    if (savedQtyById.size !== quantitiesByCardId.size) return true;
    for (const [cardId, qty] of quantitiesByCardId.entries()) {
      if (savedQtyById.get(cardId) !== qty) return true;
    }

    return false;
  }, [activeDeck.id, activeDeck.name, activeDeck.alysionDeckCode, savedDecks, quantitiesByCardId]);

  const getCardQuantity = useCallback(
    (cardId) => quantitiesByCardId.get(cardId) ?? 0,
    [quantitiesByCardId]
  );

  const getCardNumberQuantity = useCallback(
    (cardNumber) => copiesByCardNumber.get(normalizeCardNumber(cardNumber)) ?? 0,
    [copiesByCardNumber]
  );

  const getAddRestriction = useCallback(
    (card) => {
      if (!card || card.id == null || !card.cardNumber) {
        return { key: 'deck.restrictions.invalidCard' };
      }

      const normNum = normalizeCardNumber(card.cardNumber);
      const totalForCardNumber = copiesByCardNumber.get(normNum) ?? 0;
      const ownQty = quantitiesByCardId.get(card.id) ?? 0;

      if (totalForCardNumber >= MAX_COPIES_PER_CARD) {
        return ownQty < totalForCardNumber
          ? {
              key: 'deck.restrictions.maxCopiesCombined',
              params: {
                max: MAX_COPIES_PER_CARD,
                name: card.name,
                cardNumber: card.cardNumber,
              },
            }
          : {
              key: 'deck.restrictions.maxCopies',
              params: {
                max: MAX_COPIES_PER_CARD,
                name: card.name,
                cardNumber: card.cardNumber,
              },
            };
      }

      if (card.cardType === 'Digi-Egg') {
        if (eggCount >= MAX_EGG_CARDS) {
          return {
            key: 'deck.restrictions.maxEggs',
            params: { max: MAX_EGG_CARDS },
          };
        }
      } else if (mainCount >= MAX_MAIN_CARDS) {
        return {
          key: 'deck.restrictions.maxMain',
          params: { max: MAX_MAIN_CARDS },
        };
      }

      return null;
    },
    [copiesByCardNumber, quantitiesByCardId, eggCount, mainCount]
  );

  const canAddCard = useCallback(
    (card) => getAddRestriction(card) === null,
    [getAddRestriction]
  );

  const addCard = useCallback(
    (card) => {
      const restriction = getAddRestriction(card);
      if (restriction) {
        showFeedback('warning', restriction);
        return false;
      }

      setActiveDeck((prev) => ({
        ...prev,
        entries: {
          ...prev.entries,
          [card.id]: (prev.entries[card.id] ?? 0) + 1,
        },
      }));
      return true;
    },
    [getAddRestriction, showFeedback]
  );

  const removeCard = useCallback(
    (cardId) => {
      setActiveDeck((prev) => {
        let targetKey = cardId;
        if (prev.entries[targetKey] == null) {
          // Respaldo seguro si quedase alguna entrada antigua indexada por cardNumber
          const resolvedCard = cardsById.get(cardId);
          if (resolvedCard && prev.entries[resolvedCard.cardNumber] != null) {
            targetKey = resolvedCard.cardNumber;
          }
        }

        const currentQty = prev.entries[targetKey] ?? 0;
        if (currentQty <= 0) return prev;

        const nextEntries = { ...prev.entries };
        if (currentQty === 1) {
          delete nextEntries[targetKey];
        } else {
          nextEntries[targetKey] = currentQty - 1;
        }

        return {
          ...prev,
          entries: nextEntries,
        };
      });
    },
    [cardsById]
  );

  const setDeckName = useCallback((name) => {
    setActiveDeck((prev) => ({
      ...prev,
      name,
    }));
  }, []);

  const setAlysionDeckCode = useCallback((rawCode) => {
    const sanitized = sanitizeAlysionDeckCodeInput(rawCode);
    setActiveDeck((prev) => ({
      ...prev,
      alysionDeckCode: sanitized,
    }));
  }, []);

  const clearDeck = useCallback(() => {
    setActiveDeck((prev) => ({
      ...prev,
      entries: {},
    }));
    showFeedback('info', { key: 'deck.feedback.cleared' });
  }, [showFeedback]);

  const saveDeck = useCallback(
    async ({ saveAsNew = false } = {}) => {
      if (!isAuthenticated) {
        onRequireAuth?.({ key: 'deck.requireAuthSave' });
        return false;
      }

      const normalizedCode = (activeDeck.alysionDeckCode ?? '').trim();
      if (normalizedCode && !ALYSION_DECK_CODE_REGEX.test(normalizedCode)) {
        setApiError({ key: 'deck.alysionCodeInvalid' });
        return false;
      }

      setIsSaving(true);
      setApiError(null);

      const payloadById = new Map();
      for (const [rawKey, quantity] of Object.entries(activeDeck.entries)) {
        if (quantity <= 0) continue;
        const card = resolveCardFromEntryKey(rawKey);
        if (card) {
          payloadById.set(card.id, (payloadById.get(card.id) ?? 0) + quantity);
        }
      }
      const payloadCards = [...payloadById.entries()].map(([cardId, quantity]) => ({
        cardId,
        quantity,
      }));

      const isUpdating = !saveAsNew && activeDeck.id != null;
      // Al actualizar (PUT) preservamos isPublic; al crear nuevo (POST / saveAsNew) siempre nace privado
      const payload = {
        name: activeDeck.name.trim(),
        isPublic: isUpdating ? Boolean(activeDeck.isPublic) : false,
        alysionDeckCode: normalizedCode || null,
        cards: payloadCards,
      };

      try {
        const savedDto = isUpdating
          ? await updateDeck(activeDeck.id, payload)
          : await createDeck(payload);

        setActiveDeck(deckDtoToActiveDeck(savedDto));
        setSavedDecks((prev) => [
          savedDto,
          ...prev.filter((deck) => deck.id !== savedDto.id),
        ]);
        showFeedback(
          'success',
          isUpdating
            ? { key: 'deck.feedback.updated', params: { name: savedDto.name } }
            : saveAsNew
              ? { key: 'deck.feedback.savedAsNew', params: { name: savedDto.name } }
              : { key: 'deck.feedback.saved', params: { name: savedDto.name } }
        );
        return true;
      } catch (err) {
        if (err.status === 401) {
          handleUnauthorized();
        } else {
          setApiError(err.message || { key: 'deck.errors.saveDeck' });
        }
        return false;
      } finally {
        setIsSaving(false);
      }
    },
    [
      isAuthenticated,
      onRequireAuth,
      activeDeck,
      resolveCardFromEntryKey,
      showFeedback,
      handleUnauthorized,
    ]
  );

  const saveDeckAsNew = useCallback(
    () => saveDeck({ saveAsNew: true }),
    [saveDeck]
  );

  const toggleDeckVisibility = useCallback(
    async (nextIsPublic) => {
      if (!isAuthenticated || activeDeck.id == null) return false;
      if (Boolean(activeDeck.isPublic) === Boolean(nextIsPublic)) return true;

      setIsUpdatingVisibility(true);
      setApiError(null);

      try {
        const updatedDto = await updateDeckVisibility(
          activeDeck.id,
          Boolean(nextIsPublic)
        );
        setActiveDeck((prev) => ({
          ...prev,
          isPublic: Boolean(updatedDto.isPublic),
          shareCode: updatedDto.shareCode ?? prev.shareCode,
          voteCount: updatedDto.voteCount ?? prev.voteCount,
          updatedAt: updatedDto.updatedAt ?? prev.updatedAt,
        }));
        setSavedDecks((prev) =>
          prev.map((deck) => (deck.id === updatedDto.id ? updatedDto : deck))
        );
        showFeedback(
          'success',
          updatedDto.isPublic
            ? { key: 'deck.feedback.published' }
            : { key: 'deck.feedback.madePrivate' }
        );
        return true;
      } catch (err) {
        if (err.status === 401) {
          handleUnauthorized();
        } else {
          setApiError(err.message || { key: 'deck.errors.updateVisibility' });
        }
        return false;
      } finally {
        setIsUpdatingVisibility(false);
      }
    },
    [isAuthenticated, activeDeck.id, activeDeck.isPublic, showFeedback, handleUnauthorized]
  );

  const applyClonedDeck = useCallback(
    (clonedDto) => {
      if (!clonedDto) return;
      setActiveDeck(deckDtoToActiveDeck(clonedDto));
      setSavedDecks((prev) => [
        clonedDto,
        ...prev.filter((deck) => deck.id !== clonedDto.id),
      ]);
      setApiError(null);
      showFeedback('success', {
        key: 'deck.feedback.cloned',
        params: { name: clonedDto.name },
      });
    },
    [showFeedback]
  );

  const createNewDeck = useCallback(() => {
    setActiveDeck(createEmptyDeck());
    setApiError(null);
    showFeedback('info', { key: 'deck.feedback.newDraft' });
  }, [showFeedback]);

  const importDeckEntries = useCallback(
    (entries, importedCount) => {
      if (!entries || typeof entries !== 'object') return;
      setApiError(null);
      setActiveDeck((prev) => ({
        ...prev,
        entries: { ...entries },
      }));
      showFeedback('success', {
        key: 'deck.feedback.imported',
        params: { count: importedCount },
      });
    },
    [showFeedback]
  );

  const loadDeck = useCallback(
    async (deckId) => {
      if (!isAuthenticated) return;

      setLoadingDeckId(deckId);
      setApiError(null);

      try {
        const deckDto = await fetchDeckById(deckId);
        setActiveDeck(deckDtoToActiveDeck(deckDto));
        setSavedDecks((prev) =>
          prev.map((deck) => (deck.id === deckDto.id ? deckDto : deck))
        );
        showFeedback('info', {
          key: 'deck.feedback.loaded',
          params: { name: deckDto.name },
        });
      } catch (err) {
        if (err.status === 401) {
          handleUnauthorized();
        } else {
          setApiError(err.message || { key: 'deck.errors.loadDeck' });
        }
      } finally {
        setLoadingDeckId(null);
      }
    },
    [isAuthenticated, showFeedback, handleUnauthorized]
  );

  const deleteSavedDeck = useCallback(
    async (deckId) => {
      if (!isAuthenticated) return;

      const target = savedDecks.find((deck) => deck.id === deckId);
      setDeletingDeckId(deckId);
      setApiError(null);

      try {
        await deleteDeck(deckId);
        setSavedDecks((prev) => prev.filter((deck) => deck.id !== deckId));
        if (activeDeck.id === deckId) {
          setActiveDeck(createEmptyDeck());
        }
        showFeedback(
          'info',
          target
            ? { key: 'deck.feedback.deletedNamed', params: { name: target.name } }
            : { key: 'deck.feedback.deleted' }
        );
      } catch (err) {
        if (err.status === 401) {
          handleUnauthorized();
        } else {
          setApiError(err.message || { key: 'deck.errors.deleteDeck' });
        }
      } finally {
        setDeletingDeckId(null);
      }
    },
    [isAuthenticated, activeDeck.id, savedDecks, showFeedback, handleUnauthorized]
  );

  const getDeckCounts = useCallback((deckDto) => {
    let eggs = 0;
    let main = 0;
    for (const item of deckDto?.cards ?? []) {
      const qty = item.quantity ?? 0;
      if (item.cardType === 'Digi-Egg') {
        eggs += qty;
      } else {
        main += qty;
      }
    }
    return { eggCount: eggs, mainCount: main };
  }, []);

  return {
    activeDeck,
    savedDecks,
    eggEntries,
    mainEntries,
    eggCount,
    mainCount,
    isDeckValid,
    isAlysionCodeValid,
    hasUnsavedChanges,
    isLoadingDecks,
    loadingDeckId,
    isSaving,
    isUpdatingVisibility,
    deletingDeckId,
    apiError,
    feedback,
    dismissError,
    dismissFeedback,
    reloadDecks,
    resetForLogout,
    getCardQuantity,
    getCardNumberQuantity,
    getAddRestriction,
    canAddCard,
    getDeckCounts,
    addCard,
    removeCard,
    setDeckName,
    setAlysionDeckCode,
    clearDeck,
    saveDeck,
    saveDeckAsNew,
    toggleDeckVisibility,
    applyClonedDeck,
    importDeckEntries,
    createNewDeck,
    loadDeck,
    deleteSavedDeck,
  };
}
