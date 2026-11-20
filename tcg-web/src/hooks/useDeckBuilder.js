import { useState, useEffect, useMemo, useCallback } from 'react';

export const MAX_EGG_CARDS = 5;
export const MAX_MAIN_CARDS = 50;
export const MAX_COPIES_PER_CARD = 4;

const SAVED_DECKS_STORAGE_KEY = 'alysion_tcg_saved_decks_v1';
const ACTIVE_DECK_STORAGE_KEY = 'alysion_tcg_active_deck_v1';
const MAIN_TYPE_ORDER = ['Digimon', 'Tamer', 'Option'];

function createEmptyDeck(name = 'Nuevo Mazo') {
  return {
    id: `deck-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name,
    entries: {},
    updatedAt: new Date().toISOString(),
  };
}

function sanitizeEntries(rawEntries) {
  if (!rawEntries || typeof rawEntries !== 'object' || Array.isArray(rawEntries)) {
    return {};
  }

  const clean = {};
  for (const [cardNumber, qty] of Object.entries(rawEntries)) {
    const parsedQty = Number(qty);
    if (cardNumber && Number.isInteger(parsedQty) && parsedQty > 0) {
      clean[cardNumber] = Math.min(parsedQty, MAX_COPIES_PER_CARD);
    }
  }
  return clean;
}

function loadSavedDecksFromStorage() {
  try {
    const raw = window.localStorage.getItem(SAVED_DECKS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    return parsed
      .filter((deck) => deck && typeof deck === 'object' && typeof deck.id === 'string')
      .map((deck) => ({
        id: deck.id,
        name: typeof deck.name === 'string' && deck.name.trim() ? deck.name : 'Mazo sin nombre',
        entries: sanitizeEntries(deck.entries),
        updatedAt: typeof deck.updatedAt === 'string' ? deck.updatedAt : new Date().toISOString(),
      }));
  } catch {
    return [];
  }
}

function loadActiveDeckFromStorage() {
  try {
    const raw = window.localStorage.getItem(ACTIVE_DECK_STORAGE_KEY);
    if (!raw) return createEmptyDeck();
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || typeof parsed.id !== 'string') {
      return createEmptyDeck();
    }

    return {
      id: parsed.id,
      name: typeof parsed.name === 'string' ? parsed.name : 'Nuevo Mazo',
      entries: sanitizeEntries(parsed.entries),
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
    };
  } catch {
    return createEmptyDeck();
  }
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

  return (a.card.cardNumber ?? '').localeCompare(b.card.cardNumber ?? '');
}

export function useDeckBuilder(cards) {
  const [savedDecks, setSavedDecks] = useState(loadSavedDecksFromStorage);
  const [activeDeck, setActiveDeck] = useState(loadActiveDeckFromStorage);
  const [feedback, setFeedback] = useState(null);

  // Sincroniza los mazos guardados en localStorage
  useEffect(() => {
    try {
      window.localStorage.setItem(SAVED_DECKS_STORAGE_KEY, JSON.stringify(savedDecks));
    } catch (err) {
      console.error('No se pudieron guardar los mazos en localStorage:', err);
    }
  }, [savedDecks]);

  // Mantiene el borrador del mazo activo entre recargas
  useEffect(() => {
    try {
      window.localStorage.setItem(ACTIVE_DECK_STORAGE_KEY, JSON.stringify(activeDeck));
    } catch (err) {
      console.error('No se pudo persistir el mazo activo en localStorage:', err);
    }
  }, [activeDeck]);

  // Limpieza automática del aviso discreto
  useEffect(() => {
    if (!feedback) return undefined;
    const timerId = window.setTimeout(() => {
      setFeedback(null);
    }, 3200);

    return () => {
      window.clearTimeout(timerId);
    };
  }, [feedback]);

  const showFeedback = useCallback((type, message) => {
    setFeedback({ type, message });
  }, []);

  const dismissFeedback = useCallback(() => {
    setFeedback(null);
  }, []);

  // Índice O(1) por cardNumber para hidratar { card, quantity } sin recorrer el catálogo
  const cardsByNumber = useMemo(() => {
    const map = new Map();
    for (const card of cards) {
      if (card.cardNumber && !map.has(card.cardNumber)) {
        map.set(card.cardNumber, card);
      }
    }
    return map;
  }, [cards]);

  // Hidrata y separa Digi-Eggs y Main Deck ordenados para la UI
  const { eggEntries, mainEntries, eggCount, mainCount } = useMemo(() => {
    const eggs = [];
    const main = [];
    let eggsTotal = 0;
    let mainTotal = 0;

    for (const [cardNumber, quantity] of Object.entries(activeDeck.entries)) {
      if (quantity <= 0) continue;
      const card = cardsByNumber.get(cardNumber);
      if (!card) continue;

      if (card.cardType === 'Digi-Egg') {
        eggs.push({ card, quantity });
        eggsTotal += quantity;
      } else {
        main.push({ card, quantity });
        mainTotal += quantity;
      }
    }

    eggs.sort((a, b) =>
      (a.card.cardNumber ?? '').localeCompare(b.card.cardNumber ?? '')
    );
    main.sort(sortMainEntries);

    return {
      eggEntries: eggs,
      mainEntries: main,
      eggCount: eggsTotal,
      mainCount: mainTotal,
    };
  }, [activeDeck.entries, cardsByNumber]);

  const isDeckValid = mainCount === MAX_MAIN_CARDS && eggCount <= MAX_EGG_CARDS;

  const getCardQuantity = useCallback(
    (cardNumber) => activeDeck.entries[cardNumber] ?? 0,
    [activeDeck.entries]
  );

  const getAddRestriction = useCallback(
    (card) => {
      if (!card?.cardNumber) return 'Carta inválida.';

      const currentQty = activeDeck.entries[card.cardNumber] ?? 0;
      if (currentQty >= MAX_COPIES_PER_CARD) {
        return `Máximo ${MAX_COPIES_PER_CARD} copias de ${card.name} (${card.cardNumber}).`;
      }

      if (card.cardType === 'Digi-Egg') {
        if (eggCount >= MAX_EGG_CARDS) {
          return `El mazo de Digi-Eggs ya tiene el máximo de ${MAX_EGG_CARDS} cartas.`;
        }
      } else if (mainCount >= MAX_MAIN_CARDS) {
        return `El Main Deck ya alcanzó el máximo de ${MAX_MAIN_CARDS} cartas.`;
      }

      return null;
    },
    [activeDeck.entries, eggCount, mainCount]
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
          [card.cardNumber]: (prev.entries[card.cardNumber] ?? 0) + 1,
        },
        updatedAt: new Date().toISOString(),
      }));
      return true;
    },
    [getAddRestriction, showFeedback]
  );

  const removeCard = useCallback((cardNumber) => {
    setActiveDeck((prev) => {
      const currentQty = prev.entries[cardNumber] ?? 0;
      if (currentQty <= 0) return prev;

      const nextEntries = { ...prev.entries };
      if (currentQty === 1) {
        delete nextEntries[cardNumber];
      } else {
        nextEntries[cardNumber] = currentQty - 1;
      }

      return {
        ...prev,
        entries: nextEntries,
        updatedAt: new Date().toISOString(),
      };
    });
  }, []);

  const setDeckName = useCallback((name) => {
    setActiveDeck((prev) => ({
      ...prev,
      name,
    }));
  }, []);

  const clearDeck = useCallback(() => {
    setActiveDeck((prev) => ({
      ...prev,
      entries: {},
      updatedAt: new Date().toISOString(),
    }));
    showFeedback('info', 'Se han quitado todas las cartas del mazo actual.');
  }, [showFeedback]);

  const saveDeck = useCallback(() => {
    const trimmedName = activeDeck.name.trim() || 'Mazo sin nombre';
    const deckSnapshot = {
      id: activeDeck.id,
      name: trimmedName,
      entries: { ...activeDeck.entries },
      updatedAt: new Date().toISOString(),
    };

    setActiveDeck(deckSnapshot);
    setSavedDecks((prev) => [
      deckSnapshot,
      ...prev.filter((deck) => deck.id !== deckSnapshot.id),
    ]);
    showFeedback('success', `Mazo "${trimmedName}" guardado en localStorage.`);
  }, [activeDeck, showFeedback]);

  const createNewDeck = useCallback(() => {
    setActiveDeck(createEmptyDeck());
    showFeedback('info', 'Nuevo mazo listo para editar.');
  }, [showFeedback]);

  const loadDeck = useCallback(
    (deckId) => {
      const target = savedDecks.find((deck) => deck.id === deckId);
      if (!target) return;

      setActiveDeck({
        ...target,
        entries: { ...target.entries },
      });
      showFeedback('info', `Mazo "${target.name}" cargado.`);
    },
    [savedDecks, showFeedback]
  );

  const deleteSavedDeck = useCallback(
    (deckId) => {
      const target = savedDecks.find((deck) => deck.id === deckId);
      setSavedDecks((prev) => prev.filter((deck) => deck.id !== deckId));
      if (target) {
        showFeedback('info', `Mazo "${target.name}" eliminado.`);
      }
    },
    [savedDecks, showFeedback]
  );

  const getDeckCounts = useCallback(
    (entries) => {
      let eggs = 0;
      let main = 0;
      for (const [cardNumber, qty] of Object.entries(entries ?? {})) {
        const card = cardsByNumber.get(cardNumber);
        if (!card) {
          main += qty;
        } else if (card.cardType === 'Digi-Egg') {
          eggs += qty;
        } else {
          main += qty;
        }
      }
      return { eggCount: eggs, mainCount: main };
    },
    [cardsByNumber]
  );

  return {
    activeDeck,
    savedDecks,
    eggEntries,
    mainEntries,
    eggCount,
    mainCount,
    isDeckValid,
    feedback,
    dismissFeedback,
    getCardQuantity,
    canAddCard,
    getDeckCounts,
    addCard,
    removeCard,
    setDeckName,
    clearDeck,
    saveDeck,
    createNewDeck,
    loadDeck,
    deleteSavedDeck,
  };
}
