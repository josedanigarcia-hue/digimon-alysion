import { Fragment, useEffect } from 'react';
import { createPortal } from 'react-dom';

const COLOR_BADGE_STYLES = {
  Red: 'bg-red-500/20 text-red-300 border-red-500/40',
  Blue: 'bg-blue-500/20 text-blue-300 border-blue-500/40',
  Yellow: 'bg-yellow-500/20 text-yellow-200 border-yellow-500/40',
  Green: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
  Black: 'bg-slate-600/40 text-slate-200 border-slate-400/40',
  Purple: 'bg-purple-500/20 text-purple-300 border-purple-500/40',
  White: 'bg-slate-100/15 text-slate-100 border-slate-300/40',
};

const RARITY_BADGE_STYLES = {
  c: 'bg-slate-700/80 text-slate-200 border-slate-600',
  u: 'bg-emerald-900/50 text-emerald-300 border-emerald-700/60',
  r: 'bg-sky-900/50 text-sky-300 border-sky-700/60',
  sr: 'bg-amber-900/50 text-amber-300 border-amber-600/60',
  sec: 'bg-fuchsia-900/50 text-fuchsia-300 border-fuchsia-600/60',
  p: 'bg-indigo-900/50 text-indigo-300 border-indigo-600/60',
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
  onClose,
  onPrev,
  onNext,
  hasPrev,
  hasNext,
  currentPosition,
  totalCount,
  zIndexClass = 'z-50',
}) {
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

  const colorStyle =
    COLOR_BADGE_STYLES[card.color] ??
    'bg-slate-700/80 text-slate-200 border-slate-600';
  const rarityKey = (card.rarity ?? '').toLowerCase();
  const rarityStyle =
    RARITY_BADGE_STYLES[rarityKey] ??
    'bg-slate-700/80 text-slate-200 border-slate-600';

  // Solo incluimos estadísticas presentes (!= null para conservar valores 0 como playCost: 0)
  const stats = [
    card.level != null && { label: 'Nivel', value: `Lv.${card.level}` },
    card.playCost != null && { label: 'Coste', value: card.playCost },
    card.dp != null && { label: 'DP', value: card.dp.toLocaleString('es-ES') },
  ].filter(Boolean);

  const mainEffect = card.effect?.trim() || '';
  const inheritedEffect = card.inheritedEffect?.trim() || '';
  const isSecurityBox = inheritedEffect.toLowerCase().startsWith('security effect');

  const setLabel = card.setCode
    ? card.setName
      ? `${card.setCode} — ${card.setName}`
      : card.setCode
    : null;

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
      className={`fixed inset-0 ${zIndexClass} flex items-center justify-center bg-black/80 backdrop-blur-sm p-4`}
    >
      <div className="relative w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl">
        {/* Barra superior con código, posición y botón de cierre */}
        <div className="sticky top-0 z-10 flex items-center justify-between gap-4 px-5 py-3.5 bg-slate-900/95 backdrop-blur border-b border-slate-800">
          <div className="flex items-center gap-3 min-w-0">
            <span className="text-xs font-mono uppercase tracking-wider px-2 py-0.5 rounded bg-slate-800 text-blue-300 border border-slate-700">
              {card.cardNumber}
            </span>
            {totalCount > 1 && (
              <span className="text-xs text-slate-400">
                Carta {currentPosition} de {totalCount}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar detalle de carta"
            className="w-8 h-8 flex items-center justify-center rounded-lg bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white transition-colors cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Contenido principal: imagen a la izquierda y ficha a la derecha en escritorio */}
        <div className="p-5 sm:p-6 grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
          <div className="md:col-span-5 flex justify-center">
            <img
              src={card.imageUrl}
              alt={card.name}
              className="w-full max-w-xs md:max-w-full rounded-xl shadow-lg border border-slate-700/80"
            />
          </div>

          <div className="md:col-span-7 flex flex-col gap-5">
            <div>
              <h2
                id="card-detail-title"
                className="text-2xl sm:text-3xl font-bold text-white leading-tight"
              >
                {card.name}
              </h2>

              {/* Badges de Color, Tipo, Rareza y Set */}
              <div className="mt-3 flex flex-wrap gap-2">
                {card.color && (
                  <span
                    className={`px-2.5 py-1 rounded-full text-xs font-semibold border ${colorStyle}`}
                  >
                    {card.color}
                  </span>
                )}

                {card.cardType && (
                  <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-800 text-slate-200 border border-slate-600">
                    {card.cardType}
                  </span>
                )}

                {card.rarity && (
                  <span
                    className={`px-2.5 py-1 rounded-full text-xs font-bold uppercase border ${rarityStyle}`}
                  >
                    {card.rarity.toUpperCase()}
                  </span>
                )}

                {setLabel && (
                  <span className="px-2.5 py-1 rounded-full text-xs font-medium bg-blue-950/60 text-blue-200 border border-blue-800/70">
                    {setLabel}
                  </span>
                )}
              </div>
            </div>

            {/* Fila de estadísticas (solo las disponibles) */}
            {stats.length > 0 && (
              <div
                className={`grid gap-3 ${
                  stats.length === 1
                    ? 'grid-cols-1 sm:grid-cols-2'
                    : stats.length === 2
                      ? 'grid-cols-2'
                      : 'grid-cols-3'
                }`}
              >
                {stats.map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-xl bg-slate-800/90 border border-slate-700/80 px-3.5 py-2.5 text-center"
                  >
                    <p className="text-xs uppercase tracking-wider text-slate-400">
                      {stat.label}
                    </p>
                    <p className="mt-0.5 text-lg font-bold text-white">
                      {stat.value}
                    </p>
                  </div>
                ))}
              </div>
            )}

            {/* Efecto principal */}
            {mainEffect && (
              <div className="rounded-xl bg-slate-800/80 border border-slate-700 p-4 space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-blue-400">
                  Efecto
                </h3>
                <EffectText text={mainEffect} />
              </div>
            )}

            {/* Efecto heredado / seguridad */}
            {inheritedEffect && (
              <div className="rounded-xl bg-slate-800/80 border border-amber-500/30 p-4 space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-amber-400">
                  {isSecurityBox ? 'Efecto de Seguridad' : 'Efecto Heredado'}
                </h3>
                <EffectText text={inheritedEffect} />
              </div>
            )}
          </div>
        </div>

        {/* Pie con navegación Anterior / Siguiente */}
        {totalCount > 1 && (
          <div className="flex items-center justify-between gap-3 px-5 py-3.5 bg-slate-950/60 border-t border-slate-800">
            <button
              type="button"
              onClick={onPrev}
              disabled={!hasPrev}
              className="px-4 py-2 rounded-lg text-sm font-medium bg-slate-800 text-slate-200 border border-slate-700 hover:bg-slate-700 hover:text-white disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              ← Anterior
            </button>

            <span className="hidden sm:inline text-xs text-slate-500">
              Usa ← / → para navegar · Esc para cerrar
            </span>

            <button
              type="button"
              onClick={onNext}
              disabled={!hasNext}
              className="px-4 py-2 rounded-lg text-sm font-medium bg-slate-800 text-slate-200 border border-slate-700 hover:bg-slate-700 hover:text-white disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              Siguiente →
            </button>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}

export default CardDetailModal;
