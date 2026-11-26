import {
  getVariantDisplayLabel,
  isBoxTopperVariant,
} from '../utils/cardVariants';
import { useI18n } from '../i18n/useI18n';

function VariantBadge({ card, compact = false, className = '' }) {
  const { t } = useI18n();

  if (!card?.isAltArt) {
    return null;
  }

  const isBoxTopper = isBoxTopperVariant(card);
  const label = getVariantDisplayLabel(card, { compact, t });
  const fullLabel = getVariantDisplayLabel(card, { compact: false, t });

  const colorStyle = isBoxTopper
    ? 'bg-violet-600/95 text-violet-50 border-violet-300/80'
    : 'bg-[#FF8A00] text-[#0B0F17] border-[#FFB347]';

  const sizeStyle = compact
    ? 'px-1.5 py-0.2 text-[10px] rounded'
    : 'px-2.5 py-0.5 text-xs rounded-full';

  return (
    <span
      title={fullLabel}
      className={`inline-flex items-center font-bold font-mono-code tracking-wide border shadow-sm leading-tight shrink-0 ${colorStyle} ${sizeStyle} ${className}`}
    >
      {label}
    </span>
  );
}

export default VariantBadge;
