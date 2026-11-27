import { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useI18n } from '../i18n/useI18n';
import {
  formatDeckAsText,
  formatDeckAsSimJson,
} from '../utils/deckTextFormat';
import {
  renderDeckToCanvas,
  downloadDeckPng,
  copyDeckPngToClipboard,
  supportsClipboardImageCopy,
} from '../utils/deckImageExport';

function DeckExportModal({
  deckName,
  authorUsername = null,
  eggEntries = [],
  mainEntries = [],
  eggCount = 0,
  mainCount = 0,
  onClose,
}) {
  const { t } = useI18n();
  const [activeTab, setActiveTab] = useState('image');
  const [textFormat, setTextFormat] = useState('standard');
  const [isRendering, setIsRendering] = useState(true);
  const [failedImages, setFailedImages] = useState(0);
  const [isDownloading, setIsDownloading] = useState(false);
  const [isCopyingImage, setIsCopyingImage] = useState(false);
  const [imageStatus, setImageStatus] = useState(null);
  const [textCopyStatus, setTextCopyStatus] = useState(null);

  const canvasRef = useRef(null);
  const statusTimerRef = useRef(null);
  const textTimerRef = useRef(null);
  const canCopyImage = useMemo(() => supportsClipboardImageCopy(), []);

  // Bloquea el scroll del fondo mientras el modal está abierto
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  // Cierre con Escape y limpieza de temporizadores
  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      if (statusTimerRef.current) window.clearTimeout(statusTimerRef.current);
      if (textTimerRef.current) window.clearTimeout(textTimerRef.current);
    };
  }, [onClose]);

  const unnamedLabel = t('common.unnamedDeck');

  // Dibuja la ficha directamente en <canvas> cuando está activa la pestaña de imagen
  useEffect(() => {
    if (activeTab !== 'image') return undefined;
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    let cancelled = false;
    setIsRendering(true);

    renderDeckToCanvas(canvas, {
      deckName,
      authorUsername,
      eggEntries,
      mainEntries,
      eggCount,
      mainCount,
      labels: { unnamedDeck: unnamedLabel },
    })
      .then((result) => {
        if (!cancelled && result) {
          setFailedImages(result.failedImages ?? 0);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsRendering(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [
    activeTab,
    deckName,
    authorUsername,
    eggEntries,
    mainEntries,
    eggCount,
    mainCount,
    unnamedLabel,
  ]);

  const exportedText = useMemo(() => {
    if (textFormat === 'simulator') {
      return formatDeckAsSimJson({ eggEntries, mainEntries });
    }
    return formatDeckAsText({ eggEntries, mainEntries, includeFooter: true });
  }, [textFormat, eggEntries, mainEntries]);

  const flashImageStatus = (status) => {
    setImageStatus(status);
    if (statusTimerRef.current) window.clearTimeout(statusTimerRef.current);
    statusTimerRef.current = window.setTimeout(() => {
      setImageStatus(null);
    }, 3000);
  };

  const handleDownloadPng = async () => {
    if (isRendering || isDownloading || !canvasRef.current) return;
    setIsDownloading(true);
    try {
      await downloadDeckPng(canvasRef.current, deckName);
    } finally {
      setIsDownloading(false);
    }
  };

  const handleCopyImage = async () => {
    if (isRendering || isCopyingImage || !canvasRef.current) return;
    setIsCopyingImage(true);
    try {
      await copyDeckPngToClipboard(canvasRef.current);
      flashImageStatus({ type: 'success', key: 'deckExport.imageCopied' });
    } catch {
      flashImageStatus({ type: 'error', key: 'deckExport.imageCopyError' });
    } finally {
      setIsCopyingImage(false);
    }
  };

  const handleCopyText = async () => {
    if (!exportedText) return;
    try {
      await navigator.clipboard.writeText(exportedText);
      setTextCopyStatus('copied');
    } catch {
      setTextCopyStatus('error');
    }

    if (textTimerRef.current) window.clearTimeout(textTimerRef.current);
    textTimerRef.current = window.setTimeout(() => {
      setTextCopyStatus(null);
    }, 2500);
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="deck-export-modal-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#06090F]/85 backdrop-blur-sm p-3 sm:p-5"
    >
      <div className="digivice-panel digivice-hud w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-2xl shadow-2xl">
        {/* Cabecera sticky */}
        <div className="sticky top-0 z-10 flex items-center justify-between gap-4 px-5 py-3.5 bg-[#111827]/95 backdrop-blur border-b border-[#233047]">
          <div className="min-w-0">
            <h2
              id="deck-export-modal-title"
              className="font-display text-lg font-bold text-white truncate"
            >
              {t('deckExport.title')}
            </h2>
            <p className="text-xs text-slate-400 truncate">
              {deckName?.trim() || unnamedLabel} ·{' '}
              <span className="font-mono-code text-[#00D1FF]">
                Eggs {eggCount}/5 · Main {mainCount}/50
              </span>
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={t('deckExport.closeAria')}
            className="w-8 h-8 flex items-center justify-center rounded-lg bg-[#161F30] text-slate-300 border border-[#233047] hover:border-[#00D1FF]/60 hover:text-[#00D1FF] transition-colors cursor-pointer shrink-0"
          >
            ✕
          </button>
        </div>

        {/* Selector de pestaña Imagen / Texto */}
        <div className="px-5 pt-4">
          <div
            role="tablist"
            aria-label={t('deckExport.tabsAria')}
            className="grid grid-cols-2 rounded-xl bg-[#0B0F17] border border-[#233047] p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'image'}
              onClick={() => setActiveTab('image')}
              className={`py-2 rounded-lg font-display text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                activeTab === 'image'
                  ? 'bg-[#161F30] text-[#00D1FF] border border-[#00D1FF]/40 shadow'
                  : 'text-slate-400 hover:text-white border border-transparent'
              }`}
            >
              {t('deckExport.tabImage')}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'text'}
              onClick={() => setActiveTab('text')}
              className={`py-2 rounded-lg font-display text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                activeTab === 'text'
                  ? 'bg-[#161F30] text-[#00D1FF] border border-[#00D1FF]/40 shadow'
                  : 'text-slate-400 hover:text-white border border-transparent'
              }`}
            >
              {t('deckExport.tabText')}
            </button>
          </div>
        </div>

        <div className="p-5 space-y-4">
          {activeTab === 'image' ? (
            <>
              {/* Barra de acciones de imagen */}
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadPng}
                    disabled={isRendering || isDownloading}
                    className="px-4 py-2 rounded-lg font-display text-xs sm:text-sm font-bold bg-[#FF8A00] hover:bg-[#FFA02E] text-[#0B0F17] shadow-[0_0_16px_-6px_rgba(255,138,0,0.7)] disabled:opacity-45 disabled:cursor-wait transition-colors cursor-pointer"
                  >
                    {t('deckExport.downloadPng')}
                  </button>

                  {canCopyImage && (
                    <button
                      type="button"
                      onClick={handleCopyImage}
                      disabled={isRendering || isCopyingImage}
                      className="px-4 py-2 rounded-lg font-display text-xs sm:text-sm font-semibold bg-[#161F30] hover:bg-[#00D1FF]/15 text-[#00D1FF] border border-[#00D1FF]/45 disabled:opacity-45 disabled:cursor-wait transition-colors cursor-pointer"
                    >
                      {t('deckExport.copyImage')}
                    </button>
                  )}
                </div>

                {imageStatus && (
                  <span
                    role="status"
                    className={`text-xs font-semibold px-3 py-1 rounded-lg border ${
                      imageStatus.type === 'success'
                        ? 'bg-emerald-950/60 border-emerald-500/50 text-emerald-300'
                        : 'bg-red-950/60 border-red-600/60 text-red-200'
                    }`}
                  >
                    {t(imageStatus.key)}
                  </span>
                )}
              </div>

              {!canCopyImage && (
                <p className="text-xs text-slate-400">
                  {t('deckExport.clipboardUnsupported')}
                </p>
              )}

              {failedImages > 0 && !isRendering && (
                <div
                  role="status"
                  className="px-3.5 py-2 rounded-lg bg-[#FF8A00]/12 border border-[#FF8A00]/45 text-amber-200 text-xs"
                >
                  {t('deckExport.partialImagesWarning', { count: failedImages })}
                </div>
              )}

              {/* Vista previa directa en <canvas> (sin blob: en <img>, 100% compatible con CSP) */}
              <div className="relative rounded-xl bg-[#0B0F17] border border-[#233047] p-2 overflow-hidden">
                {isRendering && (
                  <div className="absolute inset-0 z-10 flex items-center justify-center bg-[#0B0F17]/80 backdrop-blur-[1px]">
                    <span className="font-mono-code text-xs text-[#00D1FF] px-3 py-1.5 rounded-lg bg-[#111827] border border-[#00D1FF]/40">
                      {t('deckExport.renderingPreview')}
                    </span>
                  </div>
                )}
                <canvas
                  ref={canvasRef}
                  className="w-full h-auto block rounded-lg"
                />
              </div>
            </>
          ) : (
            <>
              {/* Selector de formato de texto + botón Copiar */}
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div
                  role="group"
                  className="inline-flex rounded-lg bg-[#0B0F17] border border-[#233047] p-1"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setTextFormat('standard');
                      setTextCopyStatus(null);
                    }}
                    className={`px-3 py-1.5 rounded-md font-display text-xs font-semibold transition-colors cursor-pointer ${
                      textFormat === 'standard'
                        ? 'bg-[#161F30] text-[#00D1FF] border border-[#00D1FF]/40'
                        : 'text-slate-400 hover:text-white border border-transparent'
                    }`}
                  >
                    {t('deckExport.formatStandard')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTextFormat('simulator');
                      setTextCopyStatus(null);
                    }}
                    className={`px-3 py-1.5 rounded-md font-display text-xs font-semibold transition-colors cursor-pointer ${
                      textFormat === 'simulator'
                        ? 'bg-[#161F30] text-[#00D1FF] border border-[#00D1FF]/40'
                        : 'text-slate-400 hover:text-white border border-transparent'
                    }`}
                  >
                    {t('deckExport.formatSimulator')}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleCopyText}
                  disabled={!exportedText}
                  className={`px-4 py-2 rounded-lg font-display text-xs sm:text-sm font-bold transition-colors cursor-pointer disabled:opacity-40 ${
                    textCopyStatus === 'copied'
                      ? 'bg-emerald-500 text-[#0B0F17]'
                      : 'bg-[#FF8A00] hover:bg-[#FFA02E] text-[#0B0F17]'
                  }`}
                >
                  {textCopyStatus === 'copied'
                    ? t('deckExport.copied')
                    : textCopyStatus === 'error'
                      ? t('deckExport.copyError')
                      : t('deckExport.copyText')}
                </button>
              </div>

              <textarea
                readOnly
                rows={14}
                value={exportedText}
                onFocus={(event) => event.target.select()}
                className="w-full px-3.5 py-3 rounded-xl bg-[#0B0F17] border border-[#233047] font-mono-code text-xs text-slate-100 leading-relaxed focus:outline-none focus:border-[#00D1FF] resize-y"
              />
            </>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}

export default DeckExportModal;
