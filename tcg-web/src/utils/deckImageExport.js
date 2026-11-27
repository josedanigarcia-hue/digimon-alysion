import { getSafeImageUrl } from './safeUrl';
import { isBoxTopperVariant } from './cardVariants';

const CANVAS_WIDTH = 1600;
const OUTER_PAD = 44;
const INNER_PAD = 36;
const GRID_COLS = 8;
const GRID_GAP = 16;
const CARD_ASPECT = 7 / 5; // 5:7 oficial Digimon TCG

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

const IMAGE_LOAD_TIMEOUT_MS = 6000;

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

function loadImageWithTimeout(src) {
  return new Promise((resolve) => {
    const safeUrl = getSafeImageUrl(src);
    if (!safeUrl) {
      resolve(null);
      return;
    }

    const img = new Image();
    img.crossOrigin = 'anonymous';
    let settled = false;

    const finish = (value) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timerId);
      resolve(value);
    };

    const timerId = window.setTimeout(() => finish(null), IMAGE_LOAD_TIMEOUT_MS);

    img.onload = () => finish(img);
    img.onerror = () => finish(null);
    img.src = safeUrl;
  });
}

function buildMiniCurveSummary(eggEntries, mainEntries) {
  let lv2 = 0;
  let lv3 = 0;
  let lv4 = 0;
  let lv5 = 0;
  let lv6 = 0;
  let lv7 = 0;
  let tamer = 0;
  let option = 0;

  for (const entry of eggEntries) {
    lv2 += Number(entry?.quantity) || 0;
  }

  for (const entry of mainEntries) {
    const qty = Number(entry?.quantity) || 0;
    const card = entry?.card;
    if (!card || qty <= 0) continue;
    if (card.cardType === 'Tamer') {
      tamer += qty;
    } else if (card.cardType === 'Option') {
      option += qty;
    } else if (card.level === 3) {
      lv3 += qty;
    } else if (card.level === 4) {
      lv4 += qty;
    } else if (card.level === 5) {
      lv5 += qty;
    } else if (card.level === 6) {
      lv6 += qty;
    } else if (card.level === 7) {
      lv7 += qty;
    }
  }

  return [
    { label: 'Lv.2', count: lv2, color: COLORS.cyan },
    { label: 'Lv.3', count: lv3, color: '#38BDF8' },
    { label: 'Lv.4', count: lv4, color: '#38BDF8' },
    { label: 'Lv.5', count: lv5, color: '#38BDF8' },
    { label: 'Lv.6', count: lv6, color: '#38BDF8' },
    { label: 'Lv.7', count: lv7, color: '#38BDF8' },
    { label: 'Tamer', count: tamer, color: COLORS.amber },
    { label: 'Option', count: option, color: COLORS.violet },
  ];
}

function drawDigiviceGlyph(ctx, x, y, size) {
  // Contenedor redondeado del isotipo
  drawRoundedRect(ctx, x, y, size, size, 10);
  ctx.fillStyle = COLORS.bg;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = COLORS.borderStrong;
  ctx.stroke();

  const scale = (size - 10) / 36;
  const ox = x + 5;
  const oy = y + 5;
  const pt = (vx, vy) => [ox + vx * scale, oy + vy * scale];

  // Carcasa octagonal
  const oct = [
    pt(11, 4.5),
    pt(25, 4.5),
    pt(31.5, 11),
    pt(31.5, 25),
    pt(25, 31.5),
    pt(11, 31.5),
    pt(4.5, 25),
    pt(4.5, 11),
  ];
  ctx.beginPath();
  ctx.moveTo(oct[0][0], oct[0][1]);
  for (let i = 1; i < oct.length; i += 1) {
    ctx.lineTo(oct[i][0], oct[i][1]);
  }
  ctx.closePath();
  ctx.strokeStyle = COLORS.cyan;
  ctx.lineWidth = 1.8;
  ctx.stroke();

  // Pantalla interna
  const [sx, sy] = pt(10.5, 10.5);
  const sw = 15 * scale;
  drawRoundedRect(ctx, sx, sy, sw, sw, 3);
  ctx.fillStyle = COLORS.elevated;
  ctx.fill();
  ctx.strokeStyle = COLORS.borderStrong;
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // Retícula cian
  ctx.strokeStyle = COLORS.cyan;
  ctx.lineWidth = 1.5;
  const segments = [
    [pt(18, 12.6), pt(18, 15.1)],
    [pt(18, 20.9), pt(18, 23.4)],
    [pt(12.6, 18), pt(15.1, 18)],
    [pt(20.9, 18), pt(23.4, 18)],
  ];
  for (const [a, b] of segments) {
    ctx.beginPath();
    ctx.moveTo(a[0], a[1]);
    ctx.lineTo(b[0], b[1]);
    ctx.stroke();
  }

  // Núcleo naranja Valor
  const [cx, cy] = pt(15.6, 15.6);
  drawRoundedRect(ctx, cx, cy, 4.8 * scale, 4.8 * scale, 1.5);
  ctx.fillStyle = COLORS.amber;
  ctx.fill();
}

function drawCardTile(ctx, { x, y, width, height, entry, loadedImg }) {
  const { card, quantity } = entry;
  const radius = 12;

  ctx.save();
  drawRoundedRect(ctx, x, y, width, height, radius);
  ctx.fillStyle = COLORS.bg;
  ctx.fill();
  ctx.clip();

  if (loadedImg) {
    // Escala tipo object-cover centrada arriba para preservar arte completo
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
    // Fallback elegante estilo Terminal Digivice si la imagen no cargó
    const accent =
      CARD_COLOR_ACCENTS[(card.color ?? '').trim().toLowerCase()] ?? COLORS.cyan;
    ctx.fillStyle = COLORS.elevated;
    ctx.fillRect(x, y, width, height);
    ctx.fillStyle = accent;
    ctx.fillRect(x, y, width, 6);

    ctx.fillStyle = COLORS.white;
    ctx.font = `700 15px ${FONT_DISPLAY}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      truncateText(ctx, card.name ?? 'Card', width - 20),
      x + width / 2,
      y + height * 0.44
    );

    ctx.fillStyle = COLORS.slate400;
    ctx.font = `600 13px ${FONT_MONO}`;
    const sub =
      card.level != null ? `${card.cardNumber} · Lv.${card.level}` : card.cardNumber;
    ctx.fillText(truncateText(ctx, sub ?? '', width - 18), x + width / 2, y + height * 0.56);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
  }

  // Franja inferior discreta con código monoespaciado
  const stripH = 26;
  const stripGrad = ctx.createLinearGradient(x, y + height - stripH - 14, x, y + height);
  stripGrad.addColorStop(0, 'rgba(11, 15, 23, 0)');
  stripGrad.addColorStop(0.45, 'rgba(11, 15, 23, 0.86)');
  stripGrad.addColorStop(1, 'rgba(11, 15, 23, 0.96)');
  ctx.fillStyle = stripGrad;
  ctx.fillRect(x, y + height - stripH - 14, width, stripH + 14);

  ctx.fillStyle = COLORS.slate200;
  ctx.font = `700 12px ${FONT_MONO}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    truncateText(ctx, card.cardNumber ?? '', width - 52),
    x + 9,
    y + height - 13
  );

  // Badge ALT / Box Topper en esquina inferior derecha si aplica
  if (card.isAltArt) {
    const isBT = isBoxTopperVariant(card);
    const tag = isBT ? 'BT' : 'ALT';
    ctx.font = `700 10px ${FONT_MONO}`;
    const tw = ctx.measureText(tag).width + 10;
    const tx = x + width - tw - 7;
    const ty = y + height - 21;
    drawRoundedRect(ctx, tx, ty, tw, 16, 4);
    ctx.fillStyle = isBT ? '#7C3AED' : COLORS.amber;
    ctx.fill();
    ctx.fillStyle = isBT ? COLORS.white : COLORS.bg;
    ctx.textAlign = 'center';
    ctx.fillText(tag, tx + tw / 2, ty + 8.5);
  }

  ctx.restore();

  // Borde nítido de 1px sobre el marco de la carta
  drawRoundedRect(ctx, x, y, width, height, radius);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = card.isAltArt ? COLORS.amberBorder : COLORS.borderStrong;
  ctx.stroke();

  // Insignia de copias (×4, ×3, etc.) de alto contraste en esquina superior derecha
  const badgeText = `×${quantity}`;
  ctx.font = `700 18px ${FONT_MONO}`;
  const badgeTextW = ctx.measureText(badgeText).width;
  const badgeW = Math.max(44, badgeTextW + 18);
  const badgeH = 30;
  const badgeX = x + width - badgeW - 7;
  const badgeY = y + 7;

  const isPlayset = quantity >= 4;
  drawRoundedRect(ctx, badgeX, badgeY, badgeW, badgeH, 8);
  ctx.fillStyle = isPlayset ? COLORS.amber : COLORS.cyan;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = COLORS.bg;
  ctx.stroke();

  ctx.fillStyle = COLORS.bg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(badgeText, badgeX + badgeW / 2, badgeY + badgeH / 2 + 1);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
}

/**
 * Dibuja la ficha visual del mazo sobre un <canvas> con estética Terminal Digivice Clásico.
 * Devuelve { width, height, failedImages }.
 */
export async function renderDeckToCanvas(
  canvas,
  {
    deckName = 'Untitled Deck',
    authorUsername = null,
    eggEntries = [],
    mainEntries = [],
    eggCount = 0,
    mainCount = 0,
    labels = {},
  } = {}
) {
  if (!canvas) return null;

  if (document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Continuar con fuentes del sistema si document.fonts falla
    }
  }

  const allEntries = [...eggEntries, ...mainEntries];
  const loadedList = await Promise.all(
    allEntries.map((entry) => loadImageWithTimeout(entry?.card?.imageUrl))
  );

  const imageMap = new Map();
  let failedImages = 0;
  allEntries.forEach((entry, idx) => {
    const img = loadedList[idx];
    if (entry?.card?.id != null) {
      imageMap.set(entry.card.id, img);
    }
    if (!img) failedImages += 1;
  });

  const panelX = OUTER_PAD;
  const panelY = OUTER_PAD;
  const panelW = CANVAS_WIDTH - OUTER_PAD * 2;
  const contentX = panelX + INNER_PAD;
  const contentW = panelW - INNER_PAD * 2;

  const cardW = Math.floor((contentW - GRID_GAP * (GRID_COLS - 1)) / GRID_COLS);
  const cardH = Math.round(cardW * CARD_ASPECT);

  const headerH = 190;
  const sectionHeaderH = 38;
  const sectionBottomGap = 28;
  const footerH = 62;

  const eggRows = eggEntries.length > 0 ? Math.ceil(eggEntries.length / GRID_COLS) : 0;
  const mainRows = mainEntries.length > 0 ? Math.ceil(mainEntries.length / GRID_COLS) : 0;

  let bodyH = 0;
  if (eggRows > 0) {
    bodyH +=
      sectionHeaderH +
      eggRows * cardH +
      Math.max(0, eggRows - 1) * GRID_GAP +
      sectionBottomGap;
  }
  if (mainRows > 0) {
    bodyH +=
      sectionHeaderH +
      mainRows * cardH +
      Math.max(0, mainRows - 1) * GRID_GAP +
      sectionBottomGap;
  }
  if (bodyH === 0) {
    bodyH = 140;
  }

  const panelH = INNER_PAD + headerH + bodyH + footerH;
  const totalH = panelH + OUTER_PAD * 2;

  canvas.width = CANVAS_WIDTH;
  canvas.height = totalH;

  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // 1) Fondo grafito oscuro + resplandores suaves + micro-rejilla técnica
  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(0, 0, CANVAS_WIDTH, totalH);

  const cyanGlow = ctx.createRadialGradient(260, 80, 10, 260, 80, 520);
  cyanGlow.addColorStop(0, 'rgba(0, 209, 255, 0.11)');
  cyanGlow.addColorStop(1, 'rgba(0, 209, 255, 0)');
  ctx.fillStyle = cyanGlow;
  ctx.fillRect(0, 0, CANVAS_WIDTH, Math.min(totalH, 680));

  const amberGlow = ctx.createRadialGradient(
    CANVAS_WIDTH - 240,
    totalH - 120,
    10,
    CANVAS_WIDTH - 240,
    totalH - 120,
    460
  );
  amberGlow.addColorStop(0, 'rgba(255, 138, 0, 0.08)');
  amberGlow.addColorStop(1, 'rgba(255, 138, 0, 0)');
  ctx.fillStyle = amberGlow;
  ctx.fillRect(0, Math.max(0, totalH - 640), CANVAS_WIDTH, 640);

  ctx.strokeStyle = 'rgba(0, 209, 255, 0.045)';
  ctx.lineWidth = 1;
  for (let gx = 0; gx <= CANVAS_WIDTH; gx += 28) {
    ctx.beginPath();
    ctx.moveTo(gx + 0.5, 0);
    ctx.lineTo(gx + 0.5, totalH);
    ctx.stroke();
  }
  for (let gy = 0; gy <= totalH; gy += 28) {
    ctx.beginPath();
    ctx.moveTo(0, gy + 0.5);
    ctx.lineTo(CANVAS_WIDTH, gy + 0.5);
    ctx.stroke();
  }

  // 2) Marco principal estilo Terminal Digivice
  drawRoundedRect(ctx, panelX, panelY, panelW, panelH, 20);
  ctx.fillStyle = COLORS.surface;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = COLORS.border;
  ctx.stroke();

  // Esquinas tácticas HUD
  const cornerLen = 22;
  ctx.lineWidth = 3;
  // Superior izquierda (cian)
  ctx.strokeStyle = COLORS.cyan;
  ctx.beginPath();
  ctx.moveTo(panelX, panelY + cornerLen);
  ctx.lineTo(panelX, panelY);
  ctx.lineTo(panelX + cornerLen, panelY);
  ctx.stroke();
  // Superior derecha (naranja)
  ctx.strokeStyle = COLORS.amber;
  ctx.beginPath();
  ctx.moveTo(panelX + panelW - cornerLen, panelY);
  ctx.lineTo(panelX + panelW, panelY);
  ctx.lineTo(panelX + panelW, panelY + cornerLen);
  ctx.stroke();
  // Inferior izquierda (naranja suave)
  ctx.strokeStyle = COLORS.amberBorder;
  ctx.beginPath();
  ctx.moveTo(panelX, panelY + panelH - cornerLen);
  ctx.lineTo(panelX, panelY + panelH);
  ctx.lineTo(panelX + cornerLen, panelY + panelH);
  ctx.stroke();
  // Inferior derecha (cian suave)
  ctx.strokeStyle = COLORS.cyanBorder;
  ctx.beginPath();
  ctx.moveTo(panelX + panelW - cornerLen, panelY + panelH);
  ctx.lineTo(panelX + panelW, panelY + panelH);
  ctx.lineTo(panelX + panelW, panelY + panelH - cornerLen);
  ctx.stroke();

  // 3) Cabecera: título, autor, wordmark AlysionDB, contadores y curva horizontal
  const headerTop = panelY + INNER_PAD;

  // Wordmark AlysionDB en esquina superior derecha
  const brandY = headerTop + 2;
  drawDigiviceGlyph(ctx, contentX + contentW - 216, brandY, 44);
  ctx.font = `700 30px ${FONT_DISPLAY}`;
  ctx.fillStyle = COLORS.white;
  ctx.textBaseline = 'middle';
  ctx.fillText('Alysion', contentX + contentW - 160, brandY + 23);

  drawRoundedRect(ctx, contentX + contentW - 48, brandY + 7, 48, 30, 7);
  ctx.fillStyle = COLORS.cyanTint;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = COLORS.cyanBorder;
  ctx.stroke();
  ctx.font = `700 18px ${FONT_MONO}`;
  ctx.fillStyle = COLORS.cyan;
  ctx.textAlign = 'center';
  ctx.fillText('DB', contentX + contentW - 24, brandY + 23);
  ctx.textAlign = 'left';

  // Título del mazo
  const safeDeckName =
    (deckName ?? '').trim() || labels.unnamedDeck || 'Untitled Deck';
  ctx.font = `700 38px ${FONT_DISPLAY}`;
  ctx.fillStyle = COLORS.white;
  ctx.textBaseline = 'top';
  ctx.fillText(
    truncateText(ctx, safeDeckName, contentW - 260),
    contentX,
    headerTop
  );

  // Sub-línea de cabecera: autor (si existe) + contadores monoespaciados
  const metaY = headerTop + 50;
  let metaX = contentX;

  if (authorUsername) {
    const authorText = `@${authorUsername}`;
    ctx.font = `600 18px ${FONT_MONO}`;
    ctx.fillStyle = COLORS.cyan;
    ctx.fillText(authorText, metaX, metaY);
    metaX += ctx.measureText(authorText).width + 18;

    ctx.fillStyle = COLORS.borderStrong;
    ctx.fillText('•', metaX - 10, metaY);
  }

  const counterText = `Eggs ${eggCount}/5  ·  Main ${mainCount}/50`;
  ctx.font = `700 17px ${FONT_MONO}`;
  const counterW = ctx.measureText(counterText).width + 24;
  drawRoundedRect(ctx, metaX, metaY - 5, counterW, 30, 8);
  ctx.fillStyle = COLORS.elevated;
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = COLORS.borderStrong;
  ctx.stroke();
  ctx.fillStyle = COLORS.slate200;
  ctx.textBaseline = 'middle';
  ctx.fillText(counterText, metaX + 12, metaY + 10);

  // Mini resumen horizontal de curva de niveles/tipos
  const curveItems = buildMiniCurveSummary(eggEntries, mainEntries);
  const maxCurve = Math.max(1, ...curveItems.map((c) => c.count));
  const curveBoxY = headerTop + 94;
  const curveBoxH = 74;

  drawRoundedRect(ctx, contentX, curveBoxY, contentW, curveBoxH, 12);
  ctx.fillStyle = COLORS.elevated;
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = COLORS.border;
  ctx.stroke();

  const colW = contentW / curveItems.length;
  curveItems.forEach((item, idx) => {
    const cx = contentX + idx * colW;
    if (idx > 0) {
      ctx.strokeStyle = COLORS.border;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx, curveBoxY + 12);
      ctx.lineTo(cx, curveBoxY + curveBoxH - 12);
      ctx.stroke();
    }

    const barMaxW = colW - 36;
    const barW = item.count > 0 ? Math.max(8, (item.count / maxCurve) * barMaxW) : 0;

    // Etiqueta + número
    ctx.font = `600 14px ${FONT_MONO}`;
    ctx.fillStyle = COLORS.slate400;
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.fillText(item.label, cx + 18, curveBoxY + 14);

    ctx.font = `700 18px ${FONT_MONO}`;
    ctx.fillStyle = item.count > 0 ? COLORS.white : '#475569';
    ctx.textAlign = 'right';
    ctx.fillText(String(item.count), cx + colW - 18, curveBoxY + 12);

    // Barra horizontal proporcional
    const barY = curveBoxY + 46;
    drawRoundedRect(ctx, cx + 18, barY, barMaxW, 8, 4);
    ctx.fillStyle = COLORS.bg;
    ctx.fill();

    if (barW > 0) {
      drawRoundedRect(ctx, cx + 18, barY, barW, 8, 4);
      ctx.fillStyle = item.color;
      ctx.fill();
    }
  });
  ctx.textAlign = 'left';

  // 4) Cuerpo: secciones Digi-Eggs y Main Deck
  let cursorY = headerTop + headerH;

  const drawSection = (title, countBadge, accentColor, entries) => {
    // Barra de acento vertical + título de sección + contador + línea horizontal
    drawRoundedRect(ctx, contentX, cursorY + 4, 5, 20, 3);
    ctx.fillStyle = accentColor;
    ctx.fill();

    ctx.font = `700 17px ${FONT_DISPLAY}`;
    ctx.fillStyle = COLORS.white;
    ctx.textBaseline = 'middle';
    ctx.fillText(title, contentX + 16, cursorY + 14);
    const titleW = ctx.measureText(title).width;

    ctx.font = `700 14px ${FONT_MONO}`;
    const badgeW = ctx.measureText(countBadge).width + 18;
    const badgeX = contentX + 28 + titleW;
    drawRoundedRect(ctx, badgeX, cursorY + 2, badgeW, 24, 6);
    ctx.fillStyle = COLORS.bg;
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = COLORS.border;
    ctx.stroke();
    ctx.fillStyle = accentColor;
    ctx.textAlign = 'center';
    ctx.fillText(countBadge, badgeX + badgeW / 2, cursorY + 14);
    ctx.textAlign = 'left';

    const lineStartX = badgeX + badgeW + 16;
    ctx.strokeStyle = COLORS.border;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(lineStartX, cursorY + 14);
    ctx.lineTo(contentX + contentW, cursorY + 14);
    ctx.stroke();

    cursorY += sectionHeaderH;

    entries.forEach((entry, index) => {
      const col = index % GRID_COLS;
      const row = Math.floor(index / GRID_COLS);
      const tx = contentX + col * (cardW + GRID_GAP);
      const ty = cursorY + row * (cardH + GRID_GAP);
      drawCardTile(ctx, {
        x: tx,
        y: ty,
        width: cardW,
        height: cardH,
        entry,
        loadedImg: imageMap.get(entry.card.id) ?? null,
      });
    });

    const rows = Math.ceil(entries.length / GRID_COLS);
    cursorY += rows * cardH + Math.max(0, rows - 1) * GRID_GAP + sectionBottomGap;
  };

  if (eggEntries.length > 0) {
    drawSection('DIGI-EGGS', `${eggCount}/5`, COLORS.cyan, eggEntries);
  }
  if (mainEntries.length > 0) {
    drawSection('MAIN DECK', `${mainCount}/50`, COLORS.amber, mainEntries);
  }

  // 5) Pie discreto: fecha/formato a la izquierda y alysiondb.com a la derecha
  const footerLineY = panelY + panelH - footerH + 6;
  ctx.strokeStyle = COLORS.border;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(contentX, footerLineY);
  ctx.lineTo(contentX + contentW, footerLineY);
  ctx.stroke();

  const today = new Date().toISOString().slice(0, 10);
  const leftFooter = `${today}  //  DIGIMON ALYSION TCG`;
  ctx.font = `600 15px ${FONT_MONO}`;
  ctx.fillStyle = COLORS.slate400;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(leftFooter, contentX, footerLineY + 28);

  ctx.font = `700 16px ${FONT_MONO}`;
  ctx.fillStyle = COLORS.cyan;
  ctx.textAlign = 'right';
  ctx.fillText('alysiondb.com', contentX + contentW, footerLineY + 28);
  ctx.textAlign = 'left';

  return { width: CANVAS_WIDTH, height: totalH, failedImages };
}

export function canvasToPngBlob(canvas) {
  return new Promise((resolve, reject) => {
    if (!canvas) {
      reject(new Error('Canvas not ready'));
      return;
    }
    canvas.toBlob((blob) => {
      if (blob) {
        resolve(blob);
      } else {
        reject(new Error('Could not generate PNG blob'));
      }
    }, 'image/png');
  });
}

export function buildDeckImageFilename(deckName) {
  const slug = String(deckName ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50);

  return `${slug || 'deck'}-alysiondb.png`;
}

export async function downloadDeckPng(canvas, deckName) {
  const blob = await canvasToPngBlob(canvas);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = buildDeckImageFilename(deckName);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return blob;
}

export function supportsClipboardImageCopy() {
  return (
    typeof window !== 'undefined' &&
    typeof window.ClipboardItem !== 'undefined' &&
    Boolean(navigator.clipboard?.write)
  );
}

export async function copyDeckPngToClipboard(canvas) {
  if (!supportsClipboardImageCopy()) {
    throw new Error('Clipboard image copy is not supported in this browser');
  }
  const blob = await canvasToPngBlob(canvas);
  const clipboardItem = new window.ClipboardItem({ 'image/png': blob });
  await navigator.clipboard.write([clipboardItem]);
}
