import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useI18n } from '../i18n/useI18n';

function DeckOverwriteModal({
  originalName,
  currentName,
  isSaving,
  onCancel,
  onSaveAsNew,
  onOverwrite,
}) {
  const { t } = useI18n();

  // Bloquea el scroll del fondo mientras el modal está abierto
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  // Cierre con Escape (bloqueado mientras guarda)
  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && !isSaving) {
        onCancel();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isSaving, onCancel]);

  const trimmedCurrent = (currentName ?? '').trim();
  const trimmedOriginal = (originalName ?? '').trim() || t('common.unnamedDeck');
  const renamed = Boolean(trimmedCurrent) && trimmedCurrent !== trimmedOriginal;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="deck-overwrite-title"
      onClick={(event) => {
        if (event.target === event.currentTarget && !isSaving) {
          onCancel();
        }
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#06090F]/85 backdrop-blur-sm p-4"
    >
        <div className="digivice-panel digivice-hud w-full max-w-md rounded-2xl shadow-2xl overflow-hidden">
          {/* Cabecera */}
            <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-[#233047]">
              <h2
                id="deck-overwrite-title"
                className="font-display text-base font-bold text-white"
              >
                {t('deck.overwrite.title')}
              </h2>
              <button
                type="button"
                onClick={onCancel}
                disabled={isSaving}
                aria-label={t('deck.overwrite.closeAria')}
                className="w-8 h-8 flex items-center justify-center rounded-lg bg-[#161F30] text-slate-300 border border-[#233047] hover:border-[#00D1FF]/60 hover:text-[#00D1FF] disabled:opacity-40 transition-colors cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Cuerpo */}
            <div className="p-5 space-y-4">
              <p className="text-sm text-slate-200 leading-relaxed">
                {t('deck.overwrite.prompt', { name: trimmedOriginal })}
              </p>

              {renamed && (
                  <div className="px-3.5 py-2.5 rounded-lg bg-[#FF8A00]/12 border border-[#FF8A00]/45 text-xs text-amber-200 leading-relaxed">
                    {t('deck.overwrite.renamedNotice', { newName: trimmedCurrent })}
                  </div>
          )}

                    <div className="flex flex-col sm:flex-row sm:justify-end gap-2 pt-2 border-t border-[#233047]">
                      <button
                        type="button"
                        onClick={onCancel}
                        disabled={isSaving}
                        className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#0B0F17] hover:bg-[#161F30] text-slate-200 border border-[#233047] disabled:opacity-40 transition-colors cursor-pointer"
                      >
                        {t('common.cancel')}
                      </button>
                      <button
                        type="button"
                        onClick={onSaveAsNew}
                        disabled={isSaving}
                        className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#161F30] hover:bg-[#1E2A40] text-[#00D1FF] border border-[#00D1FF]/45 disabled:opacity-40 disabled:cursor-wait transition-colors cursor-pointer"
                      >
                        {isSaving ? t('deck.saving') : t('deck.overwrite.saveAsNew')}
                      </button>
                      <button
                        type="button"
                        onClick={onOverwrite}
                        disabled={isSaving}
                        className="px-3.5 py-2 rounded-lg font-display text-xs font-bold bg-[#FF8A00] hover:bg-[#FFA02E] text-[#0B0F17] disabled:opacity-40 disabled:cursor-wait transition-colors cursor-pointer"
                      >
                        {isSaving ? t('deck.saving') : t('deck.overwrite.overwrite')}
                      </button>
                    </div>
                  </div>
                </div>
    </div>,
            document.body
            );
}

            export default DeckOverwriteModal;
