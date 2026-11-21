import { useState, useMemo } from 'react';
import {
  MIN_COLLECTION_QTY,
  MAX_COLLECTION_QTY,
  PLAYSET_QTY,
} from '../hooks/useCollection';

const STATUS_OPTIONS = [
  { id: 'all', label: 'Todas' },
  { id: 'owned', label: 'En colección' },
  { id: 'missing', label: 'Faltantes' },
  { id: 'playset', label: 'Playset (4+)' },
];

function BinderCard({ card, ownedQuantity, onSetQuantity, onInspectCard }) {
  const [isEditing, setIsEditing] = useState(false);
  const [draftValue, setDraftValue] = useState('');

  const isOwned = ownedQuantity > 0;
  const isPlayset = ownedQuantity >= PLAYSET_QTY;

  const commitDraftValue = (rawValue) => {
    const trimmed = rawValue.trim();
    if (trimmed === '') {
      onSetQuantity(card.id, MIN_COLLECTION_QTY);
      return;
    }

    const parsed = Number.parseInt(trimmed, 10);
    if (Number.isNaN(parsed)) {
      return;
    }

    const clamped = Math.min(
      MAX_COLLECTION_QTY,
      Math.max(MIN_COLLECTION_QTY, parsed)
    );
    onSetQuantity(card.id, clamped);
  };

  const handleInputFocus = (event) => {
    setIsEditing(true);
    setDraftValue(String(ownedQuantity));
    event.target.select();
  };

  const handleInputChange = (event) => {
    const nextRaw = event.target.value;
    // Permite vaciar temporalmente el campo o escribir dígitos sin enviar peticiones inválidas
    if (nextRaw === '') {
      setDraftValue('');
      return;
    }
    if (!/^\d+$/.test(nextRaw)) {
      return;
    }

    const parsed = Number.parseInt(nextRaw, 10);
    const clamped = Math.min(MAX_COLLECTION_QTY, parsed);
    setDraftValue(String(clamped));
    onSetQuantity(card.id, clamped);
  };

  const handleInputBlur = () => {
    commitDraftValue(draftValue);
    setIsEditing(false);
  };

  const handleInputKeyDown = (event) => {
    if (event.key === 'Enter') {
      event.currentTarget.blur();
    } else if (event.key === 'Escape') {
      setIsEditing(false);
      setDraftValue(String(ownedQuantity));
      event.currentTarget.blur();
    }
  };

  const handleDecrement = () => {
    setIsEditing(false);
    if (ownedQuantity > MIN_COLLECTION_QTY) {
      onSetQuantity(card.id, ownedQuantity - 1);
    }
  };

  const handleIncrement = () => {
    setIsEditing(false);
    if (ownedQuantity < MAX_COLLECTION_QTY) {
      onSetQuantity(card.id, ownedQuantity + 1);
    }
  };

  return (
    <div
      onContextMenu={(event) => {
        event.preventDefault();
        onInspectCard(card);
      }}
      className={`relative bg-slate-800 rounded-xl overflow-hidden shadow-md border transition-all duration-200 flex flex-col ${
        isPlayset
          ? 'border-emerald-500/80 ring-1 ring-emerald-500/30'
          : isOwned
            ? 'border-blue-500/70 ring-1 ring-blue-500/20'
            : 'border-slate-700/70 hover:border-slate-500'
      }`}
    >
      {/* Botón de detalle (lupa) */}
      <button
        type="button"
        onClick={() => onInspectCard(card)}
        title="Ver detalle de la carta (o clic derecho)"
        aria-label={`Ver detalle de ${card.name}`}
        className="absolute top-2 left-2 z-10 w-7 h-7 rounded-full bg-slate-900/85 hover:bg-blue-600 text-slate-200 hover:text-white border border-slate-600/80 flex items-center justify-center shadow transition-colors cursor-pointer"
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 20 20"
          fill="currentColor"
          className="w-3.5 h-3.5"
          aria-hidden="true"
        >
          <path
            fillRule="evenodd"
            d="M9 3.5a5.5 5.5 0 1 0 3.473 9.766l3.63 3.63a.75.75 0 1 0 1.06-1.06l-3.63-3.63A5.5 5.5 0 0 0 9 3.5ZM5 9a4 4 0 1 1 8 0 4 4 0 0 1-8 0Z"
            clipRule="evenodd"
          />
        </svg>
      </button>

      {/* Badge de copias / playset */}
      {isOwned && (
        <span
          className={`absolute top-2 right-2 z-10 px-2 py-0.5 rounded-full text-xs font-bold shadow-md border ${
            isPlayset
              ? 'bg-emerald-600 text-white border-emerald-400'
              : 'bg-blue-600 text-white border-blue-400'
          }`}
        >
          {isPlayset ? `✓ x${ownedQuantity}` : `x${ownedQuantity}`}
        </span>
      )}

      {/* Arte de la carta: atenuada en 0 copias y color completo al tener >= 1 */}
      <button
        type="button"
        onClick={handleIncrement}
        title={
          isOwned
            ? `Añadir otra copia de ${card.name}`
            : `Marcar ${card.name} como obtenida (+1)`
        }
        className="text-left focus:outline-none group cursor-pointer"
      >
        <div className="relative overflow-hidden bg-slate-900">
          <img
            src={card.imageUrl}
            alt={card.name}
            loading="lazy"
            className={`w-full h-auto transition-all duration-300 group-hover:scale-[1.03] ${
              isOwned
                ? 'opacity-100 grayscale-0'
                : 'opacity-45 grayscale group-hover:opacity-75 group-hover:grayscale-[35%]'
            }`}
          />
        </div>
        <div className="px-2 pt-2 pb-1 text-center">
          <p
            className={`text-sm font-semibold truncate ${
              isOwned ? 'text-white' : 'text-slate-400'
            }`}
          >
            {card.name}
          </p>
          <p className="text-xs text-slate-400 truncate">
            {card.cardNumber} · {card.color}
            {card.rarity ? ` · ${card.rarity.toUpperCase()}` : ''}
          </p>
        </div>
      </button>

      {/* Controles rápidos -, input numérico editable y + */}
      <div className="mt-auto px-2 pb-2 pt-1.5 flex items-center gap-1.5">
        <button
          type="button"
          onClick={handleDecrement}
          disabled={ownedQuantity <= MIN_COLLECTION_QTY}
          aria-label={`Quitar 1 copia de ${card.name}`}
          className="w-8 py-1 rounded-lg bg-slate-700/80 hover:bg-red-600/80 text-slate-200 hover:text-white text-sm font-bold disabled:opacity-30 disabled:hover:bg-slate-700/80 disabled:cursor-not-allowed transition-colors cursor-pointer"
        >
          −
        </button>

        <input
          type="text"
          inputMode="numeric"
          aria-label={`Copias de ${card.name} en colección`}
          value={isEditing ? draftValue : String(ownedQuantity)}
          onFocus={handleInputFocus}
          onChange={handleInputChange}
          onBlur={handleInputBlur}
          onKeyDown={handleInputKeyDown}
          className="flex-1 min-w-0 py-1 px-1 text-center rounded-lg bg-slate-900 border border-slate-700 text-sm font-bold text-white focus:outline-none focus:border-blue-500 transition-colors"
        />

        <button
          type="button"
          onClick={handleIncrement}
          disabled={ownedQuantity >= MAX_COLLECTION_QTY}
          aria-label={`Añadir 1 copia de ${card.name}`}
          className="w-8 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-bold disabled:opacity-35 disabled:hover:bg-blue-600 disabled:cursor-not-allowed transition-colors cursor-pointer"
        >
          +
        </button>
      </div>
    </div>
  );
}

function CollectionView({
  filteredCards,
  isAuthenticated,
  collection,
  hasActiveCatalogFilters,
  onClearCatalogFilters,
  onInspectCard,
  onOpenAuthModal,
}) {
  const [statusFilter, setStatusFilter] = useState('all');

  const {
    isLoading,
    error,
    stats,
    getOwnedQuantity,
    setCardQuantity,
    reloadCollection,
    dismissError,
  } = collection;

  const { visibleCards, statusCounts } = useMemo(() => {
    const counts = {
      all: filteredCards.length,
      owned: 0,
      missing: 0,
      playset: 0,
    };

    const result = [];
    for (const card of filteredCards) {
      const qty = getOwnedQuantity(card.id);
      if (qty > 0) counts.owned += 1;
      else counts.missing += 1;
      if (qty >= PLAYSET_QTY) counts.playset += 1;

      if (
        statusFilter === 'all' ||
        (statusFilter === 'owned' && qty > 0) ||
        (statusFilter === 'missing' && qty === 0) ||
        (statusFilter === 'playset' && qty >= PLAYSET_QTY)
      ) {
        result.push(card);
      }
    }

    return { visibleCards: result, statusCounts: counts };
  }, [filteredCards, getOwnedQuantity, statusFilter]);

  if (!isAuthenticated) {
    return (
      <section className="max-w-2xl mx-auto mt-8 p-6 sm:p-8 rounded-2xl bg-slate-800/80 border border-slate-700 shadow-xl text-center space-y-5">
        <div className="w-12 h-12 mx-auto rounded-2xl bg-blue-600/20 border border-blue-500/40 flex items-center justify-center text-blue-400">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 24 24"
            fill="currentColor"
            className="w-6 h-6"
            aria-hidden="true"
          >
            <path d="M5.625 3.75a2.625 2.625 0 1 0 0 5.25h12.75a2.625 2.625 0 0 0 0-5.25H5.625ZM3.75 11.25a.75.75 0 0 0 0 1.5h16.5a.75.75 0 0 0 0-1.5H3.75ZM3 15.75a.75.75 0 0 1 .75-.75h16.5a.75.75 0 0 1 0 1.5H3.75a.75.75 0 0 1-.75-.75ZM3.75 18.75a.75.75 0 0 0 0 1.5h16.5a.75.75 0 0 0 0-1.5H3.75Z" />
          </svg>
        </div>

        <div className="space-y-2">
          <h2 className="text-2xl font-bold text-white">
            Tu Binder de Colección
          </h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            Lleva el control exacto de cuántas copias tienes de cada carta,
            consulta tu porcentaje de completado por expansión, identifica tus
            playsets (4+) y descubre automáticamente qué cartas te faltan en el
            Deck Builder.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
          <button
            type="button"
            onClick={() => onOpenAuthModal('login')}
            className="px-5 py-2.5 rounded-xl text-sm font-semibold bg-blue-600 hover:bg-blue-500 text-white transition-colors cursor-pointer"
          >
            Iniciar sesión
          </button>
          <button
            type="button"
            onClick={() => onOpenAuthModal('register')}
            className="px-5 py-2.5 rounded-xl text-sm font-semibold bg-slate-900 hover:bg-slate-700 text-slate-100 border border-slate-600 transition-colors cursor-pointer"
          >
            Crear cuenta gratis
          </button>
        </div>
      </section>
    );
  }

  return (
    <div className="space-y-6">
      {/* Panel de progreso general y por expansión */}
      <section
        aria-label="Resumen de progreso de colección"
        className="rounded-xl bg-slate-800/80 border border-slate-700/80 p-4 sm:p-5 shadow-lg space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-white">
              Progreso de tu Colección
            </h2>
            <p className="text-xs text-slate-400">
              Haz clic en una carta o usa − / + para actualizar tus copias al
              instante.
            </p>
          </div>
          <button
            type="button"
            onClick={reloadCollection}
            disabled={isLoading}
            className="self-start sm:self-auto px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-900 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 disabled:opacity-40 transition-colors cursor-pointer"
          >
            {isLoading ? 'Sincronizando...' : '↻ Sincronizar'}
          </button>
        </div>

        {/* Métricas globales */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-xl bg-slate-900/80 border border-slate-700/70 p-3.5 space-y-2">
            <div className="flex items-baseline justify-between">
              <span className="text-xs uppercase tracking-wider text-slate-400">
                Cartas únicas
              </span>
              <span className="text-sm font-bold text-blue-400">
                {stats.completionPercent}%
              </span>
            </div>
            <p className="text-xl font-bold text-white">
              {stats.ownedUniqueCount}{' '}
              <span className="text-sm font-normal text-slate-400">
                / {stats.totalCardsCount}
              </span>
            </p>
            <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-blue-500 transition-all duration-300"
                style={{ width: `${stats.completionPercent}%` }}
              />
            </div>
          </div>

          <div className="rounded-xl bg-slate-900/80 border border-slate-700/70 p-3.5 flex flex-col justify-between">
            <span className="text-xs uppercase tracking-wider text-slate-400">
              Copias totales
            </span>
            <p className="text-2xl font-bold text-white mt-1">
              {stats.totalCopiesCount}
            </p>
            <p className="text-xs text-slate-400 mt-1">
              Unidades registradas en tu binder
            </p>
          </div>

          <div className="rounded-xl bg-slate-900/80 border border-slate-700/70 p-3.5 flex flex-col justify-between">
            <span className="text-xs uppercase tracking-wider text-slate-400">
              Playsets completos (4+)
            </span>
            <p className="text-2xl font-bold text-emerald-400 mt-1">
              {stats.playsetsCount}
            </p>
            <p className="text-xs text-slate-400 mt-1">
              Cartas con 4 o más copias listas para mazo
            </p>
          </div>
        </div>

        {/* Desglose por expansión */}
        {stats.setProgress.length > 0 && (
          <div className="pt-2 border-t border-slate-700/70 space-y-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Progreso por expansión
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {stats.setProgress.map((setItem) => (
                <div
                  key={setItem.setCode}
                  className="rounded-lg bg-slate-900/70 border border-slate-700/60 p-3 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-100 truncate">
                      {setItem.setName
                        ? `${setItem.setCode} — ${setItem.setName}`
                        : setItem.setCode}
                    </span>
                    <span className="font-bold text-blue-300 shrink-0">
                      {setItem.percent}%
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full transition-all duration-300 ${
                        setItem.percent === 100
                          ? 'bg-emerald-500'
                          : 'bg-blue-500'
                      }`}
                      style={{ width: `${setItem.percent}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-slate-400">
                    {setItem.ownedUnique} / {setItem.totalCards} únicas ·{' '}
                    {setItem.playsets} playsets · {setItem.totalCopies} copias
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Banner de error si falla la sincronización */}
      {error && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 px-4 py-3 rounded-xl bg-red-950/60 border border-red-700/70 text-red-200 text-sm"
        >
          <div className="space-y-1">
            <p>{error}</p>
            <button
              type="button"
              onClick={reloadCollection}
              className="text-xs underline text-red-300 hover:text-white cursor-pointer"
            >
              Reintentar carga
            </button>
          </div>
          <button
            type="button"
            onClick={dismissError}
            aria-label="Cerrar error de colección"
            className="opacity-75 hover:opacity-100 font-bold cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* Selector de estado de colección */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="group"
          aria-label="Filtrar por estado en colección"
          className="flex flex-wrap gap-2"
        >
          {STATUS_OPTIONS.map((option) => {
            const isActive = statusFilter === option.id;
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => setStatusFilter(option.id)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-blue-600 text-white border-blue-500 shadow'
                    : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700 hover:text-white'
                }`}
              >
                {option.label}{' '}
                <span
                  className={`ml-1 ${
                    isActive ? 'text-blue-100' : 'text-slate-400'
                  }`}
                >
                  ({statusCounts[option.id]})
                </span>
              </button>
            );
          })}
        </div>

        <p className="text-xs text-slate-400">
          Mostrando <span className="font-semibold text-white">{visibleCards.length}</span>{' '}
          {visibleCards.length === 1 ? 'carta' : 'cartas'} en el binder
        </p>
      </div>

      {/* Grid del Binder */}
      {isLoading && stats.totalCopiesCount === 0 ? (
        <p className="text-center text-slate-400 py-10">
          Cargando tu colección desde MySQL...
        </p>
      ) : visibleCards.length === 0 ? (
        <div className="text-center text-slate-400 py-12 space-y-3">
          <p>
            No hay cartas que coincidan con el filtro de colección y búsqueda
            actuales.
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            {statusFilter !== 'all' && (
              <button
                type="button"
                onClick={() => setStatusFilter('all')}
                className="px-4 py-2 rounded-lg text-sm font-medium bg-slate-800 hover:bg-slate-700 text-white border border-slate-600 transition-colors cursor-pointer"
              >
                Ver todas en colección
              </button>
            )}
            {hasActiveCatalogFilters && (
              <button
                type="button"
                onClick={onClearCatalogFilters}
                className="px-4 py-2 rounded-lg text-sm font-medium bg-blue-600 hover:bg-blue-500 text-white transition-colors cursor-pointer"
              >
                Limpiar filtros de cartas
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
          {visibleCards.map((card) => (
            <BinderCard
              key={card.id}
              card={card}
              ownedQuantity={getOwnedQuantity(card.id)}
              onSetQuantity={setCardQuantity}
              onInspectCard={onInspectCard}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export default CollectionView;
