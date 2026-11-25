import { useI18n } from '../i18n/useI18n';
import { getSafeExternalHttpsUrl } from '../utils/safeUrl';

const SAFE_KOFI_URL = getSafeExternalHttpsUrl(import.meta.env.VITE_KOFI_URL);

function Footer() {
  const { t } = useI18n();

  return (
    <footer className="max-w-7xl mx-auto mt-12 pt-6 pb-4 border-t border-slate-800/90 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-400">
      <p className="text-center sm:text-left leading-relaxed max-w-2xl">
        {t('footer.disclaimer')}
      </p>

      {SAFE_KOFI_URL && (
        <a
          href={SAFE_KOFI_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-slate-800/90 hover:bg-amber-500/15 text-slate-200 hover:text-amber-200 border border-slate-700 hover:border-amber-400/60 font-semibold font-display transition-colors shrink-0"
        >
          <span aria-hidden="true">☕</span>
          <span>{t('footer.supportKofi')}</span>
        </a>
      )}
    </footer>
  );
}

export default Footer;
