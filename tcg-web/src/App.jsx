import { useState, useEffect, useMemo, useCallback } from 'react';
import FilterBar, { NO_LEVEL_VALUE } from './components/FilterBar';
import CardDetailModal from './components/CardDetailModal';

const INITIAL_FILTERS = {
  search: '',
  color: '',
  cardType: '',
  level: '',
  rarity: '',
  setCode: '',
};

const RARITY_ORDER = ['c', 'u', 'r', 'sr', 'sec', 'p'];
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

function App() {
  const [cards, setCards] = useState([]);
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [selectedCardId, setSelectedCardId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Se ejecuta una vez al cargar la página para pedir las cartas a Spring Boot
  useEffect(() => {
    fetch('http://localhost:8080/api/cards')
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
        setError('No se pudieron cargar las cartas. Comprueba que la API está ejecutándose en http://localhost:8080.');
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

      if (card.setCode && !setsMap.has(card.setCode)) {
        setsMap.set(card.setCode, {
          setCode: card.setCode,
          setName: card.setName ?? '',
        });
      }
    }

    return {
      colors: [...colorSet].sort((a, b) => a.localeCompare(b)),
      types: sortByPredefinedOrder(typeSet, TYPE_ORDER),
      levels: [...levelSet].sort((a, b) => a - b),
      hasNullLevel,
      rarities: sortByPredefinedOrder(rarityMap.values(), RARITY_ORDER, true),
      sets: [...setsMap.values()].sort((a, b) => a.setCode.localeCompare(b.setCode)),
    };
  }, [cards]);

  // Filtro combinable en tiempo real (lógica AND entre todos los criterios activos)
  const filteredCards = useMemo(() => {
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

      return true;
    });
  }, [cards, filters]);

  const hasActiveFilters = Object.values(filters).some((value) => value !== '');

  const selectedIndex = useMemo(
    () =>
      selectedCardId === null
        ? -1
        : filteredCards.findIndex((card) => card.id === selectedCardId),
    [filteredCards, selectedCardId]
  );

  const selectedCard = selectedIndex >= 0 ? filteredCards[selectedIndex] : null;
  const hasPrev = selectedIndex > 0;
  const hasNext = selectedIndex >= 0 && selectedIndex < filteredCards.length - 1;

  const handleFilterChange = (field, value) => {
    setFilters((prev) => ({ ...prev, [field]: value }));
  };

  const handleClearFilters = () => {
    setFilters(INITIAL_FILTERS);
  };

  const handleCloseModal = useCallback(() => {
    setSelectedCardId(null);
  }, []);

  const handlePrevCard = useCallback(() => {
    if (selectedIndex > 0) {
      setSelectedCardId(filteredCards[selectedIndex - 1].id);
    }
  }, [filteredCards, selectedIndex]);

  const handleNextCard = useCallback(() => {
    if (selectedIndex >= 0 && selectedIndex < filteredCards.length - 1) {
      setSelectedCardId(filteredCards[selectedIndex + 1].id);
    }
  }, [filteredCards, selectedIndex]);

  return (
    <div className="min-h-screen bg-slate-900 text-white p-6">
      <header className="max-w-7xl mx-auto mb-6 flex flex-col sm:flex-row justify-between items-center gap-2">
        <h1 className="text-3xl font-bold text-blue-400">
          Digimon Alysion DB
        </h1>
        <p className="text-sm text-slate-400">
          Galería de cartas y filtros combinables
        </p>
      </header>

      <FilterBar
        filters={filters}
        options={filterOptions}
        onFilterChange={handleFilterChange}
        onClearFilters={handleClearFilters}
        hasActiveFilters={hasActiveFilters}
        filteredCount={filteredCards.length}
        totalCount={cards.length}
      />

      <main className="max-w-7xl mx-auto">
        {loading ? (
          <p className="text-center text-slate-400 mt-10">
            Cargando cartas desde MySQL...
          </p>
        ) : error ? (
          <div className="max-w-xl mx-auto mt-10 p-4 rounded-xl bg-red-950/50 border border-red-800 text-center text-red-200">
            <p className="font-medium">{error}</p>
          </div>
        ) : filteredCards.length === 0 ? (
          <div className="text-center text-slate-400 mt-12 space-y-3">
            <p>No se encontraron cartas que coincidan con los filtros actuales.</p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleClearFilters}
                className="px-4 py-2 rounded-lg text-sm font-medium bg-blue-600 hover:bg-blue-500 text-white transition-colors cursor-pointer"
              >
                Limpiar todos los filtros
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
            {filteredCards.map((card) => (
              <button
                key={card.id}
                type="button"
                onClick={() => setSelectedCardId(card.id)}
                className="text-left bg-slate-800 rounded-lg overflow-hidden shadow-md hover:scale-105 hover:ring-2 hover:ring-blue-500/70 focus:outline-none focus:ring-2 focus:ring-blue-400 transition-all duration-200 cursor-pointer"
              >
                <img
                  src={card.imageUrl}
                  alt={card.name}
                  loading="lazy"
                  className="w-full h-auto"
                />
                <div className="p-2 text-center">
                  <p className="text-sm font-semibold truncate">{card.name}</p>
                  <p className="text-xs text-slate-400 truncate">
                    {card.cardNumber} · {card.color}
                    {card.rarity ? ` · ${card.rarity.toUpperCase()}` : ''}
                  </p>
                </div>
              </button>
            ))}
          </div>
        )}
      </main>

      {selectedCard && (
        <CardDetailModal
          card={selectedCard}
          onClose={handleCloseModal}
          onPrev={handlePrevCard}
          onNext={handleNextCard}
          hasPrev={hasPrev}
          hasNext={hasNext}
          currentPosition={selectedIndex + 1}
          totalCount={filteredCards.length}
        />
      )}
    </div>
  );
}

export default App;