const SET_CATEGORY_ORDER = [
  { prefix: 'BD', rank: 0 },
  { prefix: 'BT', rank: 0 },
  { prefix: 'SD', rank: 1 },
  { prefix: 'ST', rank: 2 },
  { prefix: 'P', rank: 3 },
];

function getSetCategoryRank(setCode) {
  const normalized = (setCode ?? '').trim().toUpperCase();
  if (!normalized) return 99;

  for (const { prefix, rank } of SET_CATEGORY_ORDER) {
    if (
      normalized === prefix ||
      normalized.startsWith(`${prefix}-`) ||
      /^[A-Z]+\d/.test(normalized) && normalized.startsWith(prefix)
    ) {
      return rank;
    }
  }
  return 4;
}

/**
 * Orden lógico para expansiones de Digimon Alysion:
 * BD (Boosters) -> SD (Alysion Starter/Story Decks) -> ST (Starter Decks) -> P (Promos) -> otros,
 * usando orden numérico natural dentro de cada categoría (BD-01..BD-04..BD-10).
 */
export function compareSetCodes(codeA, codeB) {
  const safeA = (codeA ?? '').trim();
  const safeB = (codeB ?? '').trim();
  const rankDiff = getSetCategoryRank(safeA) - getSetCategoryRank(safeB);
  if (rankDiff !== 0) return rankDiff;
  return safeA.localeCompare(safeB, undefined, {
    numeric: true,
    sensitivity: 'base',
  });
}

export function isUnknownRarity(rarity) {
  if (typeof rarity !== 'string') return true;
  const normalized = rarity.trim().toLowerCase();
  return !normalized || normalized === 'unknown';
}

export function formatRarityLabel(rarity, t) {
  if (isUnknownRarity(rarity)) {
    return t ? t('common.unconfirmedRarity') : 'Unconfirmed';
  }
  return rarity.trim().toUpperCase();
}
