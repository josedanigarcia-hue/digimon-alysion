import { useState, useEffect, useCallback } from 'react';
import {
  fetchPublicDecks,
  votePublicDeck,
  unvotePublicDeck,
} from '../services/publicDeckApi';
import { getSafeImageUrl } from '../utils/safeUrl';
import { useI18n } from '../i18n/useI18n';

const COLOR_CHIP_STYLES = {
  Red: 'bg-red-500/20 text-red-300 border-red-500/40',
  Blue: 'bg-blue-500/20 text-blue-300 border-blue-500/40',
  Yellow: 'bg-yellow-500/20 text-yellow-200 border-yellow-500/40',
  Green: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
  Black: 'bg-zinc-700/80 text-slate-200 border-slate-400/50',
  Purple: 'bg-purple-500/20 text-purple-300 border-purple-500/40',
  White: 'bg-slate-100/15 text-slate-100 border-slate-300/40',
};

const SEARCH_DEBOUNCE_MS = 300;

function formatRelativeDate(isoDate, locale) {
  if (!isoDate) return '';
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString(locale, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function CommunityView({
  isAuthenticated,
  onSelectDeck,
  onRequireAuth,
  onSessionExpired,
}) {
  const { t, locale, resolveMessage } = useI18n();
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [sort, setSort] = useState('recent');
  const [decks, setDecks] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [votingCodes, setVotingCodes] = useState(() => new Set());
  const [reloadCounter, setReloadCounter] = useState(0);

  // Debounce del buscador para evitar ráfagas de peticiones al teclear
  useEffect(() => {
    const timerId = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, SEARCH_DEBOUNCE_MS);

    return () => {
      window.clearTimeout(timerId);
    };
  }, [searchInput]);

  // Carga de mazos públicos protegida con AbortController ante respuestas desordenadas
  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;

    async function loadPublicDecks() {
      setIsLoading(true);
      setError(null);

      try {
        const data = await fetchPublicDecks({
          search: debouncedSearch,
          sort,
          signal: controller.signal,
        });
        if (!cancelled) {
          setDecks(Array.isArray(data) ? data : []);
        }
      } catch (err) {
        if (cancelled || err?.name === 'AbortError') return;
        setError(err.message || { key: 'community.errorLoadList' });
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    loadPublicDecks();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [debouncedSearch, sort, isAuthenticated, reloadCounter]);

  const handleToggleVote = useCallback(
    async (event, deck) => {
      event.stopPropagation();

      if (!isAuthenticated) {
        onRequireAuth?.({ key: 'community.requireAuthVote' });
        return;
      }

      const { shareCode, votedByMe } = deck;
      if (votingCodes.has(shareCode)) return;

      setVotingCodes((prev) => {
        const next = new Set(prev);
        next.add(shareCode);
        return next;
      });

      try {
        const result = votedByMe
          ? await unvotePublicDeck(shareCode)
          : await votePublicDeck(shareCode);

        setDecks((prev) =>
          prev.map((item) =>
            item.shareCode === shareCode
              ? {
                ...item,
                voteCount: result.voteCount,
                votedByMe: result.votedByMe,
              }
              : item
          )
        );
      } catch (err) {
        if (err.status === 401) {
          onSessionExpired?.();
        } else if (err.status === 404) {
          setDecks((prev) =>
            prev.filter((item) => item.shareCode !== shareCode)
          );
          setError({ key: 'community.noLongerPublic' });
        } else {
          setError(err.message || { key: 'community.errorVote' });
        }
      } finally {
        setVotingCodes((prev) => {
          const next = new Set(prev);
          next.delete(shareCode);
          return next;
        });
      }
    },
    [isAuthenticated, onRequireAuth, onSessionExpired, votingCodes]
  );

  const resolvedError = resolveMessage(error);

  return (
    <div className="space-y-6">
      {/* Barra de búsqueda y ordenación de Comunidad */}
      <section
        aria-label={t('community.filtersAria')}
        className="digivice-panel digivice-hud rounded-xl p-4 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3"
      >
        <div className="flex-1">
          <label htmlFor="community-search-input" className="sr-only">
            {t('community.searchLabel')}
          </label>
          <input
            id="community-search-input"
            type="text"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder={t('community.searchPlaceholder')}
            className="w-full px-4 py-2.5 rounded-lg bg-[#0B0F17] border border-[#233047] text-sm text-white placeholder-slate-500 focus:outline-none focus:border-[#00D1FF] transition-colors"
          />
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div
            role="group"
            aria-label={t('community.sortAria')}
            className="inline-flex rounded-lg bg-[#0B0F17] border border-[#233047] p-1"
          >
            <button
              type="button"
              onClick={() => setSort('recent')}
              className={`px-3 py-1.5 rounded-md font-display text-xs font-semibold transition-colors cursor-pointer ${
                sort === 'recent'
                  ? 'bg-[#161F30] text-[#00D1FF] border border-[#00D1FF]/40'
                  : 'text-slate-300 hover:text-white border border-transparent'
              }`}
            >
              {t('community.sortRecent')}
            </button>
            <button
              type="button"
              onClick={() => setSort('votes')}
              className={`px-3 py-1.5 rounded-md font-display text-xs font-semibold transition-colors cursor-pointer ${
                sort === 'votes'
                  ? 'bg-[#161F30] text-[#00D1FF] border border-[#00D1FF]/40'
                  : 'text-slate-300 hover:text-white border border-transparent'
              }`}
            >
              {t('community.sortVotes')}
            </button>
        </div>

        <button
          type="button"
          onClick={() => setReloadCounter((c) => c + 1)}
          disabled={isLoading}
          title={t('community.reloadTitle')}
          aria-label={t('community.reloadAria')}
          className="px-3 py-2 rounded-lg text-xs font-medium bg-[#0B0F17] hover:bg-[#161F30] text-slate-300 hover:text-[#00D1FF] border border-[#233047] disabled:opacity-40 transition-colors cursor-pointer"
        >
          ↻
        </button>
    </div >
      </section >

    {/* Banner de error */ }
  {
    resolvedError && (
      <div
        role="alert"
        className="flex items-start justify-between gap-3 px-4 py-3 rounded-xl bg-red-950/60 border border-red-700/70 text-red-200 text-sm"
      >
        <p>{resolvedError}</p>
        <button
          type="button"
          onClick={() => setError(null)}
          aria-label={t('deck.dismissErrorAria')}
          className="opacity-75 hover:opacity-100 font-bold cursor-pointer"
        >
          ✕
        </button>
      </div>
    )
  }

  {/* Listado */ }
  {
    isLoading ? (
      <p className="text-center text-slate-400 py-12">
        {t('community.loadingList')}
      </p>
    ) : decks.length === 0 ? (
      <div className="max-w-lg mx-auto text-center py-12 px-6 rounded-2xl bg-slate-800/60 border border-slate-700/70 space-y-3">
        <p className="text-base font-semibold text-white">
          {debouncedSearch
            ? t('community.emptySearchTitle')
            : t('community.emptyDefaultTitle')}
        </p>
        <p className="text-sm text-slate-400">
          {debouncedSearch
            ? t('community.emptySearchBody')
            : t('community.emptyDefaultBody')}
        </p>
        {debouncedSearch && (
          <button
            type="button"
            onClick={() => setSearchInput('')}
            className="px-4 py-2 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white transition-colors cursor-pointer"
          >
            {t('community.clearSearch')}
          </button>
        )}
      </div>
    ) : (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {decks.map((deck) => {
          const isVoting = votingCodes.has(deck.shareCode);
          const dateLabel = formatRelativeDate(deck.updatedAt, locale);

          return (
            <article
              key={deck.shareCode}
              onClick={() => onSelectDeck(deck.shareCode)}
              className="group bg-[#111827] border border-[#233047] hover:border-[#00D1FF]/65 rounded-xl overflow-hidden shadow-lg hover:shadow-[0_14px_30px_-16px_rgba(0,209,255,0.45)] transition-all duration-200 flex flex-col cursor-pointer"
            >
              {/* Portada del mazo */}
              <div className="relative h-44 bg-[#0B0F17] overflow-hidden">
                {getSafeImageUrl(deck.coverImageUrl) ? (
                  <img
                    src={getSafeImageUrl(deck.coverImageUrl)}
                    alt={deck.name}
                    loading="lazy"
                    className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-300"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-slate-600 text-xs">
                    {t('common.noCover')}
                  </div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-[#0B0F17]/95 via-[#0B0F17]/30 to-transparent" />

                {/* Badge discreto si el mazo incluye código oficial de Digimon Alysion */}
                {deck.alysionDeckCode && (
                  <span
                    title={t('community.alysionCodeBadgeTitle', {
                      code: deck.alysionDeckCode,
                    })}
                    className="font-mono-code absolute top-3 left-3 z-10 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-[#0B0F17]/85 text-[#FFB347] border border-[#FF8A00]/55 backdrop-blur-sm"
                  >
                    {t('community.alysionCodeBadge')}
                  </span>
                )}

                {/* Botón de voto interactivo independiente */}
                <button
                  type="button"
                  onClick={(event) => handleToggleVote(event, deck)}
                  disabled={isVoting}
                  aria-label={
                    deck.votedByMe
                      ? t('community.unvoteAria', { name: deck.name })
                      : t('community.voteAria', { name: deck.name })
                  }
                className={`font-mono-code absolute top-3 right-3 z-10 px-2.5 py-1 rounded-full text-xs font-bold border flex items-center gap-1.5 backdrop-blur-sm disabled:opacity-50 transition-colors cursor-pointer ${deck.votedByMe
                    ? 'bg-rose-600/90 text-white border-rose-400'
                    : 'bg-[#0B0F17]/85 text-slate-200 border-[#233047] hover:border-rose-400 hover:text-rose-200'
                  }`}
                  >
                <span aria-hidden="true">{deck.votedByMe ? '♥' : '♡'}</span>
                <span>{deck.voteCount}</span>
              </button>

              {/* Contadores sobre el pie de portada */}
              <div className="absolute bottom-2.5 left-3 right-3 flex items-end justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="font-display text-base font-bold text-white group-hover:text-[#00D1FF] truncate transition-colors">
                    {deck.name}
                  </h3>
                  <p className="text-xs text-slate-300 truncate">
                    {t('community.byAuthor')}{' '}
                    <span className="font-mono-code font-semibold text-[#00D1FF]">
                      @{deck.authorUsername}
                    </span>
                  </p>
                </div>
                <span className="font-mono-code px-2 py-0.5 rounded bg-[#0B0F17]/90 border border-[#233047] text-[11px] font-semibold text-slate-200 shrink-0">
                  {deck.mainCount}/50 · {deck.eggCount}/5
                </span>
              </div>
            </div>

              {/* Pie de tarjeta: colores y fecha */ }
          <div className="p-3.5 flex items-center justify-between gap-2 mt-auto">
            <div className="flex flex-wrap gap-1.5 min-w-0">
              {deck.colors?.length > 0 ? (
                deck.colors.map((color) => (
                  <span
                    key={color}
                    className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${COLOR_CHIP_STYLES[color] ??
                      'bg-slate-700/80 text-slate-200 border-slate-600'
                      }`}
                  >
                    {color}
                  </span>
                ))
              ) : (
                <span className="text-xs text-slate-500">
                  {t('community.noCards')}
                </span>
              )}
            </div>

            {dateLabel && (
              <span className="text-[11px] text-slate-400 shrink-0">
                {dateLabel}
              </span>
            )}
          </div>
            </article>
    );
  })
}
      </div >
    )
  }
    </div >
  );
}

export default CommunityView;
