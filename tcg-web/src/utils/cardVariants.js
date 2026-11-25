export function normalizeVariantCode(variantCode) {
  if (typeof variantCode !== 'string' || !variantCode.trim()) {
    return 'NORMAL';
  }
  return variantCode.trim().toUpperCase();
}

export function isBoxTopperVariant(card) {
  const code = normalizeVariantCode(card?.variantCode);
  const label = (card?.variantLabel ?? '').trim().toLowerCase();
  return code.startsWith('BOX_TOPPER') || label.includes('box topper');
}

export function getVariantDisplayLabel(card, { compact = false, t } = {}) {
  if (!card?.isAltArt) {
    return t ? t('variants.normal') : 'Normal';
  }

  const code = normalizeVariantCode(card.variantCode);
  if (isBoxTopperVariant(card)) {
    const suffixMatch = code.match(/_(\d+)$/);
    const base = t ? t('variants.boxTopper') : 'Box Topper';
    return suffixMatch ? `${base} ${suffixMatch[1]}` : base;
  }

  const rawLabel =
    typeof card.variantLabel === 'string' ? card.variantLabel.trim() : '';
  if (compact) {
    const compactPrefix = t ? t('variants.altCompact') : 'ALT';
    const altMatch = code.match(/^ALT_(\d+)$/);
    if (altMatch && Number(altMatch[1]) > 1) {
      return `${compactPrefix} ${altMatch[1]}`;
    }
    return compactPrefix;
  }

  if (rawLabel) {
    const altMatch = code.match(/^ALT_(\d+)$/);
    if (
      altMatch &&
      Number(altMatch[1]) > 1 &&
      !rawLabel.includes(altMatch[1])
    ) {
      return `${rawLabel} ${altMatch[1]}`;
    }
    return rawLabel;
  }

  const fallbackAlt = t ? t('variants.alternateArt') : 'Alternate Art';
  return code !== 'NORMAL' ? code : fallbackAlt;
}
