import { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  MAX_IMPORT_FILE_BYTES,
  parseAndValidateCollectionJson,
} from '../utils/collectionExportImport';

function CollectionImportModal({
  catalogCards,
  isImporting,
  onImport,
  onClose,
}) {
  const [rawJson, setRawJson] = useState('');
  const [selectedFileName, setSelectedFileName] = useState('');
  const [fileError, setFileError] = useState(null);
  const [mode, setMode] = useState('MERGE');
  const [serverError, setServerError] = useState(null);
  const [importResult, setImportResult] = useState(null);
  const fileInputRef = useRef(null);

  // Bloquea el scroll del fondo mientras el modal está abierto
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  // Cierre con Escape (bloqueado mientras importa)
  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && !isImporting) {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isImporting, onClose]);

  const validation = useMemo(() => {
    if (!rawJson.trim()) {
      return null;
    }
    return parseAndValidateCollectionJson(rawJson, catalogCards);
  }, [rawJson, catalogCards]);

  const preview = validation?.ok ? validation.preview : null;
  const parseError = validation && !validation.ok ? validation.error : null;

  const isEmptyItemsBlocked =
    Boolean(preview) && preview.items.length === 0 && mode === 'MERGE';

  const canConfirm =
    Boolean(preview) && !fileError && !isEmptyItemsBlocked && !isImporting;

  const handleFileChange = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setServerError(null);
    setImportResult(null);

    if (file.size > MAX_IMPORT_FILE_BYTES) {
      setFileError(
        'El archivo supera el límite máximo permitido de 2 MB.'
      );
      setSelectedFileName('');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      setFileError(null);
      setSelectedFileName(file.name);
      setRawJson(typeof reader.result === 'string' ? reader.result : '');
    };
    reader.onerror = () => {
      setFileError('No se pudo leer el archivo seleccionado.');
    };
    reader.readAsText(file, 'utf-8');
  };

  const handleTextareaChange = (event) => {
    setFileError(null);
    setServerError(null);
    setImportResult(null);
    setSelectedFileName('');
    setRawJson(event.target.value);
  };

  const handleConfirmImport = async () => {
    if (!canConfirm || !preview) return;
    setServerError(null);

    try {
      const response = await onImport(mode, preview.items);
      setImportResult(response);
    } catch (error) {
      if (error.status === 401) {
        // Sesión caducada: useCollection ya limpió estado y abrió AuthModal
        onClose();
        return;
      }
      setServerError(
        error.message || 'No se pudo completar la importación en el servidor.'
      );
    }
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="collection-import-title"
      onClick={(event) => {
        if (event.target === event.currentTarget && !isImporting) {
          onClose();
        }
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
    >
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl">
        {/* Cabecera */}
        <div className="sticky top-0 z-10 flex items-center justify-between gap-4 px-5 py-4 bg-slate-900/95 backdrop-blur border-b border-slate-800">
          <div>
            <h2
              id="collection-import-title"
              className="text-lg font-bold text-white"
            >
              Importar colección (JSON)
            </h2>
            <p className="text-xs text-slate-400">
              Sube un archivo exportado de Alysion o pega el JSON directamente.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isImporting}
            aria-label="Cerrar modal de importación"
            className="w-8 h-8 flex items-center justify-center rounded-lg bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white disabled:opacity-40 transition-colors cursor-pointer"
          >
            ✕
          </button>
        </div>

        <div className="p-5 space-y-5">
          {importResult ? (
            /* Resumen tras completar la importación en el servidor */
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-emerald-950/60 border border-emerald-600/60 space-y-2">
                <h3 className="text-sm font-bold text-emerald-300">
                  ✓ Importación completada correctamente
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-1">
                  <div className="rounded-lg bg-slate-900/70 border border-slate-700/80 p-2.5 text-center">
                    <p className="text-[11px] uppercase text-slate-400">
                      Importadas / actualizadas
                    </p>
                    <p className="text-lg font-bold text-emerald-300">
                      {importResult.importedCount}
                    </p>
                  </div>
                  <div className="rounded-lg bg-slate-900/70 border border-slate-700/80 p-2.5 text-center">
                    <p className="text-[11px] uppercase text-slate-400">
                      Eliminadas
                    </p>
                    <p className="text-lg font-bold text-amber-300">
                      {importResult.removedCount}
                    </p>
                  </div>
                  <div className="col-span-2 sm:col-span-1 rounded-lg bg-slate-900/70 border border-slate-700/80 p-2.5 text-center">
                    <p className="text-[11px] uppercase text-slate-400">
                      Códigos ignorados
                    </p>
                    <p className="text-lg font-bold text-slate-200">
                      {importResult.ignoredCardNumbers?.length ?? 0}
                    </p>
                  </div>
                </div>
              </div>

              {importResult.ignoredCardNumbers?.length > 0 && (
                <div className="p-3.5 rounded-xl bg-amber-950/50 border border-amber-700/60 text-xs text-amber-200 space-y-1.5">
                  <p className="font-semibold">
                    Códigos ignorados (no existen en la base de datos actual):
                  </p>
                  <p className="font-mono text-[11px] break-all text-amber-100/90">
                    {importResult.ignoredCardNumbers.join(', ')}
                  </p>
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-5 py-2.5 rounded-lg text-sm font-semibold bg-blue-600 hover:bg-blue-500 text-white transition-colors cursor-pointer"
                >
                  Listo
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Subida de archivo .json */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-950/70 border border-dashed border-slate-700">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-200">
                    {selectedFileName
                      ? `Archivo cargado: ${selectedFileName}`
                      : 'Seleccionar archivo .json (máx. 2 MB)'}
                  </p>
                  <p className="text-xs text-slate-400">
                    Formato esperado: alysion-collection (v1)
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".json,application/json"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={isImporting}
                    onClick={() => fileInputRef.current?.click()}
                    className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-600 disabled:opacity-40 transition-colors cursor-pointer"
                  >
                    Subir archivo .json
                  </button>
                </div>
              </div>

              {/* Textarea para pegar JSON directamente */}
              <div>
                <label
                  htmlFor="collection-import-textarea"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  O pega aquí el contenido JSON
                </label>
                <textarea
                  id="collection-import-textarea"
                  rows={6}
                  value={rawJson}
                  onChange={handleTextareaChange}
                  disabled={isImporting}
                  placeholder={'{\n  "format": "alysion-collection",\n  "version": 1,\n  "items": [\n    { "cardNumber": "BT1-025", "quantity": 2 },\n    { "cardNumber": "BT1-025", "variantCode": "ALT_1", "quantity": 1 }\n  ]\n}'}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs font-mono text-slate-100 placeholder-slate-500 focus:outline-none focus:border-blue-500 transition-colors"
                />
              </div>

              {/* Errores de archivo, validación local o servidor */}
              {(fileError || parseError || serverError) && (
                <div
                  role="alert"
                  className="px-3.5 py-2.5 rounded-lg bg-red-950/70 border border-red-700/70 text-red-200 text-xs leading-relaxed"
                >
                  {fileError || parseError || serverError}
                </div>
              )}

              {/* Vista previa previa a confirmar */}
              {preview && !fileError && (
                <div className="rounded-xl bg-slate-800/80 border border-slate-700 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-blue-400">
                      Vista previa antes de importar
                    </h3>
                    {preview.duplicateCount > 0 && (
                      <span className="text-[11px] text-slate-400">
                        {preview.duplicateCount}{' '}
                        {preview.duplicateCount === 1
                          ? 'duplicado (se aplica el último valor)'
                          : 'duplicados (se aplica el último valor)'}
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-2.5 text-center">
                    <div className="rounded-lg bg-slate-900/80 border border-slate-700/70 p-2.5">
                      <p className="text-[11px] text-slate-400">Registros únicos</p>
                      <p className="text-base font-bold text-white">
                        {preview.uniqueCount}
                      </p>
                    </div>
                    <div className="rounded-lg bg-slate-900/80 border border-slate-700/70 p-2.5">
                      <p className="text-[11px] text-slate-400">Copias totales</p>
                      <p className="text-base font-bold text-blue-300">
                        {preview.totalCopies}
                      </p>
                    </div>
                    <div className="rounded-lg bg-slate-900/80 border border-slate-700/70 p-2.5">
                      <p className="text-[11px] text-slate-400">Desconocidos</p>
                      <p
                        className={`text-base font-bold ${
                          preview.unknownCardNumbers.length > 0
                            ? 'text-amber-300'
                            : 'text-emerald-300'
                        }`}
                      >
                        {preview.unknownCardNumbers.length}
                      </p>
                    </div>
                  </div>

                  {preview.duplicateCount > 0 && preview.duplicateLabels?.length > 0 && (
                    <div className="p-2.5 rounded-lg bg-slate-900/80 border border-slate-700/80 text-xs text-slate-300 space-y-1">
                      <p className="font-semibold text-slate-200">
                        Entradas repetidas en el JSON (se conservará la última cantidad):
                      </p>
                      <p className="font-mono text-[11px] break-all text-slate-400">
                        {preview.duplicateLabels.slice(0, 15).join(', ')}
                        {preview.duplicateLabels.length > 15
                          ? ` (+${preview.duplicateLabels.length - 15} más)`
                          : ''}
                      </p>
                    </div>
                  )}

                  {preview.unknownCardNumbers.length > 0 && (
                    <div className="p-2.5 rounded-lg bg-amber-950/50 border border-amber-700/60 text-xs text-amber-200 space-y-1">
                      <p className="font-semibold">
                        Estos códigos / variantes no existen en el catálogo actual y serán ignorados:
                      </p>
                      <p className="font-mono text-[11px] break-all">
                        {preview.unknownCardNumbers.slice(0, 20).join(', ')}
                        {preview.unknownCardNumbers.length > 20
                          ? ` (+${preview.unknownCardNumbers.length - 20} más)`
                          : ''}
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* Selector de modo: MERGE vs REPLACE */}
              <div className="space-y-2.5">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                  Modo de importación
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={isImporting}
                    onClick={() => setMode('MERGE')}
                    className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                      mode === 'MERGE'
                        ? 'bg-blue-950/50 border-blue-500 text-white'
                        : 'bg-slate-950/60 border-slate-700 text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    <p className="text-sm font-bold">Combinar (MERGE)</p>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Conserva tus cartas actuales y actualiza o añade las del archivo.
                    </p>
                  </button>

                  <button
                    type="button"
                    disabled={isImporting}
                    onClick={() => setMode('REPLACE')}
                    className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                      mode === 'REPLACE'
                        ? 'bg-red-950/40 border-red-500 text-white'
                        : 'bg-slate-950/60 border-slate-700 text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    <p className="text-sm font-bold">Reemplazar todo (REPLACE)</p>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Sustituye toda tu colección actual por el contenido del archivo.
                    </p>
                  </button>
                </div>

                {mode === 'REPLACE' && (
                  <div
                    role="alert"
                    className="px-3.5 py-2.5 rounded-lg bg-amber-950/60 border border-amber-600/70 text-amber-200 text-xs leading-relaxed"
                  >
                    {preview && preview.items.length === 0 ? (
                      <>
                        <strong>Atención:</strong> el archivo no contiene cartas.
                        En modo <strong>REPLACE</strong> se vaciará por completo
                        tu colección guardada.
                      </>
                    ) : (
                      <>
                        <strong>Atención:</strong> en modo <strong>REPLACE</strong>{' '}
                        se eliminarán todas las cartas de tu colección actual que no
                        figuren en el archivo.
                      </>
                    )}
                  </div>
                )}

                {isEmptyItemsBlocked && (
                  <div className="px-3.5 py-2.5 rounded-lg bg-slate-800 border border-slate-600 text-slate-300 text-xs">
                    El archivo no contiene cartas para combinar en modo{' '}
                    <strong>MERGE</strong>. Selecciona{' '}
                    <strong>Reemplazar todo (REPLACE)</strong> si deseas vaciar tu
                    colección.
                  </div>
                )}
              </div>

              {/* Botones de acción */}
              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-800">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={isImporting}
                  className="px-4 py-2 rounded-lg text-sm font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 disabled:opacity-40 transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleConfirmImport}
                  disabled={!canConfirm}
                  className={`px-5 py-2 rounded-lg text-sm font-semibold text-white disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer ${
                    mode === 'REPLACE'
                      ? 'bg-red-600 hover:bg-red-500'
                      : 'bg-blue-600 hover:bg-blue-500'
                  }`}
                >
                  {isImporting
                    ? 'Importando...'
                    : mode === 'REPLACE'
                      ? 'Confirmar reemplazo'
                      : 'Confirmar importación'}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}

export default CollectionImportModal;
