/**
 * Sistema centralizado de variantes oficiales de Digimon Alysion.
 * Categorías válidas: NORMAL, SHINY, SHINY_PLUS, ALT_ART, DELUXE_ALT_ART, PREMIUM_ALT_ART.
 */
export const ALYSION_VARIANT_ORDER = [
  'NORMAL',
  'SHINY',
  'SHINY_PLUS',
  'ALT_ART',
  'DELUXE_ALT_ART',
  'PREMIUM_ALT_ART',
];

export const ALT_ART_VARIANT_CATEGORIES = new Set([
  'ALT_ART',
  'DELUXE_ALT_ART',
  'PREMIUM_ALT_ART',
]);

export const SHINY_VARIANT_CATEGORIES = new Set(['SHINY', 'SHINY_PLUS']);

const VARIANT_META = {
  NORMAL: {
    order: 0,
    labelKey: 'variants.normal',
    compactKey: 'variants.normalCompact',
    fallbackLabel: 'Base',
    fallbackCompact: 'BASE',
    badgeClass: 'bg-[#00D1FF]/15 text-[#00D1FF] border-[#00D1FF]/50',
    tabActiveClass: 'bg-[#00D1FF]/15 text-[#00D1FF] border-[#00D1FF]/60 shadow',
    foilClass: '',
    canvasFill: 'rgba(14, 47, 66, 0.92)',
    canvasStroke: '#00D1FF',
    canvasText: '#F8FAFC',
  },
  SHINY: {
    order: 1,
    labelKey: 'variants.shiny',
    compactKey: 'variants.shinyCompact',
    fallbackLabel: 'Shiny',
    fallbackCompact: 'SHINY',
    badgeClass: 'bg-sky-500/95 text-[#06121E] border-sky-200/90',
    tabActiveClass: 'bg-sky-400 text-[#06121E] border-sky-200 shadow',
    foilClass: 'alt-art-foil alt-art-foil--shiny',
    canvasFill: 'rgba(12, 74, 110, 0.92)',
    canvasStroke: '#38BDF8',
    canvasText: '#F8FAFC',
  },
  SHINY_PLUS: {
    order: 2,
    labelKey: 'variants.shinyPlus',
    compactKey: 'variants.shinyPlusCompact',
    fallbackLabel: 'Shiny+',
    fallbackCompact: 'SHINY+',
    badgeClass: 'bg-teal-400 text-[#061717] border-cyan-100/90',
    tabActiveClass: 'bg-teal-400 text-[#061717] border-cyan-200 shadow',
    foilClass: 'alt-art-foil alt-art-foil--shiny-plus',
    canvasFill: 'rgba(17, 94, 89, 0.94)',
    canvasStroke: '#2DD4BF',
    canvasText: '#F8FAFC',
  },
  ALT_ART: {
    order: 3,
    labelKey: 'variants.altArt',
    compactKey: 'variants.altArtCompact',
    fallbackLabel: 'Alt-Art',
    fallbackCompact: 'ALT',
    badgeClass: 'bg-[#FF8A00] text-[#0B0F17] border-[#FFB347]',
    tabActiveClass: 'bg-[#FF8A00] text-[#0B0F17] border-[#FFB347] shadow',
    foilClass: 'alt-art-foil alt-art-foil--alt-art',
    canvasFill: 'rgba(120, 53, 15, 0.92)',
    canvasStroke: '#FF8A00',
    canvasText: '#F8FAFC',
  },
  DELUXE_ALT_ART: {
    order: 4,
    labelKey: 'variants.deluxeAltArt',
    compactKey: 'variants.deluxeAltArtCompact',
    fallbackLabel: 'Deluxe Alt-Art',
    fallbackCompact: 'DELUXE',
    badgeClass: 'bg-violet-600/95 text-violet-50 border-violet-300/85',
    tabActiveClass: 'bg-violet-600 text-white border-violet-300 shadow',
    foilClass: 'alt-art-foil alt-art-foil--deluxe-alt-art',
    canvasFill: 'rgba(88, 28, 135, 0.94)',
    canvasStroke: '#C084FC',
    canvasText: '#F8FAFC',
  },
  PREMIUM_ALT_ART: {
    order: 5,
    labelKey: 'variants.premiumAltArt',
    compactKey: 'variants.premiumAltArtCompact',
    fallbackLabel: 'Premium Alt-Art',
    fallbackCompact: 'PREMIUM',
    badgeClass:
      'bg-gradient-to-r from-amber-400 via-yellow-300 to-rose-400 text-[#120B06] border-amber-100',
    tabActiveClass:
      'bg-gradient-to-r from-amber-400 via-yellow-300 to-rose-400 text-[#120B06] border-amber-100 shadow',
    foilClass: 'alt-art-foil alt-art-foil--premium-alt-art',
    canvasFill: 'rgba(136, 19, 55, 0.94)',
    canvasStroke: '#FCD34D',
    canvasText: '#FEF3C7',
  },
};

export function normalizeVariantCode(variantCode) {
  if (typeof variantCode !== 'string' || !variantCode.trim()) {
    return 'NORMAL';
  }
  return variantCode.trim().toUpperCase();
}

/**
 * Clasifica cualquier carta en una de las 6 categorías canónicas de Digimon Alysion.
 * Mantiene compatibilidad con sufijos numéricos (_2, _3...) y filas legacy ALT_1 / ALT_2.
 */
export function getVariantCategory(cardOrCode) {
  const isObj = cardOrCode && typeof cardOrCode === 'object';
  const rawCode = isObj ? cardOrCode.variantCode : cardOrCode;
  const code = normalizeVariantCode(rawCode);

  if (code === 'NORMAL') {
    if (isObj && cardOrCode.isAltArt) {
      return 'ALT_ART';
    }
    return 'NORMAL';
  }

  if (code === 'PREMIUM_ALT_ART' || code.startsWith('PREMIUM_ALT_ART_')) {
    return 'PREMIUM_ALT_ART';
  }
  if (code === 'DELUXE_ALT_ART' || code.startsWith('DELUXE_ALT_ART_')) {
    return 'DELUXE_ALT_ART';
  }
  if (code === 'SHINY_PLUS' || code.startsWith('SHINY_PLUS_')) {
    return 'SHINY_PLUS';
  }
  if (code === 'SHINY' || code.startsWith('SHINY_')) {
    return 'SHINY';
  }
  if (
    code === 'ALT_ART' ||
    code.startsWith('ALT_ART_') ||
    /^ALT_\d+$/.test(code)
  ) {
    return 'ALT_ART';
  }

  return isObj && !cardOrCode.isAltArt ? 'NORMAL' : 'ALT_ART';
}

function extractVariantSuffixNumber(card) {
  const code = normalizeVariantCode(card?.variantCode);
  const match = code.match(/_(\d+)$/);
  if (!match) return null;
  const num = Number(match[1]);
  return Number.isFinite(num) && num > 1 ? num : null;
}

export function getVariantSortRank(card) {
  const category = getVariantCategory(card);
  return VARIANT_META[category]?.order ?? 99;
}

export function compareCardVariants(a, b) {
  const rankDiff = getVariantSortRank(a) - getVariantSortRank(b);
  if (rankDiff !== 0) return rankDiff;
  return normalizeVariantCode(a?.variantCode).localeCompare(
    normalizeVariantCode(b?.variantCode)
  );
}

export function getVariantDisplayLabel(card, { compact = false, t } = {}) {
  const category = getVariantCategory(card);
  const meta = VARIANT_META[category] ?? VARIANT_META.ALT_ART;
  const key = compact ? meta.compactKey : meta.labelKey;
  const fallback = compact ? meta.fallbackCompact : meta.fallbackLabel;

  let baseLabel = fallback;
  if (t) {
    const translated = t(key);
    if (translated && translated !== key) {
      baseLabel = translated;
    }
  }

  if (category === 'NORMAL') {
    return baseLabel;
  }

  const suffixNum = extractVariantSuffixNumber(card);
  return suffixNum ? `${baseLabel} ${suffixNum}` : baseLabel;
}

export function getVariantBadgeClasses(card) {
  const category = getVariantCategory(card);
  return (VARIANT_META[category] ?? VARIANT_META.ALT_ART).badgeClass;
}

export function getVariantTabActiveClasses(card) {
  const category = getVariantCategory(card);
  return (VARIANT_META[category] ?? VARIANT_META.ALT_ART).tabActiveClass;
}

export function getVariantFoilClass(card) {
  if (!card?.isAltArt) return '';
  const category = getVariantCategory(card);
  return (VARIANT_META[category] ?? VARIANT_META.ALT_ART).foilClass;
}

export function getVariantCanvasStyle(card) {
  const category = getVariantCategory(card);
  const meta = VARIANT_META[category] ?? VARIANT_META.ALT_ART;
  return {
    fill: meta.canvasFill,
    stroke: meta.canvasStroke,
    text: meta.canvasText,
  };
}

/**
 * Filtra cartas según el modo de colección de 3 niveles:
 * - 'base': solo cartas NORMAL
 * - 'alt_arts': NORMAL + ALT_ART / DELUXE_ALT_ART / PREMIUM_ALT_ART
 * - 'master': todas las variantes (incluye SHINY y SHINY_PLUS)
 */
export function matchesCollectionScope(card, scopeMode) {
  if (scopeMode === 'master') return true;
  const category = getVariantCategory(card);
  if (scopeMode === 'base') {
    return category === 'NORMAL';
  }
  if (scopeMode === 'alt_arts') {
    return category === 'NORMAL' || ALT_ART_VARIANT_CATEGORIES.has(category);
  }
  return true;
}
