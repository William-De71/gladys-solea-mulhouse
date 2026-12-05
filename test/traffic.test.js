import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  plainText,
  decodeEntities,
  localId,
  titleOf,
  linkOf,
  readableHeader,
  alertState,
  messageOf,
  parseTraffic,
  messageAt,
  lineTraffic,
  seriousMessages,
} from '../src/traffic.js';
import { decodeFeed } from '../src/gtfs-rt.js';
import { ALERTS, NOW, rawAlert } from './helpers/fixtures.js';

const HOUR = 3600;
const now = NOW / 1000;

test('texts: plain, a title, a link', () => {
  assert.equal(plainText(' Ligne 6 <br/>déviée\r\n\n  ce soir '), 'Ligne 6\ndéviée\nce soir');
  // The HTML of Soléa: paragraphs, lists, tables, entities.
  assert.equal(
    plainText(
      '<p>Votre arrêt&nbsp;:</p><ul><li>PEUPLIERS</li><li>DORFHUSS</li></ul>' +
        '<table><tbody><tr><td><p>8h27</p></td><td><p>Réservez</p></td></tr></tbody></table>' +
        '<p>L&#39;arrêt &amp; l&rsquo;abri</p>',
    ),
    "Votre arrêt :\nPEUPLIERS\nDORFHUSS\n8h27\n·\nRéservez\nL'arrêt & l’abri",
  );
  assert.equal(decodeEntities('&#x2192; &unknown; &#0;'), '→ &unknown; &#0;');
  assert.equal(
    titleOf('', 'La ligne 50 est déviée entre 17h et 20h. Arrêts non desservis…'),
    'La ligne 50 est déviée entre 17h et 20h.',
  );
  assert.equal(
    linkOf('https://www.solea.info/deviation/a b.pdf'),
    'https://www.solea.info/deviation/a%20b.pdf',
  );
  // The ids of the informed entities lose their prefix.
  assert.equal(localId('SITRAM:Line:C7'), 'C7');
  assert.equal(localId('SITRAM:StopPoint:203'), '203');
  assert.equal(localId('91'), '91');
  assert.equal(linkOf('http://insecure.fr'), '');
  // A header that reads as an internal code gives way to the text; dates do not.
  assert.equal(readableHeader('    TR/L17/Dev/ TRL17Dev- 17DEV  2 SENSRUGBY'), false);
  assert.equal(readableHeader('Les 25/12/26 & 01/01/27 : Horaires Exceptionnels'), true);
  assert.equal(readableHeader('Ligne 56 et ligne scolaire 207 : Travaux à Dietwiller'), true);
});

test('the weight of an alert: its effect, its severity, else its words', () => {
  const state = (fields, text = '') => alertState(rawAlert(fields), text);
  assert.equal(state({ effect: 1 }), 'major');
  assert.equal(state({ effect: 4 }), 'disrupted');
  assert.equal(state({ effect: 6 }), 'info');
  assert.equal(state({ severity: 4 }), 'major');
  // A REDUCED_SERVICE that reads as a closing is major.
  assert.equal(state({ effect: 2 }, 'Le tram 3 est interrompu.'), 'major');
  assert.equal(state({ effect: 2 }, 'La ligne C6 est limitée à Europe.'), 'disrupted');
  assert.equal(state({ effect: 5 }, 'Aucun tram ce soir.'), 'info');
  // Soléa sets no effect: the words decide.
  assert.equal(state({}, 'Aucun tram entre Porte Jeune et Gare Centrale.'), 'major');
  assert.equal(state({}, 'Ligne C6, C7 et 16 : Déviation secteur EUROPE'), 'disrupted');
  assert.equal(state({}, 'Arrêts non desservis dans les deux directions.'), 'disrupted');
  assert.equal(state({}, 'Ligne C7 : Départ supprimé'), 'disrupted');
  assert.equal(state({}, 'Soléa facilite vos déplacements pour les Fêtes.'), 'info');
});

test('the real alerts of Soléa: diversions, a trip cancelled, works to come', () => {
  const traffic = parseTraffic(decodeFeed(ALERTS));
  // Seven alerts, one to the whole network (no line): six messages.
  assert.equal(traffic.messages.length, 6);
  assert.deepEqual(
    traffic.messages.find((message) => message.id === 'SITRAM:10910'),
    {
      id: 'SITRAM:10910',
      lineIds: ['50'],
      state: 'disrupted',
      title: 'Ligne 50 : arrêts TEXTILE et SOIERIES non desservis',
      text:
        'En raison du Marché de Noël de Pfastatt, la ligne 50 est déviée les samedi 28 novembre et 5 décembre entre 17h et 20h.\n' +
        "L'arrêt TEXTILE n'est pas desservi dans les deux directions, veuillez vous rendre à l'arrêt COTONNADE situé rue Dornach.\n" +
        "L'arrêt SOIERIES n'est pas desservi dans les deux directions, veuillez vous rendre à l'arrêt FERRIER situé rue de la République.\n" +
        'Merci de votre compréhension.',
      url: '',
      periods: [{ start: 1795881600000, end: 1796497200000 }],
      hours: '',
    },
  );
  // The lines named, not the lines of the 120 platforms listed (the trams
  // of Gare Centrale are not concerned by the diversion of the C6 and C7).
  const europe = traffic.messages.find((message) => message.id === 'SITRAM:11004');
  assert.deepEqual(europe.lineIds, ['C6', 'C7']);
  const c7 = lineTraffic(traffic, 'C7', NOW);
  assert.deepEqual([c7.state, c7.since], ['disrupted', 1796482440000]);
  // The trip cancelled at 17:06 is over (17:33).
  assert.deepEqual(
    c7.messages.map((message) => message.title),
    ['Ligne C6, C7 et 16 : Déviation secteur EUROPE'],
  );
  assert.deepEqual(
    lineTraffic(traffic, '56', NOW).messages.map((message) => message.title),
    ['Ligne 56 et ligne scolaire 207 : Travaux à Dietwiller'],
  );
  // The works of the line 10 begin on Monday 7 December: coming.
  const line10 = lineTraffic(traffic, '10', NOW);
  assert.equal(line10.state, 'normal');
  assert.deepEqual(
    line10.upcoming.map((message) => message.id),
    ['SITRAM:10974'],
  );
  const monday = lineTraffic(traffic, '10', Date.parse('2026-12-07T10:00:00+01:00'));
  assert.equal(monday.state, 'disrupted');
  assert.deepEqual(lineTraffic(traffic, '91', NOW), {
    state: 'normal',
    since: null,
    messages: [],
    upcoming: [],
  });
});

test('a platform alert without a line concerns the lines calling there', () => {
  const calling = (stopId) => (stopId === '3069' ? ['91', '93', '94'] : []);
  const message = messageOf(
    rawAlert({ routeIds: [], stopIds: ['SITRAM:StopPoint:3069'] }),
    calling,
  );
  assert.deepEqual(message.lineIds, ['91', '93', '94']);
  // With a line named, the platforms only narrow it.
  const named = messageOf(rawAlert({ stopIds: ['SITRAM:StopPoint:3069'] }), calling);
  assert.deepEqual(named.lineIds, ['91']);
  // No line at all: dropped.
  assert.deepEqual(parseTraffic({ alerts: [rawAlert({ routeIds: [] })] }).messages, []);
});

test('periods: under way, coming, over; the state of a line', () => {
  const base = messageOf(rawAlert());
  assert.equal(messageAt(base, NOW).coming, false);
  assert.equal(messageAt({ ...base, periods: [] }, NOW).start, null);
  assert.equal(
    messageAt(
      { ...base, periods: [{ start: (now - 5 * HOUR) * 1000, end: (now - HOUR) * 1000 }] },
      NOW,
    ),
    null,
  );
  const traffic = parseTraffic({
    alerts: [
      rawAlert({ id: 'detour' }),
      rawAlert({ id: 'cut', effect: 1, periods: [{ start: now - 600, end: null }] }),
      rawAlert({
        id: 'soon',
        header: 'Match au stade de l’Ill',
        description: 'Desserte renforcée.',
        periods: [{ start: now + 24 * HOUR, end: now + 28 * HOUR }],
      }),
      rawAlert({ id: 'later', periods: [{ start: now + 5 * 24 * HOUR, end: null }] }),
    ],
  });
  const line = lineTraffic(traffic, '91', NOW);
  assert.equal(line.state, 'major');
  assert.equal(line.since, NOW - 600000);
  assert.deepEqual(
    line.messages.map((m) => m.id),
    ['cut', 'detour'],
  );
  assert.deepEqual(
    line.upcoming.map((m) => m.id),
    ['soon'],
  );
  assert.equal(seriousMessages(line).length, 2);
  assert.equal(lineTraffic(traffic, '92', NOW).state, 'normal');
  assert.equal(lineTraffic(null, '1', NOW).state, 'unknown');
  const info = parseTraffic({ alerts: [rawAlert({ effect: 6 })] });
  assert.deepEqual(
    [lineTraffic(info, '91', NOW).state, lineTraffic(info, '91', NOW).since],
    ['info', null],
  );
});
