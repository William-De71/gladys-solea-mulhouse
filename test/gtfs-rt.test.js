import { test } from 'node:test';
import assert from 'node:assert/strict';

import { decodeFeed, readVarint } from '../src/gtfs-rt.js';
import { TRIP_UPDATES, ALERTS, NOW, encodeFeed, varint } from './helpers/fixtures.js';

test('varints, negative ones on 64 bits', () => {
  assert.deepEqual(readVarint(varint(300), 0), [300n, 2]);
  assert.equal(BigInt.asIntN(64, readVarint(varint(-44), 0)[0]), -44n);
  assert.throws(() => readVarint(Buffer.from([0x80]), 0), { kind: 'invalid' });
});

test('the real trip updates of Soléa', () => {
  const feed = decodeFeed(TRIP_UPDATES);
  // Read at the time of the fixtures, 21 minutes after the alerts.
  assert.equal(feed.timestamp, 1796488905);
  assert.equal(feed.timestamp, NOW / 1000);
  assert.equal(feed.tripUpdates.length, 107);
  const [first] = feed.tripUpdates;
  assert.deepEqual([first.tripId, first.routeId], ['6453846-S_2026-Internet-Samedi-09', '10']);
  assert.ok(first.stops.length > 0);
  // Early or late, in seconds; the stop_sequence of the GTFS everywhere.
  const delays = feed.tripUpdates.flatMap((update) =>
    update.stops.map((stop) => stop.departure?.delay ?? stop.arrival?.delay ?? 0),
  );
  assert.ok(delays.some((delay) => delay < 0));
  assert.ok(delays.some((delay) => delay > 0));
  assert.ok(feed.tripUpdates.every((update) => update.stops.every((s) => s.sequence > 0)));
  // Buses only: no tram nor tram-train in the feed.
  assert.ok(!feed.tripUpdates.some((update) => ['91', '92', '93', '94'].includes(update.routeId)));
  // The diversion of the sector Europe: the C6 skips Europe (1935) and its neighbours.
  const c6 = feed.tripUpdates.find(
    (update) => update.tripId === '6466671-S_2026-Internet-Samedi-09',
  );
  const skipped = c6.stops.filter((stop) => stop.skipped).map((stop) => stop.stopId);
  assert.deepEqual(skipped, ['540', '469', '633', '2193', '1935', '5120']);
});

test('the real alerts of Soléa: lines and platforms with a prefix, periods, HTML texts', () => {
  const { alerts } = decodeFeed(ALERTS);
  assert.equal(alerts.length, 7);
  const cancelled = alerts.find((alert) => alert.id === 'SITRAM:11010');
  assert.deepEqual(
    [cancelled.effect, cancelled.periods, [...new Set(cancelled.routeIds)]],
    [null, [{ start: 1796487300, end: 1796488380 }], ['SITRAM:Line:C7']],
  );
  assert.equal(cancelled.header, 'Ligne C7 : Départ supprimé');
  assert.equal(cancelled.stopIds.length, 51);
  assert.ok(cancelled.stopIds.every((id) => id.startsWith('SITRAM:StopPoint:')));
  const works = alerts.find((alert) => /Dietwiller/.test(alert.header));
  assert.deepEqual([...new Set(works.routeIds)], ['SITRAM:Line:56', 'SITRAM:Line:207']);
  assert.match(works.description, /^<p>En raison de travaux de voirie/);
  // A message to the whole network: no line, no platform.
  const holidays = alerts.find((alert) => alert.id === 'SITRAM:10796');
  assert.deepEqual([holidays.routeIds, holidays.stopIds, holidays.url], [[], [], '']);
});

test('cancelled trips, skipped stops, effects; garbage refused', () => {
  const feed = decodeFeed(
    encodeFeed({
      tripUpdates: [
        { tripId: '1', routeId: '91', cancelled: true },
        {
          tripId: '2',
          routeId: 'C7',
          directionId: 1,
          stops: [
            { stopId: '937', time: 1796489100, delay: -30 },
            { stopId: '1935', skipped: true },
          ],
        },
      ],
      alerts: [
        {
          id: 'a',
          routeIds: ['SITRAM:Line:C7'],
          stopIds: ['SITRAM:StopPoint:937'],
          effect: 1,
          url: 'https://x.fr',
        },
      ],
    }),
  );
  assert.equal(feed.tripUpdates[0].cancelled, true);
  const [arrival, skipped] = feed.tripUpdates[1].stops;
  assert.deepEqual(arrival.departure, { delay: -30, time: 1796489100 });
  assert.equal(skipped.skipped, true);
  assert.equal(feed.tripUpdates[1].directionId, 1);
  assert.deepEqual(
    [feed.alerts[0].effect, feed.alerts[0].stopIds, feed.alerts[0].url],
    [1, ['SITRAM:StopPoint:937'], 'https://x.fr'],
  );
  assert.throws(() => decodeFeed(Buffer.from('<html>Bad Gateway</html>')), { kind: 'invalid' });
  assert.throws(() => decodeFeed(Buffer.alloc(0)), { kind: 'invalid' });
});
