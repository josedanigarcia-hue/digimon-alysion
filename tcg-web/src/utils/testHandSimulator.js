export const OPENING_HAND_SIZE = 5;
export const SECURITY_STACK_SIZE = 5;
export const FULL_MAIN_DECK_SIZE = 50;

// Algoritmo Fisher-Yates sin mutar el array original (permutaciones equiprobables en O(n))
export function shuffleArray(items) {
  const copy = Array.isArray(items) ? [...items] : [];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// Expande { card, quantity }[] en copias físicas individuales con instanceKey único para React
export function expandDeckEntries(entries) {
  const safeEntries = Array.isArray(entries) ? entries : [];
  const expanded = [];

  for (const entry of safeEntries) {
    if (!entry || !entry.card) continue;
    const quantity = Math.max(0, Math.trunc(Number(entry.quantity) || 0));
    const baseKey = entry.card.id ?? entry.card.cardNumber ?? 'card';

    for (let copyIndex = 0; copyIndex < quantity; copyIndex += 1) {
      expanded.push({
        instanceKey: `${baseKey}-${copyIndex}`,
        card: entry.card,
      });
    }
  }

  return expanded;
}

export function createSimulation(mainEntries, eggEntries = []) {
  const expandedMain = expandDeckEntries(mainEntries);
  const expandedEggs = expandDeckEntries(eggEntries);

  const shuffledMain = shuffleArray(expandedMain);
  const shuffledEggs = shuffleArray(expandedEggs);

  const hand = shuffledMain.slice(0, OPENING_HAND_SIZE);
  const security = shuffledMain
    .slice(OPENING_HAND_SIZE, OPENING_HAND_SIZE + SECURITY_STACK_SIZE)
    .map((item) => ({
      instanceKey: item.instanceKey,
      card: item.card,
      revealed: false,
    }));
  const remainingDeck = shuffledMain.slice(
    OPENING_HAND_SIZE + SECURITY_STACK_SIZE
  );

  return {
    hand,
    security,
    remainingDeck,
    remainingEggs: shuffledEggs,
    hatchedEgg: null,
    mulliganUsed: false,
    turnDraws: 0,
    initialMainCount: expandedMain.length,
    initialEggCount: expandedEggs.length,
  };
}

export function canUseMulligan(state) {
  if (!state) return false;
  return (
    !state.mulliganUsed &&
    state.turnDraws === 0 &&
    state.hatchedEgg === null &&
    state.hand.length > 0
  );
}

// Mulligan fiel a Digimon TCG: devuelve mano + Security al mazo, baraja todo y reparte 5 + 5 boca abajo
export function applyMulligan(state) {
  if (!canUseMulligan(state)) {
    return state;
  }

  const securityBackToDeck = state.security.map(({ instanceKey, card }) => ({
    instanceKey,
    card,
  }));

  const fullMainPool = shuffleArray([
    ...state.hand,
    ...securityBackToDeck,
    ...state.remainingDeck,
  ]);

  const hand = fullMainPool.slice(0, OPENING_HAND_SIZE);
  const security = fullMainPool
    .slice(OPENING_HAND_SIZE, OPENING_HAND_SIZE + SECURITY_STACK_SIZE)
    .map((item) => ({
      instanceKey: item.instanceKey,
      card: item.card,
      revealed: false,
    }));
  const remainingDeck = fullMainPool.slice(
    OPENING_HAND_SIZE + SECURITY_STACK_SIZE
  );

  return {
    ...state,
    hand,
    security,
    remainingDeck,
    mulliganUsed: true,
  };
}

export function drawNextCard(state) {
  if (!state || state.remainingDeck.length === 0) {
    return state;
  }

  const [nextCard, ...restDeck] = state.remainingDeck;
  return {
    ...state,
    hand: [...state.hand, nextCard],
    remainingDeck: restDeck,
    turnDraws: state.turnDraws + 1,
  };
}

export function hatchNextEgg(state) {
  if (!state || state.remainingEggs.length === 0) {
    return state;
  }

  const [nextEgg, ...restEggs] = state.remainingEggs;
  return {
    ...state,
    hatchedEgg: nextEgg,
    remainingEggs: restEggs,
  };
}

export function toggleSecurityCard(state, instanceKey) {
  if (!state) return state;
  return {
    ...state,
    security: state.security.map((item) =>
      item.instanceKey === instanceKey
        ? { ...item, revealed: !item.revealed }
        : item
    ),
  };
}

export function setAllSecurityRevealed(state, revealed) {
  if (!state) return state;
  return {
    ...state,
    security: state.security.map((item) => ({
      ...item,
      revealed: Boolean(revealed),
    })),
  };
}

export function analyzeOpeningHand(hand) {
  const safeHand = Array.isArray(hand) ? hand : [];
  let lv3Count = 0;
  let digimonCount = 0;
  let tamerCount = 0;
  let optionCount = 0;

  for (const item of safeHand) {
    const card = item?.card ?? item;
    if (!card) continue;

    if (card.cardType === 'Digimon') {
      digimonCount += 1;
      if (Number(card.level) === 3) {
        lv3Count += 1;
      }
    } else if (card.cardType === 'Tamer') {
      tamerCount += 1;
    } else if (card.cardType === 'Option') {
      optionCount += 1;
    }
  }

  return {
    hasLv3: lv3Count > 0,
    lv3Count,
    digimonCount,
    tamerCount,
    optionCount,
  };
}
