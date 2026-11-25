import { formatRarityLabel } from '../utils/setOrder';
import { useI18n } from '../i18n/useI18n';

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
  const { t } = useI18n();

  const selectClassName =
    'w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white focus:outline-none focus:border-blue-500 transition-colors';

  return (
    <section
      aria-label={t('filters.ariaLabel')}
      className="max-w-7xl mx-auto mb-6 bg-slate-800/80 border border-slate-700/80 rounded-xl p-4 shadow-lg"
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
        {/* Buscador por texto */}
        <div className="sm:col-span-2 lg:col-span-6">
          <label htmlFor="filter-search" className="sr-only">
            {t('filters.searchLabel')}
          </label>
          <input
            id="filter-search"
            type="text"
            placeholder={t('filters.searchPlaceholder')}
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
            {t('filters.color')}
          </label>
          <select
            id="filter-color"
            value={filters.color}
            onChange={(e) => onFilterChange('color', e.target.value)}
            className={selectClassName}
          >
            <option value="">{t('filters.allColors')}</option>
            {options.colors.map((color) => (
              <option key={color} value={color}>
                {t(`common.colors.${color}`) !== `common.colors.${color}`
                  ? t(`common.colors.${color}`)
                  : color}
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
            {t('filters.type')}
          </label>
          <select
            id="filter-type"
            value={filters.cardType}
            onChange={(e) => onFilterChange('cardType', e.target.value)}
            className={selectClassName}
          >
            <option value="">{t('filters.allTypes')}</option>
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
            {t('filters.level')}
          </label>
          <select
            id="filter-level"
            value={filters.level}
            onChange={(e) => onFilterChange('level', e.target.value)}
            className={selectClassName}
          >
            <option value="">{t('filters.allLevels')}</option>
            {options.levels.map((level) => (
              <option key={level} value={String(level)}>
                {t('filters.levelOption', { level })}
              </option>
            ))}
            {options.hasNullLevel && (
              <option value={NO_LEVEL_VALUE}>{t('filters.noLevelOption')}</option>
            )}
          </select>
        </div>

        {/* Selector de Rareza */}
        <div>
          <label
            htmlFor="filter-rarity"
            className="block text-xs font-medium text-slate-400 mb-1"
          >
            {t('filters.rarity')}
          </label>
          <select
            id="filter-rarity"
            value={filters.rarity}
            onChange={(e) => onFilterChange('rarity', e.target.value)}
            className={selectClassName}
          >
            <option value="">{t('filters.allRarities')}</option>
            {options.rarities.map((rarity) => (
              <option key={rarity} value={rarity}>
                {formatRarityLabel(rarity, t)}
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
            {t('filters.set')}
          </label>
          <select
            id="filter-set"
            value={filters.setCode}
            onChange={(e) => onFilterChange('setCode', e.target.value)}
            className={selectClassName}
          >
            <option value="">{t('filters.allSets')}</option>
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
          {t('filters.showingPrefix')}{' '}
          <span className="font-semibold font-display text-blue-400">
            {filteredCount}
          </span>{' '}
          {t('filters.showingOf')}{' '}
          <span className="font-semibold font-display text-white">
            {totalCount}
          </span>{' '}
          {t('filters.showingCards')}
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
              <span>{t('filters.includeAltArts')}</span>
            </label>
          )}

          <button
            type="button"
            onClick={onClearFilters}
            disabled={!hasActiveFilters}
            className="px-3.5 py-1.5 rounded-lg text-sm font-medium border border-slate-600 bg-slate-700/70 text-slate-200 hover:bg-slate-600 hover:text-white disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            {t('filters.clearFilters')}
          </button>
        </div>
      </div>
    </section>
  );
}

export default FilterBar;
