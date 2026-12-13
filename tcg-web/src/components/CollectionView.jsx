import { useState, useMemo } from 'react';
import {
  MIN_COLLECTION_QTY,
  MAX_COLLECTION_QTY,
  PLAYSET_QTY,
  computeCollectionStats,
} from '../hooks/useCollection';
import {
  buildExportPayload,
  downloadCollectionJson,
} from '../utils/collectionExportImport';
import CollectionImportModal from './CollectionImportModal';
import VariantBadge from './VariantBadge';
import CardThumbnailImage from './CardThumbnailImage';
import { groupSetsByCategory, isUnknownRarity } from '../utils/setOrder';
import {
  getVariantFoilClass,
  matchesCollectionScope,
} from '../utils/cardVariants';
import { useI18n } from '../i18n/useI18n';

const SET_CATEGORY_ACCENTS = {
  boosters: 'bg-[#00D1FF]',
  starters: 'bg-[#FF8A00]',
  promos: 'bg-violet-400',
};

const STATUS_OPTIONS = [
  { id: 'all', labelKey: 'collection.statusAll' },
  { id: 'owned', labelKey: 'collection.statusOwned' },
  { id: 'missing', labelKey: 'collection.statusMissing' },
  { id: 'playset', labelKey: 'collection.statusPlayset' },
];

function BinderCard({ card, ownedQuantity, onSetQuantity, onInspectCard }) {
  const { t } = useI18n();
  const [isEditing, setIsEditing] = useState(false);
  const [draftValue, setDraftValue] = useState('');

  const isOwned = ownedQuantity > 0;
  const isPlayset = ownedQuantity >= PLAYSET_QTY;
  const foilClass = getVariantFoilClass(card);

  const commitDraftValue = (rawValue) => {
    const trimmed = rawValue.trim();
    if (trimmed === '') {
      onSetQuantity(card.id, MIN_COLLECTION_QTY);
      return;
    }

    const parsed = Number.parseInt(trimmed, 10);
    if (Number.isNaN(parsed)) {
      return;
    }

    const clamped = Math.min(
      MAX_COLLECTION_QTY,
      Math.max(MIN_COLLECTION_QTY, parsed)
    );
    onSetQuantity(card.id, clamped);
  };

  const handleInputFocus = (event) => {
    setIsEditing(true);
    setDraftValue(String(ownedQuantity));
    event.target.select();
  };

  const handleInputChange = (event) => {
    const nextRaw = event.target.value;
    // Permite vaciar temporalmente el campo o escribir dígitos sin enviar peticiones inválidas
    if (nextRaw === '') {
      setDraftValue('');
      return;
    }
    if (!/^\d+$/.test(nextRaw)) {
      return;
    }

    const parsed = Number.parseInt(nextRaw, 10);
    const clamped = Math.min(MAX_COLLECTION_QTY, parsed);
    setDraftValue(String(clamped));
    onSetQuantity(card.id, clamped);
  };

  const handleInputBlur = () => {
    commitDraftValue(draftValue);
    setIsEditing(false);
  };

  const handleInputKeyDown = (event) => {
    if (event.key === 'Enter') {
      event.currentTarget.blur();
    } else if (event.key === 'Escape') {
      setIsEditing(false);
      setDraftValue(String(ownedQuantity));
      event.currentTarget.blur();
    }
  };

  const handleDecrement = () => {
    setIsEditing(false);
    if (ownedQuantity > MIN_COLLECTION_QTY) {
      onSetQuantity(card.id, ownedQuantity - 1);
    }
  };

  const handleIncrement = () => {
    setIsEditing(false);
    if (ownedQuantity < MAX_COLLECTION_QTY) {
      onSetQuantity(card.id, ownedQuantity + 1);
    }
  };

  return (
    <div
      onContextMenu={(event) => {
        event.preventDefault();
        onInspectCard(card);
      }}
      className={`relative bg-[#111827] rounded-xl overflow-hidden shadow-md border transition-all duration-200 flex flex-col ${
        isPlayset
          ? 'border-emerald-400/75 ring-1 ring-emerald-400/25'
          : isOwned
            ? 'border-[#00D1FF]/70 ring-1 ring-[#00D1FF]/20'
            : 'border-[#233047] hover:border-[#324463]'
      }`}
    >
      {/* Botón de detalle (lupa) */}
      <button
        type="button"
        onClick={() => onInspectCard(card)}
        title={t('catalog.inspectTitle')}
        aria-label={t('catalog.inspectAria', { name: card.name })}
        className="absolute top-2 left-2 z-10 w-7 h-7 rounded-full bg-[#0B0F17]/90 hover:bg-[#00D1FF] text-slate-200 hover:text-[#0B0F17] border border-[#233047] flex items-center justify-center shadow transition-colors cursor-pointer"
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

      {/* Badge de copias / playset */}
      {isOwned && (
        <span
          className={`font-mono-code absolute top-2 right-2 z-10 px-2 py-0.5 rounded-md text-xs font-bold shadow-md border ${
            isPlayset
              ? 'bg-emerald-500 text-[#0B0F17] border-emerald-300'
              : 'bg-[#00D1FF] text-[#0B0F17] border-[#7CE8FF]'
          }`}
        >
          {isPlayset ? `✓ x${ownedQuantity}` : `x${ownedQuantity}`}
        </span>
      )}

{/* Arte de la carta: atenuada en 0 copias y color completo al tener >= 1 */ }
<button
  type="button"
  onClick={handleIncrement}
  title={
    isOwned
      ? t('collection.cardAddAnotherTitle', { name: card.name })
      : t('collection.cardMarkOwnedTitle', { name: card.name })
  }
  className="text-left focus:outline-none group cursor-pointer"
>
  <div className={`relative overflow-hidden bg-[#0B0F17] ${foilClass}`}>
    <CardThumbnailImage
      imageUrl={card.imageUrl}
      alt={card.name}
      className={`w-full h-auto transition-all duration-300 group-hover:scale-[1.03] ${isOwned
        ? 'opacity-100 grayscale-0'
        : 'opacity-45 grayscale group-hover:opacity-75 group-hover:grayscale-[35%]'
        }`}
    />
    <VariantBadge
      card={card}
      compact
      className="absolute bottom-2 left-2 z-10"
    />
  </div>
  <div className="px-2 pt-2 pb-1 text-center">
    <p
      className={`text-sm font-semibold truncate ${isOwned ? 'text-white' : 'text-slate-400'
        }`}
    >
      {card.name}
    </p>
    <p className="font-mono-code text-[11px] text-slate-400 truncate">
      {card.cardNumber} · {card.color}
      {!isUnknownRarity(card.rarity)
        ? ` · ${card.rarity.toUpperCase()}`
        : ''}
    </p>
  </div>
</button>

{/* Controles rápidos -, input numérico editable y + */ }
<div className="mt-auto px-2 pb-2 pt-1.5 flex items-center gap-1.5">
  <button
    type="button"
    onClick={handleDecrement}
    disabled={ownedQuantity <= MIN_COLLECTION_QTY}
    aria-label={t('collection.cardDecrementAria', { name: card.name })}
    className="w-8 py-1 rounded-lg bg-[#161F30] hover:bg-red-600/80 text-slate-200 hover:text-white border border-[#233047] text-sm font-bold disabled:opacity-30 disabled:hover:bg-[#161F30] disabled:cursor-not-allowed transition-colors cursor-pointer"
  >
    −
  </button>

  <input
    type="text"
    inputMode="numeric"
    aria-label={t('collection.cardQuantityAria', { name: card.name })}
    value={isEditing ? draftValue : String(ownedQuantity)}
    onFocus={handleInputFocus}
    onChange={handleInputChange}
    onBlur={handleInputBlur}
    onKeyDown={handleInputKeyDown}
    className="font-mono-code flex-1 min-w-0 py-1 px-1 text-center rounded-lg bg-[#0B0F17] border border-[#233047] text-sm font-bold text-white focus:outline-none focus:border-[#00D1FF] transition-colors"
  />

  <button
    type="button"
    onClick={handleIncrement}
    disabled={ownedQuantity >= MAX_COLLECTION_QTY}
    aria-label={t('collection.cardIncrementAria', { name: card.name })}
    className="w-8 py-1 rounded-lg bg-[#161F30] hover:bg-[#00D1FF] text-[#00D1FF] hover:text-[#0B0F17] border border-[#00D1FF]/45 text-sm font-bold disabled:opacity-35 disabled:hover:bg-[#161F30] disabled:cursor-not-allowed transition-colors cursor-pointer"
  >
    +
  </button>
</div>
  </div >
  );
}

function CollectionView({
  allCards,
  filteredCards,
  binderScope = 'base',
  onChangeBinderScope,
  activeSetCode,
  onSelectSet,
  isAuthenticated,
  collection,
  hasActiveCatalogFilters,
  onClearCatalogFilters,
  onInspectCard,
  onOpenAuthModal,
}) {
  const { t, resolveMessage } = useI18n();
  const [statusFilter, setStatusFilter] = useState('all');
  const [setsExpanded, setSetsExpanded] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);

  const {
    quantitiesByCardId,
    isLoading,
    isImporting,
    error,
    stats: fullCatalogStats,
    getOwnedQuantity,
    setCardQuantity,
    importCollection,
    reloadCollection,
    dismissError,
  } = collection;

  // Ámbito del Binder en 3 niveles: Set Base (NORMAL), + Alt-Arts, Master Completo
  const scopedAllCards = useMemo(
    () => allCards.filter((card) => matchesCollectionScope(card, binderScope)),
    [allCards, binderScope]
  );

  const scopedFilteredCards = useMemo(
    () =>
      filteredCards.filter((card) => matchesCollectionScope(card, binderScope)),
    [filteredCards, binderScope]
  );

  // Progreso global y por expansión respetando el toggle Set Base / Master Set
  const globalStats = useMemo(
    () => computeCollectionStats(scopedAllCards, quantitiesByCardId),
    [scopedAllCards, quantitiesByCardId]
  );

  // Métricas dinámicas calculadas sobre FilterBar + toggle Set Base / Master Set
  const filteredStats = useMemo(() => {
    let ownedUniqueCount = 0;
    let totalCopiesCount = 0;
    let playsetsCount = 0;

    for (const card of scopedFilteredCards) {
      const owned = getOwnedQuantity(card.id);
      if (owned > 0) {
        ownedUniqueCount += 1;
        totalCopiesCount += owned;
      }
      if (owned >= PLAYSET_QTY) {
        playsetsCount += 1;
      }
    }

    const totalCardsCount = scopedFilteredCards.length;
    const completionPercent =
      totalCardsCount > 0
        ? Math.round((ownedUniqueCount / totalCardsCount) * 100)
        : 0;

    return {
      ownedUniqueCount,
      totalCardsCount,
      completionPercent,
      totalCopiesCount,
      playsetsCount,
    };
  }, [scopedFilteredCards, getOwnedQuantity]);

  const activeSetSummary = useMemo(() => {
    if (!activeSetCode) return null;
    return (
      globalStats.setProgress.find((s) => s.setCode === activeSetCode) ?? null
    );
  }, [globalStats.setProgress, activeSetCode]);

  const groupedSetProgress = useMemo(
    () => groupSetsByCategory(globalStats.setProgress),
    [globalStats.setProgress]
  );

  const { visibleCards, statusCounts } = useMemo(() => {
    const counts = {
      all: scopedFilteredCards.length,
      owned: 0,
      missing: 0,
      playset: 0,
    };

    const result = [];
    for (const card of scopedFilteredCards) {
      const qty = getOwnedQuantity(card.id);
      if (qty > 0) counts.owned += 1;
      else counts.missing += 1;
      if (qty >= PLAYSET_QTY) counts.playset += 1;

      if (
        statusFilter === 'all' ||
        (statusFilter === 'owned' && qty > 0) ||
        (statusFilter === 'missing' && qty === 0) ||
        (statusFilter === 'playset' && qty >= PLAYSET_QTY)
      ) {
        result.push(card);
      }
    }

    return { visibleCards: result, statusCounts: counts };
  }, [scopedFilteredCards, getOwnedQuantity, statusFilter]);

  const hasAnyOwnedCard = fullCatalogStats.ownedUniqueCount > 0;

  const handleExportJson = () => {
    const payload = buildExportPayload(allCards, quantitiesByCardId);
    downloadCollectionJson(payload);
  };

  const handleToggleSetCard = (setCode) => {
    if (!onSelectSet) return;
    onSelectSet(activeSetCode === setCode ? '' : setCode);
  };

  if (!isAuthenticated) {
    return (
      <section className="digivice-panel digivice-hud max-w-2xl mx-auto mt-8 p-6 sm:p-8 rounded-2xl text-center space-y-5">
        <div className="w-12 h-12 mx-auto rounded-xl bg-[#00D1FF]/12 border border-[#00D1FF]/40 flex items-center justify-center text-[#00D1FF]">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 24 24"
            fill="currentColor"
            className="w-6 h-6"
            aria-hidden="true"
          >
            <path d="M5.625 3.75a2.625 2.625 0 1 0 0 5.25h12.75a2.625 2.625 0 0 0 0-5.25H5.625ZM3.75 11.25a.75.75 0 0 0 0 1.5h16.5a.75.75 0 0 0 0-1.5H3.75ZM3 15.75a.75.75 0 0 1 .75-.75h16.5a.75.75 0 0 1 0 1.5H3.75a.75.75 0 0 1-.75-.75ZM3.75 18.75a.75.75 0 0 0 0 1.5h16.5a.75.75 0 0 0 0-1.5H3.75Z" />
          </svg>
        </div>

        <div className="space-y-2">
          <h2 className="font-display text-2xl font-bold text-white">
            {t('collection.guestTitle')}
          </h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            {t('collection.guestBody')}
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
          <button
            type="button"
            onClick={() => onOpenAuthModal('login')}
            className="px-5 py-2.5 rounded-xl font-display text-sm font-bold bg-[#FF8A00] hover:bg-[#FFA02E] text-[#0B0F17] shadow-[0_0_16px_-6px_rgba(255,138,0,0.7)] transition-colors cursor-pointer"
          >
            {t('nav.logIn')}
          </button>
          <button
            type="button"
            onClick={() => onOpenAuthModal('register')}
            className="px-5 py-2.5 rounded-xl text-sm font-semibold bg-[#161F30] hover:bg-[#1E2A40] text-slate-100 border border-[#233047] hover:border-[#00D1FF]/55 transition-colors cursor-pointer"
          >
            {t('collection.createFreeAccount')}
          </button>
        </div>
      </section>
    );
  }

  const resolvedError = resolveMessage(error);

  return (
    <div className="space-y-6">
      {/* Panel de progreso dinámico + acciones Export/Import + expansiones agrupadas por categoría */}
      <section
        aria-label={t('collection.summaryAria')}
        className="digivice-panel digivice-hud rounded-xl p-4 sm:p-5 space-y-4"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-lg font-bold text-white">
                {t('collection.progressTitle')}
              </h2>
              <span
                className={`font-mono-code px-2.5 py-0.5 rounded-md text-[11px] font-semibold border ${
                  binderScope === 'master'
                    ? 'bg-violet-500/15 text-violet-200 border-violet-400/50'
                    : binderScope === 'alt_arts'
                      ? 'bg-[#FF8A00]/15 text-[#FFB347] border-[#FF8A00]/50'
                      : 'bg-[#0B0F17] text-slate-300 border-[#233047]'
                }`}
              >
                {binderScope === 'master'
                  ? t('collection.scopeMaster')
                  : binderScope === 'alt_arts'
                    ? t('collection.scopeAltArts')
                    : t('collection.scopeBase')}
              </span>
            {hasActiveCatalogFilters && (
              <span className="px-2.5 py-0.5 rounded-md text-[11px] font-semibold bg-[#00D1FF]/12 text-[#00D1FF] border border-[#00D1FF]/40">
                {t('collection.filteredBadge')}
              </span>
            )}
          </div>

          {hasActiveCatalogFilters ? (
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
              <span>
                {t('collection.globalLabel')}{' '}
                <span className="font-mono-code text-slate-200">
                  {t('collection.globalStats', {
                    owned: globalStats.ownedUniqueCount,
                    total: globalStats.totalCardsCount,
                    percent: globalStats.completionPercent,
                    copies: globalStats.totalCopiesCount,
                  })}
                </span>
              </span>
              <button
                type="button"
                onClick={onClearCatalogFilters}
                className="text-[#00D1FF] hover:underline cursor-pointer"
              >
                {t('filters.clearFilters')}
              </button>
            </div>
          ) : (
            <p className="text-xs text-slate-400">
              {t('collection.quickHint')}
            </p>
          )}
        </div>

        {/* Selector de 3 niveles (Set Base / + Alt-Arts / Master Completo) + Exportar / Importar / Sincronizar */}
        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label={t('collection.scopeAria')}
            className="inline-flex flex-wrap rounded-lg bg-[#0B0F17] border border-[#233047] p-0.5"
          >
            {[
              {
                id: 'base',
                labelKey: 'collection.scopeBase',
                titleKey: 'collection.scopeBaseTitle',
                activeClass:
                  'bg-[#161F30] text-[#00D1FF] border border-[#00D1FF]/45',
              },
              {
                id: 'alt_arts',
                labelKey: 'collection.scopeAltArts',
                titleKey: 'collection.scopeAltArtsTitle',
                activeClass:
                  'bg-[#FF8A00]/15 text-[#FFB347] border border-[#FF8A00]/55',
              },
              {
                id: 'master',
                labelKey: 'collection.scopeMaster',
                titleKey: 'collection.scopeMasterTitle',
                activeClass:
                  'bg-violet-500/20 text-violet-200 border border-violet-400/55',
              },
            ].map((option) => {
              const isSelected = binderScope === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={isSelected}
                  title={t(option.titleKey)}
                  onClick={() => onChangeBinderScope?.(option.id)}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                    isSelected
                      ? option.activeClass
                      : 'text-slate-400 hover:text-white border border-transparent'
                  }`}
                >
                  {t(option.labelKey)}
                </button>
              );
            })}
          </div>

      <button
        type="button"
        onClick={handleExportJson}
        disabled={!hasAnyOwnedCard}
        title={
          !hasAnyOwnedCard
            ? t('collection.exportDisabledTitle')
            : t('collection.exportTitle')
        }
        className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#161F30] hover:bg-[#1E2A40] text-slate-200 hover:text-[#00D1FF] border border-[#233047] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
      >
        {t('collection.exportJson')}
      </button>
      <button
        type="button"
        onClick={() => setImportModalOpen(true)}
        disabled={isImporting}
        className="px-3 py-1.5 rounded-lg font-display text-xs font-bold bg-[#FF8A00] hover:bg-[#FFA02E] text-[#0B0F17] disabled:opacity-50 transition-colors cursor-pointer"
      >
        {t('collection.import')}
      </button>
      <button
        type="button"
        onClick={reloadCollection}
        disabled={isLoading || isImporting}
        className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[#0B0F17] hover:bg-[#161F30] text-slate-300 hover:text-[#00D1FF] border border-[#233047] disabled:opacity-40 transition-colors cursor-pointer"
      >
        {isLoading ? t('collection.syncing') : t('collection.sync')}
      </button>
          </div>
        </div>

        {/* Métricas dinámicas sobre las cartas filtradas en FilterBar */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-xl bg-[#161F30] border border-[#233047] p-3.5 space-y-2">
            <div className="flex items-baseline justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                {hasActiveCatalogFilters
                  ? t('collection.uniqueCardsFiltered')
                  : t('collection.uniqueCards')}
              </span>
              <span className="font-mono-code text-sm font-bold text-[#00D1FF]">
                {filteredStats.completionPercent}%
              </span>
            </div>
            <p className="font-mono-code text-xl font-bold text-white">
              {filteredStats.ownedUniqueCount}{' '}
              <span className="text-sm font-normal text-slate-400">
                / {filteredStats.totalCardsCount}
              </span>
            </p>
            <div className="h-2 rounded-full bg-[#0B0F17] overflow-hidden border border-[#233047]/80">
              <div
                className="h-full bg-[#00D1FF] transition-all duration-300"
                style={{ width: `${filteredStats.completionPercent}%` }}
              />
              </div>
            </div>

                <div className="rounded-xl bg-[#161F30] border border-[#233047] p-3.5 flex flex-col justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    {hasActiveCatalogFilters
                      ? t('collection.totalCopiesFiltered')
                      : t('collection.totalCopies')}
                  </span>
                    <p className="font-mono-code text-2xl font-bold text-white mt-1">
                      {filteredStats.totalCopiesCount}
                    </p>
                    <p className="text-xs text-slate-400 mt-1">
                      {t('collection.totalCopiesSub')}
                    </p>
                </div>

                    <div className="rounded-xl bg-[#161F30] border border-[#233047] p-3.5 flex flex-col justify-between">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                        {hasActiveCatalogFilters
                          ? t('collection.playsetsFiltered')
                          : t('collection.playsets')}
                      </span>
                        <p className="font-mono-code text-2xl font-bold text-emerald-400 mt-1">
                          {filteredStats.playsetsCount}
                        </p>
                        <p className="text-xs text-slate-400 mt-1">
                          {t('collection.playsetsSub')}
                        </p>
                    </div>
                </div >

    {/* Bloque de Progreso por expansión agrupado por categorías */ }
  {
    groupedSetProgress.length > 0 && (
      <div className="pt-2 border-t border-[#233047] space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-lg bg-[#0B0F17]/90 border border-[#233047] px-3.5 py-2.5">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300 min-w-0">
            <span className="font-display font-semibold text-white">
              {t('collection.expansionsTitle', {
                count: globalStats.setProgress.length,
              })}
            </span>
            {activeSetSummary ? (
              <span className="font-mono-code px-2 py-0.5 rounded-md bg-[#00D1FF]/12 border border-[#00D1FF]/40 text-[#00D1FF] truncate">
                {t('collection.activeSetBadge', {
                  code: activeSetSummary.setCode,
                  owned: activeSetSummary.ownedUnique,
                  total: activeSetSummary.totalCards,
                  percent: activeSetSummary.percent,
                })}
              </span>
            ) : (
              <span className="text-slate-400">
                {t('collection.expansionsHint')}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => setSetsExpanded((prev) => !prev)}
            aria-expanded={setsExpanded}
            className="self-start sm:self-auto px-3 py-1 rounded-lg text-xs font-semibold bg-[#161F30] hover:bg-[#1E2A40] text-[#00D1FF] border border-[#233047] hover:border-[#00D1FF]/50 transition-colors cursor-pointer shrink-0"
          >
            {setsExpanded
              ? t('collection.hideSets')
              : t('collection.showSets')}
          </button>
        </div>

        {setsExpanded && (
          <div className="max-h-[26rem] overflow-y-auto pr-1 space-y-4">
            {groupedSetProgress.map((category) => {
              const setUnit =
                category.items.length === 1
                  ? t('filters.setSingular')
                  : t('filters.setPlural');
              const cardUnit =
                category.totalCards === 1
                  ? t('common.cardSingular')
                  : t('common.cardPlural');
              const accentBar =
                SET_CATEGORY_ACCENTS[category.id] ?? 'bg-slate-400';

              return (
                <div key={category.id} className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-[#233047]/80">
                    <div className="flex items-center gap-2">
                      <span
                        aria-hidden="true"
                        className={`w-1.5 h-4 rounded-full ${accentBar}`}
                      />
                      <h3 className="font-display text-xs font-bold uppercase tracking-wider text-slate-200">
                        {t(category.labelKey)}
                      </h3>
                    </div>
                    <span className="font-mono-code text-[11px] px-2 py-0.5 rounded bg-[#0B0F17] border border-[#233047] text-slate-300">
                      {t('collection.categorySummary', {
                        sets: category.items.length,
                        setUnit,
                        owned: category.ownedCards,
                        total: category.totalCards,
                        cardUnit,
                      })}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {category.items.map((setItem) => {
                      const isSelectedSet = activeSetCode === setItem.setCode;
                      return (
                        <button
                          key={setItem.setCode}
                          type="button"
                          onClick={() => handleToggleSetCard(setItem.setCode)}
                          title={
                            isSelectedSet
                              ? t('collection.clearSetFilterTitle', {
                                code: setItem.setCode,
                              })
                              : t('collection.applySetFilterTitle', {
                                code: setItem.setCode,
                              })
                          }
                          className={`text-left rounded-lg border p-3 space-y-1.5 transition-colors cursor-pointer ${isSelectedSet
                            ? 'bg-[#00D1FF]/10 border-[#00D1FF] ring-1 ring-[#00D1FF]/35'
                            : 'bg-[#161F30] border-[#233047] hover:border-[#00D1FF]/50'
                            }`}
                        >
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-semibold text-slate-100 truncate">
                              <span className="font-mono-code text-[#00D1FF]">
                                {setItem.setCode}
                              </span>
                              {setItem.setName ? ` — ${setItem.setName}` : ''}
                            </span>
                            <span className="font-mono-code font-bold text-[#00D1FF] shrink-0">
                              {setItem.percent}%
                            </span>
                          </div>
                          <div className="h-1.5 rounded-full bg-[#0B0F17] overflow-hidden">
                            <div
                              className={`h-full transition-all duration-300 ${setItem.percent === 100
                                ? 'bg-emerald-400'
                                : 'bg-[#00D1FF]'
                                }`}
                              style={{ width: `${setItem.percent}%` }}
                            />
                          </div>
                          <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
                            <span className="font-mono-code">
                              {t('collection.setProgressMeta', {
                                owned: setItem.ownedUnique,
                                total: setItem.totalCards,
                                playsets: setItem.playsets,
                              })}
                            </span>
                            <span className="text-[#00D1FF] font-medium">
                              {isSelectedSet
                                ? t('collection.filteredTag')
                                : t('collection.filterTag')}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    )
  }
      </section >

    {/* Banner de error si falla la sincronización */ }
  {
    resolvedError && (
      <div
        role="alert"
        className="flex items-start justify-between gap-3 px-4 py-3 rounded-xl bg-red-950/60 border border-red-700/70 text-red-200 text-sm"
      >
        <div className="space-y-1">
          <p>{resolvedError}</p>
          <button
            type="button"
            onClick={reloadCollection}
            className="text-xs underline text-red-300 hover:text-white cursor-pointer"
          >
            {t('collection.retryLoad')}
          </button>
        </div>
        <button
          type="button"
          onClick={dismissError}
          aria-label={t('collection.dismissErrorAria')}
          className="opacity-75 hover:opacity-100 font-bold cursor-pointer"
        >
          ✕
        </button>
      </div>
    )
  }

  {/* Selector de estado de colección */ }
  <div className="flex flex-wrap items-center justify-between gap-3">
    <div
      role="group"
      aria-label={t('collection.statusAria')}
      className="flex flex-wrap gap-2"
    >
      {STATUS_OPTIONS.map((option) => {
        const isActive = statusFilter === option.id;
        return (
          <button
            key={option.id}
            type="button"
            onClick={() => setStatusFilter(option.id)}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${isActive
              ? 'bg-[#161F30] text-[#00D1FF] border-[#00D1FF]/60 shadow'
              : 'bg-[#111827] text-slate-300 border-[#233047] hover:bg-[#161F30] hover:text-white'
              }`}
          >
            {t(option.labelKey)}{' '}
            <span
              className={`font-mono-code ml-1 ${isActive ? 'text-[#00D1FF]' : 'text-slate-400'
                }`}
            >
              ({statusCounts[option.id]})
            </span>
          </button>
        );
      })}
    </div>

    <p className="text-xs text-slate-400">
      {t('collection.showingBinder')}{' '}
      <span className="font-mono-code font-semibold text-[#00D1FF]">
        {visibleCards.length}
      </span>{' '}
      {visibleCards.length === 1
        ? t('common.cardSingular')
        : t('common.cardPlural')}{' '}
      {t('collection.inBinder')}
    </p>
  </div>

  {/* Grid del Binder */ }
  {
    isLoading && globalStats.totalCopiesCount === 0 ? (
      <p className="text-center text-slate-400 py-10">
        {t('collection.loadingBinder')}
      </p>
    ) : visibleCards.length === 0 ? (
      <div className="text-center text-slate-400 py-12 space-y-3">
        <p>{t('collection.emptyBinder')}</p>
        <div className="flex flex-wrap justify-center gap-2">
          {statusFilter !== 'all' && (
            <button
              type="button"
              onClick={() => setStatusFilter('all')}
              className="px-4 py-2 rounded-lg text-sm font-medium bg-[#161F30] hover:bg-[#1E2A40] text-white border border-[#233047] transition-colors cursor-pointer"
            >
              {t('collection.showAllInBinder')}
            </button>
          )}
          {hasActiveCatalogFilters && (
            <button
              type="button"
              onClick={onClearCatalogFilters}
              className="px-4 py-2 rounded-lg text-sm font-semibold bg-[#161F30] hover:bg-[#1E2A40] text-[#00D1FF] border border-[#00D1FF]/45 transition-colors cursor-pointer"
            >
              {t('collection.clearCardFilters')}
            </button>
          )}
        </div>
      </div>
    ) : (
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
        {visibleCards.map((card) => (
          <BinderCard
            key={card.id}
            card={card}
            ownedQuantity={getOwnedQuantity(card.id)}
            onSetQuantity={setCardQuantity}
            onInspectCard={onInspectCard}
          />
        ))}
      </div>
    )
  }

  {
    importModalOpen && (
      <CollectionImportModal
        catalogCards={allCards}
        isImporting={isImporting}
        onImport={importCollection}
        onClose={() => setImportModalOpen(false)}
      />
    )
  }
    </div >
                            );
}

export default CollectionView;
