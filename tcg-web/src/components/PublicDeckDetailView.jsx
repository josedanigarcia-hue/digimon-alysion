import { useState, useEffect, useMemo, useRef } from 'react';
import {
  fetchPublicDeckByShareCode,
  votePublicDeck,
  unvotePublicDeck,
  clonePublicDeck,
} from '../services/publicDeckApi';
import { computeDeckStats } from '../utils/deckStats';
import DeckStatsPanel from './DeckStatsPanel';
import TestHandModal from './TestHandModal';
import VariantBadge from './VariantBadge';
import { getSafeImageUrl } from '../utils/safeUrl';

const MAIN_TYPE_ORDER = ['Digimon', 'Tamer', 'Option'];

const COLOR_DOT_STYLES = {
  Red: 'bg-red-500',
  Blue: 'bg-blue-500',
  Yellow: 'bg-yellow-400',
  Green: 'bg-emerald-500',
  Black: 'bg-zinc-600 ring-1 ring-slate-400/70',
  Purple: 'bg-purple-500',
  White: 'bg-slate-100',
};

function compareVariantOrder(a, b) {
  const altDiff = (a.card.isAltArt ? 1 : 0) - (b.card.isAltArt ? 1 : 0);
  if (altDiff !== 0) return altDiff;
  return (a.card.variantCode ?? 'NORMAL').localeCompare(
    b.card.variantCode ?? 'NORMAL'
  );
}

function sortMainEntries(a, b) {
  const typeA = MAIN_TYPE_ORDER.indexOf(a.card.cardType);
  const typeB = MAIN_TYPE_ORDER.indexOf(b.card.cardType);
  const orderA = typeA === -1 ? MAIN_TYPE_ORDER.length : typeA;
  const orderB = typeB === -1 ? MAIN_TYPE_ORDER.length : typeB;

  if (orderA !== orderB) return orderA - orderB;

  const levelA = a.card.level ?? 99;
  const levelB = b.card.level ?? 99;
  if (levelA !== levelB) return levelA - levelB;

  const numDiff = (a.card.cardNumber ?? '').localeCompare(
    b.card.cardNumber ?? ''
  );
  if (numDiff !== 0) return numDiff;

  return compareVariantOrder(a, b);
}

function formatDate(isoDate) {
  if (!isoDate) return '';
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('es-ES', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
}

function PublicDeckDetailView({
  shareCode,
  catalogCards,
  isAuthenticated,
  isLoadingCollection,
  getOwnedQuantity,
  onBackToCommunity,
  onInspectCard,
  onClonedDeck,
  onRequireAuth,
  onSessionExpired,
}) {
  const [deck, setDeck] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState(null);
  const [isVoting, setIsVoting] = useState(false);
  const [isCloning, setIsCloning] = useState(false);
  const [testHandOpen, setTestHandOpen] = useState(false);
  const [copyFeedback, setCopyFeedback] = useState(null);
  const copyTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  // Carga detalle del mazo compartido con protección AbortController
  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;

    async function loadDetail() {
      setIsLoading(true);
      setNotFound(false);
      setError(null);

      try {
        const data = await fetchPublicDeckByShareCode(shareCode, {
          signal: controller.signal,
        });
        if (!cancelled) {
          setDeck(data);
        }
      } catch (err) {
        if (cancelled || err?.name === 'AbortError') return;
        if (err.status === 404) {
          setNotFound(true);
          setDeck(null);
        } else {
          setError(err.message || 'No se pudo cargar el mazo compartido.');
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    loadDetail();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [shareCode, isAuthenticated]);

  // Índice del catálogo completo para hidratar playCost, effect, dp, rarity y setCode
  const catalogById = useMemo(() => {
    const map = new Map();
    for (const card of catalogCards) {
      map.set(card.id, card);
    }
    return map;
  }, [catalogCards]);

  const { allEntries, mainEntries, eggEntries, mainGroups, totalCards } = useMemo(() => {
    if (!deck?.cards) {
      return {
        allEntries: [],
        mainEntries: [],
        eggEntries: [],
        mainGroups: [],
        totalCards: 0,
      };
    }

    const eggs = [];
    const main = [];
    let total = 0;

    for (const item of deck.cards) {
      // Hidratación estricta por card.id para respetar imagen y variante exacta (NORMAL / ALT_1 / BOX_TOPPER)
      const catalogCard = catalogById.get(item.cardId);
      const hydratedCard = catalogCard ?? {
        id: item.cardId,
        cardNumber: item.cardNumber,
        variantCode: item.variantCode ?? 'NORMAL',
        variantLabel: item.variantLabel ?? null,
        isAltArt: Boolean(item.isAltArt),
        name: item.name,
        color: item.color,
        cardType: item.cardType,
        level: item.level,
        imageUrl: item.imageUrl,
        playCost: null,
        dp: null,
      };
      const entry = { card: hydratedCard, quantity: item.quantity };
      total += item.quantity;

      if (hydratedCard.cardType === 'Digi-Egg') {
        eggs.push(entry);
      } else {
        main.push(entry);
      }
    }

    eggs.sort((a, b) => {
      const numDiff = (a.card.cardNumber ?? '').localeCompare(
        b.card.cardNumber ?? ''
      );
      if (numDiff !== 0) return numDiff;
      return compareVariantOrder(a, b);
    });
    main.sort(sortMainEntries);

    const groupsMap = new Map();
    for (const entry of main) {
      const type = entry.card.cardType || 'Otros';
      if (!groupsMap.has(type)) {
        groupsMap.set(type, { type, total: 0, entries: [] });
      }
      const group = groupsMap.get(type);
      group.entries.push(entry);
      group.total += entry.quantity;
    }

    return {
      allEntries: [...eggs, ...main],
      mainEntries: main,
      eggEntries: eggs,
      mainGroups: [...groupsMap.values()],
      totalCards: total,
    };
  }, [deck, catalogById]);

  const deckStats = useMemo(() => computeDeckStats(allEntries), [allEntries]);

  const showCollectionCheck = isAuthenticated && !isLoadingCollection;
  const totalMissingCopies = useMemo(() => {
    if (!showCollectionCheck || !getOwnedQuantity) return 0;
    let missing = 0;
    for (const entry of allEntries) {
      missing += Math.max(0, entry.quantity - getOwnedQuantity(entry.card.id));
    }
    return missing;
  }, [showCollectionCheck, getOwnedQuantity, allEntries]);

  const handleCopyShareLink = async () => {
    if (!deck?.shareCode) return;
    const shareUrl = `${window.location.origin}/?deck=${encodeURIComponent(
      deck.shareCode
    )}`;

    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopyFeedback('¡Enlace copiado!');
    } catch {
      setCopyFeedback('No se pudo copiar automáticamente.');
    }

    if (copyTimerRef.current) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopyFeedback(null);
    }, 2500);
  };

  const handleToggleVote = async () => {
    if (!deck) return;
    if (!isAuthenticated) {
      onRequireAuth?.(
        'Inicia sesión o crea una cuenta para votar este mazo de la comunidad.'
      );
      return;
    }
    if (isVoting) return;

    setIsVoting(true);
    setError(null);
    try {
      const result = deck.votedByMe
        ? await unvotePublicDeck(deck.shareCode)
        : await votePublicDeck(deck.shareCode);
      setDeck((prev) =>
        prev
          ? {
              ...prev,
              voteCount: result.voteCount,
              votedByMe: result.votedByMe,
            }
          : prev
      );
    } catch (err) {
      if (err.status === 401) {
        onSessionExpired?.();
      } else if (err.status === 404) {
        setNotFound(true);
        setDeck(null);
      } else {
        setError(err.message || 'No se pudo actualizar tu voto.');
      }
    } finally {
      setIsVoting(false);
    }
  };

  const handleCloneDeck = async () => {
    if (!deck) return;
    if (!isAuthenticated) {
      onRequireAuth?.(
        'Inicia sesión o crea una cuenta para clonar este mazo en tu colección de mazos.'
      );
      return;
    }
    if (isCloning) return;

    setIsCloning(true);
    setError(null);
    try {
      const clonedDto = await clonePublicDeck(deck.shareCode);
      onClonedDeck?.(clonedDto);
    } catch (err) {
      if (err.status === 401) {
        onSessionExpired?.();
      } else if (err.status === 404) {
        setNotFound(true);
        setDeck(null);
      } else {
        setError(err.message || 'No se pudo clonar el mazo.');
      }
    } finally {
      setIsCloning(false);
    }
  };

  if (isLoading) {
    return (
      <p className="text-center text-slate-400 py-14">
        Cargando detalle del mazo compartido...
      </p>
    );
  }

  if (notFound) {
    return (
      <section className="max-w-lg mx-auto mt-10 p-6 sm:p-8 rounded-2xl bg-slate-800/80 border border-slate-700 shadow-xl text-center space-y-4">
        <p className="text-4xl font-bold text-slate-500">404</p>
        <h2 className="text-xl font-bold text-white">
          Mazo no disponible
        </h2>
        <p className="text-sm text-slate-300 leading-relaxed">
          Este enlace de mazo no existe o su autor lo ha cambiado a privado.
        </p>
        <button
          type="button"
          onClick={onBackToCommunity}
          className="px-5 py-2.5 rounded-xl text-sm font-semibold bg-blue-600 hover:bg-blue-500 text-white transition-colors cursor-pointer"
        >
          ← Volver a Comunidad
        </button>
      </section>
    );
  }

  if (!deck) {
    return (
      <section className="max-w-lg mx-auto mt-10 p-6 rounded-2xl bg-red-950/50 border border-red-800 text-center space-y-4">
        <p className="text-sm text-red-200">
          {error || 'No se pudo cargar este mazo.'}
        </p>
        <button
          type="button"
          onClick={onBackToCommunity}
          className="px-4 py-2 rounded-lg text-sm font-semibold bg-slate-800 hover:bg-slate-700 text-white border border-slate-600 transition-colors cursor-pointer"
        >
          ← Volver a Comunidad
        </button>
      </section>
    );
  }

  return (
    <div className="space-y-6">
      {/* Cabecera del mazo compartido */}
      <section className="rounded-2xl bg-slate-800/85 border border-slate-700/80 p-5 shadow-lg space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBackToCommunity}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-900 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 transition-colors cursor-pointer"
          >
            ← Volver a Comunidad
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setTestHandOpen(true)}
              disabled={deck.mainCount < 5}
              title={
                deck.mainCount < 5
                  ? 'Se necesitan al menos 5 cartas en el Main Deck para simular'
                  : 'Probar mano inicial con este mazo'
              }
              className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600/90 hover:bg-indigo-500 text-white border border-indigo-400/50 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              Probar mano
            </button>

            <button
              type="button"
              onClick={handleCopyShareLink}
              className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-900 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-colors cursor-pointer"
            >
              {copyFeedback || 'Copiar enlace'}
            </button>

            <button
              type="button"
              onClick={handleToggleVote}
              disabled={isVoting}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold border flex items-center gap-1.5 disabled:opacity-50 transition-colors cursor-pointer ${
                deck.votedByMe
                  ? 'bg-rose-600 hover:bg-rose-500 text-white border-rose-400'
                  : 'bg-slate-900 hover:bg-slate-700 text-slate-200 border-slate-700'
              }`}
            >
              <span aria-hidden="true">{deck.votedByMe ? '♥' : '♡'}</span>
              <span>
                {deck.votedByMe ? 'Votado' : 'Votar'} ({deck.voteCount})
              </span>
            </button>

            <button
              type="button"
              onClick={handleCloneDeck}
              disabled={isCloning}
              className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white disabled:opacity-50 disabled:cursor-wait transition-colors cursor-pointer"
            >
              {isCloning ? 'Clonando...' : 'Clonar a mis mazos'}
            </button>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pt-1 border-t border-slate-700/70">
          <div>
            <h2 className="text-2xl sm:text-3xl font-bold text-white">
              {deck.name}
            </h2>
            <p className="text-sm text-slate-400 mt-1">
              Creado por{' '}
              <span className="font-semibold text-blue-300">
                @{deck.authorUsername}
              </span>
              {deck.updatedAt && (
                <> · Actualizado el {formatDate(deck.updatedAt)}</>
              )}
            </p>
          </div>

          {showCollectionCheck && totalCards > 0 && (
            <div
              className={`text-xs font-medium px-3 py-1.5 rounded-lg border flex items-center gap-1.5 self-start sm:self-auto ${
                totalMissingCopies === 0
                  ? 'bg-emerald-950/40 border-emerald-700/50 text-emerald-300'
                  : 'bg-slate-900/90 border-amber-500/40 text-amber-200'
              }`}
            >
              <span>
                {totalMissingCopies === 0
                  ? `✓ Colección: tienes todas las cartas (${totalCards}/${totalCards})`
                  : `Colección: te faltan ${totalMissingCopies} de ${totalCards} ${
                      totalCards === 1 ? 'carta' : 'cartas'
                    }`}
              </span>
            </div>
          )}
        </div>

        {error && (
          <div
            role="alert"
            className="px-3.5 py-2.5 rounded-lg bg-red-950/70 border border-red-700/70 text-red-200 text-xs"
          >
            {error}
          </div>
        )}
      </section>

      {/* Contenido: lista de cartas (izquierda) + estadísticas reutilizadas (derecha) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-8 rounded-2xl bg-slate-800/80 border border-slate-700/80 p-5 space-y-5">
          {/* Digi-Eggs */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-cyan-400">
                Digi-Eggs
              </h3>
              <span className="text-xs text-slate-400">{deck.eggCount}/5</span>
            </div>

            {eggEntries.length === 0 ? (
              <p className="text-xs text-slate-500 italic">
                Este mazo no incluye Digi-Eggs.
              </p>
            ) : (
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {eggEntries.map((entry) => {
                  const owned = showCollectionCheck
                    ? getOwnedQuantity(entry.card.id)
                    : null;
                  const missing =
                    owned !== null ? Math.max(0, entry.quantity - owned) : 0;

                  return (
                    <li key={entry.card.id}>
                      <button
                        type="button"
                        onClick={() => onInspectCard(entry.card)}
                        className="w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl bg-slate-900/80 border border-slate-700/70 hover:border-blue-500/70 text-left transition-colors cursor-pointer group"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                              COLOR_DOT_STYLES[entry.card.color] ??
                              'bg-slate-500'
                            }`}
                          />
                          {getSafeImageUrl(entry.card.imageUrl) ? (
                            <img
                              src={getSafeImageUrl(entry.card.imageUrl)}
                              alt=""
                              loading="lazy"
                              className="w-8 h-11 object-cover rounded border border-slate-700 shrink-0"
                            />
                          ) : (
                            <span
                              aria-hidden="true"
                              className="w-8 h-11 rounded border border-slate-700 bg-slate-800 shrink-0 flex items-center justify-center text-[9px] text-slate-500"
                            >
                              —
                            </span>
                          )}
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-slate-100 group-hover:text-blue-300 truncate">
                              {entry.card.name}
                            </p>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-xs text-slate-400">
                                {entry.card.cardNumber}
                                {entry.card.level != null
                                  ? ` · Lv.${entry.card.level}`
                                  : ''}
                              </span>
                              <VariantBadge card={entry.card} compact />
                              {missing > 0 && (
                                <span
                                  title={`Tienes ${owned} de ${entry.quantity} copias de esta variante en tu colección (faltan ${missing})`}
                                  className="px-1.5 rounded bg-amber-950/80 border border-amber-600/60 text-[10px] font-semibold text-amber-300"
                                >
                                  {owned}/{entry.quantity} · Faltan {missing}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <span className="px-2 py-0.5 rounded-md bg-slate-800 border border-slate-700 text-xs font-bold text-blue-300 shrink-0">
                          x{entry.quantity}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Main Deck */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-blue-400">
                Main Deck
              </h3>
              <span className="text-xs text-slate-400">
                {deck.mainCount}/50
              </span>
            </div>

            {mainGroups.length === 0 ? (
              <p className="text-xs text-slate-500 italic">
                Este mazo no contiene cartas en el Main Deck.
              </p>
            ) : (
              <div className="space-y-4">
                {mainGroups.map((group) => (
                  <div key={group.type}>
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
                      {group.type} ({group.total})
                    </p>
                    <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {group.entries.map((entry) => {
                        const owned = showCollectionCheck
                          ? getOwnedQuantity(entry.card.id)
                          : null;
                        const missing =
                          owned !== null
                            ? Math.max(0, entry.quantity - owned)
                            : 0;

                        return (
                          <li key={entry.card.id}>
                            <button
                              type="button"
                              onClick={() => onInspectCard(entry.card)}
                              className="w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl bg-slate-900/80 border border-slate-700/70 hover:border-blue-500/70 text-left transition-colors cursor-pointer group"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span
                                  className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                                    COLOR_DOT_STYLES[entry.card.color] ??
                                    'bg-slate-500'
                                  }`}
                                />
                                {getSafeImageUrl(entry.card.imageUrl) ? (
                                  <img
                                    src={getSafeImageUrl(entry.card.imageUrl)}
                                    alt=""
                                    loading="lazy"
                                    className="w-8 h-11 object-cover rounded border border-slate-700 shrink-0"
                                  />
                                ) : (
                                  <span
                                    aria-hidden="true"
                                    className="w-8 h-11 rounded border border-slate-700 bg-slate-800 shrink-0 flex items-center justify-center text-[9px] text-slate-500"
                                  >
                                    —
                                  </span>
                                )}
                                <div className="min-w-0">
                                  <p className="text-sm font-semibold text-slate-100 group-hover:text-blue-300 truncate">
                                    {entry.card.name}
                                  </p>
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className="text-xs text-slate-400">
                                      {entry.card.cardNumber}
                                      {entry.card.level != null
                                        ? ` · Lv.${entry.card.level}`
                                        : ''}
                                    </span>
                                    <VariantBadge card={entry.card} compact />
                                    {missing > 0 && (
                                      <span
                                        title={`Tienes ${owned} de ${entry.quantity} copias de esta variante en tu colección (faltan ${missing})`}
                                        className="px-1.5 rounded bg-amber-950/80 border border-amber-600/60 text-[10px] font-semibold text-amber-300"
                                      >
                                        {owned}/{entry.quantity} · Faltan{' '}
                                        {missing}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>

                              <span className="px-2 py-0.5 rounded-md bg-slate-800 border border-slate-700 text-xs font-bold text-blue-300 shrink-0">
                                x{entry.quantity}
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Panel lateral reutilizando DeckStatsPanel */}
        <aside className="lg:col-span-4 rounded-2xl bg-slate-800/80 border border-slate-700/80 p-4 lg:sticky lg:top-6">
          <DeckStatsPanel stats={deckStats} />
        </aside>
      </div>

      {testHandOpen && (
        <TestHandModal
          deckName={deck.name}
          mainEntries={mainEntries}
          eggEntries={eggEntries}
          onClose={() => setTestHandOpen(false)}
        />
      )}
    </div>
  );
}

export default PublicDeckDetailView;
