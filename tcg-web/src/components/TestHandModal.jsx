import { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  OPENING_HAND_SIZE,
  FULL_MAIN_DECK_SIZE,
  createSimulation,
  canUseMulligan,
  applyMulligan,
  drawNextCard,
  hatchNextEgg,
  toggleSecurityCard,
  setAllSecurityRevealed,
  analyzeOpeningHand,
} from '../utils/testHandSimulator';
import CardDetailModal from './CardDetailModal';
import { getSafeImageUrl } from '../utils/safeUrl';

function TestHandModal({ deckName, mainEntries, eggEntries, onClose }) {
  const [sim, setSim] = useState(() => createSimulation(mainEntries, eggEntries));
  const [inspectedCard, setInspectedCard] = useState(null);

  // Bloquea el scroll del fondo mientras el simulador está abierto (restaura el valor previo en cleanup)
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  // Cierre con Escape pausado mientras CardDetailModal esté abierto encima
  useEffect(() => {
    if (inspectedCard) return undefined;

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [inspectedCard, onClose]);

  const handAnalysis = useMemo(() => analyzeOpeningHand(sim.hand), [sim.hand]);
  const mulliganAllowed = canUseMulligan(sim);
  const allSecurityRevealed =
    sim.security.length > 0 && sim.security.every((item) => item.revealed);
  const hasTooFewCards = sim.initialMainCount < OPENING_HAND_SIZE;
  const isIncompleteDeck =
    sim.initialMainCount >= OPENING_HAND_SIZE &&
    sim.initialMainCount < FULL_MAIN_DECK_SIZE;

  const handleNewHand = () => {
    setSim(createSimulation(mainEntries, eggEntries));
  };

  const handleMulligan = () => {
    setSim((prev) => applyMulligan(prev));
  };

  const handleDraw = () => {
    setSim((prev) => drawNextCard(prev));
  };

  const handleHatch = () => {
    setSim((prev) => hatchNextEgg(prev));
  };

  const handleToggleSecurity = (instanceKey) => {
    setSim((prev) => toggleSecurityCard(prev, instanceKey));
  };

  const handleToggleAllSecurity = () => {
    setSim((prev) => setAllSecurityRevealed(prev, !allSecurityRevealed));
  };

  return createPortal(
    <>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="test-hand-modal-title"
        onClick={(event) => {
          if (event.target === event.currentTarget && !inspectedCard) {
            onClose();
          }
        }}
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-5"
      >
        <div className="w-full max-w-5xl max-h-[92vh] overflow-y-auto rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl">
          {/* Cabecera sticky */}
          <div className="sticky top-0 z-10 flex items-center justify-between gap-4 px-5 py-3.5 bg-slate-900/95 backdrop-blur border-b border-slate-800">
            <div className="min-w-0">
              <h2
                id="test-hand-modal-title"
                className="text-lg font-bold text-white truncate"
              >
                Simulador de Mano Inicial
              </h2>
              <p className="text-xs text-slate-400 truncate">
                {deckName?.trim() || 'Mazo sin nombre'} · Main{' '}
                {sim.initialMainCount}/{FULL_MAIN_DECK_SIZE} · Eggs{' '}
                {sim.initialEggCount}
              </p>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar simulador de mano"
              className="w-8 h-8 flex items-center justify-center rounded-lg bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white transition-colors cursor-pointer shrink-0"
            >
              ✕
            </button>
          </div>

          <div className="p-5 space-y-5">
            {hasTooFewCards ? (
              <div className="rounded-xl bg-slate-800/80 border border-slate-700 p-8 text-center space-y-3">
                <p className="text-base font-semibold text-white">
                  Faltan cartas para simular una mano inicial
                </p>
                <p className="text-sm text-slate-400">
                  Añade al menos {OPENING_HAND_SIZE} cartas al Main Deck para
                  probar robos iniciales (actualmente hay {sim.initialMainCount}).
                </p>
              </div>
            ) : (
              <>
                {/* Aviso discreto si el mazo está incompleto (< 50 cartas) */}
                {isIncompleteDeck && (
                  <div
                    role="status"
                    className="px-3.5 py-2 rounded-lg bg-amber-950/50 border border-amber-700/60 text-amber-200 text-xs"
                  >
                    Mazo incompleto ({sim.initialMainCount}/{FULL_MAIN_DECK_SIZE}{' '}
                    cartas en Main Deck): la simulación reparte usando las cartas
                    actuales.
                  </div>
                )}

                {/* Barra de acciones del tapete */}
                <div className="flex flex-wrap items-center justify-between gap-2.5 p-3 rounded-xl bg-slate-950/70 border border-slate-800">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleNewHand}
                      className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white transition-colors cursor-pointer"
                    >
                      Nueva mano
                    </button>

                    <button
                      type="button"
                      onClick={handleMulligan}
                      disabled={!mulliganAllowed}
                      title={
                        sim.mulliganUsed
                          ? 'Ya utilizaste tu mulligan en esta mano'
                          : sim.turnDraws > 0 || sim.hatchedEgg !== null
                            ? 'Solo puedes hacer mulligan antes de robar cartas extra o eclosionar un huevo'
                            : 'Devuelve mano y Security al mazo, baraja y reparte de nuevo'
                      }
                      className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-amber-600 hover:bg-amber-500 text-white disabled:opacity-35 disabled:hover:bg-amber-600 disabled:cursor-not-allowed transition-colors cursor-pointer"
                    >
                      {sim.mulliganUsed ? 'Mulligan usado' : 'Mulligan'}
                    </button>

                    <button
                      type="button"
                      onClick={handleDraw}
                      disabled={sim.remainingDeck.length === 0}
                      className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-600 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
                    >
                      Robar +1 ({sim.remainingDeck.length} en mazo)
                    </button>

                    {sim.initialEggCount > 0 && (
                      <button
                        type="button"
                        onClick={handleHatch}
                        disabled={sim.remainingEggs.length === 0}
                        className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-cyan-900/70 hover:bg-cyan-800 text-cyan-100 border border-cyan-600/60 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
                      >
                        Eclosionar huevo ({sim.remainingEggs.length})
                      </button>
                    )}
                  </div>

                  <span className="text-xs text-slate-400">
                    Mano: <strong className="text-white">{sim.hand.length}</strong>
                    {sim.turnDraws > 0 ? ` (+${sim.turnDraws} robos)` : ''}
                  </span>
                </div>

                {/* Chips de diagnóstico de mano */}
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`px-3 py-1 rounded-full text-xs font-semibold border ${
                      handAnalysis.hasLv3
                        ? 'bg-emerald-950/60 text-emerald-300 border-emerald-600/60'
                        : 'bg-amber-950/60 text-amber-200 border-amber-600/60'
                    }`}
                  >
                    {handAnalysis.hasLv3
                      ? `✓ Lv.3 jugable en mano (${handAnalysis.lv3Count})`
                      : '⚠ Sin Digimon Lv.3 en mano'}
                  </span>

                  <span className="px-2.5 py-1 rounded-full text-xs font-medium bg-slate-800 text-blue-300 border border-slate-700">
                    Digimon: {handAnalysis.digimonCount}
                  </span>
                  <span className="px-2.5 py-1 rounded-full text-xs font-medium bg-slate-800 text-amber-300 border border-slate-700">
                    Tamers: {handAnalysis.tamerCount}
                  </span>
                  <span className="px-2.5 py-1 rounded-full text-xs font-medium bg-slate-800 text-violet-300 border border-slate-700">
                    Options: {handAnalysis.optionCount}
                  </span>
                </div>

                {/* Zona Mano actual */}
                <section
                  aria-label="Mano actual"
                  className="rounded-xl bg-slate-800/60 border border-slate-700/80 p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-blue-400">
                      Mano actual ({sim.hand.length})
                    </h3>
                    <span className="text-[11px] text-slate-400">
                      Haz clic en una carta para ver su detalle ampliado
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
                    {sim.hand.map((item, index) => {
                      const isExtraDraw = index >= OPENING_HAND_SIZE;
                      return (
                        <button
                          key={item.instanceKey}
                          type="button"
                          onClick={() => setInspectedCard(item.card)}
                          className={`relative text-left bg-slate-900 rounded-xl overflow-hidden border shadow hover:scale-[1.03] hover:border-blue-400 transition-all duration-150 cursor-pointer ${
                            isExtraDraw
                              ? 'border-cyan-500/70 ring-1 ring-cyan-500/30'
                              : 'border-slate-700'
                          }`}
                        >
                          {isExtraDraw && (
                            <span className="absolute top-1.5 right-1.5 z-10 px-1.5 py-0.5 rounded bg-cyan-600/90 text-[10px] font-bold text-white shadow">
                              Robo #{index - OPENING_HAND_SIZE + 1}
                            </span>
                          )}
                          {getSafeImageUrl(item.card.imageUrl) ? (
                            <img
                              src={getSafeImageUrl(item.card.imageUrl)}
                              alt={item.card.name}
                              loading="lazy"
                              className="w-full h-auto"
                            />
                          ) : (
                            <div className="w-full aspect-[5/7] bg-slate-800 flex items-center justify-center text-[11px] text-slate-500">
                              Sin imagen
                            </div>
                          )}
                          <div className="p-2 text-center">
                            <p className="text-xs font-semibold text-white truncate">
                              {item.card.name}
                            </p>
                            <p className="text-[11px] text-slate-400 truncate">
                              {item.card.cardNumber}
                              {item.card.level != null
                                ? ` · Lv.${item.card.level}`
                                : ` · ${item.card.cardType}`}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>

                {/* Zona inferior: Pila de Security + Zona Breeding */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                  {/* Pila de Security */}
                  <section
                    aria-label="Pila de Security"
                    className="lg:col-span-9 rounded-xl bg-slate-800/60 border border-slate-700/80 p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-xs font-bold uppercase tracking-wider text-amber-400">
                          Pila de Security ({sim.security.length})
                        </h3>
                        <p className="text-[11px] text-slate-400">
                          Haz clic en cualquier carta boca abajo para revelarla
                          u ocultarla
                        </p>
                      </div>

                      {sim.security.length > 0 && (
                        <button
                          type="button"
                          onClick={handleToggleAllSecurity}
                          className="px-3 py-1 rounded-lg text-xs font-semibold bg-slate-900 hover:bg-slate-700 text-slate-200 border border-slate-600 transition-colors cursor-pointer"
                        >
                          {allSecurityRevealed
                            ? 'Ocultar todas'
                            : 'Revelar todas'}
                        </button>
                      )}
                    </div>

                    {sim.security.length === 0 ? (
                      <p className="text-xs text-slate-500 italic">
                        No quedaron cartas suficientes en el Main Deck para
                        colocar Security.
                      </p>
                    ) : (
                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                        {sim.security.map((item, idx) => (
                          <div key={item.instanceKey} className="relative">
                            {item.revealed ? (
                              <div className="relative bg-slate-900 rounded-xl overflow-hidden border border-amber-500/70 shadow flex flex-col">
                                <button
                                  type="button"
                                  onClick={() => setInspectedCard(item.card)}
                                  title="Ver detalle de la carta"
                                  aria-label={`Ver detalle de ${item.card.name}`}
                                  className="absolute top-1.5 left-1.5 z-10 w-6 h-6 rounded-full bg-slate-900/90 hover:bg-blue-600 text-slate-200 border border-slate-600 flex items-center justify-center text-[10px] cursor-pointer"
                                >
                                  🔍
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleToggleSecurity(item.instanceKey)
                                  }
                                  title="Ocultar carta de Security"
                                  className="text-left cursor-pointer"
                                >
                                  {getSafeImageUrl(item.card.imageUrl) ? (
                                    <img
                                      src={getSafeImageUrl(item.card.imageUrl)}
                                      alt={item.card.name}
                                      loading="lazy"
                                      className="w-full h-auto"
                                    />
                                  ) : (
                                    <div className="w-full aspect-[5/7] bg-slate-800 flex items-center justify-center text-[10px] text-slate-500">
                                      Sin imagen
                                    </div>
                                  )}
                                  <div className="p-1.5 text-center">
                                    <p className="text-[11px] font-semibold text-white truncate">
                                      {item.card.name}
                                    </p>
                                  </div>
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  handleToggleSecurity(item.instanceKey)
                                }
                                title={`Revelar Security #${idx + 1}`}
                                className="w-full aspect-[5/7] rounded-xl bg-gradient-to-br from-slate-800 via-slate-900 to-indigo-950 border-2 border-slate-700 hover:border-amber-400/80 shadow-inner flex flex-col items-center justify-center gap-1.5 p-2 transition-all duration-150 hover:scale-[1.02] cursor-pointer"
                              >
                                <span className="w-9 h-9 rounded-full bg-slate-800/90 border border-amber-500/40 flex items-center justify-center text-xs font-bold text-amber-300">
                                  S{idx + 1}
                                </span>
                                <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                                  Security
                                </span>
                                <span className="text-[10px] text-slate-500">
                                  Clic para ver
                                </span>
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  {/* Zona Breeding */}
                  <section
                    aria-label="Zona Breeding"
                    className="lg:col-span-3 rounded-xl bg-slate-800/60 border border-slate-700/80 p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-cyan-400">
                        Breeding
                      </h3>
                      <span className="text-[11px] text-slate-400">
                        {sim.remainingEggs.length} restantes
                      </span>
                    </div>

                    {sim.initialEggCount === 0 ? (
                      <p className="text-xs text-slate-500 italic py-4 text-center">
                        Este mazo no incluye Digi-Eggs.
                      </p>
                    ) : sim.hatchedEgg ? (
                      <button
                        type="button"
                        onClick={() => setInspectedCard(sim.hatchedEgg.card)}
                        className="w-full max-w-[160px] mx-auto block bg-slate-900 rounded-xl overflow-hidden border border-cyan-500/70 shadow hover:scale-[1.03] transition-transform cursor-pointer"
                      >
                        {getSafeImageUrl(sim.hatchedEgg.card.imageUrl) ? (
                          <img
                            src={getSafeImageUrl(sim.hatchedEgg.card.imageUrl)}
                            alt={sim.hatchedEgg.card.name}
                            className="w-full h-auto"
                          />
                        ) : (
                          <div className="w-full aspect-[5/7] bg-slate-800 flex items-center justify-center text-[11px] text-slate-500">
                            Sin imagen
                          </div>
                        )}
                        <div className="p-1.5 text-center">
                          <p className="text-xs font-semibold text-white truncate">
                            {sim.hatchedEgg.card.name}
                          </p>
                          <p className="text-[10px] text-cyan-300">
                            {sim.hatchedEgg.card.cardNumber}
                          </p>
                        </div>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={handleHatch}
                        className="w-full max-w-[160px] mx-auto aspect-[5/7] rounded-xl bg-gradient-to-br from-cyan-950/80 via-slate-900 to-slate-950 border-2 border-dashed border-cyan-700/70 hover:border-cyan-400 flex flex-col items-center justify-center gap-1.5 p-3 transition-colors cursor-pointer"
                      >
                        <span className="text-xs font-bold uppercase tracking-wider text-cyan-300">
                          Egg Deck
                        </span>
                        <span className="text-lg font-bold text-white">
                          {sim.remainingEggs.length}
                        </span>
                        <span className="text-[10px] text-slate-400 text-center">
                          Clic para eclosionar
                        </span>
                      </button>
                    )}
                  </section>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {inspectedCard && (
        <CardDetailModal
          card={inspectedCard}
          onClose={() => setInspectedCard(null)}
          hasPrev={false}
          hasNext={false}
          currentPosition={1}
          totalCount={1}
          zIndexClass="z-[60]"
        />
      )}
    </>,
    document.body
  );
}

export default TestHandModal;
