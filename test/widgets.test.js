// The widget contents pass the validator of the SDK (what the core would
// drop or truncate), in every language.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';

import {
  buildDeparturesWidget,
  buildTrafficWidget,
  messageContent,
  readCount,
  routeValue,
  shortDate,
  dateText,
  BOARD_COUNT,
} from '../src/widgets.js';
import { parseTraffic, lineTraffic } from '../src/traffic.js';
import { LANGUAGES } from '../src/i18n.js';
import { NOW, TZ, passage, rawAlert, fixturePassages } from './helpers/fixtures.js';

const EUROPE = await fixturePassages('Europe');
const PORTE_JEUNE = await fixturePassages('Porte Jeune');
const line = (id, name, mode = 'bus') => ({ id, name, mode });

/**
 * @description Assert that the core would keep the content whole.
 * @param {object} content - The content.
 * @param {string} label - For the message.
 */
function assertValid(content, label) {
  assert.deepEqual(validateWidgetContent(content), [], label);
}

test('departures widget: one compact row per route, soonest first, in every language', () => {
  for (const language of LANGUAGES) {
    const content = buildDeparturesWidget({
      title: 'Porte Jeune',
      passages: PORTE_JEUNE,
      readAt: NOW,
      count: 6,
      language,
      now: NOW,
      timeZone: TZ,
    });
    assertValid(content, language);
    const [heading, caption, status] = content.components;
    assert.equal(heading.text, 'Porte Jeune');
    assert.match(caption.text, /^Soléa · .*17:41/);
    assert.equal(status.items.length, 6);
  }
  // The diversion of the sector Europe: the trips that do not serve the stop
  // are shown, their row in orange.
  const fr = buildDeparturesWidget({
    title: 'Europe',
    passages: EUROPE,
    readAt: NOW,
    count: 4,
    language: 'fr',
    now: NOW,
    timeZone: TZ,
  });
  assert.deepEqual(
    fr.components[2].items.map((item) => [item.label, item.value]),
    [
      ['C7 → Lesage', '7 min · 20 min'],
      ['C6 → Collines IKEA', 'supprimé 17:56 · 29 min'],
      ['C6 → Espale', 'supprimé 17:48 · 34 min · 49 min'],
      ['C7 → Hopital E.Muller', 'supprimé 17:43 · 36 min'],
    ],
  );
});

test('departures widget: a cancelled trip and a late one colour their row', () => {
  const passages = [
    passage({ time: '17:45', cancelled: true, trip: 'C1' }),
    passage({ time: '17:53', trip: 'C2' }),
    passage({ time: '17:43', line: '3', destination: 'Lutterbach Gare', delay: 6 }),
    passage({ time: '17:47', line: '2', destination: 'Coteaux' }),
  ].sort((a, b) => a.at - b.at);
  const content = buildDeparturesWidget({
    title: 'Porte Jeune',
    passages,
    readAt: NOW,
    count: 6,
    language: 'fr',
    now: NOW,
    timeZone: TZ,
  });
  assertValid(content, 'troubled');
  assert.deepEqual(
    content.components[2].items.map((item) => [item.label, item.value, item.color]),
    [
      ['2 → Coteaux', '5 min', 'success'],
      ['3 → Lutterbach Gare', '7 min', 'warning'],
      ['1 → Châtaignier', 'supprimé 17:45 · 11 min', 'warning'],
    ],
  );
});

test('departures widget: the two next trips, the cancellations of the hour, the colour of what is shown', () => {
  const rows = (passages) =>
    buildDeparturesWidget({
      title: 'Porte Jeune',
      passages: passages.sort((a, b) => a.at - b.at),
      readAt: NOW,
      count: 6,
      language: 'fr',
      now: NOW,
      timeZone: TZ,
    }).components[2].items.map((item) => [item.label, item.value, item.color]);
  // A cancellation after the two next trips is shown: it explains the orange.
  assert.deepEqual(
    rows([
      passage({ time: '17:47' }),
      passage({ time: '17:57' }),
      passage({ time: '18:07', cancelled: true }),
    ]),
    [['1 → Châtaignier', '5 min · 15 min · supprimé 18:07', 'warning']],
  );
  // A cancellation between two trips does not hide the second one.
  assert.deepEqual(
    rows([
      passage({ time: '17:47' }),
      passage({ time: '17:57', cancelled: true }),
      passage({ time: '18:07' }),
    ]),
    [['1 → Châtaignier', '5 min · supprimé 17:57 · 25 min', 'warning']],
  );
  // Beyond the hour, the same service day: still two trips.
  assert.deepEqual(rows([passage({ time: '23:55' }), passage({ time: '24:05' })]), [
    ['1 → Châtaignier', '23:55 · 00:05', 'success'],
  ]);
  // Too long for one line: the trip after the next goes first, then the
  // latest cancellations; the next trip that runs always stays.
  const far = (fields) => passage({ line: 'C7', destination: 'Hopital E.Muller', ...fields });
  assert.deepEqual(
    rows([
      far({ time: '17:44', cancelled: true }),
      far({ time: '17:45', cancelled: true }),
      far({ time: '17:48' }),
      far({ time: '18:02' }),
    ]),
    [['C7 → Hopital E.Muller', 'supprimé 17:44 · 6 min', 'warning']],
  );
  // A row cut down to its next trip is no longer orange for what it hides.
  const longest = (fields) =>
    passage({
      destination: 'Brunstatt-Didenheim - Hirondelles Soléa par Croix du Burn',
      ...fields,
    });
  assert.deepEqual(
    rows([longest({ time: '17:45', cancelled: true }), longest({ time: '17:48' })]).map(
      ([, value, color]) => [value, color],
    ),
    [['6 min', 'success']],
  );
});

test('departures widget: times beyond an hour, nothing announced', () => {
  const options = { language: 'en', now: NOW, timeZone: TZ };
  const late = [passage({ time: '17:47' }), passage({ time: '24:10', realtime: false })];
  assert.equal(routeValue(late, options), '5 min · 00:10');
  // A night passage of the same service day stays a plain time; the next
  // service day says its day, and only the next passage is shown then.
  assert.equal(routeValue([passage({ time: '24:30' })], options), '00:30');
  const timetable = (time) => passage({ time, realtime: false });
  const morning = buildDeparturesWidget({
    title: 'Ceinture',
    passages: [timetable('28:50'), timetable('29:20')],
    readAt: NOW,
    count: 6,
    language: 'fr',
    now: NOW,
    timeZone: TZ,
  });
  assertValid(morning, 'tomorrow');
  assert.equal(morning.components[2].items[0].value, 'demain 04:50');
  assert.equal(routeValue([timetable('53:10')], options), 'Mon 05:10');
  const empty = buildDeparturesWidget({
    title: 'Ceinture',
    passages: [],
    readAt: NOW,
    count: 6,
    language: 'de',
    now: NOW,
    timeZone: TZ,
  });
  assertValid(empty, 'empty');
  assert.equal(
    empty.components[1].text,
    'Keine Abfahrt angekündigt. Soléa · aktualisiert um 17:41.',
  );
  assert.equal(empty.ttl_seconds, 300);
});

test('departures widget: several stops in one list, a row per stop then its routes', () => {
  const content = buildDeparturesWidget({
    boards: [
      { title: 'Europe', label: 'Europe', passages: EUROPE, readAt: NOW },
      { title: 'Porte Jeune', label: 'Porte Jeune', passages: PORTE_JEUNE, readAt: NOW - 60000 },
      { title: 'Ceinture', label: 'Ceinture', passages: [], readAt: NOW },
    ],
    count: 6,
    language: 'fr',
    now: NOW,
    timeZone: TZ,
  });
  assertValid(content, 'several');
  const [heading, caption, status] = content.components;
  assert.equal(heading.text, 'Europe · Porte Jeune · Ceinture');
  assert.equal(caption.text, 'Soléa');
  assert.equal(status.items[0].icon, 'map-pin');
  assert.equal(status.items[0].value, 'lu à 17:41');
  // The trams of Porte Jeune, read a minute before, two rows each stop.
  const tram = status.items.findIndex((item) => item.label === 'Porte Jeune');
  assert.deepEqual(
    status.items.slice(tram, tram + 3).map((item) => [item.label, item.value]),
    [
      ['Porte Jeune', 'lu à 17:40'],
      ['1 → Gare Centrale', 'À l’approche · 7 min'],
      ['1 → Chataignier', 'À l’approche · 7 min'],
    ],
  );
  assert.equal(status.items.at(-1).value, 'Aucun passage annoncé');
  assert.ok(status.items.length <= 10);
});

test('traffic widget: states, messages under way and coming, in every language', () => {
  const traffic = parseTraffic({
    alerts: [
      rawAlert(),
      rawAlert({
        id: 'info-c7',
        routeIds: ['SITRAM:Line:C7'],
        header: 'Horaires de nuit',
        description: 'Gare Centrale : arrêt provisoire après 22h.',
        url: 'https://www.solea.info/deviation/info.pdf',
      }),
      rawAlert({
        id: 'line-10',
        routeIds: ['SITRAM:Line:10'],
        header: 'SITRAM/L10/DEV/ CODE',
        description:
          'Travaux de voirie : la ligne 10 est déviée. Arrêts non desservis : ZILLISHEIM MAIRIE et VALLÉE.',
        periods: [{ start: NOW / 1000 + 2 * 86400, end: NOW / 1000 + 2 * 86400 + 5 * 3600 }],
      }),
      rawAlert({
        id: 'tram-train',
        routeIds: ['SITRAM:Line:93'],
        effect: 2,
        header: "Jusqu'au 13/12 : Tram-train interrompu à Lutterbach",
        description: 'Le tram-train est interrompu : des bus de substitution circulent.',
        periods: [{ start: 1795680240, end: 1797202800 }],
      }),
    ],
  });
  const lines = [
    line('91', '1', 'tram'),
    line('C7', 'C7'),
    line('10', '10'),
    line('93', 'TT', 'tram-train'),
    line('92', '2', 'tram'),
  ].map((entry) => ({ line: entry, traffic: lineTraffic(traffic, entry.id, NOW) }));
  for (const language of LANGUAGES) {
    const content = buildTrafficWidget({ lines, readAt: NOW, language, now: NOW, timeZone: TZ });
    assertValid(content, language);
  }
  const fr = buildTrafficWidget({ lines, readAt: NOW, language: 'fr', now: NOW, timeZone: TZ });
  const [heading, status, cards, caption] = fr.components;
  assert.equal(heading.text, 'Trafic Soléa');
  assert.deepEqual(
    status.items.map((item) => [item.label, item.value, item.color]),
    [
      ['Tram 1', 'Trafic perturbé', 'warning'],
      ['Ligne C7', 'Info trafic', 'info'],
      ['Ligne 10', 'Trafic normal', 'success'],
      ['Tram-train', 'Trafic très perturbé', 'danger'],
      ['Tram 2', 'Trafic normal', 'success'],
    ],
  );
  // Under way, the heaviest first, then the coming ones, with their period.
  assert.deepEqual(
    cards.items.map((item) => [item.title, item.badge.text, item.subtitle]),
    [
      [
        "Jusqu'au 13/12 : Tram-train interrompu à Lutterbach",
        'Tram-train',
        'Forte perturbation · 26/11 09:04 → 14/12 00:00',
      ],
      ['Tram 1 : arrêt PORTE JEUNE non desservi', 'Tram 1', 'Perturbation · 16:41 → 20:41'],
      ['Horaires de nuit', 'Ligne C7', 'Information · 16:41 → 20:41'],
      [
        'Travaux de voirie : la ligne 10 est déviée.',
        'Ligne 10',
        'À venir · 07/12 17:41 → 07/12 22:41',
      ],
    ],
  );
  assert.match(cards.items[1].description, /n'est pas desservi/);
  assert.equal(cards.items[2].links[0].url, 'https://www.solea.info/deviation/info.pdf');
  assert.equal(caption.text, 'Soléa · mis à jour à 17:41');
  // Nothing to say.
  const calm = buildTrafficWidget({
    lines: [lines[4]],
    readAt: NOW,
    language: 'es',
    now: NOW,
    timeZone: TZ,
  });
  assertValid(calm, 'calm');
  assert.equal(
    calm.components[2].text,
    'Ningún aviso de tráfico para estas líneas. Soléa · actualizado a las 17:41.',
  );
});

test('messages and settings', () => {
  assertValid(messageContent('Hello'), 'message');
  assert.equal(readCount(undefined, BOARD_COUNT), BOARD_COUNT.default);
  assert.equal(readCount('99', BOARD_COUNT), BOARD_COUNT.max);
  assert.equal(readCount(0, BOARD_COUNT), BOARD_COUNT.min);
  assert.equal(shortDate(Date.parse('2026-12-31T22:59:00Z'), TZ), '31/12');
  assert.equal(shortDate(null, TZ), '');
  assert.equal(dateText(Date.parse('2026-12-05T15:48:00Z'), NOW, TZ), '16:48');
  assert.equal(dateText(Date.parse('2026-12-04T20:31:00Z'), NOW, TZ), '04/12 21:31');
  assert.equal(dateText(null, NOW, TZ), '');
});
