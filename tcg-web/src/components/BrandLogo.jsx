/**
 * Identidad de marca AlysionDB con isotipo geométrico minimalista
 * inspirado en un Digivice clásico / nodo digital táctico.
 */
function BrandLogo() {
  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      {/* Isotipo Digivice / nodo digital original */}
      <span
        aria-hidden="true"
        className="relative w-9 h-9 rounded-lg bg-[#111827] border border-[#233047] shadow-[0_0_20px_-8px_rgba(0,209,255,0.65)] flex items-center justify-center shrink-0"
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 36 36"
          fill="none"
          className="w-7 h-7"
        >
          {/* Carcasa octagonal estilo terminal Digivice */}
          <path
            d="M11 4.5H25L31.5 11V25L25 31.5H11L4.5 25V11L11 4.5Z"
            stroke="#00D1FF"
            strokeWidth="1.6"
            fill="#0B0F17"
          />
          {/* Antena / pin superior sutil */}
          <path
            d="M22.5 2.2V4.5"
            stroke="#00D1FF"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          {/* Pantalla interior cuadrada */}
          <rect
            x="10.5"
            y="10.5"
            width="15"
            height="15"
            rx="2.5"
            stroke="#324463"
            strokeWidth="1.4"
            fill="#161F30"
          />
          {/* Retícula / nodo digital en pantalla */}
          <path
            d="M18 12.6V15.1M18 20.9V23.4M12.6 18H15.1M20.9 18H23.4"
            stroke="#00D1FF"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
          {/* Núcleo de energía naranja Valor */}
          <rect
            x="15.75"
            y="15.75"
            width="4.5"
            height="4.5"
            rx="1"
            fill="#FF8A00"
          />
          {/* Botones tácticos laterales */}
          <circle cx="7.4" cy="18" r="1.15" fill="#00D1FF" />
          <circle cx="28.6" cy="16.2" r="1" fill="#94A3B8" />
          <circle cx="28.6" cy="19.8" r="1" fill="#FF8A00" />
        </svg>
      </span>

      <h1 className="font-display text-2xl sm:text-[1.7rem] font-bold tracking-tight text-slate-50 leading-none inline-flex items-center gap-1.5">
        <span>Alysion</span>
        <span className="font-mono-code text-sm sm:text-[0.95rem] font-bold tracking-wider px-1.5 py-0.5 rounded-md bg-[#00D1FF]/12 text-[#00D1FF] border border-[#00D1FF]/45 shadow-[0_0_12px_-4px_rgba(0,209,255,0.6)]">
          DB
        </span>
      </h1>
    </div>
  );
}

export default BrandLogo;
