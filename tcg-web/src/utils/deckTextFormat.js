const MAX_COPIES_PER_CARD = 4;
const MAX_EGG_CARDS = 5;
const MAX_MAIN_CARDS = 50;
const MAIN_TYPE_ORDER = ['Digimon', 'Tamer', 'Option'];

// Captura códigos de carta habituales en Digimon TCG y Alysion:
// BT1-010, BT01-010, ST1-03, EX1-001, RB1-001, BD-01-010, SD-01-001, P-001, etc.
const CARD_CODE_REGEX =
  /\b([A-Z]{1,4}(?:-\d{1,2})?-\d{2,4}|[A-Z]{1,4}\d{1,2}-\d{2,4}|P-\d{1,4})\b/i;

const SECTION_HEADER_REGEX =
  /^(?:digi-?eggs?|egg\s*deck|main\s*deck|digimon|tamers?|options?|side\s*deck)\s*:?$/i;

function normalizeCode(raw) {
  return typeof raw === 'string' ? raw.trim().toUpperCase() : '';
}

/**
 * Forma compacta auxiliar para tolerar variaciones comunes entre simuladores:
 * BT01-010 -> BT1-010, ST01-03 -> ST1-03, BD-01-010 -> BD1-010.
 */
function compactCodeKey(raw) {
  const normalized = normalizeCode(raw);
  if (!normalized) return '';
  return normalized
    .replace(/^([A-Z]+)-0*(\d+)-/, '$1$2-')
    .replace(/^([A-Z]+)0+(\d+)-/, '$1$2-');
}

function compareVariantOrder(a, b) {
  const altDiff = (a.card.isAltArt ? 1 : 0) - (b.card.isAltArt ? 1 : 0);
  if (altDiff !== 0) return altDiff;
  return (a.card.variantCode ?? 'NORMAL').localeCompare(
    b.card.variantCode ?? 'NORMAL'
  );
}

function sortEggEntries(entries) {
  return [...entries].sort((a, b) => {
    const numDiff = (a.card.cardNumber ?? '').localeCompare(
      b.card.cardNumber ?? '',
      undefined,
      { numeric: true, sensitivity: 'base' }
    );
    if (numDiff !== 0) return numDiff;
    return compareVariantOrder(a, b);
  });
}

function sortMainEntries(entries) {
  return [...entries].sort((a, b) => {
    const typeA = MAIN_TYPE_ORDER.indexOf(a.card.cardType);
    const typeB = MAIN_TYPE_ORDER.indexOf(b.card.cardType);
    const orderA = typeA === -1 ? MAIN_TYPE_ORDER.length : typeA;
    const orderB = typeB === -1 ? MAIN_TYPE_ORDER.length : typeB;
    if (orderA !== orderB) return orderA - orderB;

    const levelA = a.card.level ?? 99;
    const levelB = b.card.level ?? 99;
    if (levelA !== levelB) return levelA - levelB;

    const numDiff = (a.card.cardNumber ?? '').localeCompare(
      b.card.cardNumber ?? '',
      undefined,
      { numeric: true, sensitivity: 'base' }
    );
    if (numDiff !== 0) return numDiff;
    return compareVariantOrder(a, b);
  });
}

/**
 * Consolida copias de distintas variantes (Normal + Alt Art) del mismo cardNumber
 * para generar una lista de texto o JSON limpia y compatible con simuladores.
 */
function consolidateByCardNumber(entries) {
  const map = new Map();
  for (const entry of entries) {
    if (!entry?.card || !entry.quantity || entry.quantity <= 0) continue;
    const code = normalizeCode(entry.card.cardNumber);
    if (!code) continue;
    const existing = map.get(code);
    if (existing) {
      existing.quantity += entry.quantity;
    } else {
      map.set(code, {
        card: entry.card,
        cardNumber: code,
        quantity: entry.quantity,
      });
    }
  }
  return [...map.values()];
}

/**
 * Exporta un mazo a texto estándar agrupado en // Digi-Eggs y // Main Deck.
 * Ejemplo de línea: "4 Agumon BT1-010"
 */
export function formatDeckAsText({
  eggEntries = [],
  mainEntries = [],
  includeFooter = true,
} = {}) {
  const sortedEggs = consolidateByCardNumber(sortEggEntries(eggEntries));
  const sortedMain = consolidateByCardNumber(sortMainEntries(mainEntries));
  const sections = [];

  if (sortedEggs.length > 0) {
    const lines = sortedEggs.map(
      (item) => `${item.quantity} ${item.card.name} ${item.cardNumber}`
    );
    sections.push(['// Digi-Eggs', ...lines].join('\n'));
  }

  if (sortedMain.length > 0) {
    const lines = sortedMain.map(
      (item) => `${item.quantity} ${item.card.name} ${item.cardNumber}`
    );
    sections.push(['// Main Deck', ...lines].join('\n'));
  }

  if (sections.length === 0) {
    return '';
  }

  if (includeFooter) {
    sections.push('// Built on https://alysiondb.com');
  }

  return sections.join('\n\n');
}

/**
 * Exporta un mazo al array JSON estándar de simuladores (DCGO / TTS):
 * ["Exported from alysiondb.com","BT1-001","BT1-001",...]
 */
export function formatDeckAsSimJson({
  eggEntries = [],
  mainEntries = [],
} = {}) {
  const sortedEggs = consolidateByCardNumber(sortEggEntries(eggEntries));
  const sortedMain = consolidateByCardNumber(sortMainEntries(mainEntries));
  const result = ['Exported from alysiondb.com'];

  for (const item of [...sortedEggs, ...sortedMain]) {
    for (let i = 0; i < item.quantity; i += 1) {
      result.push(item.cardNumber);
    }
  }

  return JSON.stringify(result);
}

function buildCatalogLookup(catalogCards) {
  const byId = new Map();
  const byCardNumber = new Map();
  const byCompactCode = new Map();

  for (const card of Array.isArray(catalogCards) ? catalogCards : []) {
    if (!card) continue;

    if (card.id != null) {
      byId.set(String(card.id), card);
    }

    const code = normalizeCode(card.cardNumber);
    if (!code) continue;

    // Prioriza siempre la carta base (!isAltArt) sobre Alternate Arts con el mismo código
    const existing = byCardNumber.get(code);
    if (!existing || (existing.isAltArt && !card.isAltArt)) {
      byCardNumber.set(code, card);
    }

    const compact = compactCodeKey(code);
    if (compact) {
      const existingCompact = byCompactCode.get(compact);
      if (!existingCompact || (existingCompact.isAltArt && !card.isAltArt)) {
        byCompactCode.set(compact, card);
      }
    }
  }

  return { byId, byCardNumber, byCompactCode };
}

function resolveCardFromLookup(rawCode, lookup) {
  const normalized = normalizeCode(rawCode);
  if (!normalized) return null;

  if (lookup.byCardNumber.has(normalized)) {
    return lookup.byCardNumber.get(normalized);
  }

  // Coincidencia exacta por ID numérico si se pasó (ej. "#42" o "42")
  const idCandidate = normalized.startsWith('#')
    ? normalized.slice(1)
    : normalized;
  if (/^\d+$/.test(idCandidate) && lookup.byId.has(idCandidate)) {
    return lookup.byId.get(idCandidate);
  }

  const compact = compactCodeKey(normalized);
  if (compact && lookup.byCompactCode.has(compact)) {
    return lookup.byCompactCode.get(compact);
  }

  return null;
}

function isExportBannerString(value) {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  return (
    /^exported\s+from\b/i.test(trimmed) ||
    /^built\s+on\b/i.test(trimmed) ||
    /^https?:\/\//i.test(trimmed)
  );
}

function extractRequestsFromJson(parsedJson) {
  const requests = [];

  if (!Array.isArray(parsedJson)) {
    return null;
  }

  for (let i = 0; i < parsedJson.length; i += 1) {
    const item = parsedJson[i];
    if (typeof item === 'string') {
      const trimmed = item.trim();
      if (!trimmed) continue;
      if (i === 0 && isExportBannerString(trimmed)) continue;
      if (isExportBannerString(trimmed)) continue;

      // Tolera también entradas tipo "4 BT1-010" dentro de un array JSON
      const parsedLine = parseSingleTextLine(trimmed);
      if (parsedLine) {
        requests.push(parsedLine);
      } else {
        requests.push({ rawCode: trimmed, quantity: 1 });
      }
    } else if (item && typeof item === 'object') {
      const rawCode =
        item.cardNumber ?? item.code ?? (item.cardId != null ? `#${item.cardId}` : null);
      const qty = Number.parseInt(item.quantity ?? item.count ?? 1, 10);
      if (rawCode && Number.isFinite(qty) && qty > 0) {
        requests.push({ rawCode: String(rawCode).trim(), quantity: qty });
      }
    }
  }

  return requests;
}

function parseSingleTextLine(rawLine) {
  // Elimina comentarios inline (// ...)
  const withoutComment = rawLine.replace(/\/\/.*$/, '').trim();
  if (!withoutComment) return null;
  if (withoutComment.startsWith('#') && !/^#\d+\b/.test(withoutComment)) {
    return null;
  }
  if (withoutComment.startsWith('--')) return null;
  if (SECTION_HEADER_REGEX.test(withoutComment)) return null;
  if (isExportBannerString(withoutComment)) return null;

  // Caso 1: cantidad al inicio -> "4 Agumon BT1-010", "4x BT1-010", "x4 BT1-010"
  const leadingQtyMatch = withoutComment.match(
    /^(?:x\s*(\d+)|(\d+)\s*x?)\s+(.+)$/i
  );
  if (leadingQtyMatch) {
    const quantity = Number.parseInt(
      leadingQtyMatch[1] ?? leadingQtyMatch[2],
      10
    );
    const rest = leadingQtyMatch[3].trim();
    const codeMatch = rest.match(CARD_CODE_REGEX);
    if (codeMatch) {
      return { rawCode: codeMatch[1].toUpperCase(), quantity };
    }
    // Si es un solo token sin espacios (ej. código personalizado o "#12")
    const tokens = rest.split(/\s+/);
    const candidate = tokens[tokens.length - 1].replace(/^[([{"']+|[)\]}"',;]+$/g, '');
    if (candidate) {
      return { rawCode: candidate.toUpperCase(), quantity };
    }
  }

  // Caso 2: cantidad al final -> "BT1-010 x4", "BT1-010 4", "Agumon (BT1-010) x4"
  const trailingQtyMatch = withoutComment.match(
    /^(.+?)\s+(?:x\s*(\d+)|(\d+)\s*x?)$/i
  );
  if (trailingQtyMatch) {
    const body = trailingQtyMatch[1].trim();
    const quantity = Number.parseInt(
      trailingQtyMatch[2] ?? trailingQtyMatch[3],
      10
    );
    const codeMatch = body.match(CARD_CODE_REGEX);
    if (codeMatch) {
      return { rawCode: codeMatch[1].toUpperCase(), quantity };
    }
    const tokens = body.split(/\s+/);
    const candidate = tokens[tokens.length - 1].replace(/^[([{"']+|[)\]}"',;]+$/g, '');
    if (candidate) {
      return { rawCode: candidate.toUpperCase(), quantity };
    }
  }

  // Caso 3: solo código sin cantidad explícita -> "BT1-010"
  const bareCodeMatch = withoutComment.match(CARD_CODE_REGEX);
  if (bareCodeMatch) {
    return { rawCode: bareCodeMatch[1].toUpperCase(), quantity: 1 };
  }

  // Caso 4: línea de un solo token potencialmente inválido/desconocido (ej. "FAKE-999")
  if (/^[A-Za-z0-9#_-]{2,24}$/.test(withoutComment)) {
    return { rawCode: withoutComment.toUpperCase(), quantity: 1 };
  }

  return null;
}

/**
 * Parsea texto libre o JSON de simuladores, resuelve cartas contra el catálogo
 * y aplica las reglas del Deck Builder (máx. 4 copias, 5 Digi-Eggs, 50 Main Deck).
 * Nunca lanza excepciones ante entrada inválida.
 */
export function parseDeckImport(rawInput, catalogCards = []) {
  const emptyResult = {
    entries: {},
    eggEntries: [],
    mainEntries: [],
    eggCount: 0,
    mainCount: 0,
    importedCount: 0,
    unknownCodes: [],
    warnings: [],
    detectedFormat: 'empty',
  };

  if (typeof rawInput !== 'string' || !rawInput.trim()) {
    return emptyResult;
  }

  const trimmed = rawInput.trim();
  const lookup = buildCatalogLookup(catalogCards);
  const warnings = [];
  let detectedFormat = 'text';
  let requests = [];

  if (trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      const jsonRequests = extractRequestsFromJson(parsed);
      if (jsonRequests !== null) {
        detectedFormat = 'json';
        requests = jsonRequests;
      }
    } catch {
      warnings.push({ key: 'deckImport.warnings.invalidJsonFallback' });
    }
  }

  if (detectedFormat !== 'json') {
    const lines = trimmed.split(/\r?\n/);
    for (const line of lines) {
      const parsedLine = parseSingleTextLine(line);
      if (parsedLine) {
        requests.push(parsedLine);
      }
    }
  }

  const entries = {};
  const copiesByCardNumber = new Map();
  const resolvedCardsById = new Map();
  const unknownSet = new Set();
  const cappedCardNumbers = new Set();

  let eggCount = 0;
  let mainCount = 0;
  let cappedEggs = false;
  let cappedMain = false;

  for (const req of requests) {
    const requestedQty = Number.parseInt(req.quantity, 10);
    if (!Number.isFinite(requestedQty) || requestedQty <= 0) continue;

    const card = resolveCardFromLookup(req.rawCode, lookup);
    if (!card) {
      unknownSet.add(normalizeCode(req.rawCode) || String(req.rawCode));
      continue;
    }

    const cardNumber = normalizeCode(card.cardNumber) || String(card.id);
    const isEgg = card.cardType === 'Digi-Egg';

    const currentForNumber = copiesByCardNumber.get(cardNumber) ?? 0;
    const remainingForNumber = Math.max(0, MAX_COPIES_PER_CARD - currentForNumber);
    let allowedToAdd = Math.min(requestedQty, remainingForNumber);

    if (requestedQty > remainingForNumber && !cappedCardNumbers.has(cardNumber)) {
      cappedCardNumbers.add(cardNumber);
      warnings.push({
        key: 'deckImport.warnings.cappedCopies',
        params: {
          cardNumber,
          name: card.name,
          max: MAX_COPIES_PER_CARD,
        },
      });
    }

    if (allowedToAdd <= 0) continue;

    if (isEgg) {
      const remainingEggs = Math.max(0, MAX_EGG_CARDS - eggCount);
      if (allowedToAdd > remainingEggs) {
        allowedToAdd = remainingEggs;
        cappedEggs = true;
      }
      eggCount += allowedToAdd;
    } else {
      const remainingMain = Math.max(0, MAX_MAIN_CARDS - mainCount);
      if (allowedToAdd > remainingMain) {
        allowedToAdd = remainingMain;
        cappedMain = true;
      }
      mainCount += allowedToAdd;
    }

    if (allowedToAdd <= 0) continue;

    copiesByCardNumber.set(cardNumber, currentForNumber + allowedToAdd);
    entries[card.id] = (entries[card.id] ?? 0) + allowedToAdd;
    resolvedCardsById.set(card.id, card);
  }

  if (cappedEggs) {
    warnings.push({
      key: 'deckImport.warnings.cappedEggs',
      params: { max: MAX_EGG_CARDS },
    });
  }
  if (cappedMain) {
    warnings.push({
      key: 'deckImport.warnings.cappedMain',
      params: { max: MAX_MAIN_CARDS },
    });
  }

  const rawEggs = [];
  const rawMain = [];
  for (const [cardId, card] of resolvedCardsById.entries()) {
    const qty = entries[cardId];
    if (!qty || qty <= 0) continue;
    if (card.cardType === 'Digi-Egg') {
      rawEggs.push({ card, quantity: qty });
    } else {
      rawMain.push({ card, quantity: qty });
    }
  }

  const eggEntries = sortEggEntries(rawEggs);
  const mainEntries = sortMainEntries(rawMain);

  return {
    entries,
    eggEntries,
    mainEntries,
    eggCount,
    mainCount,
    importedCount: eggCount + mainCount,
    unknownCodes: [...unknownSet],
    warnings,
    detectedFormat,
  };
}
