import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import FilterBar, { NO_LEVEL_VALUE } from './components/FilterBar';
import CardDetailModal from './components/CardDetailModal';
import CardCatalog from './components/CardCatalog';
import DeckPanel from './components/DeckPanel';
import CollectionView from './components/CollectionView';
import CommunityView from './components/CommunityView';
import PublicDeckDetailView from './components/PublicDeckDetailView';
import AuthModal from './components/AuthModal';
import BrandLogo from './components/BrandLogo';
import Footer from './components/Footer';
import { useDeckBuilder } from './hooks/useDeckBuilder';
import { useCollection, computeCollectionStats } from './hooks/useCollection';
import { useAuth } from './context/useAuth';
import { useI18n } from './i18n/useI18n';
import { apiUrl } from './config/api';
import { compareSetCodes } from './utils/setOrder';
import {
  ALT_ART_VARIANT_CATEGORIES,
  SHINY_VARIANT_CATEGORIES,
  compareCardVariants,
  getVariantCategory,
  matchesCollectionScope,
} from './utils/cardVariants';

const INITIAL_FILTERS = {
  search: '',
  color: '',
  cardType: '',
  level: '',
  rarity: '',
  setCode: '',
  variantType: '',
  includeAltArts: true,
};

const RARITY_ORDER = ['c', 'u', 'r', 'sr', 'sec', 'p', 'unknown'];
const TYPE_ORDER = ['Digi-Egg', 'Digimon', 'Tamer', 'Option'];

function sortByPredefinedOrder(values, predefinedOrder, caseInsensitive = false) {
  return [...values].sort((a, b) => {
    const keyA = caseInsensitive ? a.toLowerCase() : a;
    const keyB = caseInsensitive ? b.toLowerCase() : b;
    const indexA = predefinedOrder.indexOf(keyA);
    const indexB = predefinedOrder.indexOf(keyB);

    if (indexA !== -1 && indexB !== -1) return indexA - indexB;
    if (indexA !== -1) return -1;
    if (indexB !== -1) return 1;
    return a.localeCompare(b);
  });
}

function getShareCodeFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const code = params.get('deck');
  return code && code.trim() ? code.trim() : null;
}

function App() {
  const { user, isAuthenticated, isCheckingAuth, logout, clearSession } = useAuth();
  const { lang, setLang, t, resolveMessage } = useI18n();

  const [cards, setCards] = useState([]);
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  // Selector de 3 niveles de Mi Colección: 'base' (NORMAL) | 'alt_arts' (+ Alt-Arts) | 'master' (Master Completo)
  const [binderScope, setBinderScope] = useState('base');
  const [selectedShareCode, setSelectedShareCode] = useState(() =>
    getShareCodeFromUrl()
  );
  const [viewMode, setViewMode] = useState(() =>
    getShareCodeFromUrl() ? 'community' : 'gallery'
  );
  const [selectedCardId, setSelectedCardId] = useState(null);
  const [authModalState, setAuthModalState] = useState({
    open: false,
    tab: 'login',
    notice: null,
  });
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const resetCollectionRef = useRef(null);

  const openAuthModal = useCallback((tab = 'login', notice = null) => {
    setAuthModalState({ open: true, tab, notice });
  }, []);

  const closeAuthModal = useCallback(() => {
    setAuthModalState((prev) => ({ ...prev, open: false, notice: null }));
  }, []);

  const handleSessionExpired = useCallback(() => {
    clearSession();
    resetCollectionRef.current?.();
    openAuthModal('login', { key: 'nav.sessionExpiredNotice' });
  }, [clearSession, openAuthModal]);

  const handleRequireAuth = useCallback(
    (message) => {
      openAuthModal('login', message);
    },
    [openAuthModal]
  );

  const deckBuilder = useDeckBuilder(cards, {
    isAuthenticated,
    onSessionExpired: handleSessionExpired,
    onRequireAuth: handleRequireAuth,
  });

  // Instanciado en App para compartir estado entre CollectionView y DeckPanel sin cortar debounces
  const collection = useCollection(cards, {
    isAuthenticated,
    onSessionExpired: handleSessionExpired,
  });

  useEffect(() => {
    resetCollectionRef.current = collection.resetCollection;
  }, [collection.resetCollection]);

  // Sincronización con los botones Atrás / Adelante del navegador para ?deck=<shareCode>
  useEffect(() => {
    const handlePopState = () => {
      const urlShareCode = getShareCodeFromUrl();
      setSelectedShareCode(urlShareCode);
      if (urlShareCode) {
        setViewMode('community');
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
    };
  }, []);

  const clearDeckParamFromUrl = useCallback(() => {
    if (getShareCodeFromUrl()) {
      window.history.pushState({}, '', window.location.pathname);
    }
  }, []);

  const handleSelectViewMode = useCallback(
    (nextMode) => {
      clearDeckParamFromUrl();
      setSelectedShareCode(null);
      setViewMode(nextMode);
    },
    [clearDeckParamFromUrl]
  );

  const handleOpenPublicDeck = useCallback((shareCode) => {
    const encoded = encodeURIComponent(shareCode);
    const nextUrl = `${window.location.pathname}?deck=${encoded}`;
    window.history.pushState({ deck: shareCode }, '', nextUrl);
    setSelectedShareCode(shareCode);
    setViewMode('community');
  }, []);

  const handleBackToCommunity = useCallback(() => {
    clearDeckParamFromUrl();
    setSelectedShareCode(null);
    setViewMode('community');
  }, [clearDeckParamFromUrl]);

  const handleClonedPublicDeck = useCallback(
    (clonedDto) => {
      deckBuilder.applyClonedDeck(clonedDto);
      clearDeckParamFromUrl();
      setSelectedShareCode(null);
      setViewMode('builder');
    },
    [deckBuilder, clearDeckParamFromUrl]
  );

  const handleLogout = useCallback(async () => {
    setIsLoggingOut(true);
    try {
      await logout();
    } finally {
      deckBuilder.resetForLogout();
      collection.resetCollection();
      setIsLoggingOut(false);
    }
  }, [logout, deckBuilder, collection]);

  // Se ejecuta una vez al cargar la página para pedir las cartas a Spring Boot
  useEffect(() => {
    fetch(apiUrl('/api/cards'))
      .then((res) => {
        if (!res.ok) {
          throw new Error(`Error HTTP ${res.status}`);
        }
        return res.json();
      })
      .then((data) => {
        setCards(Array.isArray(data) ? data : []);
        setError(null);
      })
      .catch((err) => {
        console.error('Error conectando con la API:', err);
        setError({ key: 'nav.loadCardsError' });
      })
      .finally(() => {
        setLoading(false);
      });
  }, []);

  // Opciones dinámicas calculadas a partir de las cartas cargadas
  const filterOptions = useMemo(() => {
    const colorSet = new Set();
    const typeSet = new Set();
    const levelSet = new Set();
    const rarityMap = new Map();
    const setsMap = new Map();
    let hasNullLevel = false;

    for (const card of cards) {
      if (card.color) colorSet.add(card.color);
      if (card.cardType) typeSet.add(card.cardType);

      if (card.level === null || card.level === undefined) {
        hasNullLevel = true;
      } else {
        levelSet.add(card.level);
      }

      if (card.rarity) {
        const normalizedRarity = card.rarity.toLowerCase();
        if (!rarityMap.has(normalizedRarity)) {
          rarityMap.set(normalizedRarity, normalizedRarity);
        }
      }

      if (card.setCode) {
        const existingSet = setsMap.get(card.setCode);
        if (existingSet) {
          existingSet.cardCount += 1;
        } else {
          setsMap.set(card.setCode, {
            setCode: card.setCode,
            setName: card.setName ?? '',
            cardCount: 1,
          });
        }
      }
    }

    return {
      colors: [...colorSet].sort((a, b) => a.localeCompare(b)),
      types: sortByPredefinedOrder(typeSet, TYPE_ORDER),
      levels: [...levelSet].sort((a, b) => a - b),
      hasNullLevel,
      rarities: sortByPredefinedOrder(rarityMap.values(), RARITY_ORDER, true),
      sets: [...setsMap.values()].sort((a, b) =>
        compareSetCodes(a.setCode, b.setCode)
      ),
    };
  }, [cards]);

  // Filtro base combinable (sin Alternate Arts para mantener independientes Galería/Builder y Binder)
  const baseFilteredCards = useMemo(() => {
    const query = filters.search.trim().toLowerCase();

    return cards.filter((card) => {
      if (query) {
        const matchesName = (card.name ?? '').toLowerCase().includes(query);
        const matchesNumber = (card.cardNumber ?? '').toLowerCase().includes(query);
        if (!matchesName && !matchesNumber) return false;
      }

      if (filters.color && card.color !== filters.color) {
        return false;
      }

      if (filters.cardType && card.cardType !== filters.cardType) {
        return false;
      }

      if (filters.level) {
        const isNullLevel = card.level === null || card.level === undefined;
        if (filters.level === NO_LEVEL_VALUE) {
          if (!isNullLevel) return false;
        } else if (isNullLevel || String(card.level) !== filters.level) {
          return false;
        }
      }

      if (
        filters.rarity &&
        (card.rarity ?? '').toLowerCase() !== filters.rarity.toLowerCase()
      ) {
        return false;
      }

      if (filters.setCode && card.setCode !== filters.setCode) {
        return false;
      }

      if (filters.variantType && getVariantCategory(card) !== filters.variantType) {
        return false;
      }

      return true;
    });
  }, [cards, filters]);

  const catalogFilteredCards = useMemo(
    () =>
      filters.includeAltArts || (filters.variantType && filters.variantType !== 'NORMAL')
        ? baseFilteredCards
        : baseFilteredCards.filter((card) => !card.isAltArt),
    [baseFilteredCards, filters.includeAltArts, filters.variantType]
  );

  const binderScopeCards = useMemo(
    () => cards.filter((card) => matchesCollectionScope(card, binderScope)),
    [cards, binderScope]
  );

  const binderFilteredCards = useMemo(
    () =>
      baseFilteredCards.filter((card) =>
        matchesCollectionScope(card, binderScope)
      ),
    [baseFilteredCards, binderScope]
  );

  const binderHeaderStats = useMemo(
    () =>
      computeCollectionStats(binderScopeCards, collection.quantitiesByCardId),
    [binderScopeCards, collection.quantitiesByCardId]
  );

  const hasActiveSharedFilters =
    filters.search !== '' ||
    filters.color !== '' ||
    filters.cardType !== '' ||
    filters.level !== '' ||
    filters.rarity !== '' ||
    filters.setCode !== '' ||
    filters.variantType !== '';

  const hasActiveCatalogFilters =
    viewMode === 'collection'
      ? hasActiveSharedFilters
      : hasActiveSharedFilters || !filters.includeAltArts;

  const modalNavigationCards =
    viewMode === 'collection' ? binderFilteredCards : catalogFilteredCards;

  // Busca siempre la carta real en cards (permite alternar a variantes ocultas por filtro)
  const selectedCard = useMemo(() => {
    if (selectedCardId === null) return null;
    return cards.find((card) => card.id === selectedCardId) ?? null;
  }, [cards, selectedCardId]);

  // Navegación ← / →: intenta primero por card.id y hace fallback por cardNumber si esa variante está oculta
  const selectedIndex = useMemo(() => {
    if (selectedCardId === null) return -1;
    const exactIndex = modalNavigationCards.findIndex(
      (card) => card.id === selectedCardId
    );
    if (exactIndex >= 0) return exactIndex;
    if (!selectedCard?.cardNumber) return -1;
    return modalNavigationCards.findIndex(
      (card) => card.cardNumber === selectedCard.cardNumber
    );
  }, [modalNavigationCards, selectedCardId, selectedCard]);

  // Variantes disponibles del mismo cardNumber en el catálogo completo (Normal primero, luego Alt Arts)
  const selectedCardVariants = useMemo(() => {
    if (!selectedCard?.cardNumber) return [];
    const targetNumber = selectedCard.cardNumber.trim().toUpperCase();
    return cards
      .filter(
        (card) =>
          card.cardNumber &&
          card.cardNumber.trim().toUpperCase() === targetNumber
      )
      .sort(compareCardVariants);
  }, [cards, selectedCard]);

  const isSelectedInFiltered = selectedIndex >= 0;
  const hasPrev = isSelectedInFiltered && selectedIndex > 0;
  const hasNext =
    isSelectedInFiltered && selectedIndex < modalNavigationCards.length - 1;

  const handleFilterChange = (field, value) => {
    setFilters((prev) => {
      // Coherencia entre el desplegable de variante y el checkbox "Incluir variantes":
      // elegir una variante específica activa automáticamente includeAltArts para no mostrar 0 cartas.
      if (field === 'variantType') {
        const nextInclude =
          value && value !== 'NORMAL' ? true : prev.includeAltArts;
        return { ...prev, variantType: value, includeAltArts: nextInclude };
      }
      if (field === 'includeAltArts' && !value) {
        const nextVariant =
          prev.variantType && prev.variantType !== 'NORMAL'
            ? ''
            : prev.variantType;
        return { ...prev, includeAltArts: false, variantType: nextVariant };
      }
      return { ...prev, [field]: value };
    });

    // En Mi Colección, si se selecciona una variante concreta en FilterBar, amplía el ámbito para no contradecirse
    if (field === 'variantType' && viewMode === 'collection') {
      if (SHINY_VARIANT_CATEGORIES.has(value)) {
        setBinderScope('master');
      } else if (ALT_ART_VARIANT_CATEGORIES.has(value)) {
        setBinderScope((prev) => (prev === 'base' ? 'alt_arts' : prev));
      }
    }
  };

  const handleClearFilters = () => {
    setFilters(INITIAL_FILTERS);
  };

  const handleInspectCard = useCallback((card) => {
    setSelectedCardId(card.id);
  }, []);

  const handleSelectVariant = useCallback((variantCard) => {
    if (variantCard?.id != null) {
      setSelectedCardId(variantCard.id);
    }
  }, []);

  const handleCloseModal = useCallback(() => {
    setSelectedCardId(null);
  }, []);

  const handlePrevCard = useCallback(() => {
    if (selectedIndex > 0) {
      setSelectedCardId(modalNavigationCards[selectedIndex - 1].id);
    }
  }, [modalNavigationCards, selectedIndex]);

  const handleNextCard = useCallback(() => {
    if (selectedIndex >= 0 && selectedIndex < modalNavigationCards.length - 1) {
      setSelectedCardId(modalNavigationCards[selectedIndex + 1].id);
    }
  }, [modalNavigationCards, selectedIndex]);

  const totalDeckCards = deckBuilder.mainCount + deckBuilder.eggCount;
  const resolvedError = resolveMessage(error);

  return (
    <div className="min-h-screen flex flex-col text-slate-100 p-4 sm:p-6">
      <header className="w-full max-w-7xl mx-auto mb-6 pb-4 border-b border-[#233047] flex flex-col lg:flex-row justify-between items-center gap-4">
        <div className="flex items-center justify-center lg:justify-start">
          <BrandLogo />
        </div>

        {/* Navegación tipo terminal, idioma EN | ES y controles de cuenta */}
        <div className="w-full lg:w-auto flex flex-wrap items-center justify-center lg:justify-end gap-2.5 sm:gap-3">
          <nav
            aria-label={t('nav.viewModeAria')}
            className="inline-flex flex-wrap justify-center rounded-xl bg-[#111827] border border-[#233047] p-1 shadow-md"
          >
            <button
              type="button"
              onClick={() => handleSelectViewMode('gallery')}
              className={`relative px-3.5 py-2 rounded-lg font-display text-sm font-semibold transition-colors cursor-pointer ${viewMode === 'gallery'
                ? 'bg-[#161F30] text-[#00D1FF] shadow-inner after:content-[""] after:absolute after:left-2.5 after:right-2.5 after:bottom-0.5 after:h-[2px] after:rounded-full after:bg-[#00D1FF]'
                : 'text-slate-300 hover:text-white hover:bg-[#161F30]/60'
                }`}
            >
              {t('nav.gallery')}
            </button>
            <button
              type="button"
              onClick={() => handleSelectViewMode('builder')}
              className={`relative px-3.5 py-2 rounded-lg font-display text-sm font-semibold transition-colors flex items-center gap-1.5 cursor-pointer ${viewMode === 'builder'
                ? 'bg-[#161F30] text-[#00D1FF] shadow-inner after:content-[""] after:absolute after:left-2.5 after:right-2.5 after:bottom-0.5 after:h-[2px] after:rounded-full after:bg-[#00D1FF]'
                : 'text-slate-300 hover:text-white hover:bg-[#161F30]/60'
                }`}
            >
              <span>{t('nav.deckBuilder')}</span>
              {totalDeckCards > 0 && (
                <span
                  className={`font-mono-code px-1.5 py-0.5 rounded text-[11px] font-bold border ${viewMode === 'builder'
                    ? 'bg-[#00D1FF]/15 text-[#00D1FF] border-[#00D1FF]/40'
                    : 'bg-[#0B0F17] text-[#00D1FF] border-[#233047]'
                    }`}
                >
                  {deckBuilder.mainCount}/50
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => handleSelectViewMode('collection')}
              className={`relative px-3.5 py-2 rounded-lg font-display text-sm font-semibold transition-colors flex items-center gap-1.5 cursor-pointer ${viewMode === 'collection'
                ? 'bg-[#161F30] text-[#00D1FF] shadow-inner after:content-[""] after:absolute after:left-2.5 after:right-2.5 after:bottom-0.5 after:h-[2px] after:rounded-full after:bg-[#00D1FF]'
                : 'text-slate-300 hover:text-white hover:bg-[#161F30]/60'
                }`}
            >
              <span>{t('nav.myCollection')}</span>
              {isAuthenticated && binderHeaderStats.ownedUniqueCount > 0 && (
                <span
                  className={`font-mono-code px-1.5 py-0.5 rounded text-[11px] font-bold border ${viewMode === 'collection'
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/40'
                    : 'bg-[#0B0F17] text-emerald-300 border-[#233047]'
                    }`}
                >
                  {binderHeaderStats.ownedUniqueCount}/{binderHeaderStats.totalCardsCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => handleSelectViewMode('community')}
              className={`relative px-3.5 py-2 rounded-lg font-display text-sm font-semibold transition-colors cursor-pointer ${viewMode === 'community'
                ? 'bg-[#161F30] text-[#00D1FF] shadow-inner after:content-[""] after:absolute after:left-2.5 after:right-2.5 after:bottom-0.5 after:h-[2px] after:rounded-full after:bg-[#00D1FF]'
                : 'text-slate-300 hover:text-white hover:bg-[#161F30]/60'
                }`}
            >
              {t('nav.community')}
            </button>
          </nav>

          {/* Selector compacto de idioma EN | ES */}
          <div
            role="group"
            aria-label={t('nav.languageAria')}
            className="inline-flex rounded-lg bg-[#111827] border border-[#233047] p-0.5"
          >
            <button
              type="button"
              onClick={() => setLang('en')}
              aria-pressed={lang === 'en'}
        className={`font-mono-code px-2.5 py-1.5 rounded-md text-xs font-bold tracking-wider transition-colors cursor-pointer ${lang === 'en'
            ? 'bg-[#00D1FF]/15 text-[#00D1FF] border border-[#00D1FF]/45'
            : 'text-slate-400 hover:text-white border border-transparent'
          }`}
                    >
        EN
      </button>
      <button
        type="button"
        onClick={() => setLang('es')}
        aria-pressed={lang === 'es'}
        className={`font-mono-code px-2.5 py-1.5 rounded-md text-xs font-bold tracking-wider transition-colors cursor-pointer ${lang === 'es'
            ? 'bg-[#00D1FF]/15 text-[#00D1FF] border border-[#00D1FF]/45'
            : 'text-slate-400 hover:text-white border border-transparent'
          }`}
      >
        ES
      </button>
    </div>

                {/* Controles de cuenta */ }
  <div className="flex items-center gap-2">
    {isCheckingAuth ? (
      <span className="font-mono-code text-xs text-slate-400 px-2">
        {t('nav.checkingSession')}
      </span>
    ) : isAuthenticated ? (
      <>
        <span className="font-mono-code px-3 py-2 rounded-lg bg-[#111827] border border-[#233047] text-xs font-semibold text-[#00D1FF]">
          @{user.username}
        </span>
        <button
          type="button"
          onClick={handleLogout}
          disabled={isLoggingOut}
          className="px-3.5 py-2 rounded-lg text-sm font-medium bg-[#111827] hover:bg-red-950/70 text-slate-200 hover:text-red-200 border border-[#233047] hover:border-red-500/50 disabled:opacity-50 transition-colors cursor-pointer"
        >
          {isLoggingOut ? t('nav.loggingOut') : t('nav.logOut')}
        </button>
      </>
    ) : (
      <>
        <button
          type="button"
          onClick={() => openAuthModal('login')}
          className="px-3.5 py-2 rounded-lg text-sm font-medium bg-[#111827] hover:bg-[#161F30] text-slate-100 border border-[#233047] hover:border-[#00D1FF]/55 transition-colors cursor-pointer"
        >
          {t('nav.logIn')}
        </button>
        <button
          type="button"
          onClick={() => openAuthModal('register')}
          className="px-3.5 py-2 rounded-lg text-sm font-bold font-display bg-[#FF8A00] hover:bg-[#FFA02E] text-[#0B0F17] shadow-[0_0_16px_-6px_rgba(255,138,0,0.75)] transition-colors cursor-pointer"
        >
          {t('nav.signUp')}
        </button>
      </>
    )}
  </div>
                    </div >
      </header >

    { viewMode !== 'community' && (viewMode !== 'collection' || isAuthenticated) && (
      <div className="w-full max-w-7xl mx-auto">
        <FilterBar
          filters={filters}
          options={filterOptions}
          onFilterChange={handleFilterChange}
          onClearFilters={handleClearFilters}
          hasActiveFilters={hasActiveCatalogFilters}
          showAltArtToggle={viewMode !== 'collection'}
          filteredCount={
            viewMode === 'collection'
              ? binderFilteredCards.length
              : catalogFilteredCards.length
          }
          totalCount={
            viewMode === 'collection'
              ? binderScopeCards.length
              : cards.length
          }
        />
      </div>
    )
}

                <main className="flex-1 w-full max-w-7xl mx-auto">
                  {viewMode === 'community' ? (
                    selectedShareCode ? (
                      <PublicDeckDetailView
                        shareCode={selectedShareCode}
                        catalogCards={cards}
                        isAuthenticated={isAuthenticated}
                        isLoadingCollection={collection.isLoading}
                        getOwnedQuantity={collection.getOwnedQuantity}
                        onBackToCommunity={handleBackToCommunity}
                        onInspectCard={handleInspectCard}
                        onClonedDeck={handleClonedPublicDeck}
                        onRequireAuth={handleRequireAuth}
                        onSessionExpired={handleSessionExpired}
                      />
                    ) : (
                      <CommunityView
                        isAuthenticated={isAuthenticated}
                        onSelectDeck={handleOpenPublicDeck}
                        onRequireAuth={handleRequireAuth}
                        onSessionExpired={handleSessionExpired}
                      />
                    )
                  ) : loading ? (
                    <p className="text-center text-slate-400 mt-10">
                      {t('nav.loadingCards')}
                    </p>
                  ) : resolvedError ? (
                    <div className="max-w-xl mx-auto mt-10 p-4 rounded-xl bg-red-950/50 border border-red-800 text-center text-red-200">
                      <p className="font-medium">{resolvedError}</p>
                    </div>
                  ) : viewMode === 'collection' ? (
                    <CollectionView
                      allCards={cards}
                      filteredCards={baseFilteredCards}
                      binderScope={binderScope}
                      onChangeBinderScope={setBinderScope}
                      activeSetCode={filters.setCode}
                      onSelectSet={(setCode) => handleFilterChange('setCode', setCode)}
                      isAuthenticated={isAuthenticated}
                      collection={collection}
                      hasActiveCatalogFilters={hasActiveSharedFilters}
                      onClearCatalogFilters={handleClearFilters}
                      onInspectCard={handleInspectCard}
                      onOpenAuthModal={openAuthModal}
                    />
                  ) : viewMode === 'builder' ? (
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                      {/* En móvil el panel aparece primero (colapsable) y en escritorio a la derecha */}
                      <div className="order-1 lg:order-2 lg:col-span-4">
                        <DeckPanel
                          catalogCards={cards}
                          authorUsername={user?.username ?? null}
                          isAuthenticated={isAuthenticated}
                          isLoadingCollection={collection.isLoading}
                          getOwnedQuantity={collection.getOwnedQuantity}
                          activeDeck={deckBuilder.activeDeck}
                          savedDecks={deckBuilder.savedDecks}
                          eggEntries={deckBuilder.eggEntries}
                          mainEntries={deckBuilder.mainEntries}
                          eggCount={deckBuilder.eggCount}
                          mainCount={deckBuilder.mainCount}
                          isDeckValid={deckBuilder.isDeckValid}
                          isAlysionCodeValid={deckBuilder.isAlysionCodeValid}
                          hasUnsavedChanges={deckBuilder.hasUnsavedChanges}
                          isLoadingDecks={deckBuilder.isLoadingDecks}
                          loadingDeckId={deckBuilder.loadingDeckId}
                          isSaving={deckBuilder.isSaving}
                          isUpdatingVisibility={deckBuilder.isUpdatingVisibility}
                          deletingDeckId={deckBuilder.deletingDeckId}
                          apiError={deckBuilder.apiError}
                          feedback={deckBuilder.feedback}
                          onDismissError={deckBuilder.dismissError}
                          onDismissFeedback={deckBuilder.dismissFeedback}
                          onReloadDecks={deckBuilder.reloadDecks}
                          onOpenAuthModal={openAuthModal}
                          canAddCard={deckBuilder.canAddCard}
                          getAddRestriction={deckBuilder.getAddRestriction}
                          getDeckCounts={deckBuilder.getDeckCounts}
                          onAddCard={deckBuilder.addCard}
                          onRemoveCard={deckBuilder.removeCard}
                          onInspectCard={handleInspectCard}
                          onDeckNameChange={deckBuilder.setDeckName}
                          onAlysionDeckCodeChange={deckBuilder.setAlysionDeckCode}
                          onSaveDeck={deckBuilder.saveDeck}
                          onSaveDeckAsNew={deckBuilder.saveDeckAsNew}
                          onToggleDeckVisibility={deckBuilder.toggleDeckVisibility}
                          onCreateNewDeck={deckBuilder.createNewDeck}
                          onClearDeck={deckBuilder.clearDeck}
                          onImportDeckEntries={deckBuilder.importDeckEntries}
                          onLoadDeck={deckBuilder.loadDeck}
                          onDeleteSavedDeck={deckBuilder.deleteSavedDeck}
                        />
                      </div>

                      <div className="order-2 lg:order-1 lg:col-span-8">
                        {catalogFilteredCards.length === 0 ? (
                          <div className="text-center text-slate-400 mt-12 space-y-3">
                            <p>{t('nav.noCardsFound')}</p>
                            {hasActiveCatalogFilters && (
                              <button
                                type="button"
                                onClick={handleClearFilters}
                                className="px-4 py-2 rounded-lg text-sm font-semibold bg-[#161F30] hover:bg-[#1E2A40] text-[#00D1FF] border border-[#00D1FF]/45 transition-colors cursor-pointer"
                              >
                                {t('nav.clearAllFilters')}
                              </button>
                            )}
                          </div>
                        ) : (
                          <CardCatalog
                            cards={catalogFilteredCards}
                            mode="builder"
                            onInspectCard={handleInspectCard}
                            onAddCard={deckBuilder.addCard}
                            onRemoveCard={deckBuilder.removeCard}
                            getCardQuantity={deckBuilder.getCardQuantity}
                            getCardNumberQuantity={deckBuilder.getCardNumberQuantity}
                            getAddRestriction={deckBuilder.getAddRestriction}
                            canAddCard={deckBuilder.canAddCard}
                          />
                        )}
                      </div>
                    </div>
                  ) : catalogFilteredCards.length === 0 ? (
                    <div className="text-center text-slate-400 mt-12 space-y-3">
                      <p>{t('nav.noCardsFound')}</p>
                      {hasActiveCatalogFilters && (
                        <button
                          type="button"
                          onClick={handleClearFilters}
                          className="px-4 py-2 rounded-lg text-sm font-semibold bg-[#161F30] hover:bg-[#1E2A40] text-[#00D1FF] border border-[#00D1FF]/45 transition-colors cursor-pointer"
                        >
                          {t('nav.clearAllFilters')}
                        </button>
                      )}
                    </div>
                  ) : (
                    <CardCatalog
                      cards={catalogFilteredCards}
                      mode="gallery"
                      onInspectCard={handleInspectCard}
                    />
                  )}
                </main>

                <Footer />

{
  selectedCard && (
    <CardDetailModal
      card={selectedCard}
      variants={selectedCardVariants}
      onSelectVariant={handleSelectVariant}
      onClose={handleCloseModal}
      onPrev={handlePrevCard}
      onNext={handleNextCard}
      hasPrev={hasPrev}
      hasNext={hasNext}
      currentPosition={isSelectedInFiltered ? selectedIndex + 1 : 1}
      totalCount={isSelectedInFiltered ? modalNavigationCards.length : 1}
    />
  )
}

{
  authModalState.open && (
    <AuthModal
      initialTab={authModalState.tab}
      notice={authModalState.notice}
      onClose={closeAuthModal}
    />
  )
}
              </div >
              );
}

export default App;