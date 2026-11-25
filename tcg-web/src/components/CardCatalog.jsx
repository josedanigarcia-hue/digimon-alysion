import { MAX_COPIES_PER_CARD } from '../hooks/useDeckBuilder';
import VariantBadge from './VariantBadge';
import { getSafeImageUrl } from '../utils/safeUrl';
import { isUnknownRarity } from '../utils/setOrder';
import { isBoxTopperVariant } from '../utils/cardVariants';
import { useI18n } from '../i18n/useI18n';

function getFoilClass(card) {
  if (!card?.isAltArt) return '';
  return isBoxTopperVariant(card)
    ? 'alt-art-foil alt-art-foil--box-topper'
    : 'alt-art-foil';
}

function CardCatalog({
  cards,
  mode,
  onInspectCard,
  onAddCard,
  onRemoveCard,
  getCardQuantity,
  getCardNumberQuantity,
  getAddRestriction,
  canAddCard,
}) {
  const { t, resolveMessage } = useI18n();
  const isBuilder = mode === 'builder';

  return (
    <div
      className={
        isBuilder
          ? 'grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-3.5'
          : 'grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4'
      }
    >
      {cards.map((card) => {
        const safeImageUrl = getSafeImageUrl(card.imageUrl);
        const foilClass = getFoilClass(card);

        if (!isBuilder) {
          return (
            <button
              key={card.id}
              type="button"
              onClick={() => onInspectCard(card)}
              className="group text-left bg-slate-800 rounded-lg overflow-hidden shadow-md hover:scale-105 hover:ring-2 hover:ring-blue-500/70 focus:outline-none focus:ring-2 focus:ring-blue-400 transition-all duration-200 cursor-pointer"
            >
              <div className={`relative overflow-hidden ${foilClass}`}>
                {safeImageUrl ? (
                  <img
                    src={safeImageUrl}
                    alt={card.name}
                    loading="lazy"
                    className="w-full h-auto"
                  />
                ) : (
                  <div className="w-full aspect-[5/7] bg-slate-900 flex items-center justify-center text-xs text-slate-500 px-2 text-center">
                    {t('common.noImage')}
                  </div>
                )}
                <VariantBadge
                  card={card}
                  compact
                  className="absolute bottom-2 left-2 z-10"
                />
              </div>
              <div className="p-2 text-center">
                <p className="text-sm font-semibold truncate">{card.name}</p>
                <p className="text-xs text-slate-400 truncate font-display">
                  {card.cardNumber} · {card.color}
                  {!isUnknownRarity(card.rarity)
                    ? ` · ${card.rarity.toUpperCase()}`
                    : ''}
                </p>
              </div>
            </button>
          );
        }

        const quantity = getCardQuantity(card.id);
        const combinedCopies = getCardNumberQuantity
          ? getCardNumberQuantity(card.cardNumber)
          : quantity;
        const restriction = getAddRestriction ? getAddRestriction(card) : null;
        const restrictionText = restriction ? resolveMessage(restriction) : null;
        const canAdd = canAddCard(card);
        const isAtMaxCopies = combinedCopies >= MAX_COPIES_PER_CARD;

        return (
          <div
            key={card.id}
            onContextMenu={(event) => {
              event.preventDefault();
              onInspectCard(card);
            }}
            className={`relative bg-slate-800 rounded-lg overflow-hidden shadow-md border transition-all duration-200 flex flex-col ${
              quantity > 0
                ? 'border-blue-500/70 ring-1 ring-blue-500/30'
                : 'border-slate-700/80 hover:border-slate-500'
            }`}
          >
            {/* Botón de detalle (lupa) */}
            <button
              type="button"
              onClick={() => onInspectCard(card)}
              title={t('catalog.inspectTitle')}
              aria-label={t('catalog.inspectAria', { name: card.name })}
              className="absolute top-2 left-2 z-10 w-7 h-7 rounded-full bg-slate-900/85 hover:bg-blue-600 text-slate-200 hover:text-white border border-slate-600/80 flex items-center justify-center shadow transition-colors cursor-pointer"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 20 20"
                fill="currentColor"
                className="w-3.5 h-3.5"
                aria-hidden="true"
              >
                <path
                  fillRule="evenodd"
                  d="M9 3.5a5.5 5.5 0 1 0 3.473 9.766l3.63 3.63a.75.75 0 1 0 1.06-1.06l-3.63-3.63A5.5 5.5 0 0 0 9 3.5ZM5 9a4 4 0 1 1 8 0 4 4 0 0 1-8 0Z"
                  clipRule="evenodd"
                />
              </svg>
            </button>

            {/* Badge de copias actuales de esta variante */}
            {quantity > 0 && (
              <span
                title={
                  combinedCopies > quantity
                    ? t('catalog.copiesCombinedTitle', {
                        own: quantity,
                        combined: combinedCopies,
                        max: MAX_COPIES_PER_CARD,
                        cardNumber: card.cardNumber,
                      })
                    : t('catalog.copiesSingleTitle', {
                        own: quantity,
                        max: MAX_COPIES_PER_CARD,
                        cardNumber: card.cardNumber,
                      })
                }
                className={`absolute top-2 right-2 z-10 px-2 py-0.5 rounded-full text-xs font-bold font-display shadow-md border ${
                  isAtMaxCopies
                    ? 'bg-emerald-600 text-white border-emerald-400'
                    : 'bg-blue-600 text-white border-blue-400'
                }`}
              >
                x{quantity}
              </span>
            )}

            {/* Clic izquierdo sobre la carta añade 1 copia al mazo */}
            <button
              type="button"
              onClick={() => onAddCard(card)}
              title={
                restrictionText ?? t('catalog.addCopyTitle', { name: card.name })
              }
              className="text-left focus:outline-none group cursor-pointer"
            >
              <div className={`relative overflow-hidden ${foilClass}`}>
                {safeImageUrl ? (
                  <img
                    src={safeImageUrl}
                    alt={card.name}
                    loading="lazy"
                    className={`w-full h-auto transition-transform duration-200 group-hover:scale-[1.03] ${
                      !canAdd ? 'opacity-70' : ''
                    }`}
                  />
                ) : (
                  <div className="w-full aspect-[5/7] bg-slate-900 flex items-center justify-center text-xs text-slate-500 px-2 text-center">
                    {t('common.noImage')}
                  </div>
                )}
                <VariantBadge
                  card={card}
                  compact
                  className="absolute bottom-2 left-2 z-10"
                />
              </div>
              <div className="px-2 pt-2 pb-1 text-center">
                <p className="text-sm font-semibold truncate text-white">
                  {card.name}
                </p>
                <p className="text-xs text-slate-400 truncate font-display">
                  {card.cardNumber} · {card.color}
                </p>
              </div>
            </button>

            {/* Controles rápidos - / + */}
            <div className="mt-auto px-2 pb-2 pt-1 flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onRemoveCard(card.id)}
                disabled={quantity === 0}
                aria-label={t('catalog.removeCopyAria', { name: card.name })}
                className="flex-1 py-1 rounded bg-slate-700/80 hover:bg-red-600/80 text-slate-200 hover:text-white text-xs font-bold disabled:opacity-30 disabled:hover:bg-slate-700/80 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                −
              </button>
              <button
                type="button"
                onClick={() => onAddCard(card)}
                disabled={!canAdd}
                title={
                  restrictionText ?? t('catalog.addCopyTitle', { name: card.name })
                }
                aria-label={t('catalog.addCopyAria', { name: card.name })}
                className="flex-1 py-1 rounded bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold disabled:opacity-35 disabled:hover:bg-blue-600 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                +
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default CardCatalog;
