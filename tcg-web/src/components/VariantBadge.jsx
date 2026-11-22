import {
  getVariantDisplayLabel,
  isBoxTopperVariant,
} from '../utils/cardVariants';

function VariantBadge({ card, compact = false, className = '' }) {
  if (!card?.isAltArt) {
    return null;
  }

  const isBoxTopper = isBoxTopperVariant(card);
  const label = getVariantDisplayLabel(card, { compact });
  const fullLabel = getVariantDisplayLabel(card, { compact: false });

  const colorStyle = isBoxTopper
    ? 'bg-violet-600/95 text-violet-50 border-violet-300/80'
    : 'bg-amber-400/95 text-slate-950 border-amber-200/90';

  const sizeStyle = compact
    ? 'px-1.5 py-0.2 text-[10px] rounded'
    : 'px-2.5 py-0.5 text-xs rounded-full';

  return (
    <span
      title={fullLabel}
      className={`inline-flex items-center font-bold tracking-wide border shadow-sm leading-tight shrink-0 ${colorStyle} ${sizeStyle} ${className}`}
    >
      {label}
    </span>
  );
}

export default VariantBadge;
