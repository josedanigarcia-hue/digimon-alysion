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

export function getVariantDisplayLabel(card, { compact = false } = {}) {
  if (!card?.isAltArt) {
    return 'Normal';
  }

  const code = normalizeVariantCode(card.variantCode);
  if (isBoxTopperVariant(card)) {
    const suffixMatch = code.match(/_(\d+)$/);
    const base = 'Box Topper';
    return suffixMatch ? `${base} ${suffixMatch[1]}` : base;
  }

  const rawLabel =
    typeof card.variantLabel === 'string' ? card.variantLabel.trim() : '';
  if (compact) {
    const altMatch = code.match(/^ALT_(\d+)$/);
    if (altMatch && Number(altMatch[1]) > 1) {
      return `ALT ${altMatch[1]}`;
    }
    return 'ALT';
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

  return code !== 'NORMAL' ? code : 'Alternate Art';
}
