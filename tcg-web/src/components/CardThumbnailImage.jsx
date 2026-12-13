import { useState } from 'react';
import { getCardThumbUrl, getSafeImageUrl } from '../utils/safeUrl';
import { useI18n } from '../i18n/useI18n';

/**
 * Carga la miniatura ligera (360px) en rejillas con fallback de intento único
 * a la imagen HD original (800px) y estado final de respaldo sin bucles infinitos.
 */
function CardThumbnailImage({
  imageUrl,
  alt,
  className = 'w-full h-auto',
  fallbackClassName = 'w-full aspect-[5/7] bg-[#0B0F17] flex items-center justify-center text-xs text-slate-500 px-2 text-center',
}) {
  const { t } = useI18n();
  const hdUrl = getSafeImageUrl(imageUrl);
  const thumbUrl = getCardThumbUrl(imageUrl);

  // Almacena el estado asociado a la URL actual (se reinicia automáticamente si cambia imageUrl)
  const [fallbackState, setFallbackState] = useState({
    url: null,
    stage: 'thumb',
  });

  const currentStage =
    fallbackState.url === hdUrl
      ? fallbackState.stage
      : thumbUrl && thumbUrl !== hdUrl
        ? 'thumb'
        : 'hd';

  if (!hdUrl || currentStage === 'failed') {
    return <div className={fallbackClassName}>{t('common.noImage')}</div>;
  }

  const activeSrc = currentStage === 'thumb' ? thumbUrl : hdUrl;

  const handleError = () => {
    if (currentStage === 'thumb' && hdUrl && hdUrl !== thumbUrl) {
      setFallbackState({ url: hdUrl, stage: 'hd' });
    } else {
      setFallbackState({ url: hdUrl, stage: 'failed' });
    }
  };

  return (
    <img
      src={activeSrc}
      alt={alt}
      loading="lazy"
      onError={handleError}
      className={className}
    />
  );
}

export default CardThumbnailImage;
