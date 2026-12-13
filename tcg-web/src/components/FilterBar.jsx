import { useMemo } from 'react';
import { formatRarityLabel, groupSetsByCategory } from '../utils/setOrder';
import {
  ALYSION_VARIANT_ORDER,
  getVariantDisplayLabel,
} from '../utils/cardVariants';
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

  const groupedSets = useMemo(
    () => groupSetsByCategory(options.sets),
    [options.sets]
  );

  const selectClassName =
  'w-full px-3 py-2 rounded-lg bg-[#0B0F17] border border-[#233047] text-sm text-slate-100 focus:outline-none focus:border-[#00D1FF] transition-colors';

  return (
    <section
      aria-label={t('filters.ariaLabel')}
      className="digivice-panel digivice-hud max-w-7xl mx-auto mb-6 rounded-xl p-4"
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
            className="w-full px-4 py-2.5 rounded-lg bg-[#0B0F17] border border-[#233047] text-slate-100 placeholder-slate-500 focus:outline-none focus:border-[#00D1FF] transition-colors"
          />
        </div>

        {/* Selector de Color */}
        <div>
          <label
            htmlFor="filter-color"
            className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1"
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
            className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1"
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
            className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1"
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
            className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1"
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

        {/* Selector de Set agrupado por categoría */}
        <div className="sm:col-span-2 lg:col-span-2">
          <label
            htmlFor="filter-set"
            className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1"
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
            {groupedSets.map((group) => {
              const setUnit =
                group.items.length === 1
                  ? t('filters.setSingular')
                  : t('filters.setPlural');
              const cardUnit =
                group.totalCards === 1
                  ? t('common.cardSingular')
                  : t('common.cardPlural');
              const groupLabel = t('filters.setGroupLabel', {
                category: t(group.labelKey),
                sets: group.items.length,
                setUnit,
                cards: group.totalCards,
                cardUnit,
              });

              return (
                <optgroup key={group.id} label={groupLabel}>
                  {group.items.map((set) => (
                    <option key={set.setCode} value={set.setCode}>
                      {set.setName
                        ? `${set.setCode} — ${set.setName}`
                        : set.setCode}
                    </option>
                  ))}
                </optgroup>
              );
            })}
          </select>
        </div>
      </div>

      {/* Contador de resultados, toggle Alternate Arts y botón de limpiar */}
        <div className="mt-4 pt-3 border-t border-[#233047] flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
          <p className="text-sm text-slate-300">
            {t('filters.showingPrefix')}{' '}
              <span className="font-mono-code font-bold text-[#00D1FF]">
                {filteredCount}
              </span>{' '}
              {t('filters.showingOf')}{' '}
                <span className="font-mono-code font-semibold text-white">
                  {totalCount}
                </span>{' '}
                {t('filters.showingCards')}
              </p>

              <div className="flex flex-wrap items-center gap-2.5">
                {showAltArtToggle && (
                  <label
                    htmlFor="filter-include-alt-arts"
                    className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#0B0F17] border border-[#233047] hover:border-[#FF8A00]/60 text-xs font-medium text-slate-200 select-none transition-colors cursor-pointer"
                  >
                    <input
                      id="filter-include-alt-arts"
                      type="checkbox"
                      checked={Boolean(filters.includeAltArts)}
                      onChange={(e) =>
                        onFilterChange('includeAltArts', e.target.checked)
                      }
                      className="w-4 h-4 accent-[#FF8A00] rounded cursor-pointer"
                    />
                    <span>{t('filters.includeVariants')}</span>
                  </label>
                )}

                <div className="inline-flex items-center gap-1.5">
                  <label
                    htmlFor="filter-variant-type"
                    className="sr-only"
                  >
                    {t('filters.variantType')}
                  </label>
                  <select
                    id="filter-variant-type"
                    aria-label={t('filters.variantType')}
                    value={filters.variantType ?? ''}
                    onChange={(e) =>
                      onFilterChange('variantType', e.target.value)
                    }
                    className="px-2.5 py-1.5 rounded-lg bg-[#0B0F17] border border-[#233047] hover:border-[#00D1FF]/50 text-xs font-medium text-slate-200 focus:outline-none focus:border-[#00D1FF] transition-colors cursor-pointer"
                  >
                    <option value="">{t('filters.allVariants')}</option>
                    {ALYSION_VARIANT_ORDER.map((category) => (
                      <option key={category} value={category}>
                        {getVariantDisplayLabel(
                          { variantCode: category, isAltArt: category !== 'NORMAL' },
                          { compact: false, t }
                        )}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  onClick={onClearFilters}
                  disabled={!hasActiveFilters}
                  className="px-3.5 py-1.5 rounded-lg text-sm font-medium border border-[#233047] bg-[#161F30] text-slate-200 hover:border-[#00D1FF]/60 hover:text-[#00D1FF] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  {t('filters.clearFilters')}
                </button>
              </div>
            </div>
          </section>
          );
}

          export default FilterBar;
