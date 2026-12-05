// The traps of the Gladys core that the fake Gladys does not catch
// (community feedback, thread 11005): a device is only polled with
// should_poll AND poll_frequency, every feature needs min / max / read_only /
// has_feedback, a wrong category / type pair shows no icon nor label, and a
// single invalid field rejects the whole discovery batch.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import {
  DEVICE_FEATURE_CATEGORIES,
  DEVICE_FEATURE_TYPES,
  DEVICE_FEATURE_UNITS,
} from '@gladysassistant/integration-sdk';

import {
  stopKey,
  followedName,
  idsOf,
  parseExternalId,
  buildStopDevice,
  buildStopStates,
  buildLineDevice,
  buildLineStates,
  lineStatusText,
  DEVICE_TYPES,
} from '../src/device.js';
import { parseTraffic, lineTraffic } from '../src/traffic.js';
import { LANGUAGES } from '../src/i18n.js';
import { fakeGladys, NOW, TZ, passage, rawAlert } from './helpers/fixtures.js';

const PORTE_JEUNE_1 = {
  stop: { code: 'porte-jeune', name: 'Porte Jeune' },
  line: { id: '91', name: '1', mode: 'tram' },
  direction: 'Châtaignier',
};
PORTE_JEUNE_1.key = stopKey(PORTE_JEUNE_1.stop, PORTE_JEUNE_1.line, PORTE_JEUNE_1.direction);
PORTE_JEUNE_1.name = followedName(PORTE_JEUNE_1);
const GARE = {
  stop: { code: 'gare-centrale', name: 'Gare Centrale' },
  line: null,
  direction: '',
};
GARE.key = stopKey(GARE.stop, null, '');
GARE.name = followedName(GARE);
const L1 = { id: '91', name: '1', mode: 'tram' };
const TT = { id: '93', name: 'TT', mode: 'tram-train' };
const C7 = { id: 'C7', name: 'C7', mode: 'bus' };
const C5 = { id: 'C5', name: 'C5', mode: 'bus' };
const PASSAGES = [
  passage({ time: '17:55', delay: 1 }),
  passage({ time: '18:10', delay: 0 }),
  passage({ time: '17:50', line: '2', destination: 'Coteaux' }),
];
const forStop = (list) => list.filter((entry) => entry.lineId === '91').sort((a, b) => a.at - b.at);
const traffic = parseTraffic({
  alerts: [
    rawAlert(),
    rawAlert({
      id: 'info-c7',
      routeIds: ['SITRAM:Line:C7'],
      header: 'Horaires de nuit',
      description: 'Gare Centrale : arrêt provisoire après 22h.',
    }),
  ],
});

const devices = (language) => [
  buildStopDevice(fakeGladys, PORTE_JEUNE_1, language),
  buildStopDevice(fakeGladys, GARE, language),
  buildLineDevice(fakeGladys, L1, language),
  buildLineDevice(fakeGladys, TT, language),
  buildLineDevice(fakeGladys, C7, language),
  buildLineDevice(fakeGladys, C5, language),
];

// Pairs with an icon and a label in the Gladys front (front/src/utils/consts.js).
const PAIRS = [
  [DEVICE_FEATURE_CATEGORIES.TEXT, DEVICE_FEATURE_TYPES.TEXT.TEXT, undefined],
  [
    DEVICE_FEATURE_CATEGORIES.DURATION,
    DEVICE_FEATURE_TYPES.DURATION.INTEGER,
    DEVICE_FEATURE_UNITS.MINUTES,
  ],
  [DEVICE_FEATURE_CATEGORIES.COUNTER_SENSOR, DEVICE_FEATURE_TYPES.SENSOR.INTEGER, undefined],
];

test('devices are never polled by Gladys: the integration has its own timer', () => {
  for (const device of devices('en')) {
    assert.equal(device.should_poll, false, device.external_id);
    assert.equal(device.poll_frequency, undefined);
  }
});

test('every feature carries min, max, read_only and has_feedback, in every language', () => {
  for (const language of LANGUAGES) {
    for (const device of devices(language)) {
      for (const feature of device.features) {
        for (const key of ['min', 'max']) {
          assert.equal(typeof feature[key], 'number', `${feature.external_id}.${key}`);
        }
        assert.ok(feature.min <= feature.max, feature.external_id);
        assert.equal(feature.read_only, true, feature.external_id);
        assert.equal(feature.has_feedback, false, feature.external_id);
        assert.ok(feature.name.length > 0 && feature.name.length <= 255);
      }
      const names = new Set(device.features.map((feature) => feature.name));
      assert.equal(names.size, device.features.length, 'every feature has its own name');
    }
  }
});

test('category / type / unit pairs known to the Gladys front, from the SDK constants', () => {
  for (const feature of devices('en').flatMap((device) => device.features)) {
    assert.ok(
      PAIRS.some(
        ([category, type, unit]) =>
          feature.category === category && feature.type === type && feature.unit === unit,
      ),
      `${feature.external_id}: ${feature.category}/${feature.type}/${feature.unit}`,
    );
  }
});

test('ids from the code of the stop, the line name and the direction; read back', () => {
  const [porteJeune, gare, l1, tramTrain, c7, c5] = devices('fr');
  assert.equal(porteJeune.external_id, 'ext:solea-mulhouse:stop:porte-jeune_1_chataignier');
  assert.equal(porteJeune.name, 'Soléa Porte Jeune (1 → Châtaignier)');
  assert.equal(gare.external_id, 'ext:solea-mulhouse:stop:gare-centrale');
  assert.equal(gare.name, 'Soléa Gare Centrale');
  // The line name ("1"), never the route id ("91").
  assert.deepEqual([l1.external_id, l1.name], ['ext:solea-mulhouse:line:1', 'Soléa tram 1']);
  assert.deepEqual(
    [tramTrain.external_id, tramTrain.name],
    ['ext:solea-mulhouse:line:tt', 'Soléa tram-train'],
  );
  assert.deepEqual([c7.external_id, c7.name], ['ext:solea-mulhouse:line:c7', 'Soléa ligne C7']);
  assert.equal(c5.external_id, 'ext:solea-mulhouse:line:c5');
  assert.deepEqual(
    devices('de')
      .slice(2, 5)
      .map((device) => device.name),
    ['Soléa Tram 1', 'Soléa Tram-Train', 'Soléa Linie C7'],
  );
  assert.equal(devices('es')[3].name, 'Soléa tren-tranvía');
  assert.deepEqual(parseExternalId('ext:solea-mulhouse:stop:gare-centrale:wait'), {
    type: 'stop',
    key: 'gare-centrale',
  });
  assert.deepEqual(parseExternalId('ext:solea-mulhouse:line:tt'), { type: 'line', key: 'tt' });
  assert.equal(parseExternalId('something'), null);
  // Other accents or case in the direction: the same device.
  assert.equal(stopKey(PORTE_JEUNE_1.stop, PORTE_JEUNE_1.line, 'CHATAIGNIER'), PORTE_JEUNE_1.key);
  assert.deepEqual(
    porteJeune.params.map((param) => [param.name, param.value]),
    [
      ['SOLEA_STOP', 'Porte Jeune'],
      ['SOLEA_LINE', '1'],
      ['SOLEA_DIRECTION', 'Châtaignier'],
    ],
  );
});

test('stop states: the next passage, the two waits and the delay', () => {
  const states = buildStopStates(fakeGladys, PORTE_JEUNE_1, forStop(PASSAGES), {
    language: 'fr',
    now: NOW,
    timeZone: TZ,
  });
  const byKey = Object.fromEntries(
    states.map((s) => [s.device_feature_external_id.split(':').pop(), s.state ?? s.text]),
  );
  // 17:41:45: the 1 of 17:55, 1 min late (17:56), then the one of 18:10.
  assert.equal(byKey.wait, 14);
  assert.equal(byKey.following, 28);
  assert.equal(byKey.delay, 1);
  assert.equal(byKey.next, '1 → Châtaignier · 14 min (+1 min de retard)');
  // The timetable only: no delay published, the text says it.
  const scheduled = buildStopStates(
    fakeGladys,
    PORTE_JEUNE_1,
    [passage({ time: '17:47', realtime: false })],
    { language: 'en', now: NOW, timeZone: TZ },
  );
  assert.deepEqual(
    scheduled.map((s) => s.device_feature_external_id.split(':').pop()),
    ['next', 'wait'],
  );
  assert.equal(scheduled[0].text, '1 → Châtaignier · 5 min (timetable)');
  // A first trip of the next service day says its day, like the widget.
  const morning = buildStopStates(
    fakeGladys,
    PORTE_JEUNE_1,
    [passage({ time: '28:50', realtime: false })],
    { language: 'fr', now: NOW, timeZone: TZ },
  );
  assert.equal(morning[0].text, '1 → Châtaignier · demain 04:50 (théorique)');
  // Nothing announced: the waits are left untouched.
  const empty = buildStopStates(fakeGladys, GARE, [], { language: 'es', now: NOW });
  assert.deepEqual(
    empty.map((s) => s.text),
    ['Ningún paso anunciado'],
  );
});

test('line states: the state with the title of the heaviest message, the count', () => {
  assert.deepEqual(
    buildLineStates(fakeGladys, L1, lineTraffic(traffic, '91', NOW), 'fr').map(
      (s) => s.text ?? s.state,
    ),
    ['Trafic perturbé : Tram 1 : arrêt PORTE JEUNE non desservi', 1],
  );
  assert.deepEqual(
    buildLineStates(fakeGladys, C5, lineTraffic(traffic, 'C5', NOW), 'en').map(
      (s) => s.text ?? s.state,
    ),
    ['Normal traffic', 0],
  );
  const [status] = buildLineStates(fakeGladys, C7, lineTraffic(traffic, 'C7', NOW), 'de');
  assert.equal(status.text, 'Verkehrsinformation: Horaires de nuit');
  assert.equal(lineStatusText({ state: 'major', messages: [] }, 'es'), 'Tráfico muy alterado');
});

test('the discovery batch and the states pass the checks of the fake host API', async (t) => {
  const gladys = createFakeGladys({});
  t.after(() => gladys.fake.shutdown());
  await gladys.connect();
  for (const language of LANGUAGES) {
    await gladys.publishDiscoveredDevices([
      buildStopDevice(gladys, PORTE_JEUNE_1, language),
      buildLineDevice(gladys, L1, language),
    ]);
  }
  const [stop, line] = gladys.fake.discoveredDevices;
  await gladys.fake.deviceCreated(stop);
  await gladys.fake.deviceCreated(line);
  await gladys.publishStates(
    buildStopStates(gladys, PORTE_JEUNE_1, forStop(PASSAGES), { language: 'en', now: NOW }),
  );
  await gladys.publishStates(buildLineStates(gladys, L1, lineTraffic(traffic, '91', NOW), 'en'));
  assert.equal(idsOf(gladys, DEVICE_TYPES.STOP, PORTE_JEUNE_1.key).device, stop.external_id);
  assert.equal(idsOf(gladys, DEVICE_TYPES.LINE, '1').device, line.external_id);
  assert.equal(gladys.fake.lastState(`${stop.external_id}:wait`), 14);
  assert.equal(gladys.fake.lastState(`${line.external_id}:messages`), 1);
});
