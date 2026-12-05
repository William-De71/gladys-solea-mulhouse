import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';

import {
  fold,
  slug,
  baseName,
  lineOf,
  byLine,
  groupStops,
  findLine,
  findStop,
  searchStops,
  gtfsDate,
  createNetwork,
  MODES,
} from '../src/network.js';
import { readGtfs } from '../src/gtfs.js';
import { createSoleaClient } from '../src/solea-api.js';
import { createStore } from '../src/store.js';
import { newDaySince } from '../src/time.js';
import {
  GTFS_ZIP,
  NOW,
  TZ,
  LAST_MODIFIED,
  fakeSolea,
  GTFS_URL,
  TRIP_UPDATES_URL,
  ALERTS_URL,
  storePath,
  silent,
} from './helpers/fixtures.js';

const reference = await readGtfs(GTFS_ZIP);
const lines = reference.routes.map(lineOf).sort(byLine);
const stops = groupStops(reference.stops, reference.linesByStop);

test('names folded for comparisons, slugs for the ids', () => {
  assert.equal(fold("Rouget de l'Isle"), 'rouget de l isle');
  assert.equal(fold('Châtaignier'), 'chataignier');
  assert.equal(slug('Gare Centrale'), 'gare-centrale');
  assert.equal(baseName('Porte Jeune - Q2'), 'Porte Jeune');
  assert.equal(baseName('Jonquilles (C5a)'), 'Jonquilles');
  assert.equal(baseName('Trivier - Fernandez'), 'Trivier - Fernandez');
  assert.equal(gtfsDate(NOW, TZ), '20261205');
});

test('lines: route id, public name, mode and colour; trams, tram-train, then buses', () => {
  assert.deepEqual(
    lines.find((line) => line.id === '91'),
    {
      id: '91',
      name: '1',
      longName: 'Gare Centrale - Châtaignier',
      mode: MODES.TRAM,
      color: '#BE0013',
    },
  );
  assert.equal(lines.length, 21);
  assert.deepEqual(
    lines.slice(0, 5).map((line) => [line.id, line.name, line.mode]),
    [
      ['91', '1', 'tram'],
      ['92', '2', 'tram'],
      ['94', '3', 'tram'],
      ['93', 'TT', 'tram-train'],
      ['9', '9', 'bus'],
    ],
  );
  assert.deepEqual(
    lines.slice(-4).map((line) => [line.id, line.name]),
    [
      ['C5', 'C5'],
      ['C6', 'C6'],
      ['C7', 'C7'],
      ['17', 'Zone9'],
    ],
  );
  // The route "C5" runs both loops: "C5a" in the GTFS reads "C5"; other names stay.
  assert.equal(lineOf({ id: 'C5', shortName: 'C5a', type: 3 }).name, 'C5');
  assert.equal(lineOf({ id: '17', shortName: 'Zone9', type: 3 }).name, 'Zone9');
  assert.equal(lineOf({ id: '05', shortName: '', type: 3 }).name, '5');
});

test('a line is typed the way users read it', () => {
  const id = (typed) => findLine(lines, typed)?.id ?? null;
  assert.equal(id('1'), '91');
  assert.equal(id('01'), '91');
  assert.equal(id('tram 1'), '91');
  assert.equal(id('Tramway 2'), '92');
  assert.equal(id('Straßenbahn 3'), '94');
  assert.equal(id('ligne 10'), '10');
  assert.equal(id('bus 16'), '16');
  assert.equal(id('C5'), 'C5');
  assert.equal(id('c5a'), 'C5');
  assert.equal(id('C5b'), 'C5');
  assert.equal(id('TT'), '93');
  assert.equal(id('tram-train'), '93');
  assert.equal(id('Tram train Thann'), '93');
  assert.equal(id('zone 9'), '17');
  // The route id still works.
  assert.equal(id('91'), '91');
  // No tram 10, no line 99.
  assert.equal(id('tram 10'), null);
  assert.equal(id('99'), null);
  assert.equal(id(''), null);
});

test('stops: the platforms of one name in one place, their codes and lines', () => {
  assert.equal(stops.length, 304);
  const porteJeune = stops.find((stop) => stop.name === 'Porte Jeune');
  // The four platforms "PORTE JEUNE - Q1" to "Q4" make one stop.
  assert.deepEqual(porteJeune, {
    code: 'porte-jeune',
    name: 'Porte Jeune',
    ids: ['3067', '3068', '3069', '3066'],
    platforms: ['290528', '290529', '290530', '290531'],
    lines: porteJeune.lines,
    lat: porteJeune.lat,
    lon: porteJeune.lon,
  });
  assert.deepEqual([...porteJeune.lines].sort(), ['91', '92', '93', '94']);
  assert.ok(Math.abs(porteJeune.lat - 47.75) < 0.01 && Math.abs(porteJeune.lon - 7.34) < 0.01);
  // The trams and the buses of Gare Centrale; "BEL AIR" and "BEL-AIR" are one
  // stop; "JONQUILLES (C5a)" and "(C5b)" too; the turnaround is not a stop.
  const gare = stops.find((stop) => stop.code === 'gare-centrale');
  assert.ok(['91', '93', '94', 'C7', '10'].every((line) => gare.lines.includes(line)));
  assert.equal(stops.filter((stop) => fold(stop.name) === 'bel air').length, 1);
  assert.deepEqual(stops.find((stop) => stop.code === 'jonquilles').ids, ['517', '518']);
  assert.ok(!stops.some((stop) => /fictif/i.test(stop.name)));
  // Every code is unique; a name in two places makes two stops.
  assert.equal(new Set(stops.map((stop) => stop.code)).size, stops.length);
  const places = groupStops(
    [
      { id: '122', code: '290831', name: 'Ceinture', lat: 47.7627, lon: 7.3465 },
      { id: '123', code: '290832', name: 'Ceinture', lat: 47.7628, lon: 7.3466 },
      { id: '900', code: '290900', name: 'Ceinture', lat: 47.79, lon: 7.29 },
    ],
    {},
  );
  assert.deepEqual(
    places.map((stop) => [stop.code, stop.ids]),
    [
      ['ceinture', ['122', '123']],
      ['ceinture-2', ['900']],
    ],
  );
  const twins = groupStops(
    [
      { id: '1', code: '', name: 'Château', lat: 0, lon: 0 },
      { id: '2', code: '', name: 'Chateau', lat: 0, lon: 0 },
    ],
    {},
  );
  assert.deepEqual(
    twins.map((stop) => stop.code),
    ['chateau'],
  );
});

test('a stop is typed by its name, a few of its words or a platform code', () => {
  const name = (typed) => findStop(stops, typed)?.name ?? null;
  assert.equal(name('porte jeune'), 'Porte Jeune');
  assert.equal(name('PORTE JEUNE'), 'Porte Jeune');
  assert.equal(name('Porte Jeune - Q2'), 'Porte Jeune');
  assert.equal(name('gare-centrale'), 'Gare Centrale');
  assert.equal(name('gare centr'), 'Gare Centrale');
  assert.equal(name('lutterbach'), 'Lutterbach Gare');
  // A platform code (stop_code) or a platform id (stop_id).
  assert.equal(name('290529'), 'Porte Jeune');
  assert.equal(name('3068'), 'Porte Jeune');
  // Several stations, several gates: the user says which.
  assert.equal(name('gare'), null);
  assert.equal(name('porte'), null);
  assert.equal(name('Nulle part'), null);
  assert.equal(name(''), null);
  assert.deepEqual(
    searchStops(stops, 'gare').map((stop) => stop.name),
    [
      'Gare Centrale',
      'Bantzenheim Gare',
      'Dornach Gare',
      'Dornach Gare DMC',
      'Lutterbach Gare',
      'Thann Gare',
    ],
  );
  assert.deepEqual(searchStops(stops, '  '), []);
});

/**
 * @description A network on the fake Soléa, with its store.
 * @param {object} [options] - `{ path, clock }`.
 * @returns {Promise<object>} `{ network, api, fetch, store, clock, path }`.
 */
async function network({ path = storePath(), clock = { now: NOW } } = {}) {
  const fetch = fakeSolea();
  const api = createSoleaClient({
    fetch,
    now: () => clock.now,
    gtfsUrl: GTFS_URL,
    tripUpdatesUrl: TRIP_UPDATES_URL,
    alertsUrl: ALERTS_URL,
  });
  const store = createStore({ path });
  await store.load();
  return {
    network: createNetwork({
      api,
      store,
      zipPath: join(dirname(path), 'solea-mulhouse-gtfs.zip'),
      now: () => clock.now,
      isNewDay: (since) => newDaySince(since, clock.now, TZ),
      timeZone: TZ,
      logger: silent,
    }),
    api,
    fetch,
    store,
    clock,
    path,
  };
}

test('the timetable is read once, kept with the zip, asked again daily (304)', async () => {
  const first = await network();
  assert.equal((await first.network.lines()).length, 21);
  assert.equal((await first.network.stops()).length, 304);
  await first.network.resolveStop('porte jeune');
  assert.equal(first.fetch.calls.length, 1);
  assert.equal(first.store.data.network.lastModified, LAST_MODIFIED);
  assert.ok(existsSync(join(dirname(first.path), 'solea-mulhouse-gtfs.zip')));
  // A restart: the store and the zip, nothing downloaded.
  const restart = await network({ path: first.path });
  assert.equal((await restart.network.resolveLine('tram-train')).id, '93');
  assert.equal(restart.fetch.calls.length, 0);
  // The next day: asked again with If-Modified-Since, unchanged.
  restart.clock.now = NOW + 24 * 3600 * 1000;
  await restart.network.lines();
  assert.deepEqual(restart.fetch.calls, [{ path: GTFS_URL, since: LAST_MODIFIED }]);
  assert.equal(restart.api.requests.notModified, 1);
  // A failure keeps what is known.
  restart.fetch.state.fail = 503;
  assert.equal((await restart.network.lines(true)).length, 21);
});

test('without anything kept, a failure is an error', async () => {
  const { network: net, fetch } = await network();
  fetch.state.fail = 'network';
  await assert.rejects(net.lines(), { kind: 'unreachable' });
});

test('the timetable of the stops: built from the zip, kept while it holds them', async () => {
  const { network: net } = await network();
  const porteJeune = await net.resolveStop('porte jeune');
  const europe = await net.resolveStop('europe');
  const first = await net.timetable([porteJeune]);
  assert.deepEqual(first.codes, ['porte-jeune']);
  assert.equal(first.from, '20261204');
  assert.equal(first.to, '20261211');
  assert.ok(first.rows.length > 50);
  assert.ok(first.rows.every(([, stopId]) => porteJeune.ids.includes(stopId)));
  // Kept as is for the same stop.
  assert.equal(await net.timetable([porteJeune]), first);
  // Another stop: both.
  const both = await net.timetable([europe]);
  assert.deepEqual(both.codes, ['porte-jeune', 'europe']);
  assert.equal(net.describeTimetable().stops.length, 2);
  assert.deepEqual([...net.linesOfPlatform('937')].sort(), ['C6', 'C7']);
  assert.equal(net.peekLine('91').name, '1');
  assert.equal(net.peekLine('93').mode, 'tram-train');
});
