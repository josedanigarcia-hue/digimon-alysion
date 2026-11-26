const BOOSTER_PREFIXES = ['BD', 'BT', 'EX', 'RB'];
const STARTER_PREFIXES = ['SD', 'ST'];
const PROMO_PREFIXES = ['P'];

const SET_PREFIX_RANK = [
  { prefix: 'BD', rank: 0 },
  { prefix: 'BT', rank: 0 },
  { prefix: 'EX', rank: 0 },
  { prefix: 'RB', rank: 0 },
  { prefix: 'SD', rank: 1 },
  { prefix: 'ST', rank: 2 },
  { prefix: 'P', rank: 3 },
];

export const SET_CATEGORY_DEFINITIONS = [
  { id: 'boosters', labelKey: 'sets.categories.boosters' },
  { id: 'starters', labelKey: 'sets.categories.starters' },
  { id: 'promos', labelKey: 'sets.categories.promos' },
];

function matchesPrefix(normalizedCode, prefix) {
  if (!normalizedCode) return false;
  return (
    normalizedCode === prefix ||
    normalizedCode.startsWith(`${prefix}-`) ||
    (/^[A-Z]+\d/.test(normalizedCode) && normalizedCode.startsWith(prefix))
  );
}

function getSetCategoryRank(setCode) {
  const normalized = (setCode ?? '').trim().toUpperCase();
  if (!normalized) return 99;

      for (const { prefix, rank } of SET_PREFIX_RANK) {
        if (matchesPrefix(normalized, prefix)) {
          return rank;
        }
      }
      return 4;
    }

    /**
     * Clasifica automáticamente un set/expansión en:
     * - 'boosters': BD-, BT-, EX-, RB- o tipo/nombre booster
     * - 'starters': SD-, ST- o tipo/nombre starter
     * - 'promos': P, promocionales y red de seguridad para cualquier set futuro no mapeado
     */
    export function getSetCategory(setOrCode) {
      const rawCode =
        typeof setOrCode === 'string'
          ? setOrCode
          : setOrCode?.setCode ?? setOrCode?.code ?? '';
      const rawType =
        typeof setOrCode === 'object' && setOrCode
          ? `${setOrCode.setType ?? ''} ${setOrCode.type ?? ''}`.toLowerCase()
          : '';
      const rawName =
        typeof setOrCode === 'object' && setOrCode
          ? String(setOrCode.setName ?? setOrCode.name ?? '').toLowerCase()
          : '';

      const normalized = String(rawCode ?? '').trim().toUpperCase();

      if (BOOSTER_PREFIXES.some((prefix) => matchesPrefix(normalized, prefix))) {
        return 'boosters';
      }
      if (STARTER_PREFIXES.some((prefix) => matchesPrefix(normalized, prefix))) {
        return 'starters';
      }
      if (PROMO_PREFIXES.some((prefix) => matchesPrefix(normalized, prefix))) {
        return 'promos';
      }

      if (rawType.includes('booster') || rawName.includes('booster')) {
        return 'boosters';
      }
      if (rawType.includes('starter') || rawName.includes('starter deck')) {
        return 'starters';
      }

      return 'promos';
    }

    /**
     * Orden lógico para expansiones de Digimon Alysion:
     * Boosters (BD/BT/EX/RB) -> SD -> ST -> Promos (P) -> otros,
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

    /**
     * Agrupa un listado de sets en categorías ordenadas (Booster Packs, Starter Decks, Promos & Otros),
     * devolviendo solo las categorías que contienen al menos un set y agregando totales de cartas.
     */
    export function groupSetsByCategory(sets = []) {
      const buckets = new Map(
        SET_CATEGORY_DEFINITIONS.map((def) => [
          def.id,
          {
            id: def.id,
            labelKey: def.labelKey,
            items: [],
            totalCards: 0,
            ownedCards: 0,
          },
        ])
      );

      for (const item of sets) {
        if (!item) continue;
        const categoryId = getSetCategory(item);
        const group = buckets.get(categoryId) ?? buckets.get('promos');
        group.items.push(item);

        const cardCount = Number(item.totalCards ?? item.cardCount ?? 0);
        if (Number.isFinite(cardCount) && cardCount > 0) {
          group.totalCards += cardCount;
        }

        const ownedCount = Number(item.ownedUnique ?? 0);
        if (Number.isFinite(ownedCount) && ownedCount > 0) {
          group.ownedCards += ownedCount;
        }
      }

      const result = [];
      for (const group of buckets.values()) {
        if (group.items.length === 0) continue;
        group.items.sort((a, b) =>
          compareSetCodes(a.setCode ?? a.code ?? '', b.setCode ?? b.code ?? '')
        );
        result.push(group);
      }
      return result;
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
