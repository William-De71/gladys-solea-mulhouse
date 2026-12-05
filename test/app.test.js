// The whole integration against the fake Gladys of the SDK
// (`@gladysassistant/integration-sdk/testing`), which checks the discovered
// devices, the states and the scene events like the host API does, and a
// fake Soléa serving real (reduced) open data.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';

import { createApp, SCENE_ACTIONS, ACTIONS, IDLE_INTERVAL_MS } from '../src/app.js';
import { WIDGETS } from '../src/widgets.js';
import { TRIGGERS } from '../src/events.js';
import { formatTime } from '../src/time.js';
import {
  fakeSolea,
  storePath,
  silent,
  encodeFeed,
  alert1,
  NOW,
  TZ,
  GTFS_URL,
  TRIP_UPDATES_URL,
  ALERTS_URL,
} from './helpers/fixtures.js';

const CONFIG = {
  stop_1: 'Europe',
  stop_1_line: 'ligne C7',
  stop_1_direction: 'Lesage',
  stop_2: 'gare centrale',
  stop_3: 'Nulle part',
  lines: '1, tram-train, C7, Z9',
  interval: '60',
  language: 'fr',
};
const URLS = { gtfsUrl: GTFS_URL, tripUpdatesUrl: TRIP_UPDATES_URL, alertsUrl: ALERTS_URL };
const PREFIX = 'ext:test-integration';
const EUROPE_C7 = `${PREFIX}:stop:europe_c7_lesage`;
const PORTE_JEUNE_2 = `${PREFIX}:stop:porte-jeune_2`;
const GARE = `${PREFIX}:stop:gare-centrale`;
const L1 = `${PREFIX}:line:1`;
const TT = `${PREFIX}:line:tt`;
const C7 = `${PREFIX}:line:c7`;
const MINUTE = 60 * 1000;
const TRIP_UPDATES = 'trip_updates';

/**
 * @description The integration, connected to a fake Gladys and a fake Soléa.
 * @param {object} [options] - `{ config, path, logger }`.
 * @returns {Promise<object>} `{ gladys, app, api, clock, path }`.
 */
async function startApp({ config = CONFIG, path = storePath(), logger = silent } = {}) {
  const clock = { now: NOW };
  const api = fakeSolea();
  const gladys = createFakeGladys({ config });
  const app = createApp(gladys, {
    fetch: api,
    ...URLS,
    storePath: path,
    now: () => clock.now,
    timeZone: TZ,
    timers: false,
    logger,
  });
  await gladys.connect();
  await app.whenReady();
  return { gladys, app, api, clock, path };
}

const created = async (gladys, externalId) => {
  const device = gladys.fake.discoveredDevices.find((d) => d.external_id === externalId);
  assert.ok(device, `${externalId} is offered`);
  await gladys.fake.deviceCreated(device);
  return device;
};
const eventsOf = (gladys, key) => gladys.fake.sceneEvents.filter((event) => event.key === key);
const realtimeReads = (app) => app.api.requests.byEndpoint[TRIP_UPDATES] ?? 0;
const tripOf = (passage) => passage.trip.split('@')[0];

test('two stops and three lines become five devices; unknown names are reported', async (t) => {
  const { gladys, api } = await startApp();
  t.after(() => gladys.fake.shutdown());
  assert.deepEqual(
    gladys.fake.discoveredDevices.map((device) => [device.external_id, device.name]),
    [
      [EUROPE_C7, 'Soléa Europe (C7 → Lesage)'],
      [GARE, 'Soléa Gare Centrale'],
      [L1, 'Soléa tram 1'],
      [TT, 'Soléa tram-train'],
      [C7, 'Soléa ligne C7'],
    ],
  );
  const status = gladys.fake.connectionStatus;
  assert.equal(status.connected, true);
  assert.equal(
    status.message.fr,
    'Connecté à Soléa : 2 arrêt(s), 3 ligne(s), temps réel lu toutes les 60 s. Inconnu ou ambigu : Nulle part, Z9.',
  );
  // The timetable once, the real time of both stops in one request, the alerts.
  assert.deepEqual(
    api.calls.map((call) => call.path),
    [GTFS_URL, TRIP_UPDATES_URL, ALERTS_URL],
  );
  // The first readings are a baseline: nothing fires.
  assert.deepEqual(gladys.fake.sceneEvents, []);
});

test('created devices get their states, sent again after the creation', async (t) => {
  const { gladys, app, api, clock } = await startApp();
  t.after(() => gladys.fake.shutdown());
  await created(gladys, EUROPE_C7);
  await created(gladys, GARE);
  await created(gladys, C7);
  const [next] = app.getSnapshot('europe_c7_lesage').passages;
  assert.equal(next.destination, 'Lesage');
  assert.equal(gladys.fake.lastState(`${EUROPE_C7}:wait`), Math.floor((next.at - NOW) / MINUTE));
  assert.equal(
    gladys.fake.lastState(`${EUROPE_C7}:next`),
    'C7 → Lesage · 7 min (+1 min de retard)',
  );
  assert.equal(
    gladys.fake.lastState(`${GARE}:next`),
    'C7 → Lesage · À l’approche (+1 min de retard)',
  );
  // The C7, diverted around Europe.
  assert.equal(
    gladys.fake.lastState(`${C7}:status`),
    'Trafic perturbé : Ligne C6, C7 et 16 : Déviation secteur EUROPE',
  );
  assert.equal(gladys.fake.lastState(`${C7}:messages`), 1);
  // The bus gets four minutes late; the line not created gets nothing.
  api.state.tripUpdates = encodeFeed({
    timestamp: (NOW + MINUTE) / 1000,
    tripUpdates: [
      {
        tripId: tripOf(next),
        routeId: 'C7',
        stops: [{ stopId: next.platform, time: (next.scheduled + 4 * MINUTE) / 1000, delay: 240 }],
      },
    ],
  });
  clock.now += MINUTE;
  await app.readStops();
  assert.equal(gladys.fake.lastState(`${EUROPE_C7}:delay`), 4);
  assert.match(gladys.fake.lastState(`${EUROPE_C7}:next`), /\(\+4 min de retard\)$/);
  assert.equal(gladys.fake.lastState(`${L1}:status`), undefined);
});

test('departure soon: fired close to its mark, once, between two readings too', async (t) => {
  const { gladys, app, api, clock } = await startApp({
    config: {
      stop_1: 'Porte Jeune',
      stop_1_line: 'tram 2',
      stop_1_direction: 'Coteaux',
      language: 'en',
    },
  });
  t.after(() => gladys.fake.shutdown());
  const passage = app
    .getSnapshot('porte-jeune_2_coteaux')
    .passages.find((entry) => entry.scheduled > NOW + 20 * MINUTE);
  clock.now += MINUTE;
  const at = clock.now + 12 * MINUTE;
  api.state.tripUpdates = encodeFeed({
    timestamp: clock.now / 1000,
    tripUpdates: [
      {
        tripId: tripOf(passage),
        routeId: '92',
        stops: [
          { stopId: passage.platform, time: at / 1000, delay: (at - passage.scheduled) / 1000 },
        ],
      },
    ],
  });
  await app.readStops({ force: true });
  const ours = () =>
    eventsOf(gladys, TRIGGERS.DEPARTURE_SOON).filter(
      (event) => event.data.time === formatTime(at, TZ),
    );
  assert.deepEqual(ours(), []);
  // Seven minutes later, without a reading: the 5-minute mark (between readings).
  clock.now += 7 * MINUTE + 10000;
  await app.checkReminders();
  assert.deepEqual(
    ours().map((event) => [event.data.minutes, event.data.line, event.data.destination]),
    [['5', '2', 'Coteaux']],
  );
  assert.equal(ours()[0].data.stop, `${PREFIX}:stop:porte-jeune_2_coteaux`);
  assert.match(
    ours()[0].data.summary,
    new RegExp(`^2 towards Coteaux leaves Porte Jeune in 5 min \\(${formatTime(at, TZ)}`),
  );
  await app.checkReminders();
  await app.readStops({ force: true });
  assert.equal(ours().length, 1);
});

test('departure cancelled: fired once per trip of the next hour', async (t) => {
  const { gladys, app, api } = await startApp({
    config: { stop_1: 'Porte Jeune', stop_1_line: '2', language: 'fr' },
  });
  t.after(() => gladys.fake.shutdown());
  const passage = app
    .getSnapshot('porte-jeune_2')
    .passages.find(
      (entry) => entry.destination === 'Coteaux' && entry.scheduled > NOW + 10 * MINUTE,
    );
  api.state.tripUpdates = encodeFeed({
    tripUpdates: [{ tripId: tripOf(passage), routeId: '92', cancelled: true }],
  });
  await app.readStops({ force: true });
  await app.readStops({ force: true });
  const time = formatTime(passage.scheduled, TZ);
  const cancelled = eventsOf(gladys, TRIGGERS.DEPARTURE_CANCELLED);
  assert.deepEqual(
    cancelled.map((event) => [event.data.line, event.data.time, event.data.stop]),
    [['2', time, PORTE_JEUNE_2]],
  );
  assert.equal(
    cancelled[0].data.summary,
    `Le 2 de ${time} vers ${passage.destination} à Porte Jeune est supprimé.`,
  );
  // Shown in the widget, left out of the waits.
  const widget = await gladys.fake.widgetGet(WIDGETS.DEPARTURES, { settings: {}, language: 'fr' });
  assert.ok(
    widget.data.content.components[2].items.some((item) => item.value.includes(`supprimé ${time}`)),
  );
});

test('the platforms skipped by the diversion of Europe are cancelled passages', async (t) => {
  const { gladys, app } = await startApp({ config: { stop_1: 'Europe', language: 'fr' } });
  t.after(() => gladys.fake.shutdown());
  const [skipped] = app.getSnapshot('europe').passages;
  assert.deepEqual(
    [skipped.line, skipped.destination, skipped.cancelled],
    ['C7', 'Hopital E.Muller', true],
  );
  // The first reading is a baseline: nothing fires for it.
  assert.deepEqual(eventsOf(gladys, TRIGGERS.DEPARTURE_CANCELLED), []);
});

test('a disruption, then back to normal: fired once each, never again after a restart', async (t) => {
  const path = storePath();
  const config = { stop_1: 'Porte Jeune', lines: '1', language: 'fr' };
  const { gladys, app, api, clock } = await startApp({ config, path });
  t.after(() => gladys.fake.shutdown());
  // The tram 1 diverted.
  api.state.alerts = encodeFeed({ alerts: [alert1()] });
  await app.trafficTick();
  assert.deepEqual(
    gladys.fake.sceneEvents.map((event) => [event.key, event.data.line_name, event.data.kind]),
    [
      [TRIGGERS.LINE_DISRUPTED, 'Tram 1', undefined],
      [TRIGGERS.TRAFFIC_MESSAGE, 'Tram 1', 'disrupted'],
    ],
  );
  const [disrupted] = gladys.fake.sceneEvents;
  assert.equal(disrupted.data.line, L1);
  assert.deepEqual(
    [disrupted.data.state, disrupted.data.title, disrupted.data.start],
    ['disrupted', 'Tram 1 : arrêt PORTE JEUNE non desservi', '05/12 16:41'],
  );
  assert.equal(
    disrupted.data.summary,
    'Tram 1 : Trafic perturbé (Tram 1 : arrêt PORTE JEUNE non desservi)',
  );
  // The same reading again: nothing new.
  await app.trafficTick();
  assert.equal(gladys.fake.sceneEvents.length, 2);
  // A restart on the same /data: nothing replayed, nothing downloaded again.
  const second = createFakeGladys({ config });
  t.after(() => second.fake.shutdown());
  const calls = api.calls.length;
  const restarted = createApp(second, {
    fetch: api,
    ...URLS,
    storePath: path,
    now: () => clock.now,
    timeZone: TZ,
    timers: false,
    logger: silent,
  });
  await second.connect();
  await restarted.whenReady();
  assert.deepEqual(second.fake.sceneEvents, []);
  assert.ok(!api.calls.slice(calls).some((call) => call.path === GTFS_URL));
  // The detour over; a mere information still runs.
  clock.now += 30 * MINUTE;
  api.state.alerts = encodeFeed({ alerts: [alert1({ effect: 6 })] });
  await restarted.trafficTick();
  assert.deepEqual(
    second.fake.sceneEvents.map((event) => [event.key, event.data.state]),
    [[TRIGGERS.LINE_RESTORED, 'info']],
  );
});

test('one request for every stop; quiet stops every 10 minutes', async (t) => {
  const { gladys, app, clock } = await startApp({
    config: {
      stop_1: 'Porte Jeune',
      stop_2: 'Porte Jeune',
      stop_2_line: '1',
      interval: '30',
      added_stops: [
        { stop: 'europe', line: '', direction: '' },
        { stop: 'gare-centrale', line: '10', direction: '' },
      ],
    },
  });
  t.after(() => gladys.fake.shutdown());
  assert.equal(app.getStops().length, 4);
  const before = realtimeReads(app);
  clock.now += 31 * 1000;
  await app.readStops();
  assert.equal(realtimeReads(app), before + 1, 'four devices, one request');
  // Bantzenheim Gare sleeps until its bus of 19:00: read every 10 minutes.
  const night = await startApp({ config: { stop_1: 'Bantzenheim Gare' } });
  t.after(() => night.gladys.fake.shutdown());
  const quiet = realtimeReads(night.app);
  night.clock.now += 2 * MINUTE;
  await night.app.readStops();
  assert.equal(realtimeReads(night.app), quiet);
  night.clock.now += IDLE_INTERVAL_MS;
  await night.app.readStops();
  assert.equal(realtimeReads(night.app), quiet + 1);
});

test('the open data down: a clear status; without real time, the timetable', async (t) => {
  const { gladys, app, api, clock } = await startApp();
  t.after(() => gladys.fake.shutdown());
  await created(gladys, EUROPE_C7);
  api.state.fail = 503;
  await app.trafficTick();
  clock.now += 2 * MINUTE;
  await app.readStops();
  assert.equal(gladys.fake.connectionStatus.connected, false);
  assert.match(gladys.fake.connectionStatus.message.en, /do not answer \(alerts: HTTP 503\)/);
  // The timetable kept in /data still gives the departures.
  assert.match(gladys.fake.lastState(`${EUROPE_C7}:next`), /\(théorique\)$/);
  api.state.fail = null;
  await app.trafficTick();
  await app.readStops();
  assert.equal(gladys.fake.connectionStatus.connected, true);
  assert.doesNotMatch(gladys.fake.lastState(`${EUROPE_C7}:next`), /théorique/);
  // The real time alone failing: still connected, the timetable meanwhile.
  api.state.failRealtime = 502;
  clock.now += 2 * MINUTE;
  await app.readStops();
  assert.equal(gladys.fake.connectionStatus.connected, true);
  assert.match(gladys.fake.lastState(`${EUROPE_C7}:next`), /\(théorique\)$/);
});

test('widgets: followed stops, a typed stop, lines; valid in every language', async (t) => {
  const { gladys } = await startApp();
  t.after(() => gladys.fake.shutdown());
  for (const language of ['en', 'fr', 'de', 'es']) {
    const answers = [
      await gladys.fake.widgetGet(WIDGETS.DEPARTURES, { settings: {}, language }),
      await gladys.fake.widgetGet(WIDGETS.DEPARTURES, {
        settings: { stops: [EUROPE_C7, GARE] },
        language,
      }),
      await gladys.fake.widgetGet(WIDGETS.DEPARTURES, {
        settings: { stop_name: 'Lutterbach Gare', line: 'tram-train' },
        language,
      }),
      await gladys.fake.widgetGet(WIDGETS.TRAFFIC, { settings: {}, language }),
      await gladys.fake.widgetGet(WIDGETS.TRAFFIC, { settings: { lines: 'C6' }, language }),
    ];
    for (const answer of answers) {
      assert.equal(answer.success, true);
      assert.deepEqual(validateWidgetContent(answer.data.content), [], language);
    }
  }
  const typed = await gladys.fake.widgetGet(WIDGETS.DEPARTURES, {
    settings: { stop_name: 'Lutterbach Gare', line: 'tram-train' },
    language: 'fr',
  });
  const [heading, , status] = typed.data.content.components;
  assert.equal(heading.text, 'Lutterbach Gare (TT)');
  assert.deepEqual(
    status.items.map((item) => [item.label, item.value]),
    [
      ['TT → Gare Centrale', '9 min · 39 min'],
      ['TT → Thann Saint-Jacques', '27 min · 57 min'],
    ],
  );
  const traffic = await gladys.fake.widgetGet(WIDGETS.TRAFFIC, { settings: {}, language: 'fr' });
  assert.deepEqual(
    traffic.data.content.components[1].items.map((item) => [item.label, item.value]),
    [
      ['Tram 1', 'Trafic normal'],
      ['Tram-train', 'Trafic normal'],
      ['Ligne C7', 'Trafic perturbé'],
    ],
  );
  const unknown = await gladys.fake.widgetGet(WIDGETS.TRAFFIC, {
    settings: { lines: 'Z9' },
    language: 'en',
  });
  assert.equal(unknown.data.content.components[0].text, 'Unknown or ambiguous: Z9.');
});

test('the traffic widget shows the trams and the tram-train when no line is followed', async (t) => {
  const { gladys } = await startApp({ config: { stop_1: 'Porte Jeune' } });
  t.after(() => gladys.fake.shutdown());
  const traffic = await gladys.fake.widgetGet(WIDGETS.TRAFFIC, { settings: {}, language: 'fr' });
  assert.deepEqual(
    traffic.data.content.components[1].items.map((item) => [item.label, item.value]),
    [
      ['Tram 1', 'Trafic normal'],
      ['Tram 2', 'Trafic normal'],
      ['Tram 3', 'Trafic normal'],
      ['Tram-train', 'Trafic normal'],
    ],
  );
});

test('scene actions: next departures of a stop, traffic of a line', async (t) => {
  const { gladys, api } = await startApp();
  t.after(() => gladys.fake.shutdown());
  const next = await gladys.fake.sceneAction(SCENE_ACTIONS.GET_NEXT_DEPARTURES, { stop: GARE });
  assert.equal(next.success, true);
  const { outputs } = next.data;
  assert.deepEqual(
    [outputs.found, outputs.line, outputs.destination, outputs.minutes, outputs.realtime],
    [true, 'C7', 'Lesage', 0, true],
  );
  assert.equal(outputs.delay_minutes, 1);
  assert.equal(
    outputs.summary,
    'Prochain passage à Gare Centrale : C7 vers Lesage à l’approche. Le suivant dans 2 min.',
  );
  const c7 = await gladys.fake.sceneAction(SCENE_ACTIONS.GET_LINE_TRAFFIC, { line: C7 });
  assert.deepEqual(
    [c7.data.outputs.line_name, c7.data.outputs.state, c7.data.outputs.disrupted],
    ['Ligne C7', 'disrupted', true],
  );
  api.state.alerts = encodeFeed({ alerts: [alert1()] });
  const traffic = await gladys.fake.sceneAction(SCENE_ACTIONS.GET_LINE_TRAFFIC, { line: L1 });
  // A reading of less than 90 s is reused: the alert is not seen yet.
  assert.equal(traffic.data.outputs.state, 'normal');
  const first = await gladys.fake.sceneAction(SCENE_ACTIONS.GET_LINE_TRAFFIC, {});
  assert.deepEqual(
    [first.data.outputs.line_name, first.data.outputs.summary],
    ['Tram 1', 'Tram 1 : Trafic normal.'],
  );
});

test('configuration actions: test, find a stop, diagnostic', async (t) => {
  const { gladys, api } = await startApp();
  t.after(() => gladys.fake.shutdown());
  api.state.alerts = encodeFeed({ alerts: [alert1()] });
  const tested = await gladys.fake.action(ACTIONS.TEST_CONNECTION);
  assert.equal(tested.success, true);
  const fr = tested.data.message.fr;
  assert.match(fr, /^Open data Soléa joint : 21 lignes, 304 arrêts/);
  assert.match(fr, /Europe \(C7 → Lesage\) : \d+ passage\(s\), prochain C7 dans 7 min/);
  assert.match(fr, /Gare Centrale : \d+ passage\(s\), prochain C7 à l’approche/);
  assert.match(
    fr,
    /Tram 1 : Trafic perturbé · Tram-train : Trafic normal · Ligne C7 : Trafic normal/,
  );
  assert.match(fr, /inconnu ou ambigu : Nulle part · inconnu ou ambigu : Z9/);
  // The timetable asked again, unchanged.
  assert.notEqual(api.calls.filter((call) => call.path === GTFS_URL).at(-1).since, '');
  const found = await gladys.fake.action(ACTIONS.SEARCH_STOP, { query: 'porte' });
  const text = found.data.message.fr;
  assert.match(text, /^Saisissez le nom/);
  assert.match(text, /\n• Porte Jeune \[290528, 290529, 290530, 290531\] → 1, 2, 3, TT$/);
  const short = await gladys.fake.action(ACTIONS.SEARCH_STOP, { query: 'r' });
  assert.match(short.data.message.en, /at least two letters/);
  const none = await gladys.fake.action(ACTIONS.SEARCH_STOP, { query: 'zzz' });
  assert.equal(none.data.message.en, 'No stop matches "zzz".');
  const diagnostic = await gladys.fake.action(ACTIONS.DIAGNOSTIC);
  assert.match(diagnostic.data.message.en, /Soléa diagnostic/);
});

test('add, list and remove stops with the buttons, beyond the three of the form', async (t) => {
  const { gladys, app } = await startApp();
  t.after(() => gladys.fake.shutdown());
  const added = await gladys.fake.action(ACTIONS.ADD_STOP, { stop: 'porte jeune', line: 'tram 2' });
  assert.match(added.data.message.en, /^Stop added: Porte Jeune \(2\)\. 3 stop\(s\)/);
  assert.deepEqual(gladys.fake.config.added_stops, [
    { stop: 'porte-jeune', line: '92', direction: '' },
  ]);
  assert.ok(
    gladys.fake.discoveredDevices.some(
      (device) => device.external_id === `${PREFIX}:stop:porte-jeune_2`,
    ),
  );
  const snapshot = app.getSnapshot('porte-jeune_2');
  assert.ok(snapshot.passages.length > 0);
  assert.ok(snapshot.passages.every((p) => p.lineId === '92'));
  const again = await gladys.fake.action(ACTIONS.ADD_STOP, { stop: 'Porte Jeune - Q1', line: '2' });
  assert.match(again.data.message.en, /already followed/);
  const unknown = await gladys.fake.action(ACTIONS.ADD_STOP, { stop: 'Nowhere' });
  assert.equal(unknown.data.message.en, 'Unknown or ambiguous: Nowhere.');
  const list = await gladys.fake.action(ACTIONS.LIST_STOPS);
  assert.equal(
    list.data.message.fr,
    '4 arrêt(s) suivi(s) :\n' +
      '1. Europe (C7 → Lesage) (formulaire, arrêt 1)\n' +
      '2. Gare Centrale (formulaire, arrêt 2)\n' +
      '3. Nulle part (formulaire, arrêt 3, inconnu ou ambigu)\n' +
      '4. Porte Jeune (2)',
  );
  const inForm = await gladys.fake.action(ACTIONS.REMOVE_STOP, { stop: '2' });
  assert.match(inForm.data.message.en, /is stop 2 of the form/);
  const removed = await gladys.fake.action(ACTIONS.REMOVE_STOP, { stop: '4' });
  assert.match(removed.data.message.en, /^Stop removed: Porte Jeune \(2\)/);
  assert.deepEqual(gladys.fake.config.added_stops, []);
  assert.equal(app.getStops().length, 2);
});
