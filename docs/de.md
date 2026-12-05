# Soléa Mulhouse

## Überblick

Diese Integration bringt **Soléa** in Gladys: die Trams 1, 2 und 3, den Tram-Train Thann – Mulhouse und die Busse von Mulhouse Alsace Agglomération. Sie liefert die **nächsten Abfahrten, mit ihrer Verspätung, wenn sie in Echtzeit verfolgt werden**, an den Haltestellen deiner Wahl (drei im Formular, bis zu 10 weitere per Schaltfläche), gefiltert nach Linie und Richtung. Sie verfolgt auch die **Verkehrslage** von bis zu sechs Linien (normal, Verkehrsinformation, gestört, stark gestört) nach den Meldungen von Soléa: Umleitungen, nicht bediente Haltestellen, ausgefallene Fahrten, Bauarbeiten. Jede Haltestelle und jede Linie wird ein Gerät, das du auf einem Dashboard anzeigen und in Szenen nutzen kannst.

Die Daten stammen aus den **offiziellen Open Data von Soléa**, veröffentlicht von Fluo Grand Est auf `transport.data.gouv.fr` unter der Licence Ouverte 2.0 (Etalab): kein Konto, kein Schlüssel. Der **Fahrplan** (GTFS) wird einmal am Tag heruntergeladen, wenn er sich geändert hat, und von der Integration gespeichert. Die **Echtzeit** (GTFS-RT) des ganzen Netzes wird in **einer einzigen Anfrage für alle verfolgten Haltestellen** gelesen, standardmäßig jede Minute (alle 10 Minuten, solange keine Haltestelle in der nächsten halben Stunde etwas ankündigt, also nachts). Die Meldungen werden alle 5 Minuten gelesen.

Soléa verfolgt seine **Busse** etwa eine Stunde im Voraus in Echtzeit: Ihre geschätzte Zeit und ihre Verspätung werden angegeben. Die **Trams und der Tram-Train** sind derzeit (Dezember 2026) nicht im Echtzeit-Feed: Ihre Abfahrten kommen aus dem **Fahrplan**, markiert mit „(Fahrplan)“. **Ausgefallene Fahrten** und **nicht bediente Haltestellen** (Umleitungen) werden gemeldet.

Dies ist eine **Cloud**-Integration: Sie kontaktiert `api.grandest2.cityway.fr` (Fahrplan, die Open-Data-Plattform der Region Grand Est) und `proxy.transport.data.gouv.fr` (Echtzeit und Meldungen, der nationale Zugangspunkt). Sonst verlässt nichts dein Netzwerk.

## Voraussetzungen

- Gladys Assistant 5.3.0 oder neuer.
- Sonst nichts: Die Open Data von Soléa brauchen weder Konto noch Schlüssel.

## Konfiguration

| Feld                | Was einzugeben ist                                                                                                        |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Haltestelle 1, 2, 3 | Der Name der Haltestelle, wie er dort steht („Porte Jeune“, „Gare Centrale“), oder der Code eines Bahnsteigs („290529“).  |
| Linie               | Nur diese Linie: „1“, „tram 2“, „TT“ oder „tram-train“, „C5“, „10“. Leer: alle Linien der Haltestelle.                    |
| Richtung            | Nur die Ziele, die diese Wörter enthalten: „Châtaignier“, „Coteaux \| Nouveau Bassin“. Leer: beide Richtungen.            |
| Verfolgte Linien    | Die Linien, deren Verkehrslage du verfolgst, höchstens sechs: „1, 2, TT, C5“.                                             |
| Lesen der Echtzeit  | Alle 30 Sekunden, jede Minute, alle 2 Minuten oder alle 5 Minuten.                                                        |
| Sprache der Texte   | Namen der Geräte, Zusammenfassungen und Ausgaben der Szenen. Haltestellennamen und Verkehrsmeldungen bleiben Französisch. |

Eine Haltestelle fasst die Bahnsteige eines Namens an einem Ort zusammen: „Gare Centrale“ vereint die Bahnsteige der Trams und der Busse, „Porte Jeune“ ihre vier Bahnsteige Q1 bis Q4. In den Daten von Soléa stehen die Namen in Großbuchstaben und ohne Akzente: Die Integration zeigt sie mit großen Anfangsbuchstaben („Sainte-Barbe“, „Hopital E.Muller“). Die Schaltfläche **Haltestelle suchen** liefert die Haltestellen mit einigen Wörtern, mit den Codes ihrer Bahnsteige und ihren Linien („Porte Jeune [290528, 290529, 290530, 290531] → 1, 2, 3, TT“). Einige Wörter genügen, wenn nur eine Haltestelle sie enthält. **Verbindung testen** fragt den Fahrplan erneut ab und liest jede Haltestelle und jede Linie sofort.

Eine Linie wird geschrieben wie auf dem Fahrzeug: „1“, „2“, „3“, „TT“, „10“, „C7“, „Zone9“… „tram 1“ und „tram-train“ gehen auch. Die Linie C5 fährt zwei Schleifen, C5a und C5b: „C5“, „C5a“ und „C5b“ liefern sie alle, und die Schleife steht im Ziel („Jonquilles (C5a)“).

Mehr Haltestellen als die drei des Formulars (Zuhause, Arbeit, Schule…): **Haltestelle hinzufügen** nimmt dieselben drei Felder — Haltestelle, Linie, Richtung — und verfolgt bis zu 10 weitere Haltestellen. **Haltestellen auflisten** zeigt alle verfolgten Haltestellen, nummeriert; **Haltestelle entfernen** nimmt diese Nummer (oder den Namen). Die hinzugefügten Haltestellen werden in der Konfiguration von Gladys gespeichert und sind so in seinen Sicherungen enthalten.

## Verwendung

### Geräte

Lege im Tab **Entdecken** die gewünschten Geräte an:

- **Soléa \<Haltestelle\>**: die nächste Abfahrt als Text („C7 → Lesage · 7 Min. (+1 Min. Verspätung)“), die Wartezeit der nächsten Abfahrt und der folgenden (Minuten) und die Verspätung der nächsten (Minuten, nur veröffentlicht, wenn sie in Echtzeit verfolgt wird);
- **Soléa Tram 1**, **Soléa Tram-Train**, **Soléa Linie C7**…: die Verkehrslage als Text („Gestörter Betrieb: Ligne C6, C7 et 16 : Déviation secteur EUROPE“) und die Zahl der laufenden Verkehrsmeldungen.

Nachts, ohne Abfahrt in den nächsten drei Stunden, zeigt das Gerät die erste Abfahrt am Morgen.

### Verkehrslage

Soléa veröffentlicht **Meldungen**: einen Titel, einen Text, die betroffenen Linien und ihre Zeiträume. Der Zustand einer Linie ergibt sich aus ihrer schwersten laufenden Meldung, gelesen nach ihren Wörtern: **stark gestört** bei einer Unterbrechung, **gestört** bei einer Umleitung, nicht bedienten Haltestellen, einer ausgefallenen Fahrt oder Verspätungen, sonst **Verkehrsinformation**; **normal** ohne Meldung. Eine Meldung, die in den nächsten drei Tagen beginnt, wird als „demnächst“ gezeigt. Eine Meldung an das ganze Netz, ohne Linie („Soléa facilite vos déplacements pour les Fêtes…“), wird nicht angezeigt.

### Dashboard-Widgets

![Das Widget der Soléa-Abfahrten an Gare Centrale und das Widget der Soléa-Verkehrslage der Trams, des Tram-Train und von Buslinien (generierte Illustration, kein Screenshot)](https://raw.githubusercontent.com/William-De71/gladys-solea-mulhouse/main/docs/assets/widgets.de.png)

- **Soléa Abfahrten**: die nächsten Abfahrten einer Haltestelle, kompakt. Eine Zeile pro Linie und Ziel, mit ihren nächsten zwei Abfahrten, jeweils mit Einheit („2 Min. · 10 Min.“; die Uhrzeit ab einer Stunde Wartezeit: „23:55 · 00:05“). Eine Abfahrt an einem anderen Tag nennt ihren Tag („morgen 04:50“) und steht dann allein. Die in der nächsten Stunde ausgefallenen Fahrten und die nicht bedienten Haltestellen werden angezeigt („entfällt 17:56 · 29 Min.“) und färben die Zeile orange, wie eine Verspätung ab 5 Minuten. Ist eine Zeile zu lang, fällt zuerst die übernächste Abfahrt weg, dann die Ausfälle: Die nächste Abfahrt bleibt immer. Die Einstellung **Angezeigte Fahrten** legt die Zahl der Zeilen fest. Wähle eine verfolgte Haltestelle oder gib in den Widget-Einstellungen eine beliebige Haltestelle (und eine Linie) ein. Mit **Mehrere Haltestellen** zeigt ein Widget mehrere Haltestellengeräte: Die einer Haltestelle werden unter ihrem Namen zusammengefasst; bei verschiedenen Haltestellen beginnt jede mit einer Zeile mit ihrem Namen.
- **Soléa Verkehrslage**: der Zustand jeder Linie, dann die laufenden Meldungen und die der nächsten drei Tage, mit ihrem Zeitraum. Tippe auf eine Karte für den vollen Text. Die verfolgten Linien, die in den Einstellungen eingegebenen oder die Trams und der Tram-Train, wenn du keine verfolgst.

### Szenen

Auslöser, einmal pro Änderung (das erste Lesen dient nur als Ausgangswert):

- **Soléa: Abfahrt bald**: Eine Abfahrt an einer verfolgten Haltestelle fährt in 2, 3, 5, 10, 15 oder 20 Minuten, gezählt nach der Echtzeit-Schätzung.
- **Soléa: Abfahrt entfällt**: Eine Fahrt der nächsten Stunde an einer verfolgten Haltestelle entfällt oder bedient die Haltestelle nicht.
- **Soléa: Linie gestört**: Eine verfolgte Linie wird gestört oder stark gestört.
- **Soléa: wieder normal**: Keine laufende Störung mehr auf der Linie.
- **Soléa: neue Verkehrsmeldung**: Soléa veröffentlicht eine Meldung zu einer verfolgten Linie, aktuell oder demnächst.

Jeder liefert einen fertigen Satz, `{{triggerEvent.data.summary}}`, und seine Werte (Linie, Ziel, Uhrzeit, Verspätung, Titel, Text, Beginn und Ende…). Die Aktionen **Soléa: nächste Abfahrten** und **Soléa: Verkehrslage einer Linie** liefern dieselbe Art von Werten, für eine Nachricht oder eine Bedingung.

Beispiele:

- Wenn der Bus C7 Richtung Lesage in 10 Minuten an der Haltestelle Europe abfährt → die Flurlampe grün schalten.
- Wenn eine Abfahrt deiner Haltestelle entfällt oder die Linie C7 umgeleitet wird → die Zusammenfassung vor dem Losgehen an dein Telefon schicken.
- Jeden Werktag um 7:30 → die nächsten Abfahrten deiner Haltestelle lesen und vom Küchenlautsprecher ansagen lassen.

### Transport

Nur Cloud: Die Daten kommen aus dem Internet. Der Fahrplan einmal am Tag, die Echtzeit des ganzen Netzes in einer Anfrage, die Meldungen alle 5 Minuten.

## Fehlerbehebung

- **„Unbekannt oder mehrdeutig“**: Nutze **Haltestelle suchen** und kopiere den genauen Namen oder einen Bahnsteigcode; bei einer Linie ihren Namen wie auf dem Fahrzeug („1“, „TT“, „C7“).
- **„(Fahrplan)“ bei einer Abfahrt**: Die Fahrt wird noch nicht in Echtzeit verfolgt, oder Soléa verfolgt sie nicht (derzeit die Trams und der Tram-Train); die Zeit ist die des Fahrplans.
- **Keine Abfahrt in der eingegebenen Richtung**: Die Ziele sind die der Fahrzeuge („Chataignier“, „Nouveau Bassin“, „Thann Saint-Jacques“); leere die Richtung, um alle zu sehen.
- **„Die Open Data von Soléa antworten nicht“**: Die Integration versucht es bei jedem Lesen erneut; bis dahin kommen die Abfahrten aus dem gespeicherten Fahrplan.
- **Ein Problem melden**: Drücke **Diagnose**, kopiere dann die Zeilen, die mit „Soléa diagnostic“ beginnen, aus dem Tab Protokolle in ein GitHub-Issue oder eine Antwort im Forum, mit den Versionen von Gladys und der Integration.
