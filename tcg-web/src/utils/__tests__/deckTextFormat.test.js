import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatDeckAsText,
  formatDeckAsSimJson,
  parseDeckImport,
} from '../deckTextFormat.js';

const MOCK_CATALOG = [
  {
    id: 1,
    cardNumber: 'BT1-001',
    name: 'Yokomon',
    cardType: 'Digi-Egg',
    level: 2,
    color: 'Red',
    isAltArt: false,
    variantCode: 'NORMAL',
  },
  {
    id: 2,
    cardNumber: 'BT1-002',
    name: 'Bebydomon',
    cardType: 'Digi-Egg',
    level: 2,
    color: 'Red',
    isAltArt: false,
    variantCode: 'NORMAL',
  },
  {
    id: 10,
    cardNumber: 'BT1-010',
    name: 'Agumon',
    cardType: 'Digimon',
    level: 3,
    color: 'Red',
    isAltArt: false,
    variantCode: 'NORMAL',
  },
  {
    id: 11,
    cardNumber: 'BT1-010',
    name: 'Agumon',
    cardType: 'Digimon',
    level: 3,
    color: 'Red',
    isAltArt: true,
    variantCode: 'ALT_1',
  },
  {
    id: 20,
    cardNumber: 'BD-01-015',
    name: 'Greymon',
    cardType: 'Digimon',
    level: 4,
    color: 'Red',
    isAltArt: false,
    variantCode: 'NORMAL',
  },
  {
    id: 30,
    cardNumber: 'BT1-085',
    name: 'Tai Kamiya',
    cardType: 'Tamer',
    level: null,
    color: 'Red',
    isAltArt: false,
    variantCode: 'NORMAL',
  },
  {
    id: 40,
    cardNumber: 'P-001',
    name: 'Agumon Promo',
    cardType: 'Digimon',
    level: 3,
    color: 'Red',
    isAltArt: false,
    variantCode: 'NORMAL',
  },
  {
    id: 50,
    cardNumber: 'BT1-090',
    name: 'Gaia Force',
    cardType: 'Option',
    level: null,
    color: 'Red',
    isAltArt: false,
    variantCode: 'NORMAL',
  },
];

test('formatDeckAsText ordena secciones, consolida variantes y añade footer', () => {
  const text = formatDeckAsText({
    eggEntries: [{ card: MOCK_CATALOG[0], quantity: 4 }],
    mainEntries: [
      { card: MOCK_CATALOG[7], quantity: 2 }, // Option
      { card: MOCK_CATALOG[5], quantity: 3 }, // Tamer
      { card: MOCK_CATALOG[2], quantity: 2 }, // Agumon Normal
      { card: MOCK_CATALOG[3], quantity: 2 }, // Agumon Alt Art (se suma a 4)
      { card: MOCK_CATALOG[4], quantity: 4 }, // Greymon Lv4
    ],
  });

  const lines = text.split('\n');
  assert.equal(lines[0], '// Digi-Eggs');
  assert.equal(lines[1], '4 Yokomon BT1-001');
  assert.ok(lines.includes('// Main Deck'));
  assert.ok(lines.includes('4 Agumon BT1-010'));
  assert.ok(lines.includes('4 Greymon BD-01-015'));
  assert.ok(lines.includes('3 Tai Kamiya BT1-085'));
  assert.ok(lines.includes('2 Gaia Force BT1-090'));
  assert.equal(lines[lines.length - 1], '// Built on https://alysiondb.com');
});

test('formatDeckAsSimJson genera array estándar TTS/DCGO con copias repetidas', () => {
  const jsonText = formatDeckAsSimJson({
    eggEntries: [{ card: MOCK_CATALOG[0], quantity: 2 }],
    mainEntries: [{ card: MOCK_CATALOG[2], quantity: 3 }],
  });

  const parsed = JSON.parse(jsonText);
  assert.deepEqual(parsed, [
    'Exported from alysiondb.com',
    'BT1-001',
    'BT1-001',
    'BT1-010',
    'BT1-010',
    'BT1-010',
  ]);
});

test('parseDeckImport acepta múltiples formatos de texto y prioriza carta base sobre Alt Art', () => {
  const input = `
    // Digi-Eggs
    4 Yokomon BT1-001
    // Main Deck
    4x Agumon BT1-010 // comentario inline
    BD-01-015 x3
    2 BT1-085
    P-001
    UNKNOWN-999
  `;

  const result = parseDeckImport(input, MOCK_CATALOG);
  assert.equal(result.detectedFormat, 'text');
  assert.equal(result.eggCount, 4);
  assert.equal(result.mainCount, 10);
  assert.equal(result.importedCount, 14);
  // Prioriza id=10 (Normal) en lugar de id=11 (ALT_1)
  assert.equal(result.entries[10], 4);
  assert.equal(result.entries[11], undefined);
  assert.equal(result.entries[1], 4);
  assert.equal(result.entries[20], 3);
  assert.equal(result.entries[30], 2);
  assert.equal(result.entries[40], 1);
  assert.deepEqual(result.unknownCodes, ['UNKNOWN-999']);
  assert.equal(result.warnings.length, 0);
});

test('parseDeckImport acepta JSON de simuladores (DCGO/TTS) e ignora cabecera de exportación', () => {
  const simJson = JSON.stringify([
    'Exported from alysiondb.com',
    'BT01-001', // tolera cero inicial
    'BT1-001',
    'BT1-010',
    'BT1-010',
    'BT1-010',
    'FAKE-001',
  ]);

  const result = parseDeckImport(simJson, MOCK_CATALOG);
  assert.equal(result.detectedFormat, 'json');
  assert.equal(result.eggCount, 2);
  assert.equal(result.mainCount, 3);
  assert.equal(result.entries[1], 2);
  assert.equal(result.entries[10], 3);
  assert.deepEqual(result.unknownCodes, ['FAKE-001']);
});

test('parseDeckImport aplica límites del Deck Builder (4 copias / 5 huevos / 50 main) y genera warnings', () => {
  const input = `
    4 Yokomon BT1-001
    3 Bebydomon BT1-002
    6 Agumon BT1-010
  `;

  const result = parseDeckImport(input, MOCK_CATALOG);
  assert.equal(result.eggCount, 5); // 4 + 1 recortado a 5
  assert.equal(result.entries[1], 4);
  assert.equal(result.entries[2], 1);
  assert.equal(result.entries[10], 4); // 6 recortado a 4
  assert.ok(result.warnings.some((w) => w.key === 'deckImport.warnings.cappedCopies'));
  assert.ok(result.warnings.some((w) => w.key === 'deckImport.warnings.cappedEggs'));
});

test('parseDeckImport no rompe ante JSON malformado o entrada vacía', () => {
  assert.equal(parseDeckImport('', MOCK_CATALOG).importedCount, 0);
  const broken = parseDeckImport('["BT1-010", roto', MOCK_CATALOG);
  assert.ok(broken.warnings.some((w) => w.key === 'deckImport.warnings.invalidJsonFallback'));
  assert.equal(broken.entries[10], 1);
});

test('round-trip completo: formatDeckAsText y formatDeckAsSimJson -> parseDeckImport', () => {
  const initialEggs = [{ card: MOCK_CATALOG[0], quantity: 4 }];
  const initialMain = [
    { card: MOCK_CATALOG[2], quantity: 4 },
    { card: MOCK_CATALOG[5], quantity: 2 },
  ];

  const text = formatDeckAsText({ eggEntries: initialEggs, mainEntries: initialMain });
  const parsedFromText = parseDeckImport(text, MOCK_CATALOG);
  assert.deepEqual(parsedFromText.entries, { 1: 4, 10: 4, 30: 2 });

  const json = formatDeckAsSimJson({ eggEntries: initialEggs, mainEntries: initialMain });
  const parsedFromJson = parseDeckImport(json, MOCK_CATALOG);
  assert.deepEqual(parsedFromJson.entries, { 1: 4, 10: 4, 30: 2 });
});
