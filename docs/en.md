# Soléa Mulhouse

## Overview

This integration brings **Soléa** into Gladys: the trams 1, 2 and 3, the tram-train Thann – Mulhouse and the buses of Mulhouse Alsace Agglomération. It gives the **next departures, with their delay when they are followed in real time**, at the stops you choose (three in the form, up to 10 more with a button), filtered by line and direction. It also follows the **traffic** of up to six lines (normal, traffic information, disrupted, heavily disrupted), from the alerts of Soléa: diversions, stops not served, trips cancelled, works. Each stop and each line becomes a device to show on a dashboard and to use in scenes.

The data come from the **official open data of Soléa**, published by Fluo Grand Est on `transport.data.gouv.fr` under the Licence Ouverte 2.0 (Etalab): no account, no key. The **timetable** (GTFS) is downloaded once a day when it changed, and kept by the integration. The **real time** (GTFS-RT) of the whole network is read in **one single request for every followed stop**, every minute by default (every 10 minutes while no stop announces anything in the next half hour, at night). The alerts are read every 5 minutes.

Soléa follows its **buses** in real time about an hour ahead: their estimated time and their delay are given. The **trams and the tram-train** are not in the real-time feed today (December 2026): their departures are the **timetable**, marked "(timetable)". **Cancelled trips** and **stops not served** (diversions) are shown.

This is a **cloud** integration: it contacts `api.grandest2.cityway.fr` (timetable, the open data platform of the Grand Est region) and `proxy.transport.data.gouv.fr` (real time and alerts, the national access point). Nothing else leaves your network.

## Requirements

- Gladys Assistant 5.3.0 or later.
- Nothing else: the open data of Soléa need no account and no key.

## Configuration

| Field             | What to enter                                                                                                  |
| ----------------- | -------------------------------------------------------------------------------------------------------------- |
| Stop 1, 2, 3      | The name of the stop as written on it ("Porte Jeune", "Gare Centrale") or the code of a platform ("290529").   |
| Line              | Only this line: "1", "tram 2", "TT" or "tram-train", "C5", "10". Empty: every line of the stop.                |
| Direction         | Only the destinations holding these words: "Châtaignier", "Coteaux \| Nouveau Bassin". Empty: both directions. |
| Followed lines    | The lines whose traffic you follow, six at most: "1, 2, TT, C5".                                               |
| Real-time reading | Every 30 seconds, every minute, every 2 minutes or every 5 minutes.                                            |
| Language of texts | Names of the devices, summaries and outputs of the scenes. Stop names and traffic messages stay in French.     |

A stop gathers the platforms of one name in one place: "Gare Centrale" holds the platforms of the trams and of the buses, "Porte Jeune" its four platforms Q1 to Q4. The names are written in capitals and without accents in the data of Soléa: the integration shows them in title case ("Sainte-Barbe", "Hopital E.Muller"). The **Find a stop** button gives the stops holding a few words, with the codes of their platforms and their lines ("Porte Jeune [290528, 290529, 290530, 290531] → 1, 2, 3, TT"). A few words are enough when one stop only holds them. **Test the connection** asks for the timetable again and reads each stop and each line at once.

A line is written as on the vehicle: "1", "2", "3", "TT", "10", "C7", "Zone9"… "tram 1" and "tram-train" work too. The line C5 runs two loops, C5a and C5b: "C5", "C5a" and "C5b" all give it, and the loop shows in the destination ("Jonquilles (C5a)").

More stops than the three of the form (home, work, school…): **Add a stop** takes the same three fields — stop, line, direction — and follows up to 10 more stops. **List the stops** shows every followed stop, numbered; **Remove a stop** takes that number (or the name). The added stops are kept in the configuration of Gladys, so in its backups.

## Usage

### Devices

In the **Discover** tab, create the devices you want:

- **Soléa \<stop\>**: the next departure as text ("C7 → Lesage · 7 min (+1 min late)"), the wait of the next departure and of the following one (minutes), and the delay of the next one (minutes, published only when it is followed in real time);
- **Soléa tram 1**, **Soléa tram-train**, **Soléa line C7**…: the traffic as text ("Disrupted traffic: Ligne C6, C7 et 16 : Déviation secteur EUROPE") and the number of traffic messages under way.

At night, without a departure in the next three hours, the device gives the first departure of the morning.

### Traffic

Soléa publishes **alerts**: a title, a text, the lines concerned and their periods. The state of a line comes from its heaviest alert under way, read from its words: **heavily disrupted** for an interruption, **disrupted** for a diversion, stops not served, a trip cancelled or delays, **traffic information** otherwise; **normal** without an alert. An alert starting in the next three days is shown as "coming". An alert about the whole network, without a line ("Soléa facilite vos déplacements pour les Fêtes…"), is not shown.

### Dashboard widgets

![The Soléa departures widget at Gare Centrale and the Soléa traffic widget of the trams, the tram-train and bus lines (generated illustration, not a screenshot)](https://raw.githubusercontent.com/William-De71/gladys-solea-mulhouse/main/docs/assets/widgets.en.png)

- **Soléa departures**: the next departures of a stop, compact. One row per line and destination, with its next two departures, each with its unit ("2 min · 10 min"; the time beyond an hour of wait: "23:55 · 00:05"). A departure of another day gives its day ("tomorrow 04:50") and is then shown alone. The trips cancelled in the next hour and the stops not served are shown ("cancelled 17:56 · 29 min") and turn the row orange, like a delay of 5 minutes or more. When a row is too long, the departure after goes first, then the cancellations: the next departure always stays. The **Routes shown** setting sets the number of rows. Choose a followed stop, or type any stop (and a line) in the widget settings. With **Several stops**, a widget shows several stop devices: the ones of one stop are merged under its name; for different stops, each stop starts with a row of its name.
- **Soléa traffic**: the state of each line, then the alerts under way and the ones of the next three days, with their period. Tap a card for the full text. The followed lines, the ones typed in the settings, or the trams and the tram-train when you follow none.

### Scenes

Triggers, once per change (the first reading is only a baseline):

- **Soléa: departure soon**: a departure of a followed stop leaves in 2, 3, 5, 10, 15 or 20 minutes, counted on its real-time estimate.
- **Soléa: departure cancelled**: a trip of the next hour at a followed stop is cancelled, or does not serve the stop.
- **Soléa: line disrupted**: a followed line becomes disrupted or heavily disrupted.
- **Soléa: back to normal**: no disruption under way on the line any more.
- **Soléa: new traffic message**: Soléa publishes an alert about a followed line, under way or coming.

Each gives a ready-made sentence, `{{triggerEvent.data.summary}}`, and its values (line, destination, time, delay, title, text, start and end…). The actions **Soléa: next departures** and **Soléa: traffic of a line** return the same kind of values, to put in a message or to test in a condition.

Examples:

- When the bus C7 towards Lesage leaves Europe in 10 minutes → turn the hall lamp green.
- When a departure of your stop is cancelled, or the line C7 is diverted → send the summary to your phone before you leave.
- Every weekday at 7:30 → read the next departures of your stop and have the kitchen speaker announce them.

### Transport

Cloud only: the data come from the internet. The timetable once a day, the real time of the whole network in one request, the alerts every 5 minutes.

## Troubleshooting

- **"Unknown or ambiguous"**: use **Find a stop**, then copy the exact name or a platform code; for a line, its name as on the vehicle ("1", "TT", "C7").
- **"(timetable)" after a departure**: the trip is not followed in real time yet, or Soléa does not follow it (the trams and the tram-train today); the time is the one of the timetable.
- **No departure in the typed direction**: the destinations are the ones of the vehicles ("Chataignier", "Nouveau Bassin", "Thann Saint-Jacques"); empty the direction to see them all.
- **"The open data of Soléa do not answer"**: the integration tries again at each reading; meanwhile, the departures come from the timetable kept.
- **To report a problem**: press **Diagnostic**, then copy the lines starting with "Soléa diagnostic" from the Logs tab into a GitHub issue or a reply on the forum, with the versions of Gladys and of the integration.
