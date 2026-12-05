// Builds the widget contents of the illustrations with the integration's own
// code: node gen.mjs <repo> <out.json> (run by render.sh)
//
// The two widgets on a real Saturday evening in Mulhouse: the open data of
// Soléa read on 2026-12-05 at 17:41 and kept in test/fixtures (the GTFS of
// Gare Centrale, the trip updates and the 7 alerts of that minute) go through
// the real code (src/gtfs.js, src/departures.js, src/traffic.js) and the real
// widget builders (src/widgets.js). Nothing is added: the buses are followed
// in real time, the trams and the tram-train come from the timetable (not in
// the feed). The traffic widget shows the real alerts: the diversion of the
// C6 and C7 around Europe, the works of the line 10 coming on Monday, the
// trams without an alert.
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const [repo, out] = process.argv.slice(2);
const load = (path) => import(pathToFileURL(`${repo}/${path}`).href);
const { buildDeparturesWidget, buildTrafficWidget } = await load('src/widgets.js');
const { parseTraffic, lineTraffic } = await load('src/traffic.js');
const { LANGUAGES } = await load('src/i18n.js');
const { NOW, TZ, fixturePassages, ALERTS } = await load('test/helpers/fixtures.js');
const { decodeFeed } = await load('src/gtfs-rt.js');
const manifest = JSON.parse(readFileSync(`${repo}/gladys-assistant-integration.json`, 'utf8'));

const passages = await fixturePassages('Gare Centrale');
const traffic = parseTraffic(decodeFeed(ALERTS));
const LINES = [
  { id: '91', name: '1', mode: 'tram' },
  { id: '92', name: '2', mode: 'tram' },
  { id: '93', name: 'TT', mode: 'tram-train' },
  { id: 'C6', name: 'C6', mode: 'bus' },
  { id: 'C7', name: 'C7', mode: 'bus' },
  { id: '10', name: '10', mode: 'bus' },
];
const lines = LINES.map((line) => ({ line, traffic: lineTraffic(traffic, line.id, NOW) }));

const contents = {};
for (const language of LANGUAGES) {
  contents[language] = {
    departures: buildDeparturesWidget({
      title: 'Gare Centrale',
      passages,
      readAt: NOW,
      count: 8,
      language,
      now: NOW,
      timeZone: TZ,
    }),
    traffic: buildTrafficWidget({
      lines,
      readAt: NOW - 2 * 60 * 1000,
      language,
      now: NOW,
      timeZone: TZ,
    }),
  };
}
const widgets = Object.fromEntries(
  manifest.widgets.map((w) => [w.key, { icon: w.icon, label: w.label }]),
);
writeFileSync(out, JSON.stringify({ now: NOW, widgets, contents }));
