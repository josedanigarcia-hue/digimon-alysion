import { useState, useEffect, useMemo, useCallback } from 'react';
import {
  fetchDecks,
  fetchDeckById,
  createDeck,
  updateDeck,
  deleteDeck,
} from '../services/deckApi';

export const MAX_EGG_CARDS = 5;
export const MAX_MAIN_CARDS = 50;
export const MAX_COPIES_PER_CARD = 4;

const MAIN_TYPE_ORDER = ['Digimon', 'Tamer', 'Option'];

function createEmptyDeck(name = 'Nuevo Mazo') {
  return {
    id: null,
    name,
    entries: {},
    updatedAt: null,
  };
}

function deckDtoToActiveDeck(deckDto) {
  const entries = {};
  for (const item of deckDto.cards ?? []) {
    if (item.cardNumber && item.quantity > 0) {
      entries[item.cardNumber] = item.quantity;
    }
  }

  return {
    id: deckDto.id,
    name: deckDto.name ?? 'Mazo sin nombre',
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

  return (a.card.cardNumber ?? '').localeCompare(b.card.cardNumber ?? '');
}

export function useDeckBuilder(cards) {
  const [savedDecks, setSavedDecks] = useState([]);
  const [activeDeck, setActiveDeck] = useState(() => createEmptyDeck());
  const [isLoadingDecks, setIsLoadingDecks] = useState(true);
  const [loadingDeckId, setLoadingDeckId] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const [deletingDeckId, setDeletingDeckId] = useState(null);
  const [apiError, setApiError] = useState(null);
  const [feedback, setFeedback] = useState(null);

  const reloadDecks = useCallback(async () => {
    setIsLoadingDecks(true);
    setApiError(null);
    try {
      const decks = await fetchDecks();
      setSavedDecks(Array.isArray(decks) ? decks : []);
    } catch (err) {
      setApiError(err.message || 'No se pudieron cargar los mazos guardados.');
    } finally {
      setIsLoadingDecks(false);
    }
  }, []);

  // Carga inicial de mazos persistidos en MySQL
  useEffect(() => {
    let cancelled = false;

    async function loadInitialDecks() {
      setIsLoadingDecks(true);
      try {
        const decks = await fetchDecks();
        if (!cancelled) {
          setSavedDecks(Array.isArray(decks) ? decks : []);
          setApiError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setApiError(err.message || 'No se pudieron cargar los mazos guardados.');
        }
      } finally {
        if (!cancelled) {
          setIsLoadingDecks(false);
        }
      }
    }

    loadInitialDecks();

    return () => {
      cancelled = true;
    };
  }, []);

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

  const showFeedback = useCallback((type, message) => {
    setFeedback({ type, message });
  }, []);

  const dismissFeedback = useCallback(() => {
    setFeedback(null);
  }, []);

  const dismissError = useCallback(() => {
    setApiError(null);
  }, []);

  // Índice O(1) por cardNumber para hidratar { card, quantity } y traducir a cardId al guardar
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
    }));
    showFeedback('info', 'Se han quitado todas las cartas del mazo actual.');
  }, [showFeedback]);

  const saveDeck = useCallback(async () => {
    setIsSaving(true);
    setApiError(null);

    const payloadCards = [];
    for (const [cardNumber, quantity] of Object.entries(activeDeck.entries)) {
      if (quantity <= 0) continue;
      const card = cardsByNumber.get(cardNumber);
      if (card) {
        payloadCards.push({ cardId: card.id, quantity });
      }
    }

    const payload = {
      name: activeDeck.name.trim(),
      isPublic: false,
      cards: payloadCards,
    };

    try {
      const isUpdating = activeDeck.id != null;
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
          ? `Mazo "${savedDto.name}" actualizado en MySQL.`
          : `Mazo "${savedDto.name}" guardado en MySQL.`
      );
    } catch (err) {
      setApiError(err.message || 'No se pudo guardar el mazo.');
    } finally {
      setIsSaving(false);
    }
  }, [activeDeck, cardsByNumber, showFeedback]);

  const createNewDeck = useCallback(() => {
    setActiveDeck(createEmptyDeck());
    setApiError(null);
    showFeedback('info', 'Nuevo borrador listo para editar.');
  }, [showFeedback]);

  const loadDeck = useCallback(
    async (deckId) => {
      setLoadingDeckId(deckId);
      setApiError(null);

      try {
        const deckDto = await fetchDeckById(deckId);
        setActiveDeck(deckDtoToActiveDeck(deckDto));
        setSavedDecks((prev) =>
          prev.map((deck) => (deck.id === deckDto.id ? deckDto : deck))
        );
        showFeedback('info', `Mazo "${deckDto.name}" cargado desde MySQL.`);
      } catch (err) {
        setApiError(err.message || 'No se pudo cargar el mazo seleccionado.');
      } finally {
        setLoadingDeckId(null);
      }
    },
    [showFeedback]
  );

  const deleteSavedDeck = useCallback(
    async (deckId) => {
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
            ? `Mazo "${target.name}" eliminado de MySQL.`
            : 'Mazo eliminado de MySQL.'
        );
      } catch (err) {
        setApiError(err.message || 'No se pudo eliminar el mazo.');
      } finally {
        setDeletingDeckId(null);
      }
    },
    [activeDeck.id, savedDecks, showFeedback]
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
    isLoadingDecks,
    loadingDeckId,
    isSaving,
    deletingDeckId,
    apiError,
    feedback,
    dismissError,
    dismissFeedback,
    reloadDecks,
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
