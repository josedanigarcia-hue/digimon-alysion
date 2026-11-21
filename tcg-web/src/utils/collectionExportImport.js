import { MAX_COLLECTION_QTY, MIN_COLLECTION_QTY } from '../hooks/useCollection';

export const COLLECTION_EXPORT_FORMAT = 'alysion-collection';
export const COLLECTION_EXPORT_VERSION = 1;
export const MAX_IMPORT_ITEMS = 5000;
export const MAX_IMPORT_FILE_BYTES = 2 * 1024 * 1024; // 2 MB
const MAX_CARD_NUMBER_LENGTH = 32;

export function buildExportPayload(catalogCards, quantitiesByCardId) {
  const items = [];

  for (const card of catalogCards) {
    const qty = quantitiesByCardId[card.id] ?? 0;
    if (qty > 0 && card.cardNumber) {
      items.push({
        cardNumber: card.cardNumber,
        quantity: qty,
      });
    }
  }

  items.sort((a, b) => a.cardNumber.localeCompare(b.cardNumber));

  return {
    format: COLLECTION_EXPORT_FORMAT,
    version: COLLECTION_EXPORT_VERSION,
    exportedAt: new Date().toISOString(),
    items,
  };
}

export function buildExportFilename(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `alysion-collection-${year}-${month}-${day}.json`;
}

export function downloadCollectionJson(payload) {
  const jsonContent = JSON.stringify(payload, null, 2);
  const blob = new Blob([jsonContent], { type: 'application/json;charset=utf-8' });
  const objectUrl = window.URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = buildExportFilename();
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  window.setTimeout(() => {
    window.URL.revokeObjectURL(objectUrl);
  }, 1000);
}

export function parseAndValidateCollectionJson(rawText, catalogCards) {
  if (!rawText || !rawText.trim()) {
    return { ok: false, error: 'Sube un archivo .json o pega el contenido JSON para continuar.' };
  }

  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return {
      ok: false,
      error: 'El texto no es un JSON válido. Revisa comillas, comas y llaves.',
    };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      ok: false,
      error: 'El JSON debe ser un objeto con las propiedades "format" e "items".',
    };
  }

  if (parsed.format !== COLLECTION_EXPORT_FORMAT) {
    return {
      ok: false,
      error: `Formato no reconocido. Se esperaba "format": "${COLLECTION_EXPORT_FORMAT}".`,
    };
  }

  if (!Array.isArray(parsed.items)) {
    return {
      ok: false,
      error: 'La propiedad "items" debe ser un array de objetos { cardNumber, quantity }.',
    };
  }

  if (parsed.items.length > MAX_IMPORT_ITEMS) {
    return {
      ok: false,
      error: `El archivo supera el límite máximo de ${MAX_IMPORT_ITEMS} filas (contiene ${parsed.items.length}).`,
    };
  }

  const catalogCodes = new Set();
  for (const card of catalogCards) {
    if (card.cardNumber) {
      catalogCodes.add(card.cardNumber.trim().toUpperCase());
    }
  }

  const normalizedItems = [];
  const deduplicatedByCode = new Map();
  let duplicateCount = 0;

  for (let i = 0; i < parsed.items.length; i += 1) {
    const entry = parsed.items[i];
    const rowLabel = `Fila ${i + 1}`;

    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      return {
        ok: false,
        error: `${rowLabel}: cada elemento debe ser un objeto con cardNumber y quantity.`,
      };
    }

    if (typeof entry.cardNumber !== 'string' || !entry.cardNumber.trim()) {
      return {
        ok: false,
        error: `${rowLabel}: "cardNumber" es obligatorio y debe ser un texto no vacío.`,
      };
    }

    const normalizedCode = entry.cardNumber.trim().toUpperCase();
    if (normalizedCode.length > MAX_CARD_NUMBER_LENGTH) {
      return {
        ok: false,
        error: `${rowLabel}: "cardNumber" supera el máximo de ${MAX_CARD_NUMBER_LENGTH} caracteres.`,
      };
    }

    if (
      typeof entry.quantity !== 'number' ||
      !Number.isInteger(entry.quantity) ||
      entry.quantity < MIN_COLLECTION_QTY ||
      entry.quantity > MAX_COLLECTION_QTY
    ) {
      return {
        ok: false,
        error: `${rowLabel} (${normalizedCode}): "quantity" debe ser un entero entre ${MIN_COLLECTION_QTY} y ${MAX_COLLECTION_QTY}.`,
      };
    }

    if (deduplicatedByCode.has(normalizedCode)) {
      duplicateCount += 1;
    }
    deduplicatedByCode.set(normalizedCode, entry.quantity);
    normalizedItems.push({ cardNumber: normalizedCode, quantity: entry.quantity });
  }

  let totalCopies = 0;
  let positiveEntriesCount = 0;
  let zeroEntriesCount = 0;
  const unknownCardNumbers = [];

  for (const [code, qty] of deduplicatedByCode.entries()) {
    if (!catalogCodes.has(code)) {
      unknownCardNumbers.push(code);
    } else if (qty > 0) {
      positiveEntriesCount += 1;
      totalCopies += qty;
    } else {
      zeroEntriesCount += 1;
    }
  }

  return {
    ok: true,
    preview: {
      items: normalizedItems,
      rawCount: normalizedItems.length,
      uniqueCount: deduplicatedByCode.size,
      duplicateCount,
      positiveEntriesCount,
      zeroEntriesCount,
      totalCopies,
      unknownCardNumbers,
    },
  };
}
