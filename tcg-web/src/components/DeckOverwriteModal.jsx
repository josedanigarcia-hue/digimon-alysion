import { useEffect } from 'react';
import { createPortal } from 'react-dom';

function DeckOverwriteModal({
  originalName,
  currentName,
  isSaving,
  onCancel,
  onSaveAsNew,
  onOverwrite,
}) {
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
  const trimmedOriginal = (originalName ?? '').trim() || 'Mazo sin nombre';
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
    >
      <div className="w-full max-w-md rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl overflow-hidden">
        {/* Cabecera */}
        <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-slate-800">
          <h2
            id="deck-overwrite-title"
            className="text-base font-bold text-white"
          >
            Confirmar actualización de mazo
          </h2>
          <button
            type="button"
            onClick={onCancel}
            disabled={isSaving}
            aria-label="Cerrar confirmación"
            className="w-8 h-8 flex items-center justify-center rounded-lg bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white disabled:opacity-40 transition-colors cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Cuerpo */}
        <div className="p-5 space-y-4">
          <p className="text-sm text-slate-200 leading-relaxed">
            ¿Estás seguro de que quieres sobrescribir el mazo{' '}
            <strong className="text-white">&quot;{trimmedOriginal}&quot;</strong>?
          </p>

          {renamed && (
            <div className="px-3.5 py-2.5 rounded-lg bg-amber-950/60 border border-amber-700/60 text-xs text-amber-200 leading-relaxed">
              Si sobrescribes, el mazo pasará a llamarse{' '}
              <strong>&quot;{trimmedCurrent}&quot;</strong> y reemplazará al
              anterior. Si prefieres conservar ambos, elige{' '}
              <strong>Guardar como mazo nuevo</strong>.
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:justify-end gap-2 pt-2 border-t border-slate-800">
            <button
              type="button"
              onClick={onCancel}
              disabled={isSaving}
              className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 disabled:opacity-40 transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={onSaveAsNew}
              disabled={isSaving}
              className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-slate-700 hover:bg-slate-600 text-white border border-slate-600 disabled:opacity-40 disabled:cursor-wait transition-colors cursor-pointer"
            >
              {isSaving ? 'Guardando...' : 'Guardar como mazo nuevo'}
            </button>
            <button
              type="button"
              onClick={onOverwrite}
              disabled={isSaving}
              className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white disabled:opacity-40 disabled:cursor-wait transition-colors cursor-pointer"
            >
              {isSaving ? 'Guardando...' : 'Sobrescribir'}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

export default DeckOverwriteModal;
