import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  prettyName,
  zipEntries,
  readEntry,
  splitCsvLine,
  eachRow,
  gtfsSeconds,
  serviceDates,
  readGtfs,
} from '../src/gtfs.js';
import { GTFS_ZIP, makeZip, gtfsFiles } from './helpers/fixtures.js';

test('a zip, deflated or stored, read through its central directory', async () => {
  for (const store of [false, true]) {
    const zip = makeZip({ 'a.txt': 'héllo', 'dir/b.txt': 'b' }, { store });
    const entries = zipEntries(zip);
    assert.deepEqual([...entries.keys()], ['a.txt', 'b.txt']);
    assert.equal((await readEntry(zip, entries, 'a.txt')).toString('utf8'), 'héllo');
    assert.equal(await readEntry(zip, entries, 'none.txt'), null);
  }
  assert.throws(() => zipEntries(Buffer.from('not a zip at all, not at all')), {
    kind: 'invalid',
  });
});

test('CSV: quotes, CRLF, a byte order mark', () => {
  assert.deepEqual(splitCsvLine('a,"b, c",d'), ['a', 'b, c', 'd']);
  assert.deepEqual(splitCsvLine('"say ""hi""",x'), ['say "hi"', 'x']);
  const rows = [];
  eachRow(Buffer.from('﻿id,name\r\n1,"Gare, Mulhouse"\r\n\r\n2,Châtaignier\r\n'), (row, column) =>
    rows.push([row[column('id')], row[column('name')]]),
  );
  assert.deepEqual(rows, [
    ['1', 'Gare, Mulhouse'],
    ['2', 'Châtaignier'],
  ]);
  eachRow(null, () => assert.fail('no row'));
});

test('GTFS times beyond midnight; the dates of the services', () => {
  assert.equal(gtfsSeconds('06:43:00'), 6 * 3600 + 43 * 60);
  assert.equal(gtfsSeconds('25:10:30'), 25 * 3600 + 10 * 60 + 30);
  assert.equal(gtfsSeconds('soon'), null);
  const calendar = Buffer.from(
    'service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date\n' +
      'WEEK,1,1,1,1,1,0,0,20261001,20261231\n',
  );
  const dates = Buffer.from(
    'service_id,date,exception_type\nWEEK,20261028,2\nSUN,20261101,1\nOLD,20250101,1\n',
  );
  assert.deepEqual(Object.fromEntries(serviceDates(calendar, dates, '20261026', '20261102')), {
    WEEK: ['20261026', '20261027', '20261029', '20261030', '20261102'],
    SUN: ['20261101'],
  });
});

test('the GTFS of Soléa: reference data, then the departures of some platforms', async () => {
  const reference = await readGtfs(GTFS_ZIP);
  // The lines that run in the reduced timetable; the "fictif" platform dropped.
  assert.equal(reference.routes.length, 21);
  assert.equal(reference.stops.length, 611);
  assert.ok(!reference.stops.some((stop) => /fictif/i.test(stop.name)));
  assert.equal(reference.timetable, null);
  // The platform Q3 of Porte Jeune: the trams 1 and 3 and the tram-train.
  assert.deepEqual(reference.linesByStop['3069'], ['91', '93', '94']);
  assert.deepEqual(
    reference.routes.filter((route) => route.type !== 3).map((route) => [route.id, route.type]),
    [
      ['91', 0],
      ['92', 0],
      ['94', 0],
      ['93', 0],
    ],
  );
  // The names in capitals are written in title case.
  assert.deepEqual(
    reference.stops.find((stop) => stop.id === '3066'),
    {
      id: '3066',
      code: '290531',
      name: 'Porte Jeune - Q4',
      lat: 47.7495349,
      lon: 7.340371,
    },
  );
  const { timetable } = await readGtfs(GTFS_ZIP, {
    stopIds: new Set(['3066', '937']),
    from: '20261205',
    to: '20261206',
  });
  assert.equal(timetable.rows.length, 22);
  assert.equal(timetable.rows.filter((row) => row[1] === '937').length, 10);
  for (const [tripId, stopId, seconds] of timetable.rows) {
    assert.ok(['3066', '937'].includes(stopId));
    assert.ok(seconds > 0 && seconds < 30 * 3600);
    const trip = timetable.trips[tripId];
    assert.ok(timetable.services[trip[1]].length > 0, tripId);
  }
  assert.deepEqual(
    new Set(Object.values(timetable.trips).map((trip) => trip[2])),
    new Set(['Gare Centrale', 'Hopital E.Muller', 'Espale']),
  );
  // A terminus is an arrival, never a departure.
  const files = gtfsFiles();
  const last = files['stop_times.txt'].trim().split('\n').at(-1).split(',');
  const { timetable: end } = await readGtfs(GTFS_ZIP, {
    stopIds: new Set([last[3]]),
    from: '20261201',
    to: '20261208',
  });
  assert.ok(!end.rows.some(([tripId]) => tripId === last[0]));
});

test('names in capitals in title case; "PORTE JEUNE - Q4" headsigns lose their platform', async () => {
  assert.equal(prettyName("ROUGET DE L'ISLE"), "Rouget de l'Isle");
  assert.equal(prettyName('HOPITAL E.MULLER'), 'Hopital E.Muller');
  assert.equal(prettyName('SAINTE-BARBE'), 'Sainte-Barbe');
  assert.equal(prettyName('HOMBOURG  MAIRIE'), 'Hombourg Mairie');
  assert.equal(prettyName('LES CHENES'), 'Les Chenes');
  assert.equal(prettyName('COLLINES IKEA'), 'Collines IKEA');
  assert.equal(prettyName('JONQUILLES (C5a)'), 'Jonquilles (C5a)');
  assert.equal(prettyName('PARC EXPO m2A'), 'Parc Expo m2A');
  assert.equal(prettyName('PORTE JEUNE - Q4'), 'Porte Jeune - Q4');
  assert.equal(prettyName('Lyautey'), 'Lyautey');
  // A trip of the tram 1 headed for a platform, a school run headed "Aller".
  const files = gtfsFiles();
  const zip = makeZip({
    'routes.txt':
      'route_id,route_short_name,route_long_name,route_type\n91,1,Gare - Châtaignier,0\n',
    'stops.txt':
      'stop_id,stop_code,stop_name,stop_lat,stop_lon,location_type\n' +
      '1,101,GARE CENTRALE,47.74,7.34,0\n2,102,PORTE JEUNE - Q4,47.75,7.34,0\n' +
      '3,103,Lyautey (fictif pour battement),47.75,7.34,0\n',
    'trips.txt':
      'route_id,service_id,trip_id,trip_headsign\n' + '91,S,t1,"PORTE JEUNE - Q4"\n91,S,t2,Aller\n',
    'calendar_dates.txt': 'service_id,date,exception_type\nS,20261205,1\n',
    'stop_times.txt':
      'trip_id,arrival_time,departure_time,stop_id,stop_sequence\n' +
      't1,17:00:00,17:00:00,1,1\nt1,17:05:00,17:05:00,2,2\n' +
      't2,17:10:00,17:10:00,1,1\nt2,17:15:00,17:15:00,2,2\n',
    'agency.txt': files['agency.txt'],
  });
  const read = await readGtfs(zip, { stopIds: new Set(['1']), from: '20261205', to: '20261205' });
  assert.deepEqual(
    read.stops.map((stop) => stop.name),
    ['Gare Centrale', 'Porte Jeune - Q4'],
  );
  assert.deepEqual(read.timetable.trips.t1[2], 'Porte Jeune');
  assert.deepEqual(read.timetable.trips.t2[2], 'Porte Jeune');
});

test('a GTFS without its files is refused', async () => {
  await assert.rejects(readGtfs(makeZip({ 'agency.txt': 'agency_id\n1\n' })), {
    kind: 'invalid',
  });
});
