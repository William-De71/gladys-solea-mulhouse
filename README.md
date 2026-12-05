# Gladys Soléa Mulhouse

**English** · [Français](README.fr.md) · [Deutsch](README.de.md) · [Español](README.es.md)

[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)
[![Latest release](https://img.shields.io/github/v/release/William-De71/gladys-solea-mulhouse?sort=semver)](https://github.com/William-De71/gladys-solea-mulhouse/releases)
[![CI](https://img.shields.io/github/actions/workflow/status/William-De71/gladys-solea-mulhouse/release.yml?branch=main&label=CI)](https://github.com/William-De71/gladys-solea-mulhouse/actions/workflows/release.yml)
[![Gladys](https://img.shields.io/badge/Gladys-%E2%89%A5%205.3.0-2f6fb5)](https://gladysassistant.com)

![Soléa Mulhouse for Gladys Assistant](cover.jpg)

[Gladys Assistant](https://gladysassistant.com) external integration for **Soléa**, the trams, tram-train and buses of Mulhouse (Mulhouse Alsace Agglomération): the next departures at your stops, corrected in real time for the buses, with their delay and the cancelled trips, and the traffic of your lines, with scenes and dashboard widgets. It reads the official open data of Soléa published by Fluo Grand Est (GTFS and GTFS-RT), without an account or a key.

User documentation: [English](docs/en.md) · [Français](docs/fr.md) · [Deutsch](docs/de.md) · [Español](docs/es.md).

> Community integration, not affiliated with nor endorsed by Soléa, Mulhouse Alsace Agglomération, Fluo Grand Est or the Région Grand Est.

## Features

- **One device per followed stop** (three in the form, up to 10 more with the **Add a stop** button), typed by name or by platform code, and filtered by **line** and **direction**: next departure, wait of the next two departures, delay of the next one.
- **One device per followed line** (up to six), trams, tram-train and buses: its traffic state (normal, traffic information, disrupted, heavily disrupted) from the alerts of Soléa, and the messages under way.
- **Real time**: the estimated time and the delay of the buses about an hour ahead, the timetable otherwise (marked as such), the cancelled trips and the stops not served. Soléa publishes no real time for the trams and the tram-train today: their departures come from the timetable.
- **5 scene triggers**, **2 scene actions** and **2 dashboard widgets** (below).
- **One request for every followed stop**: the real time of the whole network every minute by default (30 s to 5 min, every 10 min at night when nothing is announced), the alerts every 5 minutes, the timetable once a day only when it changed (kept in `/data`).
- Configuration buttons: test the connection, find a stop (platform codes, lines), add / remove / list stops, diagnostic.
- Four languages everywhere: English, French, German, Spanish.

## How it works

![Architecture: Gladys talks to the integration container, which reads the open data of Soléa over the internet (illustration)](docs/assets/architecture.svg)

```mermaid
flowchart LR
  G[Gladys Assistant] <-->|REST /api/integration/v1/* + WebSocket| I[gladys-solea-mulhouse container]
  I -->|HTTPS, no key| A[api.grandest2.cityway.fr<br/>GTFS zip]
  I -->|HTTPS, no key| R[proxy.transport.data.gouv.fr<br/>trip updates, alerts]
  I --- D[(/data<br/>timetable zip, lines, stops, events seen)]
```

At start, the integration downloads the timetable (the GTFS zip, 5.4 MB, from the open data platform of the Grand Est region) and keeps it in `/data`; the next days it asks for it again with `If-Modified-Since` and only downloads a new one. It reads the lines (`routes.txt`: the trams 1, 2, 3, the tram-train TT and the buses) and gathers the platforms of one name in one place into a stop (`stops.txt`: "Gare Centrale" holds the platforms of the trams and of the buses, "Porte Jeune" its four platforms Q1 to Q4). The names, written in capitals in the data, are shown in title case. It then resolves what you typed: "tram 2" is the line 2, "tram-train" the line TT, "porte jeune" the stop Porte Jeune, "290529" the stop of that platform. From the zip it extracts the departures of the followed stops over eight days (`stop_times.txt` is inflated as a stream and read line by line, without ever holding its 19 MB in memory). On its own timer it reads the trip updates of the whole network (one request whatever the number of stops) and corrects each departure of its trip with the estimate of the platform; every 5 minutes it reads the alerts. Each reading is compared with the previous one to fire the scene triggers.

```mermaid
sequenceDiagram
  participant U as User
  participant G as Gladys
  participant I as Integration
  participant A as Open data of Soléa
  I->>A: GTFS zip (once a day, If-Modified-Since)
  I->>G: discovered devices (stops, lines)
  U->>G: creates "Soléa Porte Jeune (1 → Châtaignier)"
  G->>I: device-created
  loop every minute (real time), 5 minutes (alerts)
    I->>A: trip updates (whole network), alerts
    A-->>I: GTFS-RT feeds
    I->>G: states (next departure, waits, delay, traffic)
    I->>G: scene events (leaving soon, cancelled, disrupted, new message…)
  end
  G->>I: widget-get / scene action
  I-->>G: content from the last reading (read again if older than 90 s)
```

### Transport

Cloud only (`"transports": ["cloud"]`): the catalog shows the cloud badge. The integration contacts `api.grandest2.cityway.fr` (timetable, Fluo Grand Est) and `proxy.transport.data.gouv.fr` (real time and alerts, the national access point). There is no local alternative, so there is no "prefer the local connection" button.

## Devices and features

| Device                                  | Feature                      | Category / type              | Values                                                             |
| --------------------------------------- | ---------------------------- | ---------------------------- | ------------------------------------------------------------------ |
| Soléa \<stop\>                          | Next passage                 | `text` / `text`              | "C7 → Lesage · 7 min (+1 min late)"                                |
| Soléa \<stop\>                          | Wait, wait for the following | `duration` / `integer`       | 0 … 180 min                                                        |
| Soléa \<stop\>                          | Delay of the next passage    | `duration` / `integer`       | 0 … 120 min                                                        |
| Soléa tram / tram-train / line \<line\> | Traffic                      | `text` / `text`              | "Disrupted traffic: Ligne C6, C7 et 16 : Déviation secteur EUROPE" |
| Soléa tram / tram-train / line \<line\> | Traffic messages under way   | `counter-sensor` / `integer` | 0 … 20                                                             |

Without any departure in the next three hours, the stop shows the first departure of the morning, with its day ("1 → Chataignier · tomorrow 04:50 (timetable)"); the delay is published only for a departure followed in real time.

## Scene triggers, actions and widgets

![The two widgets: the next departures at Gare Centrale and the traffic of the trams, the tram-train and bus lines (generated illustration, not a screenshot)](docs/assets/widgets.en.png)

**Scene triggers** (once per transition; the first reading is a reference and fires nothing):

- **Departure soon**: a departure at a followed stop leaves in 2, 3, 5, 10, 15 or 20 minutes, on its real-time estimate. Filters: stop, minutes.
- **Departure cancelled**: a trip of the next hour at a followed stop is cancelled or does not serve it. Filter: stop.
- **Line disrupted**: a followed line becomes disrupted or heavily disrupted. Filter: line.
- **Back to normal**: no disruption under way on the line any more. Filter: line.
- **New traffic message**: Soléa publishes an alert about a followed line, under way or coming. Filters: line, kind (information, disruption, heavy disruption).

**Scene actions**: **next departures** of a stop (line, destination, wait, time, real time or not, delay, the following one, a sentence) and **traffic of a line** (state, messages, latest message, a sentence).

**Widgets**: **Soléa departures** (a followed stop, several in one list, or any stop typed in the settings) and **Soléa traffic** (the followed lines, the ones typed, or the trams and the tram-train by default).

Examples:

- When **the bus C7 towards Lesage leaves Europe in 10 minutes** → light the hall lamp in green.
- When **a departure of your stop is cancelled** or **the line C7 is diverted** → send `{{triggerEvent.data.summary}}` to your phone.
- Every weekday at 7:30 → **read the next departures** of your stop and have the `summary` spoken by the kitchen speaker.

## Requirements

- Gladys Assistant **5.3.0** or later (widgets and scene triggers of external integrations, catalog keywords and countries of Gladys 5.3). Older instances cannot install the integration.
- Nothing else: the open data of Soléa need neither an account nor a key.

## Installation

- **From the store** of Gladys (Integrations → External integrations), in one click, once indexed.
- **From the repository URL**: `https://github.com/William-De71/gladys-solea-mulhouse`.
- **Developer mode**: build the image locally (`docker build -t gladys-solea-mulhouse .`) and install it from Gladys.

## Configuration

| Field                    | Description                                                                                   |
| ------------------------ | --------------------------------------------------------------------------------------------- |
| Stop (1 to 3)            | A name as written on the stop ("Porte Jeune", "Gare Centrale") or a platform code ("290529"). |
| Line                     | "1", "tram 2", "TT" or "tram-train", "C5", "10". Empty: every line of the stop.               |
| Direction                | Words of the destination: "Châtaignier", "Coteaux \| Nouveau Bassin". Empty: both.            |
| Followed lines           | Up to six, separated by commas: "1, 2, TT, C5".                                               |
| Reading of the real time | 30 s, 1 min (default), 2 min or 5 min.                                                        |
| Language of the texts    | Device names, scene summaries and outputs.                                                    |

Buttons: **Test the connection**, **Find a stop** (platform codes and lines of each stop found), **Add a stop**, **Remove a stop**, **List the stops** (the stops beyond the three of the form, kept in the Gladys configuration) and **Diagnostic** (writes the stops, lines, timetable kept, last departures, errors and requests to the Logs tab).

## Usage

1. Enter one to three stops — more with **Add a stop** — (with their line and direction if you wish) and the lines to follow, then save.
2. In the **Discover** tab, create the "Soléa …" devices.
3. Add the **Soléa departures** and **Soléa traffic** widgets to a dashboard, and build scenes with the triggers above.

## Development

```bash
npm install
npm test                       # node --test, never touches the network
npm run lint && npm run format:check
npx github:GladysAssistant/integration-store . --skip-image-check
scripts/build-cover.sh         # cover.jpg from docs/assets/cover.svg
docs/illustrations/render.sh   # docs/assets/widgets.<lang>.png
node .github/scripts/release.mjs next
```

Locally, the SDK reads `GLADYS_HOST_API_URL`, `GLADYS_INTEGRATION_TOKEN` and `GLADYS_INTEGRATION_SELECTOR`; `SOLEA_GTFS_URL`, `SOLEA_TRIP_UPDATES_URL` and `SOLEA_ALERTS_URL` point the integration to other sources (a mock); `DEBUG=gladys-integration-sdk` shows the SDK logs and checks every widget content. The tests use real open data of Soléa, reduced (`test/fixtures/`, Licence Ouverte 2.0): the zip is built and the feeds encoded by `test/helpers/fixtures.js`. The rules of the project are in [CLAUDE.md](CLAUDE.md).

## Release process

![Release pipeline (illustration)](docs/assets/release-pipeline.svg)

Every merge on `main` runs the CI, then computes the version from the [Conventional Commits](https://www.conventionalcommits.org/) since the last tag: `feat` → minor, `fix` / `perf` → patch, `!` or `BREAKING CHANGE` → major (a minor below 1.0.0); `docs`, `chore`, `ci`, `test`, `style`, `refactor`, `build` alone publish nothing. The changelog section is generated, the tag pushed, the multi-architecture image built, then `main` receives the release commit, the GitHub Release is created and a last job checks the public image, the store validator and the topic.

- The pull request title becomes the squash commit, then the changelog line: write it in English, for the user (`pr-title.yml` checks it). Never edit `CHANGELOG.md` by hand.
- 1.0.0 is a decision: Actions → Release → Run workflow with `release-as: 1.0.0`. `dry-run` shows the version and the notes without publishing.
- **Protected branch**: rulesets require a pull request on `main` and lock the `v*` tags; only the maintainer and deploy keys get through. The release pushes with the deploy key of the `release` environment (secret `RELEASE_DEPLOY_KEY`, `main` only): a run from another branch never gets it. `build.yml` and `github-release.yml` do not start on a tag: the release calls them, or run them by hand (Actions → Run workflow, with `version` for the image) to finish a release.
- After the first release, make the `ghcr.io` package public (Package settings → Change visibility), or Gladys cannot pull it.

## Troubleshooting

See [docs/en.md](docs/en.md#troubleshooting). Report issues with the versions of Gladys and of the integration, the stop or line concerned, and the lines of the **Diagnostic** button.

## Contributing

Issues and pull requests are welcome. Run `npm run format:check && npm run lint && npm test` before opening a pull request, and keep every external id and stored key unchanged (see [CLAUDE.md](CLAUDE.md)).

## Security

See [SECURITY.md](SECURITY.md): report vulnerabilities privately. The integration needs no secret: it only reads public open data, and runs read-only, as a non-root user, in its container.

## Screenshots to come

The images above are illustrations, not screenshots. Real screenshots will go in `docs/assets/screenshots/` (PNG, 1280 × 800): `configuration.png`, `discovery.png`, `device.png`, `scene.png`.

## License

[Apache License 2.0](LICENSE) — see also [NOTICE](NOTICE). The timetable, the real time and the alerts are open data of Soléa (Mulhouse Alsace Agglomération), published by Fluo Grand Est under the [Licence Ouverte 2.0 (Etalab)](https://www.etalab.gouv.fr/licence-ouverte-open-licence/): the widgets show the source and the time of each reading. Thanks to the Gladys documentation and SDK, and to Mulhouse Alsace Agglomération and Fluo Grand Est for publishing these data in real time.
