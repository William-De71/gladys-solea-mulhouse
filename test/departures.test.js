import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  directionTerms,
  serviceStart,
  indexTripUpdates,
  applyRealtime,
  buildPassages,
  minutesLeft,
  upcomingPassages,
  cancelledPassages,
  routeOf,
} from '../src/departures.js';
import { decodeFeed } from '../src/gtfs-rt.js';
import { NOW, encodeFeed, paris, passage, fixturePassages } from './helpers/fixtures.js';

const MINUTE = 60 * 1000;
const index = (tripUpdates) => indexTripUpdates(decodeFeed(encodeFeed({ tripUpdates })));

test('GTFS times count from noon minus 12 hours, even when the clocks change', () => {
  assert.equal(serviceStart('20261205'), Date.parse('2026-12-04T23:00:00Z'));
  // 25 October 2026: back to winter time at 03:00. Noon minus 12 hours is
  // 01:00 summer time, not midnight.
  assert.equal(serviceStart('20261025'), Date.parse('2026-10-24T23:00:00Z'));
  assert.deepEqual(directionTerms('Châtaignier | Coteaux'), ['chataignier', 'coteaux']);
  assert.deepEqual(directionTerms(''), []);
});

test('real time: the estimate of the platform, the closest one on a loop line', () => {
  const scheduled = paris('17:50');
  const at = (minutes) => (scheduled + minutes * MINUTE) / 1000;
  const updates = index([
    {
      tripId: '1',
      stops: [
        { stopId: '518', time: at(-40), delay: 0 },
        { stopId: '937', time: at(-5), delay: 30 },
        { stopId: '518', time: at(3), delay: 120 },
      ],
    },
    { tripId: '2', cancelled: true },
    { tripId: '3', stops: [{ stopId: '518', skipped: true }] },
  ]);
  assert.deepEqual(applyRealtime(updates.get('1'), '518', scheduled, NOW), {
    at: scheduled + 3 * MINUTE,
    realtime: true,
    cancelled: false,
  });
  // No estimate for this platform: the delay of the platform before it.
  assert.deepEqual(applyRealtime(updates.get('1'), '1935', scheduled, NOW), {
    at: scheduled + 30000,
    realtime: true,
    cancelled: false,
  });
  assert.equal(applyRealtime(updates.get('2'), '518', scheduled, NOW).cancelled, true);
  // A cancelled trip of today says nothing of tomorrow.
  assert.equal(
    applyRealtime(updates.get('2'), '518', scheduled + 24 * 60 * MINUTE, NOW).cancelled,
    false,
  );
  assert.equal(applyRealtime(updates.get('3'), '518', scheduled, NOW).cancelled, true);
  // No update, or one of another day: the timetable only.
  assert.deepEqual(applyRealtime(undefined, '518', scheduled, NOW), {
    at: scheduled,
    realtime: false,
    cancelled: false,
  });
  assert.equal(
    applyRealtime(updates.get('1'), '518', scheduled + 24 * 60 * MINUTE, NOW).realtime,
    false,
  );
});

test('the passages of a real stop: timetable, real time, filters', async () => {
  const europe = await fixturePassages('Europe');
  assert.equal(europe.length, 18);
  assert.ok(europe.every((p, i) => i === 0 || europe[i - 1].at <= p.at));
  // The diversion of the sector Europe: the C7 towards the hospital does not
  // serve the platform 937 at 17:43; the C7 towards Lesage, followed, 54 s late.
  assert.deepEqual(
    europe.slice(0, 3).map((p) => [p.line, p.destination, p.cancelled, p.realtime, p.delay]),
    [
      ['C7', 'Hopital E.Muller', true, false, 0],
      ['C6', 'Espale', true, false, 0],
      ['C7', 'Lesage', false, true, 1],
    ],
  );
  assert.equal(minutesLeft(europe[2], NOW), 7);
  assert.ok(europe.some((p) => p.realtime && p.delay < 0));
  // A bus 20 min late passes the ones on time.
  const late = europe.find((p) => p.delay === 20);
  assert.deepEqual([late.line, late.destination], ['C7', 'Hopital E.Muller']);
  assert.ok(europe.every((p) => p.at > NOW - 30000 && p.at <= NOW + 24 * 60 * MINUTE));
  // The next three hours, eight per route at most.
  const routes = Map.groupBy(europe, routeOf);
  assert.ok([...routes.values()].every((list) => list.length <= 8));
  const timetable = await fixturePassages('Europe', { realtime: false });
  assert.ok(timetable.every((p) => !p.realtime && p.delay === 0 && !p.cancelled));
  const c7 = await fixturePassages('Europe', { lineId: 'C7', direction: 'lesage' });
  assert.deepEqual(
    c7.map((p) => [p.line, p.destination, p.realtime, p.delay]),
    [
      ['C7', 'Lesage', true, 1],
      ['C7', 'Lesage', true, 0],
      ['C7', 'Lesage', true, -1],
      ['C7', 'Lesage', true, 1],
      ['C7', 'Lesage', false, 0],
    ],
  );
  // The trams are not in the feed: the timetable, both ways at Porte Jeune.
  const porteJeune = await fixturePassages('Porte Jeune');
  assert.ok(porteJeune.every((p) => !p.realtime));
  assert.deepEqual(
    porteJeune.slice(0, 5).map((p) => [p.line, p.destination, p.platform]),
    [
      ['1', 'Gare Centrale', '3066'],
      ['1', 'Chataignier', '3069'],
      ['2', 'Nouveau Bassin', '3067'],
      ['2', 'Coteaux', '3068'],
      ['3', 'Gare Centrale', '3067'],
    ],
  );
  // The loops of the C5 leave from Jonquilles and come back there: listed
  // once, at their departure.
  assert.deepEqual(
    (await fixturePassages('Jonquilles')).map((p) => [p.line, p.destination, p.platform]),
    [
      ['C5', 'Jonquilles (C5a)', '518'],
      ['C5', 'Jonquilles (C5b)', '517'],
      ['C5', 'Jonquilles (C5a)', '518'],
      ['C5', 'Jonquilles (C5a)', '518'],
      ['C5', 'Jonquilles (C5b)', '517'],
      ['C5', 'Jonquilles (C5b)', '517'],
      ['C5', 'Jonquilles (C5a)', '518'],
    ],
  );
  assert.deepEqual(buildPassages({ timetable: null, stop: { ids: [] }, now: NOW }), []);
});

test('waits, the passages to come, the cancelled ones', () => {
  const list = [
    passage({ time: '17:37' }),
    passage({ time: '17:47', cancelled: true }),
    passage({ time: '17:52' }),
  ];
  assert.equal(minutesLeft(list[2], NOW), 10);
  assert.equal(minutesLeft(list[0], NOW), 0);
  assert.deepEqual(
    upcomingPassages(list, NOW).map((p) => p.trip),
    ['1-17:52'],
  );
  assert.deepEqual(
    cancelledPassages(list, NOW).map((p) => p.trip),
    ['1-17:47'],
  );
  assert.equal(routeOf(list[0]), '91|chataignier');
});
