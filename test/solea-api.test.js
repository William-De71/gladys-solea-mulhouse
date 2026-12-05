import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  createSoleaClient,
  USER_AGENT,
  GTFS_URL,
  TRIP_UPDATES_URL,
  ALERTS_URL,
} from '../src/solea-api.js';
import {
  fakeSolea,
  LAST_MODIFIED,
  GTFS_ZIP,
  GTFS_URL as TEST_GTFS_URL,
  TRIP_UPDATES_URL as TEST_TRIP_UPDATES_URL,
  ALERTS_URL as TEST_ALERTS_URL,
} from './helpers/fixtures.js';

const urls = {
  gtfsUrl: TEST_GTFS_URL,
  tripUpdatesUrl: TEST_TRIP_UPDATES_URL,
  alertsUrl: TEST_ALERTS_URL,
};

test('the official feeds of Soléa by default', () => {
  // The timetable of the Grand Est platform (public key), the trip updates
  // and the alerts through the proxy of transport.data.gouv.fr.
  assert.equal(
    GTFS_URL,
    'https://api.grandest2.cityway.fr/exs/GTFS?Key=OPENDATA&OperatorCode=SITRAM',
  );
  assert.equal(
    TRIP_UPDATES_URL,
    'https://proxy.transport.data.gouv.fr/resource/solea-mulhouse-gtfs-rt',
  );
  assert.equal(
    ALERTS_URL,
    'https://proxy.transport.data.gouv.fr/resource/solea-mulhouse-gtfs-rt-service-alert',
  );
  assert.match(USER_AGENT, /^gladys-solea-mulhouse\//);
});

test('the timetable, then 304 while unchanged; the feeds decoded', async () => {
  const fetch = fakeSolea();
  const api = createSoleaClient({ fetch, ...urls });
  const answer = await api.gtfs();
  assert.equal(answer.lastModified, LAST_MODIFIED);
  assert.equal(answer.zip.length, GTFS_ZIP.length);
  assert.equal(await api.gtfs(LAST_MODIFIED), null);
  assert.equal((await api.tripUpdates()).tripUpdates.length, 107);
  assert.equal((await api.alerts()).alerts.length, 7);
  assert.deepEqual(api.requests.byEndpoint, { gtfs: 2, trip_updates: 1, alerts: 1 });
  assert.equal(api.requests.notModified, 1);
  assert.deepEqual(
    fetch.calls.map((call) => call.path),
    [TEST_GTFS_URL, TEST_GTFS_URL, TEST_TRIP_UPDATES_URL, TEST_ALERTS_URL],
  );
});

test('errors: unreachable, busy, invalid', async () => {
  const fetch = fakeSolea();
  const api = createSoleaClient({ fetch, ...urls });
  fetch.state.fail = 'network';
  await assert.rejects(api.tripUpdates(), { kind: 'unreachable', message: 'ECONNREFUSED' });
  fetch.state.fail = 503;
  await assert.rejects(api.alerts(), { kind: 'busy', status: 503 });
  fetch.state.fail = 404;
  await assert.rejects(api.gtfs(), { kind: 'invalid' });
  fetch.state.fail = null;
  fetch.state.tripUpdates = Buffer.from('<html>oops</html>');
  await assert.rejects(api.tripUpdates(), { kind: 'invalid' });
  assert.equal(api.requests.failed, 4);
});
