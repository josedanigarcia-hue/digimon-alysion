import { useState, useMemo, useEffect, useRef } from 'react';
import { MAX_EGG_CARDS, MAX_MAIN_CARDS } from '../hooks/useDeckBuilder';
import { computeDeckStats } from '../utils/deckStats';
import DeckStatsPanel from './DeckStatsPanel';
import DeckOverwriteModal from './DeckOverwriteModal';
import TestHandModal from './TestHandModal';
import VariantBadge from './VariantBadge';
import { getSafeImageUrl } from '../utils/safeUrl';
import { useI18n } from '../i18n/useI18n';

const COLOR_DOT_STYLES = {
  Red: 'bg-red-500',
  Blue: 'bg-blue-500',
  Yellow: 'bg-yellow-400',
  Green: 'bg-emerald-500',
  Black: 'bg-slate-400',
  Purple: 'bg-purple-500',
  White: 'bg-slate-100',
};

const FEEDBACK_STYLES = {
  warning: 'bg-amber-950/70 border-amber-600/60 text-amber-200',
  success: 'bg-emerald-950/70 border-emerald-600/60 text-emerald-200',
  info: 'bg-sky-950/70 border-sky-600/60 text-sky-200',
};

function DeckEntryRow({
  entry,
  canAdd,
  addRestriction,
  ownedQuantity,
  onAddCard,
  onRemoveCard,
  onInspectCard,
}) {
  const { t, resolveMessage } = useI18n();
  const { card, quantity } = entry;
  const dotColor = COLOR_DOT_STYLES[card.color] ?? 'bg-slate-500';
  const showMissingBadge = ownedQuantity !== null && ownedQuantity < quantity;
  const missingCount = showMissingBadge ? quantity - ownedQuantity : 0;
  const resolvedRestriction = resolveMessage(addRestriction);

  return (
    <li className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-slate-900/80 border border-slate-700/70 hover:border-slate-600 transition-colors">
      <button
        type="button"
        onClick={() => onInspectCard(card)}
        className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer group"
        title={t('catalog.inspectAria', { name: card.name })}
      >
        <span
          className={`w-2.5 h-2.5 rounded-full shrink-0 ${dotColor}`}
          aria-hidden="true"
        />
        {getSafeImageUrl(card.imageUrl) ? (
          <img
            src={getSafeImageUrl(card.imageUrl)}
            alt=""
            loading="lazy"
            className="w-7 h-10 object-cover rounded shrink-0 border border-slate-700"
          />
        ) : (
          <span
            aria-hidden="true"
            className="w-7 h-10 rounded shrink-0 border border-slate-700 bg-slate-800 flex items-center justify-center text-[9px] text-slate-500"
          >
            —
          </span>
        )}
        <div className="min-w-0">
          <p className="text-sm font-medium text-slate-100 group-hover:text-blue-300 truncate transition-colors">
            {card.name}
          </p>
          <div className="flex items-center gap-1.5 flex-wrap">
            <p className="font-display text-xs text-slate-400 truncate">
              {card.cardNumber}
              {card.level != null ? ` · Lv.${card.level}` : ''}
            </p>
            <VariantBadge card={card} compact />
            {showMissingBadge && (
              <span
                title={t('deck.missingVariantTooltip', {
                  owned: ownedQuantity,
                  qty: quantity,
                  missing: missingCount,
                })}
                className="px-1.5 py-0.2 rounded bg-amber-950/80 border border-amber-600/60 text-[10px] font-semibold text-amber-300 shrink-0"
              >
                {t('deck.missingVariantShort', {
                  owned: ownedQuantity,
                  qty: quantity,
                  missing: missingCount,
                })}
              </span>
            )}
          </div>
        </div>
      </button>

      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={() => onRemoveCard(card.id)}
          aria-label={t('catalog.removeCopyAria', { name: card.name })}
          className="w-6 h-6 rounded bg-slate-800 hover:bg-red-600/80 border border-slate-600 text-slate-200 text-xs font-bold flex items-center justify-center transition-colors cursor-pointer"
        >
          −
        </button>
        <span className="font-display w-6 text-center text-xs font-bold text-blue-300">
          x{quantity}
        </span>
        <button
          type="button"
          onClick={() => onAddCard(card)}
          disabled={!canAdd}
          title={
            resolvedRestriction || t('catalog.addCopyAria', { name: card.name })
          }
          aria-label={t('catalog.addCopyAria', { name: card.name })}
          className="w-6 h-6 rounded bg-slate-800 hover:bg-blue-600 border border-slate-600 text-slate-200 text-xs font-bold flex items-center justify-center disabled:opacity-35 disabled:hover:bg-slate-800 disabled:cursor-not-allowed transition-colors cursor-pointer"
        >
          +
        </button>
      </div>
    </li>
  );
}

function DeckPanel({
  isAuthenticated,
  isLoadingCollection,
  getOwnedQuantity,
  activeDeck,
  savedDecks,
  eggEntries,
  mainEntries,
  eggCount,
  mainCount,
  isDeckValid,
  isLoadingDecks,
  loadingDeckId,
  isSaving,
  isUpdatingVisibility,
  deletingDeckId,
  apiError,
  feedback,
  onDismissError,
  onDismissFeedback,
  onReloadDecks,
  onOpenAuthModal,
  canAddCard,
  getAddRestriction,
  getDeckCounts,
  onAddCard,
  onRemoveCard,
  onInspectCard,
  onDeckNameChange,
  onSaveDeck,
  onSaveDeckAsNew,
  onToggleDeckVisibility,
  onCreateNewDeck,
  onClearDeck,
  onLoadDeck,
  onDeleteSavedDeck,
}) {
  const { t, resolveMessage } = useI18n();
  const [mobileOpen, setMobileOpen] = useState(true);
  const [savedOpen, setSavedOpen] = useState(true);
  const [activeTab, setActiveTab] = useState('list');
  const [overwriteModalOpen, setOverwriteModalOpen] = useState(false);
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

  const handleCopyShareLink = async () => {
    if (!activeDeck.shareCode) return;
    const shareUrl = `${window.location.origin}/?deck=${encodeURIComponent(
      activeDeck.shareCode
    )}`;

    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopyFeedback({ key: 'deck.linkCopied' });
    } catch {
      setCopyFeedback({ key: 'deck.linkCopyError' });
    }

    if (copyTimerRef.current) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopyFeedback(null);
    }, 2500);
  };

  const savedOriginalDeck = useMemo(
    () =>
      activeDeck.id == null
        ? null
        : savedDecks.find((deck) => deck.id === activeDeck.id) ?? null,
    [activeDeck.id, savedDecks]
  );

  const originalDeckName = savedOriginalDeck?.name ?? activeDeck.name;
  const hasNameChanged =
    savedOriginalDeck != null &&
    activeDeck.name.trim() !== savedOriginalDeck.name.trim();

  const handleSaveButtonClick = () => {
    if (isAuthenticated && activeDeck.id != null) {
      setOverwriteModalOpen(true);
      return;
    }
    onSaveDeck();
  };

  const handleConfirmOverwrite = async () => {
    await onSaveDeck();
    setOverwriteModalOpen(false);
  };

  const handleConfirmSaveAsNew = async () => {
    await onSaveDeckAsNew();
    setOverwriteModalOpen(false);
  };

  // Estadísticas del mazo memoizadas para evitar recálculos ante renders ajenos
  const deckStats = useMemo(
    () => computeDeckStats([...eggEntries, ...mainEntries]),
    [eggEntries, mainEntries]
  );

  // Agrupa el Main Deck por tipo manteniendo el orden Digimon -> Tamer -> Option
  const mainGroups = useMemo(() => {
    const groupsMap = new Map();
    for (const entry of mainEntries) {
      const type = entry.card.cardType || t('common.others');
      if (!groupsMap.has(type)) {
        groupsMap.set(type, { type, total: 0, entries: [] });
      }
      const group = groupsMap.get(type);
      group.entries.push(entry);
      group.total += entry.quantity;
    }
    return [...groupsMap.values()];
  }, [mainEntries, t]);

  const totalCards = eggCount + mainCount;
  const mainProgress = Math.min((mainCount / MAX_MAIN_CARDS) * 100, 100);
  const eggProgress = Math.min((eggCount / MAX_EGG_CARDS) * 100, 100);

  // Cruce con la colección del usuario (solo visible cuando está autenticado y la colección cargó)
  const showCollectionCheck = isAuthenticated && !isLoadingCollection;
  const totalMissingCopies = useMemo(() => {
    if (!showCollectionCheck || !getOwnedQuantity) return 0;

    let missing = 0;
    for (const entry of eggEntries) {
      missing += Math.max(0, entry.quantity - getOwnedQuantity(entry.card.id));
    }
    for (const entry of mainEntries) {
      missing += Math.max(0, entry.quantity - getOwnedQuantity(entry.card.id));
    }
    return missing;
  }, [showCollectionCheck, getOwnedQuantity, eggEntries, mainEntries]);

  const resolvedApiError = resolveMessage(apiError);
  const resolvedFeedback = resolveMessage(feedback);
  const cardUnit =
    totalCards === 1 ? t('common.cardSingular') : t('common.cardPlural');

  return (
    <aside
      aria-label={t('deck.panelAria')}
      className="bg-slate-800/90 border border-slate-700/80 rounded-xl shadow-xl overflow-hidden lg:sticky lg:top-6"
    >
      {/* Cabecera colapsable en móvil */}
      <button
        type="button"
        onClick={() => setMobileOpen((prev) => !prev)}
        className="w-full lg:hidden flex items-center justify-between gap-2 px-4 py-3 bg-slate-900/70 border-b border-slate-700 text-left cursor-pointer"
      >
        <div className="min-w-0">
          <p className="text-sm font-bold text-white truncate">
            {activeDeck.name.trim() || t('common.unnamedDeck')}
          </p>
          <p className="font-display text-xs text-slate-400">
            Main {mainCount}/{MAX_MAIN_CARDS} · Eggs {eggCount}/{MAX_EGG_CARDS}
          </p>
        </div>
        <span className="text-xs font-medium text-blue-400 shrink-0">
          {mobileOpen ? t('deck.hide') : t('deck.show')}
        </span>
      </button>

      <div className={`${mobileOpen ? 'block' : 'hidden'} lg:block p-4 space-y-4`}>
        {/* Nombre editable del mazo */}
        <div>
          <div className="flex items-center justify-between gap-2 mb-1">
            <label
              htmlFor="deck-name-input"
              className="block text-xs font-medium uppercase tracking-wider text-slate-400"
            >
              {t('deck.nameLabel')}
            </label>
            <span
              className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${activeDeck.id != null
                  ? 'bg-amber-950/60 text-amber-300 border-amber-600/60'
                  : 'bg-slate-900 text-slate-400 border-slate-700'
                }`}
            >
              {activeDeck.id != null
                ? t('deck.editingBadge', { id: activeDeck.id })
                : isAuthenticated
                  ? t('deck.unsavedBadge')
                  : t('deck.localDraftBadge')}
            </span>
          </div>
          <input
            id="deck-name-input"
            type="text"
            value={activeDeck.name}
            onChange={(event) => onDeckNameChange(event.target.value)}
            placeholder={t('deck.namePlaceholder')}
            maxLength={100}
            className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-sm font-semibold text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 transition-colors"
          />
          {hasNameChanged && (
            <p className="mt-1 text-[11px] text-amber-300/90 truncate">
              {t('deck.editingSavedHint', { name: originalDeckName })}
            </p>
          )}
        </div>

        {/* Acciones del mazo */}
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={handleSaveButtonClick}
            disabled={isSaving}
            className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white disabled:opacity-50 disabled:cursor-wait transition-colors cursor-pointer"
          >
            {isSaving
              ? t('deck.saving')
              : activeDeck.id != null
                ? t('deck.update')
                : t('deck.save')}
          </button>
          <button
            type="button"
            onClick={onCreateNewDeck}
            disabled={isSaving}
            title={t('deck.newDeckTitle')}
            className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-700 hover:bg-slate-600 text-slate-100 border border-slate-600 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            {t('deck.newDeck')}
          </button>
          <button
            type="button"
            onClick={onClearDeck}
            disabled={totalCards === 0 || isSaving}
            title={t('deck.clearCardsTitle')}
            className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-red-900/60 text-slate-200 hover:text-red-200 border border-slate-600 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            {t('deck.clearCards')}
          </button>
        </div>

        {/* Control de visibilidad Privado / Público y enlace compartible (solo en mazos guardados) */}
        {isAuthenticated && activeDeck.id != null && (
          <div className="rounded-xl bg-slate-900/80 border border-slate-700/80 p-2.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                {t('deck.visibilityLabel')}
              </span>

              <div
                role="group"
                aria-label={t('deck.visibilityAria')}
                className="inline-flex rounded-lg bg-slate-950 border border-slate-700 p-0.5"
              >
                <button
                  type="button"
                  disabled={isUpdatingVisibility || isSaving}
                  onClick={() => onToggleDeckVisibility?.(false)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors disabled:opacity-50 cursor-pointer ${
                    !activeDeck.isPublic
                      ? 'bg-slate-700 text-white shadow'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {t('deck.private')}
                </button>
                <button
                  type="button"
                  disabled={isUpdatingVisibility || isSaving}
                  onClick={() => onToggleDeckVisibility?.(true)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors disabled:opacity-50 cursor-pointer ${
                    activeDeck.isPublic
                      ? 'bg-emerald-600 text-white shadow'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {t('deck.public')}
                </button>
              </div>
            </div>

            {activeDeck.isPublic && activeDeck.shareCode && (
              <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-800">
                <span className="text-[11px] text-emerald-300 truncate">
                  {t('deck.visibleInCommunity')}
                  {activeDeck.voteCount > 0 ? ` · ♥ ${activeDeck.voteCount}` : ''}
                </span>
                <button
                  type="button"
                  onClick={handleCopyShareLink}
                  className="px-2.5 py-1 rounded-md text-[11px] font-semibold bg-emerald-950/70 hover:bg-emerald-800/70 text-emerald-200 border border-emerald-600/60 transition-colors cursor-pointer shrink-0"
                >
                  {copyFeedback ? resolveMessage(copyFeedback) : t('deck.copyLink')}
                </button>
              </div>
            )}
          </div>
        )}

        {/* Error de API / Validación del servidor */}
        {resolvedApiError && (
          <div
            role="alert"
            className="flex items-start justify-between gap-2 px-3 py-2 rounded-lg border bg-red-950/70 border-red-700/70 text-red-200 text-xs"
          >
            <div className="space-y-1">
              <p>{resolvedApiError}</p>
              <button
                type="button"
                onClick={onReloadDecks}
                className="underline text-red-300 hover:text-white cursor-pointer"
              >
                {t('deck.retryConnection')}
              </button>
            </div>
            <button
              type="button"
              onClick={onDismissError}
              aria-label={t('deck.dismissErrorAria')}
              className="opacity-75 hover:opacity-100 font-bold cursor-pointer"
            >
              ✕
            </button>
          </div>
        )}

        {/* Aviso discreto (límite alcanzado / guardado / cargado) */}
        {feedback && resolvedFeedback && (
          <div
            role="status"
            className={`flex items-start justify-between gap-2 px-3 py-2 rounded-lg border text-xs ${FEEDBACK_STYLES[feedback.type] ?? FEEDBACK_STYLES.info
              }`}
          >
            <span>{resolvedFeedback}</span>
            <button
              type="button"
              onClick={onDismissFeedback}
              aria-label={t('deck.dismissFeedbackAria')}
              className="opacity-75 hover:opacity-100 font-bold cursor-pointer"
            >
              ✕
            </button>
          </div>
        )}

        {/* Contadores e indicador visual de validez */}
        <div className="rounded-xl bg-slate-900/80 border border-slate-700/80 p-3 space-y-2.5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-400">Digi-Eggs</span>
                <span className="font-display font-bold text-slate-100">
                  {eggCount}/{MAX_EGG_CARDS}
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-cyan-400 transition-all duration-200"
                  style={{ width: `${eggProgress}%` }}
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-400">Main Deck</span>
                <span
                  className={`font-display font-bold ${mainCount === MAX_MAIN_CARDS
                      ? 'text-emerald-400'
                      : 'text-slate-100'
                    }`}
                >
                  {mainCount}/{MAX_MAIN_CARDS}
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className={`h-full transition-all duration-200 ${mainCount === MAX_MAIN_CARDS
                      ? 'bg-emerald-500'
                      : 'bg-blue-500'
                    }`}
                  style={{ width: `${mainProgress}%` }}
                />
              </div>
            </div>
          </div>

          <div
            className={`text-xs font-medium px-2.5 py-1.5 rounded-lg border text-center ${isDeckValid
                ? 'bg-emerald-950/60 border-emerald-600/60 text-emerald-300'
                : 'bg-amber-950/40 border-amber-700/50 text-amber-200'
              }`}
          >
            {isDeckValid
              ? t('deck.validDeck')
              : t('deck.missingMainCards', {
                  count: MAX_MAIN_CARDS - mainCount,
                })}
          </div>

          {/* Resumen de sinergia con la colección (solo con sesión activa) */}
          {showCollectionCheck && totalCards > 0 && (
            <div
              className={`text-xs font-medium px-2.5 py-1.5 rounded-lg border flex items-center justify-center gap-1.5 text-center ${totalMissingCopies === 0
                  ? 'bg-emerald-950/35 border-emerald-700/50 text-emerald-300'
                  : 'bg-slate-800/90 border-amber-500/40 text-amber-200'
                }`}
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 20 20"
                fill="currentColor"
                className="w-3.5 h-3.5 shrink-0 opacity-85"
                aria-hidden="true"
              >
                <path d="M5.127 3.502 5.25 3.5h9.5c.041 0 .082 0 .123.002A2.251 2.251 0 0 0 12.75 2h-5.5a2.25 2.25 0 0 0-2.123 1.502ZM1 10.25A2.25 2.25 0 0 1 3.25 8h13.5A2.25 2.25 0 0 1 19 10.25v5.5A2.25 2.25 0 0 1 16.75 18H3.25A2.25 2.25 0 0 1 1 15.75v-5.5ZM3.25 6.5c-.04 0-.082 0-.123.002A2.25 2.25 0 0 1 5.25 5h9.5c.98 0 1.814.627 2.123 1.502a3.819 3.819 0 0 0-.123-.002H3.25Z" />
              </svg>
              <span>
                {totalMissingCopies === 0
                  ? t('deck.collectionComplete', { total: totalCards })
                  : t('deck.collectionMissing', {
                      missing: totalMissingCopies,
                      total: totalCards,
                      unit: cardUnit,
                    })}
              </span>
            </div>
          )}
        </div>

        {/* Selector de pestaña: Lista / Estadísticas + acceso compacto a Probar mano */}
        <div className="flex items-center gap-2">
          <div
            role="tablist"
            aria-label={t('deck.viewTabsAria')}
            className="flex-1 grid grid-cols-2 rounded-lg bg-slate-900 border border-slate-700/80 p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'list'}
              onClick={() => setActiveTab('list')}
              className={`py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === 'list'
                  ? 'bg-blue-600 text-white shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {t('deck.tabList')}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'stats'}
              onClick={() => setActiveTab('stats')}
              className={`py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === 'stats'
                  ? 'bg-blue-600 text-white shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {t('deck.tabStats')}
            </button>
          </div>

          <button
            type="button"
            onClick={() => setTestHandOpen(true)}
            disabled={mainCount < 5}
            title={
              mainCount < 5
                ? t('deck.testHandDisabledTitle')
                : t('deck.testHandTitle')
            }
            className="px-3 py-2 rounded-lg text-xs font-semibold bg-indigo-600/90 hover:bg-indigo-500 text-white border border-indigo-400/50 disabled:opacity-35 disabled:hover:bg-indigo-600/90 disabled:cursor-not-allowed transition-colors cursor-pointer shrink-0"
          >
            {t('deck.testHand')}
          </button>
        </div>

        {/* Contenido de la pestaña activa (scroll interno en escritorio) */}
        <div className="space-y-4 lg:max-h-[46vh] lg:overflow-y-auto lg:pr-1">
          {activeTab === 'stats' ? (
            <DeckStatsPanel stats={deckStats} />
          ) : (
            <>
              {/* Sección Digi-Eggs */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-cyan-400">
                    Digi-Eggs
                  </h3>
                  <span className="font-display text-xs text-slate-400">
                    {eggCount}/{MAX_EGG_CARDS}
                  </span>
                </div>

                {eggEntries.length === 0 ? (
                  <p className="text-xs text-slate-500 italic px-1">
                    {t('deck.noEggs')}
                  </p>
                ) : (
                  <ul className="space-y-1.5">
                    {eggEntries.map((entry) => (
                      <DeckEntryRow
                        key={entry.card.id}
                        entry={entry}
                        canAdd={canAddCard(entry.card)}
                        addRestriction={
                          getAddRestriction ? getAddRestriction(entry.card) : null
                        }
                        ownedQuantity={
                          showCollectionCheck && getOwnedQuantity
                            ? getOwnedQuantity(entry.card.id)
                            : null
                        }
                        onAddCard={onAddCard}
                        onRemoveCard={onRemoveCard}
                        onInspectCard={onInspectCard}
                      />
                    ))}
                  </ul>
                )}
              </div>

              {/* Sección Main Deck agrupada por tipo y ordenada por nivel */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-blue-400">
                    Main Deck
                  </h3>
                  <span className="font-display text-xs text-slate-400">
                    {mainCount}/{MAX_MAIN_CARDS}
                  </span>
                </div>

                {mainGroups.length === 0 ? (
                  <p className="text-xs text-slate-500 italic px-1">
                    {t('deck.noMainCards')}
                  </p>
                ) : (
                  <div className="space-y-3">
                    {mainGroups.map((group) => (
                      <div key={group.type}>
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1 px-1">
                          {group.type} ({group.total})
                        </p>
                        <ul className="space-y-1.5">
                          {group.entries.map((entry) => (
                            <DeckEntryRow
                              key={entry.card.id}
                              entry={entry}
                              canAdd={canAddCard(entry.card)}
                              addRestriction={
                                getAddRestriction
                                  ? getAddRestriction(entry.card)
                                  : null
                              }
                              ownedQuantity={
                                showCollectionCheck && getOwnedQuantity
                                  ? getOwnedQuantity(entry.card.id)
                                  : null
                              }
                              onAddCard={onAddCard}
                              onRemoveCard={onRemoveCard}
                              onInspectCard={onInspectCard}
                            />
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Mazos guardados en MySQL */}
        <div className="pt-3 border-t border-slate-700/80">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setSavedOpen((prev) => !prev)}
              className="flex-1 flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-300 hover:text-white cursor-pointer"
            >
              <span>
                {t('deck.savedDecks')}
                {isAuthenticated ? ` (${savedDecks.length})` : ''}
              </span>
              <span>{savedOpen ? '▲' : '▼'}</span>
            </button>

            {isAuthenticated && (
              <button
                type="button"
                onClick={onReloadDecks}
                disabled={isLoadingDecks}
                title={t('deck.reloadDecksTitle')}
                aria-label={t('deck.reloadDecksAria')}
                className="px-2 py-0.5 rounded text-xs text-slate-400 hover:text-white hover:bg-slate-700 disabled:opacity-40 transition-colors cursor-pointer"
              >
                ↻
              </button>
            )}
          </div>

          {savedOpen && (
            <div className="mt-2.5 space-y-2 max-h-48 overflow-y-auto pr-0.5">
              {!isAuthenticated ? (
                <div className="p-3 rounded-lg bg-slate-900/80 border border-slate-700/80 text-xs text-slate-300 space-y-2.5">
                  <p className="leading-relaxed">
                    {t('deck.loginToSavePrompt')}
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenAuthModal('login')}
                      className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold transition-colors cursor-pointer"
                    >
                      {t('nav.logIn')}
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenAuthModal('register')}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-600 font-medium transition-colors cursor-pointer"
                    >
                      {t('deck.createAccount')}
                    </button>
                  </div>
                </div>
              ) : isLoadingDecks ? (
                <p className="text-xs text-slate-400 italic">
                  {t('deck.loadingDecks')}
                </p>
              ) : savedDecks.length === 0 ? (
                <p className="text-xs text-slate-500 italic">
                  {t('deck.noSavedDecks')}
                </p>
              ) : (
                savedDecks.map((deck) => {
                  const counts = getDeckCounts(deck);
                  const isCurrent = deck.id === activeDeck.id;
                  const isLoadingThis = loadingDeckId === deck.id;
                  const isDeletingThis = deletingDeckId === deck.id;
                  const isBusy = isLoadingThis || isDeletingThis || isSaving;

                  return (
                    <div
                      key={deck.id}
                      className={`p-2.5 rounded-lg border text-xs flex items-center justify-between gap-2 ${isCurrent
                          ? 'bg-blue-950/40 border-blue-600/60'
                          : 'bg-slate-900/70 border-slate-700/70'
                        }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <p className="font-semibold text-slate-100 truncate">
                            {deck.name}
                          </p>
                          {isCurrent && (
                            <span className="text-[10px] uppercase text-blue-400 shrink-0">
                              {t('deck.activeTag')}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                          <p className="font-display text-[11px] text-slate-400">
                            Main {counts.mainCount}/{MAX_MAIN_CARDS} · Eggs{' '}
                            {counts.eggCount}/{MAX_EGG_CARDS}
                          </p>
                          {deck.isPublic ? (
                            <span className="px-1.5 py-0.2 rounded bg-emerald-950/80 border border-emerald-700/60 text-[10px] font-semibold text-emerald-300">
                              {t('deck.public')}
                              {deck.voteCount > 0 ? ` · ♥ ${deck.voteCount}` : ''}
                            </span>
                          ) : (
                            <span className="px-1.5 py-0.2 rounded bg-slate-800 border border-slate-700 text-[10px] font-medium text-slate-400">
                              {t('deck.private')}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => onLoadDeck(deck.id)}
                          disabled={isBusy}
                          className="px-2 py-1 rounded bg-slate-700 hover:bg-blue-600 text-slate-100 font-medium disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                        >
                          {isLoadingThis ? '...' : t('deck.load')}
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteSavedDeck(deck.id)}
                          disabled={isBusy}
                          aria-label={t('deck.deleteDeckAria', { name: deck.name })}
                          className="px-2 py-1 rounded bg-slate-800 hover:bg-red-700 text-slate-300 hover:text-white border border-slate-600 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                        >
                          {isDeletingThis ? '...' : t('deck.delete')}
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      </div>

      {overwriteModalOpen && (
        <DeckOverwriteModal
          originalName={originalDeckName}
          currentName={activeDeck.name}
          isSaving={isSaving}
          onCancel={() => setOverwriteModalOpen(false)}
          onSaveAsNew={handleConfirmSaveAsNew}
          onOverwrite={handleConfirmOverwrite}
        />
      )}

      {testHandOpen && (
        <TestHandModal
          deckName={activeDeck.name}
          mainEntries={mainEntries}
          eggEntries={eggEntries}
          onClose={() => setTestHandOpen(false)}
        />
      )}
    </aside>
  );
}

export default DeckPanel;
