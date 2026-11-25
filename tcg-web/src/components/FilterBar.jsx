import { formatRarityLabel } from '../utils/setOrder';

export const NO_LEVEL_VALUE = 'NONE';

function FilterBar({
  filters,
  options,
  onFilterChange,
  onClearFilters,
  hasActiveFilters,
  filteredCount,
  totalCount,
  showAltArtToggle = false,
}) {
  const selectClassName =
    'w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white focus:outline-none focus:border-blue-500 transition-colors';

  return (
    <section
      aria-label="Filtros de cartas"
      className="max-w-7xl mx-auto mb-6 bg-slate-800/80 border border-slate-700/80 rounded-xl p-4 shadow-lg"
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
        {/* Buscador por texto */}
        <div className="sm:col-span-2 lg:col-span-6">
          <label htmlFor="filter-search" className="sr-only">
            Buscar por nombre o código
          </label>
          <input
            id="filter-search"
            type="text"
            placeholder="Buscar por nombre o código (ej. Agumon, BT1-010)..."
            value={filters.search}
            onChange={(e) => onFilterChange('search', e.target.value)}
            className="w-full px-4 py-2.5 rounded-lg bg-slate-900 border border-slate-700 text-white placeholder-slate-400 focus:outline-none focus:border-blue-500 transition-colors"
          />
        </div>

        {/* Selector de Color */}
        <div>
          <label
            htmlFor="filter-color"
            className="block text-xs font-medium text-slate-400 mb-1"
          >
            Color
          </label>
          <select
            id="filter-color"
            value={filters.color}
            onChange={(e) => onFilterChange('color', e.target.value)}
            className={selectClassName}
          >
            <option value="">Todos los colores</option>
            {options.colors.map((color) => (
              <option key={color} value={color}>
                {color}
              </option>
            ))}
          </select>
        </div>

        {/* Selector de Tipo */}
        <div>
          <label
            htmlFor="filter-type"
            className="block text-xs font-medium text-slate-400 mb-1"
          >
            Tipo
          </label>
          <select
            id="filter-type"
            value={filters.cardType}
            onChange={(e) => onFilterChange('cardType', e.target.value)}
            className={selectClassName}
          >
            <option value="">Todos los tipos</option>
            {options.types.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>
        </div>

        {/* Selector de Nivel */}
        <div>
          <label
            htmlFor="filter-level"
            className="block text-xs font-medium text-slate-400 mb-1"
          >
            Nivel
          </label>
          <select
            id="filter-level"
            value={filters.level}
            onChange={(e) => onFilterChange('level', e.target.value)}
            className={selectClassName}
          >
            <option value="">Todos los niveles</option>
            {options.levels.map((level) => (
              <option key={level} value={String(level)}>
                Nivel {level}
              </option>
            ))}
            {options.hasNullLevel && (
              <option value={NO_LEVEL_VALUE}>Sin nivel (Tamer / Option)</option>
            )}
          </select>
        </div>

        {/* Selector de Rareza */}
        <div>
          <label
            htmlFor="filter-rarity"
            className="block text-xs font-medium text-slate-400 mb-1"
          >
            Rareza
          </label>
          <select
            id="filter-rarity"
            value={filters.rarity}
            onChange={(e) => onFilterChange('rarity', e.target.value)}
            className={selectClassName}
          >
            <option value="">Todas las rarezas</option>
            {options.rarities.map((rarity) => (
              <option key={rarity} value={rarity}>
                {formatRarityLabel(rarity)}
              </option>
            ))}
          </select>
        </div>

        {/* Selector de Set */}
        <div className="sm:col-span-2 lg:col-span-2">
          <label
            htmlFor="filter-set"
            className="block text-xs font-medium text-slate-400 mb-1"
          >
            Set / Expansión
          </label>
          <select
            id="filter-set"
            value={filters.setCode}
            onChange={(e) => onFilterChange('setCode', e.target.value)}
            className={selectClassName}
          >
            <option value="">Todos los sets</option>
            {options.sets.map((set) => (
              <option key={set.setCode} value={set.setCode}>
                {set.setName ? `${set.setCode} — ${set.setName}` : set.setCode}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Contador de resultados, toggle Alternate Arts y botón de limpiar */}
      <div className="mt-4 pt-3 border-t border-slate-700/70 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
        <p className="text-sm text-slate-300">
          Mostrando{' '}
          <span className="font-semibold text-blue-400">{filteredCount}</span>{' '}
          de <span className="font-semibold text-white">{totalCount}</span>{' '}
          cartas
        </p>

        <div className="flex flex-wrap items-center gap-3">
          {showAltArtToggle && (
            <label
              htmlFor="filter-include-alt-arts"
              className="inline-flex items-center gap-2.5 px-3 py-1.5 rounded-lg bg-slate-900/90 border border-slate-700 hover:border-amber-500/60 text-xs font-medium text-slate-200 select-none transition-colors cursor-pointer"
            >
              <input
                id="filter-include-alt-arts"
                type="checkbox"
                checked={Boolean(filters.includeAltArts)}
                onChange={(e) =>
                  onFilterChange('includeAltArts', e.target.checked)
                }
                className="w-4 h-4 accent-amber-400 rounded cursor-pointer"
              />
              <span>Incluir Alternate Arts</span>
            </label>
          )}

          <button
            type="button"
            onClick={onClearFilters}
            disabled={!hasActiveFilters}
            className="px-3.5 py-1.5 rounded-lg text-sm font-medium border border-slate-600 bg-slate-700/70 text-slate-200 hover:bg-slate-600 hover:text-white disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            Limpiar filtros
          </button>
        </div>
      </div>
    </section>
  );
}

export default FilterBar;
