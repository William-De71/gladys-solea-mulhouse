import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  normalizeConfig,
  readLanguage,
  readInterval,
  parseLines,
  parseAddedStops,
  DEFAULT_INTERVAL,
  MAX_ADDED_STOPS,
} from '../src/config.js';

test('stops, lines, interval and language from the raw config', () => {
  const config = normalizeConfig({
    stop_1: ' Porte Jeune ',
    stop_1_line: '1',
    stop_1_direction: 'Châtaignier',
    stop_2: '',
    stop_3: 'gare centrale',
    lines: 'C5, TT ; 1, c5',
    interval: '30',
    language: 'de',
  });
  assert.deepEqual(config, {
    stops: [
      { slot: 1, stop: 'Porte Jeune', line: '1', direction: 'Châtaignier' },
      { slot: 3, stop: 'gare centrale', line: '', direction: '' },
    ],
    addedStops: [],
    lines: ['C5', 'TT', '1'],
    interval: 30,
    language: 'de',
  });
  assert.deepEqual(normalizeConfig(null), {
    stops: [],
    addedStops: [],
    lines: [],
    interval: DEFAULT_INTERVAL,
    language: 'auto',
  });
});

test('bounds: six lines, the intervals offered, the stored language', () => {
  assert.equal(parseLines('1,2,3,4,5,6,7,8').length, 6);
  assert.deepEqual(parseLines(undefined), []);
  assert.equal(readInterval(45), DEFAULT_INTERVAL);
  assert.equal(readInterval(300), 300);
  assert.equal(readLanguage({ last_language: 'es' }, 'fr'), 'es');
  assert.equal(readLanguage({ last_language: 'español' }, 'fr'), 'fr');
  assert.equal(readLanguage(undefined, 'en'), 'en');
});

test('the stops added with the buttons follow the three of the form', () => {
  const added = [
    { stop: 'porte-jeune', line: '92', direction: '' },
    { stop: ' Europe ', line: '', direction: 'Lesage' },
    { stop: '', line: 'C7' },
    'Europe',
  ];
  const config = normalizeConfig({ stop_2: 'Lefebvre', added_stops: added });
  assert.deepEqual(config.stops, [
    { slot: 2, stop: 'Lefebvre', line: '', direction: '' },
    { slot: null, added: 1, stop: 'porte-jeune', line: '92', direction: '' },
    { slot: null, added: 2, stop: 'Europe', line: '', direction: 'Lesage' },
  ]);
  assert.equal(config.addedStops.length, 2);
  // Stored as JSON text by an older core: read the same.
  assert.deepEqual(parseAddedStops(JSON.stringify(added)), config.addedStops);
  assert.deepEqual(parseAddedStops('not json'), []);
  assert.deepEqual(parseAddedStops(undefined), []);
  const many = Array.from({ length: 20 }, (_, n) => ({ stop: `S${n}` }));
  assert.equal(parseAddedStops(many).length, MAX_ADDED_STOPS);
});
