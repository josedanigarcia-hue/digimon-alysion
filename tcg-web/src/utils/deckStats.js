const OFFICIAL_COLORS = {
  Red: { key: 'Red', label: 'Rojo' },
  Blue: { key: 'Blue', label: 'Azul' },
  Yellow: { key: 'Yellow', label: 'Amarillo' },
  Green: { key: 'Green', label: 'Verde' },
  Black: { key: 'Black', label: 'Negro' },
  Purple: { key: 'Purple', label: 'Morado' },
  White: { key: 'White', label: 'Blanco' },
};

const COLOR_LOOKUP = Object.values(OFFICIAL_COLORS).reduce((acc, item) => {
  acc[item.key.toLowerCase()] = item;
  return acc;
}, {});

function safePercent(part, total) {
  if (!total || total <= 0) return 0;
  return Math.round((part / total) * 100);
}

function parseCardColors(rawColor, rawColor2) {
  const inputs = [rawColor, rawColor2].filter(
    (value) => typeof value === 'string' && value.trim()
  );

  if (inputs.length === 0) {
    return [{ key: 'Colorless', label: 'Sin color' }];
  }

  const seen = new Set();
  const resolved = [];

  for (const input of inputs) {
    const parts = input
      .split(/[/,|]+/)
      .map((part) => part.trim())
      .filter(Boolean);

    for (const part of parts) {
      const official = COLOR_LOOKUP[part.toLowerCase()];
      const normalized = official ?? { key: part, label: part };
      if (!seen.has(normalized.key)) {
        seen.add(normalized.key);
        resolved.push(normalized);
      }
    }
  }

  return resolved.length > 0
    ? resolved
    : [{ key: 'Colorless', label: 'Sin color' }];
}

export function computeDeckStats(entries) {
  const safeEntries = Array.isArray(entries) ? entries : [];

  let mainCount = 0;
  let eggCount = 0;
  let uniqueCardsCount = 0;

  // Curva de niveles del Main Deck
  const levelCounts = {
    3: 0,
    4: 0,
    5: 0,
    6: 0,
    7: 0,
  };
  let otherDigimonCount = 0;
  let digimonCount = 0;
  let tamerCount = 0;
  let optionCount = 0;

  // Distribución de color del Main Deck (escalada por totalColorOccurrences para multicolores)
  const colorMap = new Map();
  let totalColorOccurrences = 0;

  // Economía (Play Cost del Main Deck excluyendo null/undefined, incluyendo 0)
  let playCostSum = 0;
  let playCostCardCount = 0;
  const costBucketCounts = {
    '0-3': 0,
    '4-6': 0,
    '7-9': 0,
    '10+': 0,
  };

  for (const entry of safeEntries) {
    if (!entry || !entry.card) continue;
    const qty = Number(entry.quantity) || 0;
    if (qty <= 0) continue;

    uniqueCardsCount += 1;
    const { card } = entry;

    if (card.cardType === 'Digi-Egg') {
      eggCount += qty;
      continue;
    }

    mainCount += qty;

    // Tipo y curva de niveles
    if (card.cardType === 'Tamer') {
      tamerCount += qty;
    } else if (card.cardType === 'Option') {
      optionCount += qty;
    } else {
      digimonCount += qty;
      if (card.level != null && Object.hasOwn(levelCounts, card.level)) {
        levelCounts[card.level] += qty;
      } else {
        otherDigimonCount += qty;
      }
    }

    // Colores del Main Deck (soporta color y futuro color2 sin duplicar)
    const cardColors = parseCardColors(card.color, card.color2);
    for (const colorInfo of cardColors) {
      const existing = colorMap.get(colorInfo.key);
      if (existing) {
        existing.count += qty;
      } else {
        colorMap.set(colorInfo.key, {
          color: colorInfo.key,
          label: colorInfo.label,
          count: qty,
        });
      }
      totalColorOccurrences += qty;
    }

    // Economía (Play Cost)
    if (card.playCost !== null && card.playCost !== undefined) {
      const numericCost = Number(card.playCost);
      if (Number.isFinite(numericCost)) {
        playCostSum += numericCost * qty;
        playCostCardCount += qty;

        if (numericCost <= 3) {
          costBucketCounts['0-3'] += qty;
        } else if (numericCost <= 6) {
          costBucketCounts['4-6'] += qty;
        } else if (numericCost <= 9) {
          costBucketCounts['7-9'] += qty;
        } else {
          costBucketCounts['10+'] += qty;
        }
      }
    }
  }

  const levelCurve = [
    { key: 'lv3', label: 'Lv.3', category: 'digimon', count: levelCounts[3] },
    { key: 'lv4', label: 'Lv.4', category: 'digimon', count: levelCounts[4] },
    { key: 'lv5', label: 'Lv.5', category: 'digimon', count: levelCounts[5] },
    { key: 'lv6', label: 'Lv.6', category: 'digimon', count: levelCounts[6] },
    { key: 'lv7', label: 'Lv.7', category: 'digimon', count: levelCounts[7] },
  ];

  if (otherDigimonCount > 0) {
    levelCurve.push({
      key: 'other',
      label: 'Sin nv.',
      category: 'other',
      count: otherDigimonCount,
    });
  }

  levelCurve.push(
    { key: 'tamer', label: 'Tamer', category: 'tamer', count: tamerCount },
    { key: 'option', label: 'Option', category: 'option', count: optionCount }
  );

  let maxCurveCount = 0;
  for (const item of levelCurve) {
    if (item.count > maxCurveCount) {
      maxCurveCount = item.count;
    }
  }

  const typeDistribution = [
    {
      key: 'Digimon',
      label: 'Digimon',
      count: digimonCount,
      percent: safePercent(digimonCount, mainCount),
    },
    {
      key: 'Tamer',
      label: 'Tamer',
      count: tamerCount,
      percent: safePercent(tamerCount, mainCount),
    },
    {
      key: 'Option',
      label: 'Option',
      count: optionCount,
      percent: safePercent(optionCount, mainCount),
    },
  ];

  const colorDistribution = [...colorMap.values()]
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
    .map((item) => ({
      ...item,
      percent: safePercent(item.count, totalColorOccurrences),
      barWidthPercent:
        totalColorOccurrences > 0
          ? (item.count / totalColorOccurrences) * 100
          : 0,
    }));

  const avgPlayCost =
    playCostCardCount > 0
      ? Math.round((playCostSum / playCostCardCount) * 10) / 10
      : null;

  const costBuckets = [
    {
      key: '0-3',
      label: '0–3',
      count: costBucketCounts['0-3'],
      percent: safePercent(costBucketCounts['0-3'], playCostCardCount),
    },
    {
      key: '4-6',
      label: '4–6',
      count: costBucketCounts['4-6'],
      percent: safePercent(costBucketCounts['4-6'], playCostCardCount),
    },
    {
      key: '7-9',
      label: '7–9',
      count: costBucketCounts['7-9'],
      percent: safePercent(costBucketCounts['7-9'], playCostCardCount),
    },
    {
      key: '10+',
      label: '10+',
      count: costBucketCounts['10+'],
      percent: safePercent(costBucketCounts['10+'], playCostCardCount),
    },
  ];

  return {
    mainCount,
    eggCount,
    totalCount: mainCount + eggCount,
    uniqueCardsCount,
    levelCurve,
    maxCurveCount,
    typeDistribution,
    colorDistribution,
    totalColorOccurrences,
    economy: {
      avgPlayCost,
      playCostCardCount,
      costBuckets,
    },
  };
}
