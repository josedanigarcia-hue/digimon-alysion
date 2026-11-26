import { Fragment, useEffect } from 'react';
import { createPortal } from 'react-dom';
import VariantBadge from './VariantBadge';
import {
  getVariantDisplayLabel,
  isBoxTopperVariant,
} from '../utils/cardVariants';
import { getSafeImageUrl } from '../utils/safeUrl';
import { formatRarityLabel, isUnknownRarity } from '../utils/setOrder';
import { useI18n } from '../i18n/useI18n';

const COLOR_BADGE_STYLES = {
  red: 'bg-red-500/20 text-red-300 border-red-500/40',
  blue: 'bg-blue-500/20 text-blue-300 border-blue-500/40',
  yellow: 'bg-yellow-500/20 text-yellow-200 border-yellow-500/40',
  green: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
  black: 'bg-zinc-700/90 text-slate-100 border-slate-400/70',
  purple: 'bg-purple-500/20 text-purple-300 border-purple-500/40',
  white: 'bg-slate-100/15 text-slate-100 border-slate-300/40',
};

const DEFAULT_COLOR_BADGE_STYLE =
  'bg-slate-700/80 text-slate-200 border-slate-600';

function getColorBadgeStyle(colorName) {
  if (!colorName) return DEFAULT_COLOR_BADGE_STYLE;
  return (
    COLOR_BADGE_STYLES[colorName.trim().toLowerCase()] ??
    DEFAULT_COLOR_BADGE_STYLE
  );
}

function splitMultiValue(rawText) {
  if (typeof rawText !== 'string' || !rawText.trim()) return [];
  const seen = new Set();
  const result = [];
  for (const part of rawText.split(/[/,]+/)) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(trimmed);
    }
  }
  return result;
}

const RARITY_BADGE_STYLES = {
  c: 'bg-slate-700/80 text-slate-200 border-slate-600',
  u: 'bg-emerald-900/50 text-emerald-300 border-emerald-700/60',
  r: 'bg-sky-900/50 text-sky-300 border-sky-700/60',
  sr: 'bg-amber-900/50 text-amber-300 border-amber-600/60',
  sec: 'bg-fuchsia-900/50 text-fuchsia-300 border-fuchsia-600/60',
  p: 'bg-indigo-900/50 text-indigo-300 border-indigo-600/60',
  unknown: 'bg-slate-800/90 text-slate-400 border-slate-700',
};

// Etiquetas oficiales de disparo/fase en Digimon TCG (badge azul)
const TRIGGER_TAGS = new Set([
  'on play',
  'when digivolving',
  'when attacking',
  'on deletion',
  'main',
  'your turn',
  "opponent's turn",
  'all turns',
  'start of your turn',
  'end of attack',
  'end of your turn',
  'start of your main phase',
  "end of opponent's turn",
  'hand',
  'trash',
  'breeding',
  'counter',
  'digivolve',
]);

const TURN_LIMIT_REGEX = /^(once|twice|\d+\s+times)\s+per\s+turn$/i;
const EFFECT_TOKEN_REGEX = /([＜<][^＞>]+[＞>]|\[[^\]]+\])/g;

function EffectText({ text }) {
  const tokens = text.split(EFFECT_TOKEN_REGEX);

  return (
    <p className="text-sm text-slate-200 whitespace-pre-line leading-relaxed">
      {tokens.map((token, index) => {
        if (!token) return null;

        // Keywords en corchetes angulares: ＜Blocker＞, ＜Security A. +1＞, ＜Piercing＞, ＜Draw 1＞...
        if (
          (token.startsWith('＜') && token.endsWith('＞')) ||
          (token.startsWith('<') && token.endsWith('>'))
        ) {
          return (
            <span
              key={index}
              className="inline-block px-1.5 py-0.5 mx-0.5 my-0.5 rounded bg-orange-600 text-white text-xs font-bold tracking-wide align-baseline shadow-sm"
            >
              {token}
            </span>
          );
        }

        // Etiquetas entre corchetes: [On Play], [Once Per Turn], [Security] o nombres de carta [Agumon]
        if (token.startsWith('[') && token.endsWith(']')) {
          const inner = token.slice(1, -1).trim();
          const lower = inner.toLowerCase();

          if (lower === 'security') {
            return (
              <span
                key={index}
                className="inline-block px-1.5 py-0.5 mx-0.5 my-0.5 rounded bg-amber-400 text-slate-950 text-xs font-bold tracking-wide align-baseline shadow-sm"
              >
                {token}
              </span>
            );
          }

          if (TURN_LIMIT_REGEX.test(inner)) {
            return (
              <span
                key={index}
                className="inline-block px-1.5 py-0.5 mx-0.5 my-0.5 rounded bg-pink-600 text-white text-xs font-bold tracking-wide align-baseline shadow-sm"
              >
                {token}
              </span>
            );
          }

          if (TRIGGER_TAGS.has(lower)) {
            return (
              <span
                key={index}
                className="inline-block px-1.5 py-0.5 mx-0.5 my-0.5 rounded bg-sky-600 text-white text-xs font-bold tracking-wide align-baseline shadow-sm"
              >
                {token}
              </span>
            );
          }

          // Referencias a nombres de cartas o rasgos (ej. [Agumon], [Tinkermon])
          return (
            <span key={index} className="font-semibold text-blue-200">
              {token}
            </span>
          );
        }

        return <Fragment key={index}>{token}</Fragment>;
      })}
    </p>
  );
}

function CardDetailModal({
  card,
  variants = [],
  onSelectVariant,
  onClose,
  onPrev,
  onNext,
  hasPrev,
  hasNext,
  currentPosition,
  totalCount,
  zIndexClass = 'z-50',
}) {
  const { t, locale } = useI18n();

  // Bloquea el scroll del fondo mientras el modal está montado y lo restaura al cerrar
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  // Escucha Escape y flechas ← / → con limpieza automática para evitar fugas de memoria
  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        onClose();
      } else if (event.key === 'ArrowLeft' && hasPrev) {
        onPrev();
      } else if (event.key === 'ArrowRight' && hasNext) {
        onNext();
      }
    };

    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose, onPrev, onNext, hasPrev, hasNext]);

  const primaryColor = card.color?.trim() || '';
  const secondaryColor =
    card.color2?.trim() &&
      card.color2.trim().toLowerCase() !== primaryColor.toLowerCase()
      ? card.color2.trim()
      : '';

  const rarityKey = (card.rarity ?? '').toLowerCase();
  const rarityStyle =
    RARITY_BADGE_STYLES[rarityKey] ??
    'bg-slate-700/80 text-slate-200 border-slate-600';

  const evolutionColors = splitMultiValue(card.evolutionColor);
  const formText = card.form?.trim() || '';
  const attributeText = card.attribute?.trim() || '';
  const traitParts = splitMultiValue(card.traits);

  const showBaseRow =
    card.level != null || card.dp != null || card.playCost != null;
  const showEvolutionRow =
    card.evolutionCost != null ||
    card.evolutionLevel != null ||
    evolutionColors.length > 0;
  const showCharacteristicsRow =
    Boolean(formText) || Boolean(attributeText) || traitParts.length > 0;

  const mainEffect = card.effect?.trim() || '';
  const inheritedEffect = card.inheritedEffect?.trim() || '';
  const lowerInherited = inheritedEffect.toLowerCase();
  const isSecurityBox =
    card.cardType === 'Tamer' ||
    card.cardType === 'Option' ||
    lowerInherited.startsWith('security effect') ||
    lowerInherited.startsWith('[security]');

  const setLabel = card.setCode
    ? card.setName
      ? `${card.setCode} — ${card.setName}`
      : card.setCode
    : null;

  const safeImageUrl = getSafeImageUrl(card.imageUrl);
  const foilClass = card.isAltArt
    ? isBoxTopperVariant(card)
      ? 'alt-art-foil alt-art-foil--box-topper'
      : 'alt-art-foil'
    : '';

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="card-detail-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
      className={`fixed inset-0 ${zIndexClass} flex items-center justify-center bg-[#06090F]/85 backdrop-blur-sm p-4`}
    >
        <div className="digivice-panel digivice-hud relative w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-2xl shadow-2xl">
          {/* Barra superior con código, posición y botón de cierre */}
            <div className="sticky top-0 z-10 flex items-center justify-between gap-4 px-5 py-3.5 bg-[#111827]/95 backdrop-blur border-b border-[#233047]">
              <div className="flex items-center gap-3 min-w-0">
                  <span className="font-mono-code text-xs uppercase tracking-wider px-2.5 py-0.5 rounded bg-[#0B0F17] text-[#00D1FF] border border-[#00D1FF]/40">
                    {card.cardNumber}
                  </span>
                  {totalCount > 1 && (
              <span className="font-mono-code text-xs text-slate-400">
                {t('cardDetail.position', {
                  current: currentPosition,
                  total: totalCount,
                })}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={t('cardDetail.closeAria')}
            className="w-8 h-8 flex items-center justify-center rounded-lg bg-[#161F30] text-slate-300 border border-[#233047] hover:border-[#00D1FF]/60 hover:text-[#00D1FF] transition-colors cursor-pointer"
          >
            ✕
          </button>
        </div>

              {/* Contenido principal: imagen a la izquierda y ficha a la derecha en escritorio */}
              <div className="p-5 sm:p-6 grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
                <div className="md:col-span-5 flex justify-center">
                  {safeImageUrl ? (
                    <div
                      className={`relative w-full max-w-xs md:max-w-full rounded-xl overflow-hidden shadow-lg border border-[#233047] ${foilClass}`}
                    >
                      <img
                        src={safeImageUrl}
                        alt={card.name}
                        className="w-full h-auto block"
                      />
                    </div>
                  ) : (
              <div className="w-full max-w-xs md:max-w-full aspect-[5/7] rounded-xl bg-[#161F30] border border-[#233047] flex items-center justify-center text-sm text-slate-400">
                {t('common.imageUnavailable')}
              </div>
            )}
          </div>

          <div className="md:col-span-7 flex flex-col gap-5">
            <div>
              <h2
                id="card-detail-title"
                className="font-display text-2xl sm:text-3xl font-bold text-white leading-tight"
              >
                {card.name}
              </h2>

              {/* Badges de Color (primario y secundario), Tipo, Rareza y Set */}
              <div className="mt-3 flex flex-wrap gap-2">
                {primaryColor && (
                  <span
                    className={`px-2.5 py-1 rounded-full text-xs font-semibold border ${getColorBadgeStyle(primaryColor)}`}
                  >
                    {primaryColor}
                  </span>
                )}

                {secondaryColor && (
                  <span
                    className={`px-2.5 py-1 rounded-full text-xs font-semibold border ${getColorBadgeStyle(secondaryColor)}`}
                  >
                    {secondaryColor}
                  </span>
                )}

                {card.cardType && (
                  <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-[#161F30] text-slate-200 border border-[#324463]">
                    {card.cardType}
                  </span>
                )}

                {card.rarity && (
                  <span
                    className={`font-mono-code px-2.5 py-1 rounded-full text-xs font-bold border ${
                      isUnknownRarity(card.rarity) ? '' : 'uppercase'
                    } ${rarityStyle}`}
                  >
                    {formatRarityLabel(card.rarity, t)}
                  </span>
                )}

                {setLabel && (
                  <span className="font-mono-code px-2.5 py-1 rounded-full text-xs font-medium bg-[#00D1FF]/10 text-[#00D1FF] border border-[#00D1FF]/35">
                    {setLabel}
                  </span>
                )}

                <VariantBadge card={card} className="py-1" />
              </div>

              {/* Selector compacto de variantes (Normal | Alternate Art | Box Topper) */}
              {variants.length > 1 && onSelectVariant && (
                <div className="mt-3.5 flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    {t('cardDetail.variantsLabel')}
                  </span>
                  <div
                    role="tablist"
                    aria-label={t('cardDetail.variantsAria')}
                    className="inline-flex flex-wrap gap-1.5"
                  >
                    {variants.map((variantCard) => {
                      const isSelected = variantCard.id === card.id;
                      const isBoxTopper = isBoxTopperVariant(variantCard);
                      const label = getVariantDisplayLabel(variantCard, {
                        compact: false,
                        t,
                      });

                      const activeClass = !variantCard.isAltArt
                        ? 'bg-[#00D1FF]/15 text-[#00D1FF] border-[#00D1FF]/60 shadow'
                        : isBoxTopper
                          ? 'bg-violet-600 text-white border-violet-300 shadow'
                          : 'bg-[#FF8A00] text-[#0B0F17] border-[#FFB347] shadow';

                      return (
                        <button
                          key={variantCard.id}
                          type="button"
                          role="tab"
                          aria-selected={isSelected}
                          onClick={() => onSelectVariant(variantCard)}
                          className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                            isSelected
                              ? activeClass
                              : 'bg-[#161F30] text-slate-300 border-[#233047] hover:border-[#324463] hover:text-white'
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Cuadrícula inteligente 3x3 de metadatos Digimon TCG */}
                  {(showBaseRow || showEvolutionRow || showCharacteristicsRow) && (
                    <div className="space-y-2.5">
                      {/* 1ª fila: Nivel | DP | Coste de juego */}
                      {showBaseRow && (
                        <div className="grid grid-cols-3 gap-2 sm:gap-2.5">
                            <div className="rounded-xl bg-[#161F30] border border-[#233047] px-2.5 py-2.5 text-center min-w-0">
                              <p className="text-[11px] uppercase tracking-wider text-slate-400">
                                {t('cardDetail.level')}
                              </p>
                                <p className="font-mono-code mt-0.5 text-base sm:text-lg font-bold text-white">
                                  {card.level != null ? `Lv.${card.level}` : '—'}
                                </p>
                            </div>

                              <div className="rounded-xl bg-[#161F30] border border-[#233047] px-2.5 py-2.5 text-center min-w-0">
                                <p className="text-[11px] uppercase tracking-wider text-slate-400">
                                  {t('cardDetail.dp')}
                                </p>
                                  <p className="font-mono-code mt-0.5 text-base sm:text-lg font-bold text-[#00D1FF]">
                                    {card.dp != null
                                      ? card.dp.toLocaleString(locale)
                                      : '—'}
                                  </p>
                              </div>

                                <div className="rounded-xl bg-[#161F30] border border-[#233047] px-2.5 py-2.5 text-center min-w-0">
                                  <p className="text-[11px] uppercase tracking-wider text-slate-400">
                                    {t('cardDetail.playCost')}
                                  </p>
                                    <p className="font-mono-code mt-0.5 text-base sm:text-lg font-bold text-[#FF8A00]">
                                      {card.playCost != null ? card.playCost : '—'}
                                    </p>
                                </div>
                              </div>
                )}

                              {/* 2ª fila (Evolución): Coste de evolución | Nivel de evolución | Color de evolución */}
                              {showEvolutionRow && (
                                <div className="grid grid-cols-3 gap-2 sm:gap-2.5">
                                    <div className="rounded-xl bg-[#161F30] border border-[#233047] px-2.5 py-2.5 text-center min-w-0">
                                      <p className="text-[11px] uppercase tracking-wider text-slate-400">
                                        {t('cardDetail.evolutionCost')}
                                      </p>
                                        <p className="font-mono-code mt-0.5 text-base sm:text-lg font-bold text-white">
                                          {card.evolutionCost != null ? card.evolutionCost : '—'}
                                        </p>
                                    </div>

                                      <div className="rounded-xl bg-[#161F30] border border-[#233047] px-2.5 py-2.5 text-center min-w-0">
                                        <p className="text-[11px] uppercase tracking-wider text-slate-400">
                                          {t('cardDetail.evolutionLevel')}
                                        </p>
                                          <p className="font-mono-code mt-0.5 text-base sm:text-lg font-bold text-white">
                                            {card.evolutionLevel != null
                                              ? `Lv.${card.evolutionLevel}`
                                              : '—'}
                                          </p>
                                      </div>

                                        <div className="rounded-xl bg-[#161F30] border border-[#233047] px-2.5 py-2.5 text-center min-w-0 flex flex-col justify-center">
                                          <p className="text-[11px] uppercase tracking-wider text-slate-400">
                                            {t('cardDetail.evolutionColor')}
                                          </p>
                                          {evolutionColors.length > 0 ? (
                                            <div className="mt-1 flex flex-wrap items-center justify-center gap-1">
                                              {evolutionColors.map((evoColor) => (
                                                <span
                                                  key={evoColor}
                                                  className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${getColorBadgeStyle(evoColor)}`}
                                                >
                                                  {evoColor}
                                                </span>
                                              ))}
                                            </div>
                                          ) : (
                                            <p className="mt-0.5 text-base sm:text-lg font-bold text-slate-400">
                                              —
                                            </p>
                                          )}
                                        </div>
                                      </div>
                )}

                                      {/* 3ª fila (Características): Forma | Atributo | Naturaleza */}
                                      {showCharacteristicsRow && (
                                        <div className="grid grid-cols-3 gap-2 sm:gap-2.5">
                                            <div className="rounded-xl bg-[#161F30] border border-[#233047] px-2.5 py-2.5 text-center min-w-0">
                                              <p className="text-[11px] uppercase tracking-wider text-slate-400">
                                                {t('cardDetail.form')}
                                              </p>
                                              <p className="mt-0.5 text-sm sm:text-base font-bold text-white break-words leading-snug">
                                                {formText || '—'}
                                              </p>
                                            </div>

                                              <div className="rounded-xl bg-[#161F30] border border-[#233047] px-2.5 py-2.5 text-center min-w-0">
                                                <p className="text-[11px] uppercase tracking-wider text-slate-400">
                                                  {t('cardDetail.attribute')}
                                                </p>
                                                <p className="mt-0.5 text-sm sm:text-base font-bold text-white break-words leading-snug">
                                                  {attributeText || '—'}
                                                </p>
                                              </div>

                                                <div className="rounded-xl bg-[#161F30] border border-[#233047] px-2.5 py-2.5 text-center min-w-0">
                                                  <p className="text-[11px] uppercase tracking-wider text-slate-400">
                                                    {t('cardDetail.traits')}
                                                  </p>
                                                  <p className="mt-0.5 text-sm sm:text-base font-bold text-white break-words leading-snug">
                                                    {traitParts.length > 0 ? traitParts.join(' / ') : '—'}
                                                  </p>
                                                </div>
                                              </div>
                )}
                                            </div>
            )}

                                            {/* Efecto principal */}
                                            {mainEffect && (
                                                  <div className="rounded-xl bg-[#161F30] border border-[#233047] p-4 space-y-2">
                                                    <h3 className="text-xs font-semibold uppercase tracking-wider text-[#00D1FF]">
                                                      {t('cardDetail.effect')}
                                                    </h3>
                                                    <EffectText text={mainEffect} />
                                                  </div>
            )}

                                                  {/* Efecto heredado / seguridad */}
                                                  {inheritedEffect && (
                                                        <div className="rounded-xl bg-[#161F30] border border-[#FF8A00]/35 p-4 space-y-2">
                                                          <h3 className="text-xs font-semibold uppercase tracking-wider text-[#FF8A00]">
                                                            {isSecurityBox
                                                              ? t('cardDetail.securityEffect')
                                                              : t('cardDetail.inheritedEffect')}
                                                          </h3>
                                                          <EffectText text={inheritedEffect} />
                                                        </div>
            )}
                                                    </div>
        </div>

        {/* Pie con navegación Anterior / Siguiente */}
                                            {totalCount > 1 && (
                                                <div className="flex items-center justify-between gap-3 px-5 py-3.5 bg-[#0B0F17]/80 border-t border-[#233047]">
                                                  <button
                                                    type="button"
                                                    onClick={onPrev}
                                                    disabled={!hasPrev}
                                                    className="px-4 py-2 rounded-lg text-sm font-medium bg-[#161F30] text-slate-200 border border-[#233047] hover:border-[#00D1FF]/60 hover:text-[#00D1FF] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                                                  >
                                                    {t('cardDetail.prev')}
                                                  </button>

                                                  <span className="hidden sm:inline text-xs text-slate-500">
                                                    {t('cardDetail.keyboardHint')}
                                                  </span>

                                                  <button
                                                    type="button"
                                                    onClick={onNext}
                                                    disabled={!hasNext}
                                                    className="px-4 py-2 rounded-lg text-sm font-medium bg-[#161F30] text-slate-200 border border-[#233047] hover:border-[#00D1FF]/60 hover:text-[#00D1FF] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                                                  >
                                                    {t('cardDetail.next')}
                                                  </button>
                                                </div>
        )}
                                              </div>
    </div>,
                                          document.body
                                          );
}

                                          export default CardDetailModal;
