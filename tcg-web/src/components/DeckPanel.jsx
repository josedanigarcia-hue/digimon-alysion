import { useState, useMemo, useEffect, useRef } from 'react';
import {
  MAX_EGG_CARDS,
  MAX_MAIN_CARDS,
  ALYSION_DECK_CODE_LENGTH,
} from '../hooks/useDeckBuilder';
import { computeDeckStats } from '../utils/deckStats';
import { exportDeckAsPng } from '../utils/deckImageExporter';
import DeckStatsPanel from './DeckStatsPanel';
import DeckOverwriteModal from './DeckOverwriteModal';
import DeckExportModal from './DeckExportModal';
import DeckImportModal from './DeckImportModal';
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
    <li className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#161F30] border border-[#233047] hover:border-[#00D1FF]/45 transition-colors">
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
            className="w-7 h-10 object-cover rounded shrink-0 border border-[#233047]"
          />
        ) : (
          <span
            aria-hidden="true"
            className="w-7 h-10 rounded shrink-0 border border-[#233047] bg-[#0B0F17] flex items-center justify-center text-[9px] text-slate-500"
          >
            —
          </span>
        )}
        <div className="min-w-0">
          <p className="text-sm font-medium text-slate-100 group-hover:text-[#00D1FF] truncate transition-colors">
            {card.name}
          </p>
          <div className="flex items-center gap-1.5 flex-wrap">
            <p className="font-mono-code text-[11px] text-slate-400 truncate">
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
                className="font-mono-code px-1.5 py-0.2 rounded bg-[#FF8A00]/15 border border-[#FF8A00]/50 text-[10px] font-semibold text-[#FFB347] shrink-0"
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
          className="w-6 h-6 rounded bg-[#0B0F17] hover:bg-red-600/80 border border-[#233047] text-slate-200 text-xs font-bold flex items-center justify-center transition-colors cursor-pointer"
        >
          −
        </button>
        <span className="font-mono-code w-6 text-center text-xs font-bold text-[#00D1FF]">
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
          className="w-6 h-6 rounded bg-[#0B0F17] hover:bg-[#00D1FF] border border-[#00D1FF]/45 text-[#00D1FF] hover:text-[#0B0F17] text-xs font-bold flex items-center justify-center disabled:opacity-35 disabled:hover:bg-[#0B0F17] disabled:cursor-not-allowed transition-colors cursor-pointer"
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
  catalogCards = [],
  authorUsername = null,
  activeDeck,
  savedDecks,
  eggEntries,
  mainEntries,
  eggCount,
  mainCount,
  isDeckValid,
  isAlysionCodeValid = true,
  hasUnsavedChanges = false,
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
  onAlysionDeckCodeChange,
  onSaveDeck,
  onSaveDeckAsNew,
  onToggleDeckVisibility,
  onCreateNewDeck,
  onClearDeck,
  onImportDeckEntries,
  onLoadDeck,
  onDeleteSavedDeck,
}) {
  const { t, resolveMessage } = useI18n();
  const [mobileOpen, setMobileOpen] = useState(true);
  const [savedOpen, setSavedOpen] = useState(true);
  const [activeTab, setActiveTab] = useState('list');
  const [overwriteModalOpen, setOverwriteModalOpen] = useState(false);
  const [testHandOpen, setTestHandOpen] = useState(false);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [isExportingPng, setIsExportingPng] = useState(false);
  const [pngExportError, setPngExportError] = useState(null);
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

  const handleExportPngDirect = async () => {
    if (totalCards === 0 || isExportingPng) return;
    setIsExportingPng(true);
    setPngExportError(null);
    try {
      await exportDeckAsPng({
        deckName: activeDeck.name,
        author: authorUsername,
        alysionDeckCode: activeDeck.alysionDeckCode,
        cards: [...eggEntries, ...mainEntries],
        stats: deckStats,
        t,
      });
    } catch {
      setPngExportError({ key: 'deckExport.pngExportError' });
    } finally {
      setIsExportingPng(false);
    }
  };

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
      className="digivice-panel digivice-hud rounded-xl overflow-hidden lg:sticky lg:top-6"
    >
      {/* Cabecera colapsable en móvil */}
      <button
        type="button"
        onClick={() => setMobileOpen((prev) => !prev)}
        className="w-full lg:hidden flex items-center justify-between gap-2 px-4 py-3 bg-[#161F30] border-b border-[#233047] text-left cursor-pointer"
      >
        <div className="min-w-0">
          <p className="font-display text-sm font-bold text-white truncate">
            {activeDeck.name.trim() || t('common.unnamedDeck')}
          </p>
          <p className="font-mono-code text-xs text-slate-400">
            Main {mainCount}/{MAX_MAIN_CARDS} · Eggs {eggCount}/{MAX_EGG_CARDS}
          </p>
        </div>
        <span className="text-xs font-semibold text-[#00D1FF] shrink-0">
          {mobileOpen ? t('deck.hide') : t('deck.show')}
        </span>
      </button>

      <div className={`${mobileOpen ? 'block' : 'hidden'} lg:block p-4 space-y-4`}>
        {/* Nombre editable del mazo */}
        <div>
          <div className="flex items-center justify-between gap-2 mb-1">
            <label
              htmlFor="deck-name-input"
              className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400"
            >
              {t('deck.nameLabel')}
            </label>
            <div className="flex items-center gap-1.5">
              {activeDeck.id != null && hasUnsavedChanges && (
                <span className="font-mono-code text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-950/60 text-amber-300 border border-amber-500/45">
                  {t('deck.unsavedChangesBadge')}
                </span>
              )}
              <span
                className={`font-mono-code text-[11px] font-semibold px-2 py-0.5 rounded-md border ${activeDeck.id != null
                  ? 'bg-[#FF8A00]/15 text-[#FFB347] border-[#FF8A00]/50'
                  : 'bg-[#0B0F17] text-slate-400 border-[#233047]'
                  }`}
              >
                {activeDeck.id != null
                  ? t('deck.editingBadge', { id: activeDeck.id })
                  : isAuthenticated
                    ? t('deck.unsavedBadge')
                    : t('deck.localDraftBadge')}
              </span>
            </div>
          </div>
          <input
            id="deck-name-input"
            type="text"
            value={activeDeck.name}
            onChange={(event) => onDeckNameChange(event.target.value)}
            placeholder={t('deck.namePlaceholder')}
            maxLength={100}
            className="w-full px-3 py-2 rounded-lg bg-[#0B0F17] border border-[#233047] text-sm font-semibold text-white placeholder-slate-500 focus:outline-none focus:border-[#00D1FF] transition-colors"
          />
          {hasNameChanged && (
            <p className="mt-1 text-[11px] text-[#FFB347] truncate">
              {t('deck.editingSavedHint', { name: originalDeckName })}
            </p>
          )}
        </div>

        {/* Código oficial opcional de Digimon Alysion (9 dígitos) */}
        <div>
          <div className="flex items-center justify-between gap-2 mb-1">
            <label
              htmlFor="deck-alysion-code-input"
              className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400"
            >
              {t('deck.alysionCodeLabel')}
            </label>
            <span className="font-mono-code text-[10px] text-slate-500">
              {t('deck.alysionCodeOptional')}
            </span>
          </div>
          <input
            id="deck-alysion-code-input"
            type="text"
            inputMode="numeric"
            autoComplete="off"
            maxLength={ALYSION_DECK_CODE_LENGTH}
            value={activeDeck.alysionDeckCode ?? ''}
            onChange={(event) => onAlysionDeckCodeChange?.(event.target.value)}
            onPaste={(event) => {
              const pasted = event.clipboardData?.getData('text');
              if (typeof pasted === 'string') {
                event.preventDefault();
                onAlysionDeckCodeChange?.(pasted);
              }
            }}
            placeholder={t('deck.alysionCodePlaceholder')}
            aria-invalid={!isAlysionCodeValid}
            className={`w-full px-3 py-1.5 rounded-lg bg-[#0B0F17] border font-mono-code text-sm tracking-widest text-[#00D1FF] placeholder-slate-600 focus:outline-none transition-colors ${
              isAlysionCodeValid
                ? 'border-[#233047] focus:border-[#00D1FF]'
                : 'border-red-500/70 focus:border-red-400'
            }`}
          />
          {!isAlysionCodeValid && (
            <p role="alert" className="mt-1 text-[11px] text-red-300">
              {t('deck.alysionCodeInvalid')}
            </p>
          )}
        </div>

        {/* Acciones del mazo */}
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={handleSaveButtonClick}
            disabled={isSaving || !isAlysionCodeValid}
            className="px-2.5 py-1.5 rounded-lg font-display text-xs font-bold bg-[#FF8A00] hover:bg-[#FFA02E] text-[#0B0F17] disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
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
            className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-[#161F30] hover:bg-[#1E2A40] text-slate-100 border border-[#233047] hover:border-[#00D1FF]/50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            {t('deck.newDeck')}
          </button>
          <button
            type="button"
            onClick={onClearDeck}
            disabled={totalCards === 0 || isSaving}
            title={t('deck.clearCardsTitle')}
            className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-[#0B0F17] hover:bg-red-950/70 text-slate-300 hover:text-red-200 border border-[#233047] hover:border-red-500/50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            {t('deck.clearCards')}
          </button>
        </div>

        {/* Acciones de exportación directa PNG + Texto/Simulador e Importar */}
        <div className="space-y-1.5">
          <button
            type="button"
            onClick={handleExportPngDirect}
            disabled={totalCards === 0 || isExportingPng}
            title={
              totalCards === 0
                ? t('deckExport.buttonDisabledTitle')
                : t('deckExport.exportPngTitle')
            }
            className="w-full px-3 py-1.5 rounded-lg font-display text-xs font-semibold bg-[#161F30] hover:bg-[#00D1FF]/15 text-[#00D1FF] border border-[#00D1FF]/40 hover:border-[#00D1FF]/70 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            {isExportingPng
              ? t('deckExport.exportingPng')
              : t('deckExport.exportPngButton')}
          </button>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => setExportModalOpen(true)}
              disabled={totalCards === 0}
              title={
                totalCards === 0
                  ? t('deckExport.buttonDisabledTitle')
                  : t('deckExport.textModalTitle')
              }
              className="px-2.5 py-1.5 rounded-lg font-display text-xs font-semibold bg-[#0B0F17] hover:bg-[#161F30] text-slate-200 hover:text-[#00D1FF] border border-[#233047] hover:border-[#00D1FF]/45 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              {t('deckExport.textModalButton')}
            </button>
            <button
              type="button"
              onClick={() => setImportModalOpen(true)}
              disabled={isSaving}
              title={t('deckImport.buttonTitle')}
              className="px-2.5 py-1.5 rounded-lg font-display text-xs font-semibold bg-[#0B0F17] hover:bg-[#161F30] text-slate-200 hover:text-[#00D1FF] border border-[#233047] hover:border-[#00D1FF]/45 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              {t('deckImport.button')}
            </button>
          </div>

          {pngExportError && (
            <p role="alert" className="text-[11px] text-red-300">
              {resolveMessage(pngExportError)}
            </p>
          )}
        </div>

        {/* Control de visibilidad Privado / Público y enlace compartible (solo en mazos guardados) */}
        {isAuthenticated && activeDeck.id != null && (
          <div className="rounded-xl bg-[#161F30] border border-[#233047] p-2.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                {t('deck.visibilityLabel')}
              </span>

              <div
                role="group"
                aria-label={t('deck.visibilityAria')}
                className="inline-flex rounded-lg bg-[#0B0F17] border border-[#233047] p-0.5"
              >
                <button
                  type="button"
                  disabled={isUpdatingVisibility || isSaving}
                  onClick={() => onToggleDeckVisibility?.(false)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors disabled:opacity-50 cursor-pointer ${!activeDeck.isPublic
                    ? 'bg-[#161F30] text-white border border-[#324463]'
                    : 'text-slate-400 hover:text-white border border-transparent'
                    }`}
                >
                  {t('deck.private')}
                </button>
                <button
                  type="button"
                  disabled={isUpdatingVisibility || isSaving}
                  onClick={() => onToggleDeckVisibility?.(true)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors disabled:opacity-50 cursor-pointer ${activeDeck.isPublic
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/50'
                    : 'text-slate-400 hover:text-white border border-transparent'
                    }`}
                >
                  {t('deck.public')}
                </button>
              </div>
            </div>

            {activeDeck.isPublic && activeDeck.shareCode && (
              <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[#233047]">
                <span className="text-[11px] text-emerald-300 truncate">
                  {t('deck.visibleInCommunity')}
                  {activeDeck.voteCount > 0 ? ` · ♥ ${activeDeck.voteCount}` : ''}
                </span>
                <button
                  type="button"
                  onClick={handleCopyShareLink}
                  className="px-2.5 py-1 rounded-md text-[11px] font-semibold bg-emerald-950/70 hover:bg-emerald-800/70 text-emerald-200 border border-emerald-500/50 transition-colors cursor-pointer shrink-0"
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
        <div className="rounded-xl bg-[#161F30] border border-[#233047] p-3 space-y-2.5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-400">Digi-Eggs</span>
                <span className="font-mono-code font-bold text-slate-100">
                  {eggCount}/{MAX_EGG_CARDS}
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-[#0B0F17] overflow-hidden">
                <div
                  className="h-full bg-[#00D1FF] transition-all duration-200"
                  style={{ width: `${eggProgress}%` }}
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-400">Main Deck</span>
                <span
                  className={`font-mono-code font-bold ${mainCount === MAX_MAIN_CARDS
                    ? 'text-emerald-400'
                    : 'text-slate-100'
                    }`}
                >
                  {mainCount}/{MAX_MAIN_CARDS}
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-[#0B0F17] overflow-hidden">
                <div
                  className={`h-full transition-all duration-200 ${mainCount === MAX_MAIN_CARDS
                    ? 'bg-emerald-400'
                    : 'bg-[#FF8A00]'
                    }`}
                  style={{ width: `${mainProgress}%` }}
                />
              </div>
            </div>
          </div>

          <div
            className={`text-xs font-medium px-2.5 py-1.5 rounded-lg border text-center ${isDeckValid
              ? 'bg-emerald-950/60 border-emerald-500/50 text-emerald-300'
              : 'bg-[#FF8A00]/10 border-[#FF8A00]/40 text-[#FFB347]'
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
                ? 'bg-emerald-950/35 border-emerald-600/50 text-emerald-300'
                : 'bg-[#0B0F17] border-[#FF8A00]/40 text-[#FFB347]'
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
            className="flex-1 grid grid-cols-2 rounded-lg bg-[#0B0F17] border border-[#233047] p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'list'}
              onClick={() => setActiveTab('list')}
          className={`py-1.5 rounded-md font-display text-xs font-semibold transition-colors cursor-pointer ${activeTab === 'list'
              ? 'bg-[#161F30] text-[#00D1FF] border border-[#00D1FF]/40'
              : 'text-slate-400 hover:text-white border border-transparent'
            }`}
                                  >
          {t('deck.tabList')}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'stats'}
          onClick={() => setActiveTab('stats')}
          className={`py-1.5 rounded-md font-display text-xs font-semibold transition-colors cursor-pointer ${activeTab === 'stats'
              ? 'bg-[#161F30] text-[#00D1FF] border border-[#00D1FF]/40'
              : 'text-slate-400 hover:text-white border border-transparent'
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
        className="px-3 py-2 rounded-lg font-display text-xs font-semibold bg-[#161F30] hover:bg-[#00D1FF]/15 text-[#00D1FF] border border-[#00D1FF]/45 disabled:opacity-35 disabled:hover:bg-[#161F30] disabled:cursor-not-allowed transition-colors cursor-pointer shrink-0"
      >
        {t('deck.testHand')}
      </button>
    </div>

                            {/* Contenido de la pestaña activa (scroll interno en escritorio) */ }
  <div className="space-y-4 lg:max-h-[46vh] lg:overflow-y-auto lg:pr-1">
    {activeTab === 'stats' ? (
      <DeckStatsPanel stats={deckStats} />
    ) : (
      <>
        {/* Sección Digi-Eggs */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#00D1FF]">
              Digi-Eggs
            </h3>
            <span className="font-mono-code text-xs text-slate-400">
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
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#FF8A00]">
              Main Deck
            </h3>
            <span className="font-mono-code text-xs text-slate-400">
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
                  <p className="font-mono-code text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1 px-1">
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

  {/* Mazos guardados en MySQL */ }
  <div className="pt-3 border-t border-[#233047]">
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
          className="px-2 py-0.5 rounded text-xs text-slate-400 hover:text-[#00D1FF] hover:bg-[#161F30] disabled:opacity-40 transition-colors cursor-pointer"
        >
          ↻
        </button>
      )}
    </div>

    {savedOpen && (
      <div className="mt-2.5 space-y-2 max-h-48 overflow-y-auto pr-0.5">
        {!isAuthenticated ? (
          <div className="p-3 rounded-lg bg-[#161F30] border border-[#233047] text-xs text-slate-300 space-y-2.5">
            <p className="leading-relaxed">
              {t('deck.loginToSavePrompt')}
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onOpenAuthModal('login')}
                className="px-3 py-1.5 rounded-lg font-display bg-[#FF8A00] hover:bg-[#FFA02E] text-[#0B0F17] font-bold transition-colors cursor-pointer"
              >
                {t('nav.logIn')}
              </button>
              <button
                type="button"
                onClick={() => onOpenAuthModal('register')}
                className="px-3 py-1.5 rounded-lg bg-[#0B0F17] hover:bg-[#1E2A40] text-slate-200 border border-[#233047] font-medium transition-colors cursor-pointer"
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
                  ? 'bg-[#00D1FF]/10 border-[#00D1FF]/55'
                  : 'bg-[#161F30] border-[#233047]'
                  }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <p className="font-semibold text-slate-100 truncate">
                      {deck.name}
                    </p>
                    {isCurrent && (
                      <span className="font-mono-code text-[10px] uppercase text-[#00D1FF] shrink-0">
                        {t('deck.activeTag')}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                    <p className="font-mono-code text-[11px] text-slate-400">
                      Main {counts.mainCount}/{MAX_MAIN_CARDS} · Eggs{' '}
                      {counts.eggCount}/{MAX_EGG_CARDS}
                    </p>
                    {deck.isPublic ? (
                      <span className="font-mono-code px-1.5 py-0.2 rounded bg-emerald-950/80 border border-emerald-600/60 text-[10px] font-semibold text-emerald-300">
                        {t('deck.public')}
                        {deck.voteCount > 0 ? ` · ♥ ${deck.voteCount}` : ''}
                      </span>
                    ) : (
                      <span className="px-1.5 py-0.2 rounded bg-[#0B0F17] border border-[#233047] text-[10px] font-medium text-slate-400">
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
                    className="px-2 py-1 rounded bg-[#0B0F17] hover:bg-[#00D1FF] text-slate-100 hover:text-[#0B0F17] border border-[#233047] font-medium disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                  >
                    {isLoadingThis ? '...' : t('deck.load')}
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteSavedDeck(deck.id)}
                    disabled={isBusy}
                    aria-label={t('deck.deleteDeckAria', { name: deck.name })}
                    className="px-2 py-1 rounded bg-[#0B0F17] hover:bg-red-700 text-slate-300 hover:text-white border border-[#233047] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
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
                                              </div >

    { overwriteModalOpen && (
      <DeckOverwriteModal
        originalName={originalDeckName}
        currentName={activeDeck.name}
        isSaving={isSaving}
        onCancel={() => setOverwriteModalOpen(false)}
        onSaveAsNew={handleConfirmSaveAsNew}
        onOverwrite={handleConfirmOverwrite}
      />
    )
}

{
  testHandOpen && (
    <TestHandModal
      deckName={activeDeck.name}
      mainEntries={mainEntries}
      eggEntries={eggEntries}
      onClose={() => setTestHandOpen(false)}
    />
  )
}

{
  exportModalOpen && (
    <DeckExportModal
      deckName={activeDeck.name}
      authorUsername={authorUsername}
      alysionDeckCode={activeDeck.alysionDeckCode}
      eggEntries={eggEntries}
      mainEntries={mainEntries}
      eggCount={eggCount}
      mainCount={mainCount}
      initialTab="text"
      onClose={() => setExportModalOpen(false)}
    />
  )
}

{
  importModalOpen && (
    <DeckImportModal
      catalogCards={catalogCards}
      currentTotalCards={totalCards}
      onApplyImport={(entries, importedCount) => {
        onImportDeckEntries?.(entries, importedCount);
      }}
      onClose={() => setImportModalOpen(false)}
    />
  )
}
                                            </aside >
                                          );
}

export default DeckPanel;
