import { MAX_EGG_CARDS, MAX_MAIN_CARDS } from '../hooks/useDeckBuilder';
import { useI18n } from '../i18n/useI18n';

const DIGIMON_COLOR_BAR_STYLES = {
  Red: 'bg-red-500',
  Blue: 'bg-blue-500',
  Yellow: 'bg-yellow-400',
  Green: 'bg-emerald-500',
  Black: 'bg-zinc-700 ring-1 ring-inset ring-slate-400/75',
  Purple: 'bg-purple-500',
  White: 'bg-slate-100',
  Colorless: 'bg-slate-500',
};

const CURVE_BAR_STYLES = {
  digimon: 'bg-blue-500',
  other: 'bg-slate-400',
  tamer: 'bg-amber-400',
  option: 'bg-violet-500',
};

const TYPE_BAR_STYLES = {
  Digimon: 'bg-blue-500',
  Tamer: 'bg-amber-400',
  Option: 'bg-violet-500',
};

function DeckStatsPanel({ stats }) {
  const { t } = useI18n();

  if (stats.totalCount === 0) {
    return (
      <div className="rounded-xl bg-[#161F30] border border-[#233047] p-6 text-center space-y-2">
        <p className="text-sm font-semibold text-slate-200">
          {t('deckStats.emptyTitle')}
        </p>
        <p className="text-xs text-slate-400 leading-relaxed">
          {t('deckStats.emptyBody')}
        </p>
      </div>
    );
  }

  const formattedAvgCost =
    stats.economy.avgPlayCost !== null
      ? stats.economy.avgPlayCost.toFixed(1)
      : '—';

  const getColorLabel = (item) => {
    const key = `common.colors.${item.color}`;
    const translated = t(key);
    return translated === key ? item.label : translated;
  };

  return (
    <div className="space-y-4">
      {/* KPIs compactos 2x2 */}
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-lg bg-[#161F30] border border-[#233047] px-3 py-2">
          <p className="text-[10px] uppercase tracking-wider text-slate-400">
            Main Deck
          </p>
          <p className="font-mono-code text-base font-bold text-white">
            {stats.mainCount}
            <span className="text-xs font-normal text-slate-400">
              /{MAX_MAIN_CARDS}
            </span>
          </p>
        </div>

        <div className="rounded-lg bg-[#161F30] border border-[#233047] px-3 py-2">
          <p className="text-[10px] uppercase tracking-wider text-slate-400">
            Digi-Eggs
          </p>
          <p className="font-mono-code text-base font-bold text-[#00D1FF]">
            {stats.eggCount}
            <span className="text-xs font-normal text-slate-400">
              /{MAX_EGG_CARDS}
            </span>
          </p>
        </div>

        <div className="rounded-lg bg-[#161F30] border border-[#233047] px-3 py-2">
          <p className="text-[10px] uppercase tracking-wider text-slate-400">
            {t('deckStats.uniqueCards')}
          </p>
          <p className="font-mono-code text-base font-bold text-white">
            {stats.uniqueCardsCount}
          </p>
        </div>

        <div className="rounded-lg bg-[#161F30] border border-[#233047] px-3 py-2">
          <p className="text-[10px] uppercase tracking-wider text-slate-400">
            {t('deckStats.avgCost')}
          </p>
          <p className="font-mono-code text-base font-bold text-[#FF8A00]">
            {formattedAvgCost}
          </p>
        </div>
      </div>

      {stats.mainCount === 0 ? (
        <div className="rounded-xl bg-[#161F30] border border-[#233047] p-4 text-center space-y-1.5">
          <p className="text-xs font-semibold text-[#00D1FF]">
            {t('deckStats.eggsOnlyTitle')}
          </p>
          <p className="text-xs text-slate-400 leading-relaxed">
            {t('deckStats.eggsOnlyBody')}
          </p>
        </div>
      ) : (
        <>
          {/* Curva de Niveles del Main Deck */}
          <section
            aria-label={t('deckStats.curveAria')}
            className="rounded-xl bg-[#161F30] border border-[#233047] p-3 space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                {t('deckStats.curveTitle')}
              </h3>
              <span className="font-mono-code text-[11px] text-slate-400">
                {t('deckStats.cardsCount', { count: stats.mainCount })}
              </span>
            </div>

            <div className="grid grid-flow-col auto-cols-fr gap-1.5 items-end pt-1">
              {stats.levelCurve.map((col) => {
                const heightPercent =
                  stats.maxCurveCount > 0
                    ? (col.count / stats.maxCurveCount) * 100
                    : 0;
                const barStyle =
                  CURVE_BAR_STYLES[col.category] ?? 'bg-[#00D1FF]';
                const colLabel =
                  col.key === 'other' ? t('deckStats.noLevel') : col.label;
                const unit =
                  col.count === 1
                    ? t('common.cardSingular')
                    : t('common.cardPlural');

                return (
                  <div
                    key={col.key}
                    className="flex flex-col items-center gap-1 min-w-0"
                    title={`${colLabel}: ${col.count} ${unit}`}
                  >
                    <span
                      className={`font-mono-code text-[11px] font-bold leading-none ${col.count > 0 ? 'text-white' : 'text-slate-600'
                        }`}
                    >
                      {col.count}
                    </span>

                    {/* Contenedor de altura fija para escalado proporcional limpio */}
                    <div className="w-full h-24 flex items-end justify-center px-0.5">
                      {col.count > 0 ? (
                        <div
                          className={`w-full max-w-7 rounded-t transition-all duration-200 ${barStyle}`}
                          style={{
                            height: `${heightPercent}%`,
                            minHeight: '4px',
                          }}
                        />
                      ) : (
                        <div className="w-full max-w-7 h-[2px] rounded bg-[#0B0F17]" />
                      )}
                    </div>

                    <span className="font-mono-code text-[10px] font-medium text-slate-400 truncate max-w-full">
                      {colLabel}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Distribución de Colores (Main Deck) */}
          <section
            aria-label={t('deckStats.colorsAria')}
            className="rounded-xl bg-[#161F30] border border-[#233047] p-3 space-y-2.5"
          >
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
              {t('deckStats.colorsTitle')}
            </h3>

            {/* Barra horizontal segmentada escalada por suma de ocurrencias de color */}
            <div className="h-3 w-full rounded-full bg-[#0B0F17] overflow-hidden flex border border-[#233047]">
              {stats.colorDistribution.map((item) => {
                const label = getColorLabel(item);
                return (
                  <div
                    key={item.color}
                    title={`${label}: ${item.count} (${item.percent}%)`}
                    className={`h-full transition-all duration-200 ${DIGIMON_COLOR_BAR_STYLES[item.color] ?? 'bg-slate-500'
                      }`}
                    style={{ width: `${item.barWidthPercent}%` }}
                  />
                );
              })}
            </div>

            {/* Leyenda compacta */}
            <div className="flex flex-wrap gap-x-3 gap-y-1.5">
              {stats.colorDistribution.map((item) => {
                const label = getColorLabel(item);
                return (
                  <div
                    key={item.color}
                    className="flex items-center gap-1.5 text-xs text-slate-300"
                  >
                    <span
                      className={`w-2.5 h-2.5 rounded-full shrink-0 ${DIGIMON_COLOR_BAR_STYLES[item.color] ?? 'bg-slate-500'
                        }`}
                      aria-hidden="true"
                    />
                    <span className="font-medium text-slate-200">{label}</span>
                    <span className="font-mono-code text-slate-400">
                      {item.count} ({item.percent}%)
                    </span>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Distribución por Tipo (Main Deck) */}
          <section
            aria-label={t('deckStats.typesAria')}
            className="rounded-xl bg-[#161F30] border border-[#233047] p-3 space-y-2"
          >
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
              {t('deckStats.typesTitle')}
            </h3>
            <div className="space-y-2">
              {stats.typeDistribution.map((item) => (
                <div key={item.key} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-300 font-medium">
                      {item.label}
                    </span>
                    <span className="font-mono-code text-slate-400">
                      <strong className="text-slate-100">{item.count}</strong> (
                      {item.percent}%)
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-[#0B0F17] overflow-hidden">
                    <div
                    className={`h-full transition-all duration-200 ${TYPE_BAR_STYLES[item.key] ?? 'bg-[#00D1FF]'
                      }`}
                    style={{ width: `${item.percent}%` }}
                                      />
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Economía — Tramos de Play Cost */}
          <section
            aria-label={t('deckStats.economyAria')}
            className="rounded-xl bg-[#161F30] border border-[#233047] p-3 space-y-2"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                {t('deckStats.economyTitle')}
              </h3>
              <span className="text-[11px] text-slate-400">
                {t('deckStats.avgLabel')}{' '}
                <strong className="font-mono-code text-[#FF8A00]">
                  {formattedAvgCost}
                </strong>
              </span>
            </div>

            <div className="space-y-2">
              {stats.economy.costBuckets.map((bucket) => (
                <div key={bucket.key} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono-code text-slate-300 font-medium">
                      {t('deckStats.costBracket', { label: bucket.label })}
                    </span>
                    <span className="font-mono-code text-slate-400">
                      <strong className="text-slate-100">{bucket.count}</strong>{' '}
                      ({bucket.percent}%)
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-[#0B0F17] overflow-hidden">
                    <div
                      className="h-full bg-[#00D1FF] transition-all duration-200"
                      style={{ width: `${bucket.percent}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
}

export default DeckStatsPanel;
