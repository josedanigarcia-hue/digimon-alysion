import { useI18n } from '../i18n/useI18n';
import { getSafeExternalHttpsUrl } from '../utils/safeUrl';

const SAFE_KOFI_URL = getSafeExternalHttpsUrl(import.meta.env.VITE_KOFI_URL);

function Footer() {
  const { t } = useI18n();

  return (
      <footer className="w-full max-w-7xl mx-auto mt-12 pt-6 pb-4 border-t border-[#233047] flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-400">
        <p className="text-center sm:text-left leading-relaxed max-w-2xl">
          {t('footer.disclaimer')}
        </p>

        {SAFE_KOFI_URL && (
          <a
            href={SAFE_KOFI_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#111827] hover:bg-[#FF8A00]/15 text-slate-200 hover:text-[#FFB347] border border-[#233047] hover:border-[#FF8A00]/60 font-semibold font-display transition-colors shrink-0"
          >
            <span aria-hidden="true">☕</span>
            <span>{t('footer.supportKofi')}</span>
          </a>
        )}
      </footer>
      );
}

      export default Footer;
