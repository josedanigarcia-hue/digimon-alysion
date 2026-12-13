import { getSafeImageUrl } from './safeUrl';
import { getVariantDisplayLabel, isBoxTopperVariant } from './cardVariants';
import { computeDeckStats } from './deckStats';

const CANVAS_WIDTH = 1600;
const OUTER_PAD = 44;
const INNER_PAD = 36;
const GRID_COLS = 8;
const GRID_GAP = 16;
const CARD_ASPECT = 7 / 5; // Proporción 5:7 oficial de Digimon TCG
const IMAGE_LOAD_TIMEOUT_MS = 6000;
const FONTS_READY_TIMEOUT_MS = 1800;

const MAIN_TYPE_ORDER = ['Digimon', 'Tamer', 'Option'];

const COLORS = {
  bg: '#0B0F17',
  surface: '#111827',
  elevated: '#161F30',
  border: '#233047',
  borderStrong: '#324463',
  cyan: '#00D1FF',
  cyanTint: '#0E2F42',
  cyanBorder: '#00A4CE',
  amber: '#FF8A00',
  amberTint: '#30241D',
  amberBorder: '#CC7212',
  emerald: '#34D399',
  violet: '#A78BFA',
  white: '#F8FAFC',
  slate200: '#E2E8F0',
  slate300: '#CBD5E1',
  slate400: '#94A3B8',
};

const CARD_COLOR_ACCENTS = {
  red: '#EF4444',
  blue: '#38BDF8',
  yellow: '#FACC15',
  green: '#34D399',
  black: '#94A3B8',
  purple: '#C084FC',
  white: '#F1F5F9',
};

const FONT_DISPLAY =
  '"Space Grotesk", "Inter", system-ui, -apple-system, sans-serif';
const FONT_MONO =
  'ui-monospace, "Cascadia Mono", "SFMono-Regular", Menlo, Consolas, monospace';

function drawRoundedRect(ctx, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

function truncateText(ctx, text, maxWidth) {
  const safe = String(text ?? '');
  if (ctx.measureText(safe).width <= maxWidth) return safe;
  let result = safe;
  while (result.length > 1 && ctx.measureText(`${result}…`).width > maxWidth) {
    result = result.slice(0, -1);
  }
  return `${result}…`;
}

async function waitForFontsReady() {
  if (typeof document === 'undefined' || !document.fonts?.ready) {
    return;
  }
  try {
    await Promise.race([
      document.fonts.ready,
      new Promise((resolve) =>
        window.setTimeout(resolve, FONTS_READY_TIMEOUT_MS)
      ),
    ]);
  } catch {
    // Continúa con las fuentes del sistema si la API FontFaceSet falla
  }
}

/**
 * Resuelve únicamente URLs del mismo origen que la app (ej. /images/cards/*.webp).
 * Evita cargar URLs externas sin garantías CORS que contaminarían (taint) el Canvas
 * y bloquearían canvas.toBlob() con SecurityError.
 */
function resolveSameOriginImageUrl(rawUrl) {
  const safeUrl = getSafeImageUrl(rawUrl);
  if (!safeUrl || typeof window === 'undefined') {
    return null;
  }

  try {
    const parsed = new URL(safeUrl, window.location.origin);
    if (parsed.origin !== window.location.origin) {
      return null;
    }
    return parsed.href;
  } catch {
    return null;
  }
}

function loadSameOriginImage(rawUrl) {
  return new Promise((resolve, reject) => {
    const sameOriginUrl = resolveSameOriginImageUrl(rawUrl);
    if (!sameOriginUrl) {
      reject(new Error('Image URL is missing or cross-origin'));
      return;
    }

    const img = new Image();
    let settled = false;

    const cleanupAndFinish = (fn, arg) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timerId);
      img.onload = null;
      img.onerror = null;
      fn(arg);
    };

    const timerId = window.setTimeout(
      () => cleanupAndFinish(reject, new Error('Image load timeout')),
      IMAGE_LOAD_TIMEOUT_MS
    );

    img.onload = () => {
      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
        cleanupAndFinish(resolve, img);
      } else {
        cleanupAndFinish(reject, new Error('Empty image dimensions'));
      }
    };
    img.onerror = () =>
      cleanupAndFinish(reject, new Error('Image failed to load'));
    img.src = sameOriginUrl;
  });
}

function compareVariantOrder(a, b) {
  const altDiff = (a.card.isAltArt ? 1 : 0) - (b.card.isAltArt ? 1 : 0);
  if (altDiff !== 0) return altDiff;
  return (a.card.variantCode ?? 'NORMAL').localeCompare(
    b.card.variantCode ?? 'NORMAL'
  );
}

function sortEggEntries(a, b) {
  const numDiff = (a.card.cardNumber ?? '').localeCompare(
    b.card.cardNumber ?? ''
  );
  if (numDiff !== 0) return numDiff;
  return compareVariantOrder(a, b);
}

function sortMainEntries(a, b) {
  const typeA = MAIN_TYPE_ORDER.indexOf(a.card.cardType);
  const typeB = MAIN_TYPE_ORDER.indexOf(b.card.cardType);
  const orderA = typeA === -1 ? MAIN_TYPE_ORDER.length : typeA;
  const orderB = typeB === -1 ? MAIN_TYPE_ORDER.length : typeB;
  if (orderA !== orderB) return orderA - orderB;

  const levelA = a.card.level ?? 99;
  const levelB = b.card.level ?? 99;
  if (levelA !== levelB) return levelA - levelB;

  const numDiff = (a.card.cardNumber ?? '').localeCompare(
    b.card.cardNumber ?? ''
  );
  if (numDiff !== 0) return numDiff;

  return compareVariantOrder(a, b);
}

function normalizeAndPartitionEntries({ cards, eggEntries, mainEntries }) {
  const rawList = Array.isArray(cards)
    ? cards
    : [...(eggEntries ?? []), ...(mainEntries ?? [])];

  const eggs = [];
  const main = [];

  for (const raw of rawList) {
    if (!raw) continue;
    const card = raw.card ?? raw;
    const quantity = Number(raw.quantity ?? 1);
    if (!card || quantity <= 0) continue;

    const entry = { card, quantity };
    if (String(card.cardType ?? '').toLowerCase() === 'digi-egg') {
      eggs.push(entry);
    } else {
      main.push(entry);
    }
  }

  eggs.sort(sortEggEntries);
  main.sort(sortMainEntries);

  const eggCount = eggs.reduce((sum, item) => sum + item.quantity, 0);
  const mainCount = main.reduce((sum, item) => sum + item.quantity, 0);

  return {
    eggs,
    main,
    eggCount,
    mainCount,
    allEntries: [...eggs, ...main],
  };
}

function buildCurveBuckets(stats, allEntries, eggCount) {
  const resolvedStats = stats ?? computeDeckStats(allEntries);
  const levelMap = new Map();
  for (const item of resolvedStats.levelCurve ?? []) {
    levelMap.set(item.key, item.count);
  }

  return [
    { label: 'Lv.2', count: eggCount, accent: COLORS.cyan },
    { label: 'Lv.3', count: levelMap.get('lv3') ?? 0, accent: COLORS.cyan },
    { label: 'Lv.4', count: levelMap.get('lv4') ?? 0, accent: COLORS.cyan },
    { label: 'Lv.5', count: levelMap.get('lv5') ?? 0, accent: COLORS.cyan },
    { label: 'Lv.6', count: levelMap.get('lv6') ?? 0, accent: COLORS.amber },
    { label: 'Lv.7', count: levelMap.get('lv7') ?? 0, accent: COLORS.amber },
    {
      label: 'Tamer',
      count: levelMap.get('tamer') ?? 0,
      accent: COLORS.emerald,
    },
    {
      label: 'Option',
      count: levelMap.get('option') ?? 0,
      accent: COLORS.violet,
    },
  ];
}

function drawBackgroundGrid(ctx, width, height) {
  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(0, 0, width, height);

  const radial = ctx.createRadialGradient(
    width * 0.5,
    0,
    40,
    width * 0.5,
    0,
    width * 0.65
  );
  radial.addColorStop(0, 'rgba(0, 209, 255, 0.085)');
  radial.addColorStop(1, 'rgba(0, 209, 255, 0)');
  ctx.fillStyle = radial;
  ctx.fillRect(0, 0, width, height);

  ctx.save();
  ctx.strokeStyle = 'rgba(0, 209, 255, 0.035)';
  ctx.lineWidth = 1;
  const step = 32;
  ctx.beginPath();
  for (let x = 0; x <= width; x += step) {
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, height);
  }
  for (let y = 0; y <= height; y += step) {
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(width, y + 0.5);
  }
  ctx.stroke();
  ctx.restore();
}

function drawHudCorners(ctx, x, y, width, height) {
  const len = 18;
  ctx.save();
  ctx.lineWidth = 2.5;
  ctx.lineCap = 'square';

  ctx.strokeStyle = COLORS.cyan;
  ctx.beginPath();
  ctx.moveTo(x, y + len);
  ctx.lineTo(x, y);
  ctx.lineTo(x + len, y);
  ctx.stroke();

  ctx.strokeStyle = COLORS.amber;
  ctx.beginPath();
  ctx.moveTo(x + width - len, y);
  ctx.lineTo(x + width, y);
  ctx.lineTo(x + width, y + len);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(0, 209, 255, 0.45)';
  ctx.beginPath();
  ctx.moveTo(x, y + height - len);
  ctx.lineTo(x, y + height);
  ctx.lineTo(x + len, y + height);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 138, 0, 0.45)';
  ctx.beginPath();
  ctx.moveTo(x + width - len, y + height);
  ctx.lineTo(x + width, y + height);
  ctx.lineTo(x + width, y + height - len);
  ctx.stroke();
  ctx.restore();
}

function drawDigiviceGlyph(ctx, x, y, size) {
  ctx.save();
  drawRoundedRect(ctx, x, y, size, size, 8);
  ctx.fillStyle = COLORS.elevated;
  ctx.fill();
  ctx.strokeStyle = COLORS.borderStrong;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const pad = size * 0.22;
  drawRoundedRect(ctx, x + pad, y + pad, size - pad * 2, size - pad * 2, 4);
  ctx.fillStyle = COLORS.bg;
  ctx.fill();
  ctx.strokeStyle = COLORS.cyan;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const cx = x + size / 2;
  const cy = y + size / 2;
  const r = size * 0.14;
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.lineTo(cx + r, cy);
  ctx.lineTo(cx, cy + r);
  ctx.lineTo(cx - r, cy);
  ctx.closePath();
  ctx.fillStyle = COLORS.amber;
  ctx.fill();
  ctx.restore();
}

function drawCardTile(ctx, entry, loadedImg, x, y, width, height, t) {
  const { card, quantity } = entry;
  const radius = 12;

  ctx.save();
  drawRoundedRect(ctx, x, y, width, height, radius);
  ctx.fillStyle = COLORS.bg;
  ctx.fill();
  ctx.clip();

  if (loadedImg) {
    const imgRatio = loadedImg.naturalWidth / loadedImg.naturalHeight;
    const boxRatio = width / height;
    let drawW;
    let drawH;
    let dx = x;
    const dy = y;

    if (imgRatio > boxRatio) {
      drawH = height;
      drawW = height * imgRatio;
      dx = x - (drawW - width) / 2;
    } else {
      drawW = width;
      drawH = width / imgRatio;
    }
    ctx.drawImage(loadedImg, dx, dy, drawW, drawH);
  } else {
    // Marco de respaldo elegante sin abortar ni contaminar el Canvas
    const primaryColor = (card.color ?? '')
      .split(/[/,|]+/)[0]
      .trim()
      .toLowerCase();
    const accent = CARD_COLOR_ACCENTS[primaryColor] ?? COLORS.cyan;

    ctx.fillStyle = COLORS.elevated;
    ctx.fillRect(x, y, width, height);
    ctx.fillStyle = accent;
    ctx.fillRect(x, y, width, 6);

    ctx.fillStyle = COLORS.slate400;
    ctx.font = `600 11px ${FONT_MONO}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      truncateText(ctx, card.cardType ?? 'CARD', width - 20),
      x + width / 2,
      y + height * 0.34
    );

    ctx.fillStyle = COLORS.white;
    ctx.font = `700 15px ${FONT_DISPLAY}`;
    ctx.fillText(
      truncateText(ctx, card.name ?? 'Card', width - 20),
      x + width / 2,
      y + height * 0.5
    );

    ctx.fillStyle = COLORS.cyan;
    ctx.font = `700 13px ${FONT_MONO}`;
    ctx.fillText(
      truncateText(ctx, card.cardNumber ?? '', width - 20),
      x + width / 2,
      y + height * 0.63
    );
  }

  // Degradado inferior sutil para asegurar legibilidad de badges
  const bottomGrad = ctx.createLinearGradient(
    x,
    y + height - 56,
    x,
    y + height
  );
  bottomGrad.addColorStop(0, 'rgba(11, 15, 23, 0)');
  bottomGrad.addColorStop(1, 'rgba(11, 15, 23, 0.84)');
  ctx.fillStyle = bottomGrad;
  ctx.fillRect(x, y + height - 56, width, 56);
  ctx.restore();

  // Borde fino de la carta
  ctx.save();
  drawRoundedRect(ctx, x + 0.5, y + 0.5, width - 1, height - 1, radius);
  ctx.strokeStyle = card.isAltArt
    ? 'rgba(255, 138, 0, 0.72)'
    : COLORS.borderStrong;
  ctx.lineWidth = card.isAltArt ? 1.8 : 1.2;
  ctx.stroke();
  ctx.restore();

  // Etiqueta discreta de variante desacoplada vía cardVariants.js
  if (card.isAltArt) {
    const isBoxTopper = isBoxTopperVariant(card);
    const rawVariantText = getVariantDisplayLabel(card, { compact: true, t });
    const variantText = truncateText(
      ctx,
      String(rawVariantText).toUpperCase(),
      width - 74
    );
    ctx.save();
    ctx.font = `700 11px ${FONT_MONO}`;
    const pillW = Math.max(
      40,
      Math.min(width - 68, Math.ceil(ctx.measureText(variantText).width) + 14)
    );
    const pillH = 22;
    const pillX = x + 8;
    const pillY = y + height - pillH - 8;

    drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 6);
    ctx.fillStyle = isBoxTopper
      ? 'rgba(88, 28, 135, 0.92)'
      : 'rgba(120, 53, 15, 0.92)';
    ctx.fill();
    ctx.strokeStyle = isBoxTopper ? COLORS.violet : COLORS.amber;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = COLORS.white;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(variantText, pillX + pillW / 2, pillY + pillH / 2 + 0.5);
    ctx.restore();
  }

  // Insignia de copias (×4 en ámbar, ×1-×3 en cian)
  const badgeText = `×${quantity}`;
  const isPlayset = quantity >= 4;
  const badgeW = 46;
  const badgeH = 30;
  const badgeX = x + width - badgeW - 8;
  const badgeY = y + height - badgeH - 8;

  ctx.save();
  drawRoundedRect(ctx, badgeX, badgeY, badgeW, badgeH, 8);
  ctx.fillStyle = isPlayset ? COLORS.amber : COLORS.cyan;
  ctx.fill();
  ctx.strokeStyle = COLORS.bg;
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = COLORS.bg;
  ctx.font = `800 17px ${FONT_MONO}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(badgeText, badgeX + badgeW / 2, badgeY + badgeH / 2 + 0.5);
  ctx.restore();
}

function drawSectionHeader(ctx, label, countText, x, y, width, accentColor) {
  ctx.save();
  ctx.fillStyle = accentColor;
  ctx.fillRect(x, y + 3, 4, 18);

  ctx.fillStyle = COLORS.white;
  ctx.font = `700 18px ${FONT_DISPLAY}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(label, x + 14, y + 1);

  const labelWidth = ctx.measureText(label).width;
  const pillX = x + 14 + labelWidth + 12;
  ctx.font = `700 13px ${FONT_MONO}`;
  const pillW = ctx.measureText(countText).width + 18;
  drawRoundedRect(ctx, pillX, y + 1, pillW, 22, 6);
  ctx.fillStyle = COLORS.elevated;
  ctx.fill();
  ctx.strokeStyle = COLORS.borderStrong;
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = accentColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(countText, pillX + pillW / 2, y + 12);

  const lineStart = pillX + pillW + 16;
  if (lineStart < x + width) {
    ctx.strokeStyle = COLORS.border;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(lineStart, y + 12);
    ctx.lineTo(x + width, y + 12);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Renderiza el mazo completo sobre un <canvas> HTML5 (usado tanto por exportDeckAsPng
 * como por la vista previa en vivo de DeckExportModal).
 */
export async function renderDeckCanvas({
  canvas,
  deckName,
  author = null,
  authorUsername = null,
  alysionDeckCode = null,
  cards = null,
  eggEntries = [],
  mainEntries = [],
  stats = null,
  t = null,
}) {
  if (!canvas) {
    return { failedImages: 0, width: 0, height: 0 };
  }

  await waitForFontsReady();

  const { eggs, main, eggCount, mainCount, allEntries } =
    normalizeAndPartitionEntries({ cards, eggEntries, mainEntries });

  const resolvedAuthor = (author ?? authorUsername ?? '').trim();
  const normalizedCode =
    typeof alysionDeckCode === 'string' && alysionDeckCode.trim()
      ? alysionDeckCode.trim()
      : null;

  const panelX = OUTER_PAD;
  const panelY = OUTER_PAD;
  const panelW = CANVAS_WIDTH - OUTER_PAD * 2;
  const contentX = panelX + INNER_PAD;
  const contentW = panelW - INNER_PAD * 2;

  const cardW = Math.floor((contentW - GRID_GAP * (GRID_COLS - 1)) / GRID_COLS);
  const cardH = Math.round(cardW * CARD_ASPECT);

  const headerTopH = 104;
  const curveRowH = 56;
  const headerTotalH = headerTopH + curveRowH + 24;
  const sectionTitleH = 34;
  const sectionBottomGap = 28;
  const footerH = 44;

  const eggRows = eggs.length > 0 ? Math.ceil(eggs.length / GRID_COLS) : 0;
  const mainRows = main.length > 0 ? Math.ceil(main.length / GRID_COLS) : 0;

  let bodyH = 0;
  if (eggRows > 0) {
    bodyH +=
      sectionTitleH +
      eggRows * cardH +
      (eggRows - 1) * GRID_GAP +
      sectionBottomGap;
  }
  if (mainRows > 0) {
    bodyH +=
      sectionTitleH +
      mainRows * cardH +
      (mainRows - 1) * GRID_GAP +
      sectionBottomGap;
  }
  if (bodyH === 0) {
    bodyH = 160;
  }

  const panelH = INNER_PAD + headerTotalH + bodyH + footerH + INNER_PAD;
  const canvasHeight = panelH + OUTER_PAD * 2;

  canvas.width = CANVAS_WIDTH;
  canvas.height = canvasHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return { failedImages: 0, width: CANVAS_WIDTH, height: canvasHeight };
  }

  // Carga en paralelo con Promise.allSettled (solo mismo origen -> nunca contamina el Canvas)
  const settledResults = await Promise.allSettled(
    allEntries.map((entry) => loadSameOriginImage(entry.card.imageUrl))
  );

  const imageMap = new Map();
  let failedImages = 0;
  settledResults.forEach((result, index) => {
    const cardId = allEntries[index].card.id ?? index;
    if (result.status === 'fulfilled' && result.value) {
      imageMap.set(cardId, result.value);
    } else {
      imageMap.set(cardId, null);
      failedImages += 1;
    }
  });

  // 1. Fondo + contenedor principal estilo Terminal Digivice Clásico
  drawBackgroundGrid(ctx, CANVAS_WIDTH, canvasHeight);

  ctx.save();
  drawRoundedRect(ctx, panelX, panelY, panelW, panelH, 22);
  ctx.fillStyle = COLORS.surface;
  ctx.fill();
  ctx.strokeStyle = COLORS.border;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();

  drawHudCorners(ctx, panelX, panelY, panelW, panelH);

  // 2. Cabecera: título, autor, contadores, insignia ALYSION CODE y wordmark
  const headerY = panelY + INNER_PAD;

  // Bloque derecho: wordmark AlysionDB + insignia opcional ALYSION CODE
  const brandGlyphSize = 36;
  const brandRightX = contentX + contentW;

  ctx.save();
  ctx.font = `800 22px ${FONT_DISPLAY}`;
  const dbW = ctx.measureText('DB').width + 14;
  const alysionW = ctx.measureText('Alysion').width;
  const brandTotalW = brandGlyphSize + 12 + alysionW + 6 + dbW;
  const brandStartX = brandRightX - brandTotalW;

  drawDigiviceGlyph(ctx, brandStartX, headerY + 2, brandGlyphSize);

  ctx.fillStyle = COLORS.white;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    'Alysion',
    brandStartX + brandGlyphSize + 12,
    headerY + brandGlyphSize / 2 + 2
  );

  const dbX = brandStartX + brandGlyphSize + 12 + alysionW + 6;
  drawRoundedRect(ctx, dbX, headerY + 5, dbW, 28, 7);
  ctx.fillStyle = COLORS.cyanTint;
  ctx.fill();
  ctx.strokeStyle = COLORS.cyanBorder;
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.fillStyle = COLORS.cyan;
  ctx.font = `800 16px ${FONT_MONO}`;
  ctx.textAlign = 'center';
  ctx.fillText('DB', dbX + dbW / 2, headerY + 20);
  ctx.restore();

  // Insignia destacada ALYSION CODE: 101262878 (si existe)
  let codeBadgeW = 0;
  if (normalizedCode) {
    const codeLabel = t
      ? t('deckExport.canvasAlysionCode', { code: normalizedCode })
      : `ALYSION CODE: ${normalizedCode}`;
    ctx.save();
    ctx.font = `800 15px ${FONT_MONO}`;
    const textW = ctx.measureText(codeLabel).width;
    codeBadgeW = textW + 30;
    const badgeH = 34;
    const badgeX = brandRightX - codeBadgeW;
    const badgeY = headerY + 48;

    drawRoundedRect(ctx, badgeX, badgeY, codeBadgeW, badgeH, 9);
    ctx.fillStyle = COLORS.amberTint;
    ctx.fill();
    ctx.strokeStyle = COLORS.amber;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#FFD08A';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(codeLabel, badgeX + codeBadgeW / 2, badgeY + badgeH / 2 + 0.5);
    ctx.restore();
  }

  const rightReservedW = Math.max(brandTotalW, codeBadgeW) + 32;
  const titleMaxW = contentW - rightReservedW;

  const fallbackUnnamed = t ? t('common.unnamedDeck') : 'Unnamed Deck';
  const safeDeckTitle = (deckName ?? '').trim() || fallbackUnnamed;

  ctx.save();
  ctx.fillStyle = COLORS.white;
  ctx.font = `700 36px ${FONT_DISPLAY}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(truncateText(ctx, safeDeckTitle, titleMaxW), contentX, headerY);
  ctx.restore();

  // Subtítulo: autor + contadores Main / Digi-Eggs
  const subY = headerY + 50;
  let cursorX = contentX;

  if (resolvedAuthor) {
    ctx.save();
    ctx.font = `600 16px ${FONT_MONO}`;
    const authorText = `@${resolvedAuthor}`;
    ctx.fillStyle = COLORS.cyan;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(authorText, cursorX, subY + 14);
    cursorX += ctx.measureText(authorText).width + 18;
    ctx.restore();
  }

  const mainChipText = `MAIN ${mainCount}/50`;
  const eggChipText = `DIGI-EGGS ${eggCount}/5`;
  const chips = [
    {
      text: mainChipText,
      bg: mainCount === 50 ? 'rgba(16, 185, 129, 0.16)' : COLORS.elevated,
      border: mainCount === 50 ? COLORS.emerald : COLORS.borderStrong,
      color: mainCount === 50 ? COLORS.emerald : COLORS.slate200,
    },
    {
      text: eggChipText,
      bg: COLORS.cyanTint,
      border: COLORS.cyanBorder,
      color: COLORS.cyan,
    },
  ];

  for (const chip of chips) {
    ctx.save();
    ctx.font = `700 14px ${FONT_MONO}`;
    const chipW = ctx.measureText(chip.text).width + 22;
    drawRoundedRect(ctx, cursorX, subY, chipW, 28, 7);
    ctx.fillStyle = chip.bg;
    ctx.fill();
    ctx.strokeStyle = chip.border;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = chip.color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(chip.text, cursorX + chipW / 2, subY + 14.5);
    cursorX += chipW + 10;
    ctx.restore();
  }

  // 3. Franja horizontal de curva de niveles / tipos
  const curveY = headerY + headerTopH;
  const curveBuckets = buildCurveBuckets(stats, allEntries, eggCount);
  const maxBucket = Math.max(1, ...curveBuckets.map((b) => b.count));

  ctx.save();
  drawRoundedRect(ctx, contentX, curveY, contentW, curveRowH, 12);
  ctx.fillStyle = COLORS.elevated;
  ctx.fill();
  ctx.strokeStyle = COLORS.border;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();

  const cellW = contentW / curveBuckets.length;
  curveBuckets.forEach((bucket, index) => {
    const cx = contentX + index * cellW;
    const isActive = bucket.count > 0;

    if (index > 0) {
      ctx.save();
      ctx.strokeStyle = COLORS.border;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx, curveY + 10);
      ctx.lineTo(cx, curveY + curveRowH - 10);
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.font = `600 12px ${FONT_MONO}`;
    ctx.fillStyle = isActive ? COLORS.slate300 : COLORS.slate400;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(bucket.label, cx + 16, curveY + 10);

    ctx.font = `800 17px ${FONT_MONO}`;
    ctx.fillStyle = isActive ? COLORS.white : COLORS.slate400;
    ctx.textAlign = 'right';
    ctx.fillText(String(bucket.count), cx + cellW - 16, curveY + 8);

    const barX = cx + 16;
    const barY = curveY + 38;
    const barW = cellW - 32;
    const barH = 6;

    drawRoundedRect(ctx, barX, barY, barW, barH, 3);
    ctx.fillStyle = COLORS.bg;
    ctx.fill();

    if (isActive) {
      const fillW = Math.max(8, Math.round((bucket.count / maxBucket) * barW));
      drawRoundedRect(ctx, barX, barY, fillW, barH, 3);
      ctx.fillStyle = bucket.accent;
      ctx.fill();
    }
    ctx.restore();
  });

  // 4. Cuerpo: rejilla de Digi-Eggs y Main Deck
  let currentY = headerY + headerTotalH;

  if (eggs.length > 0) {
    drawSectionHeader(
      ctx,
      'DIGI-EGGS',
      `${eggCount}/5`,
      contentX,
      currentY,
      contentW,
      COLORS.cyan
    );
    currentY += sectionTitleH;

    eggs.forEach((entry, idx) => {
      const col = idx % GRID_COLS;
      const row = Math.floor(idx / GRID_COLS);
      const x = contentX + col * (cardW + GRID_GAP);
      const y = currentY + row * (cardH + GRID_GAP);
      const loadedImg = imageMap.get(entry.card.id ?? idx) ?? null;
      drawCardTile(ctx, entry, loadedImg, x, y, cardW, cardH, t);
    });

    currentY += eggRows * cardH + (eggRows - 1) * GRID_GAP + sectionBottomGap;
  }

  if (main.length > 0) {
    drawSectionHeader(
      ctx,
      'MAIN DECK',
      `${mainCount}/50`,
      contentX,
      currentY,
      contentW,
      COLORS.amber
    );
    currentY += sectionTitleH;

    main.forEach((entry, idx) => {
      const col = idx % GRID_COLS;
      const row = Math.floor(idx / GRID_COLS);
      const x = contentX + col * (cardW + GRID_GAP);
      const y = currentY + row * (cardH + GRID_GAP);
      const loadedImg =
        imageMap.get(entry.card.id ?? eggs.length + idx) ?? null;
      drawCardTile(ctx, entry, loadedImg, x, y, cardW, cardH, t);
    });

    currentY +=
      mainRows * cardH + (mainRows - 1) * GRID_GAP + sectionBottomGap;
  }

  // 5. Pie de ficha
  const footerY = panelY + panelH - INNER_PAD - footerH + 14;
  ctx.save();
  ctx.strokeStyle = COLORS.border;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(contentX, footerY - 12);
  ctx.lineTo(contentX + contentW, footerY - 12);
  ctx.stroke();

  const today = new Date().toISOString().slice(0, 10);
  ctx.fillStyle = COLORS.slate400;
  ctx.font = `600 13px ${FONT_MONO}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('DIGIMON ALYSION · alysiondb.com', contentX, footerY + 10);

  ctx.fillStyle = COLORS.cyan;
  ctx.font = `700 14px ${FONT_MONO}`;
  ctx.textAlign = 'right';
  ctx.fillText(today, contentX + contentW, footerY + 10);
  ctx.restore();

  return { failedImages, width: CANVAS_WIDTH, height: canvasHeight };
}

export function buildDeckImageFilename(deckName) {
  const slug = String(deckName ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);

  return `${slug || 'alysion-deck'}-alysiondb.png`;
}

export function canvasToPngBlob(canvas) {
  return new Promise((resolve, reject) => {
    if (!canvas || typeof canvas.toBlob !== 'function') {
      reject(new Error('Canvas PNG export is not supported in this browser.'));
      return;
    }
    canvas.toBlob((blob) => {
      if (blob) {
        resolve(blob);
      } else {
        reject(new Error('Could not generate PNG blob from canvas.'));
      }
    }, 'image/png');
  });
}

export async function downloadDeckPng(canvas, deckName) {
  const blob = await canvasToPngBlob(canvas);
  const filename = buildDeckImageFilename(deckName);
  const objectUrl = URL.createObjectURL(blob);

  try {
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
  }

  return filename;
}

export function supportsClipboardImageCopy() {
  return (
    typeof window !== 'undefined' &&
    typeof window.ClipboardItem === 'function' &&
    typeof navigator !== 'undefined' &&
    Boolean(navigator.clipboard) &&
    typeof navigator.clipboard.write === 'function'
  );
}

export async function copyDeckPngToClipboard(canvas) {
  if (!supportsClipboardImageCopy()) {
    throw new Error('Clipboard image copy is not supported in this browser.');
  }
  const blob = await canvasToPngBlob(canvas);
  const item = new window.ClipboardItem({ 'image/png': blob });
  await navigator.clipboard.write([item]);
}

/**
 * Genera y descarga directamente una imagen PNG de alta nitidez (~1600px) del mazo.
 */
export async function exportDeckAsPng({
  deckName,
  author = null,
  alysionDeckCode = null,
  cards = [],
  stats = null,
  t = null,
}) {
  const canvas = document.createElement('canvas');
  const { failedImages } = await renderDeckCanvas({
    canvas,
    deckName,
    author,
    alysionDeckCode,
    cards,
    stats,
    t,
  });
  const filename = await downloadDeckPng(canvas, deckName);
  return { failedImages, filename };
}
