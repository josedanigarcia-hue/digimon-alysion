import { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useI18n } from '../i18n/useI18n';
import { parseDeckImport } from '../utils/deckTextFormat';

function DeckImportModal({
  catalogCards = [],
  currentTotalCards = 0,
  onApplyImport,
  onClose,
}) {
  const { t, resolveMessage } = useI18n();
  const [rawInput, setRawInput] = useState('');
  const [confirmReplace, setConfirmReplace] = useState(false);

  // Bloquea el scroll del fondo mientras el modal está abierto
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  // Cierre con Escape
  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  const parsed = useMemo(
    () => parseDeckImport(rawInput, catalogCards),
    [rawInput, catalogCards]
  );

  const hasInput = rawInput.trim().length > 0;
  const needsReplaceConfirm = currentTotalCards > 0;
  const canApply =
    parsed.importedCount > 0 && (!needsReplaceConfirm || confirmReplace);

  const handleApply = () => {
    if (!canApply) return;
    onApplyImport(parsed.entries, parsed.importedCount);
    onClose();
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="deck-import-modal-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#06090F]/85 backdrop-blur-sm p-4"
    >
      <div className="digivice-panel digivice-hud w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl shadow-2xl">
        {/* Cabecera */}
        <div className="sticky top-0 z-10 flex items-center justify-between gap-4 px-5 py-4 bg-[#111827]/95 backdrop-blur border-b border-[#233047]">
          <div>
            <h2
              id="deck-import-modal-title"
              className="font-display text-lg font-bold text-white"
            >
              {t('deckImport.title')}
            </h2>
            <p className="text-xs text-slate-400">
              {t('deckImport.subtitle')}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('deckImport.closeAria')}
            className="w-8 h-8 flex items-center justify-center rounded-lg bg-[#161F30] text-slate-300 border border-[#233047] hover:border-[#00D1FF]/60 hover:text-[#00D1FF] transition-colors cursor-pointer shrink-0"
          >
            ✕
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Área de texto para pegar lista o JSON */}
          <div>
            <label
              htmlFor="deck-import-textarea"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5"
            >
              {t('deckImport.textareaLabel')}
            </label>
            <textarea
              id="deck-import-textarea"
              rows={7}
              value={rawInput}
              onChange={(event) => setRawInput(event.target.value)}
              placeholder={t('deckImport.textareaPlaceholder')}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B0F17] border border-[#233047] font-mono-code text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-[#00D1FF] transition-colors resize-y"
            />
          </div>

          {/* Vista previa rápida de cartas detectadas */}
          {hasInput && (
            <div className="rounded-xl bg-[#161F30] border border-[#233047] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#00D1FF]">
                  {t('deckImport.previewTitle')}
                </h3>
                <span className="font-mono-code text-[11px] px-2 py-0.5 rounded bg-[#0B0F17] border border-[#233047] text-slate-300">
                  {parsed.detectedFormat === 'json'
                    ? t('deckImport.formatBadgeJson')
                    : t('deckImport.formatBadgeText')}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2.5 text-center">
                <div className="rounded-lg bg-[#0B0F17] border border-[#233047] p-2.5">
                  <p className="text-[11px] text-slate-400">
                    {t('deckImport.eggsLabel')}
                  </p>
                  <p className="font-mono-code text-base font-bold text-[#00D1FF]">
                    {parsed.eggCount}/5
                  </p>
                </div>
                <div className="rounded-lg bg-[#0B0F17] border border-[#233047] p-2.5">
                  <p className="text-[11px] text-slate-400">
                    {t('deckImport.mainLabel')}
                  </p>
                  <p className="font-mono-code text-base font-bold text-white">
                    {parsed.mainCount}/50
                  </p>
                </div>
                <div className="rounded-lg bg-[#0B0F17] border border-[#233047] p-2.5">
                  <p className="text-[11px] text-slate-400">
                    {t('deckImport.unknownLabel')}
                  </p>
                  <p
                    className={`font-mono-code text-base font-bold ${
                      parsed.unknownCodes.length > 0
                        ? 'text-[#FF8A00]'
                        : 'text-emerald-400'
                    }`}
                  >
                    {parsed.unknownCodes.length}
                  </p>
                </div>
              </div>

              {parsed.importedCount === 0 ? (
                <p className="text-xs text-slate-400 text-center py-1">
                  {t('deckImport.noMatches')}
                </p>
              ) : (
                <div className="max-h-36 overflow-y-auto rounded-lg bg-[#0B0F17] border border-[#233047] p-2.5 grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
                  {[...parsed.eggEntries, ...parsed.mainEntries].map((entry) => (
                    <div
                      key={entry.card.id}
                      className="flex items-center justify-between gap-2 px-2 py-1 rounded bg-[#111827] border border-[#233047]/70"
                    >
                      <span className="truncate text-slate-200">
                        <span className="font-mono-code text-[#00D1FF] mr-1.5">
                          {entry.card.cardNumber}
                        </span>
                        {entry.card.name}
                      </span>
                      <span className="font-mono-code font-bold text-[#FF8A00] shrink-0">
                        ×{entry.quantity}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {parsed.warnings.length > 0 && (
                <div className="p-2.5 rounded-lg bg-[#FF8A00]/12 border border-[#FF8A00]/45 text-xs text-amber-200 space-y-1">
                  <p className="font-semibold">{t('deckImport.warningsTitle')}</p>
                  <ul className="list-disc list-inside space-y-0.5 text-[11px]">
                    {parsed.warnings.map((warning, idx) => (
                      <li key={idx}>{resolveMessage(warning)}</li>
                    ))}
                  </ul>
                </div>
              )}

              {parsed.unknownCodes.length > 0 && (
                <div className="p-2.5 rounded-lg bg-red-950/50 border border-red-700/60 text-xs text-red-200 space-y-1">
                  <p className="font-semibold">{t('deckImport.unknownTitle')}</p>
                  <p className="font-mono-code text-[11px] break-all">
                    {parsed.unknownCodes.slice(0, 20).join(', ')}
                    {parsed.unknownCodes.length > 20
                      ? ` (+${parsed.unknownCodes.length - 20})`
                      : ''}
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Confirmación explícita si el mazo activo ya contiene cartas */}
          {needsReplaceConfirm && parsed.importedCount > 0 && (
            <div className="rounded-xl bg-[#FF8A00]/12 border border-[#FF8A00]/45 p-3.5 space-y-2.5 text-xs text-amber-200">
              <p className="leading-relaxed">
                {t('deckImport.replaceNotice', { count: currentTotalCards })}
              </p>
              <label className="inline-flex items-center gap-2.5 font-semibold text-white cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={confirmReplace}
                  onChange={(event) => setConfirmReplace(event.target.checked)}
                  className="w-4 h-4 accent-[#FF8A00] rounded cursor-pointer"
                />
                <span>{t('deckImport.confirmReplaceLabel')}</span>
              </label>
            </div>
          )}

          {/* Botones de acción */}
          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#233047]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-sm font-medium bg-[#0B0F17] hover:bg-[#161F30] text-slate-200 border border-[#233047] transition-colors cursor-pointer"
            >
              {t('common.cancel')}
            </button>
            <button
              type="button"
              onClick={handleApply}
              disabled={!canApply}
              className="px-5 py-2 rounded-lg font-display text-sm font-bold bg-[#FF8A00] hover:bg-[#FFA02E] text-[#0B0F17] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              {needsReplaceConfirm
                ? t('deckImport.applyReplace')
                : t('deckImport.apply')}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

export default DeckImportModal;
