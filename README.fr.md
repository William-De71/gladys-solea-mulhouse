# Gladys Soléa Mulhouse

[English](README.md) · **Français** · [Deutsch](README.de.md) · [Español](README.es.md)

[![Licence : Apache-2.0](https://img.shields.io/badge/licence-Apache--2.0-blue.svg)](LICENSE)
[![Dernière version](https://img.shields.io/github/v/release/William-De71/gladys-solea-mulhouse?sort=semver)](https://github.com/William-De71/gladys-solea-mulhouse/releases)
[![CI](https://img.shields.io/github/actions/workflow/status/William-De71/gladys-solea-mulhouse/release.yml?branch=main&label=CI)](https://github.com/William-De71/gladys-solea-mulhouse/actions/workflows/release.yml)
[![Gladys](https://img.shields.io/badge/Gladys-%E2%89%A5%205.3.0-2f6fb5)](https://gladysassistant.com)

![Soléa Mulhouse pour Gladys Assistant](cover.jpg)

Intégration externe [Gladys Assistant](https://gladysassistant.com) pour **Soléa**, les trams, le tram-train et les bus de Mulhouse (Mulhouse Alsace Agglomération) : les prochains départs à vos arrêts, corrigés en temps réel pour les bus, avec leur retard et les courses supprimées, et le trafic de vos lignes, avec scènes et widgets de tableau de bord. Elle lit l’open data officiel de Soléa publié par Fluo Grand Est (GTFS et GTFS-RT), sans compte ni clé.

Documentation utilisateur : [English](docs/en.md) · [Français](docs/fr.md) · [Deutsch](docs/de.md) · [Español](docs/es.md).

> Intégration communautaire, ni affiliée ni approuvée par Soléa, Mulhouse Alsace Agglomération, Fluo Grand Est ou la Région Grand Est.

## Fonctionnalités

- **Un appareil par arrêt suivi** (trois dans le formulaire, jusqu’à 10 de plus avec le bouton **Ajouter un arrêt**), saisi par son nom ou un code de quai, et filtré par **ligne** et **direction** : prochain départ, attente des deux prochains départs, retard du prochain.
- **Un appareil par ligne suivie** (six au plus), trams, tram-train et bus : son état de trafic (normal, info trafic, perturbé, très perturbé) d’après les alertes de Soléa, et les messages en cours.
- **Temps réel** : l’heure estimée et le retard des bus environ une heure à l’avance, les horaires théoriques sinon (signalés comme tels), les courses supprimées et les arrêts non desservis. Soléa ne publie pas encore de temps réel pour les trams et le tram-train : leurs départs viennent des horaires.
- **5 déclencheurs de scène**, **2 actions de scène** et **2 widgets de tableau de bord** (ci-dessous).
- **Une seule requête pour tous les arrêts suivis** : le temps réel de tout le réseau chaque minute par défaut (30 s à 5 min, toutes les 10 min la nuit quand rien n’est annoncé), les alertes toutes les 5 minutes, les horaires une fois par jour seulement s’ils ont changé (gardés dans `/data`).
- Boutons de configuration : tester la connexion, chercher un arrêt (codes de quais, lignes), ajouter / retirer / lister des arrêts, diagnostic.
- Quatre langues partout : anglais, français, allemand, espagnol.

## Fonctionnement

![Architecture : Gladys dialogue avec le conteneur de l’intégration, qui lit l’open data de Soléa sur internet (illustration)](docs/assets/architecture.svg)

```mermaid
flowchart LR
  G[Gladys Assistant] <-->|REST /api/integration/v1/* + WebSocket| I[gladys-solea-mulhouse container]
  I -->|HTTPS, no key| A[api.grandest2.cityway.fr<br/>GTFS zip]
  I -->|HTTPS, no key| R[proxy.transport.data.gouv.fr<br/>trip updates, alerts]
  I --- D[(/data<br/>timetable zip, lines, stops, events seen)]
```

Au démarrage, l’intégration télécharge les horaires (le zip GTFS, 5,4 Mo, sur la plateforme open data de la région Grand Est) et les garde dans `/data` ; les jours suivants elle les redemande avec `If-Modified-Since` et ne télécharge qu’une nouvelle version. Elle lit les lignes (`routes.txt` : les trams 1, 2, 3, le tram-train TT et les bus) et réunit les quais d’un même nom au même endroit en un arrêt (`stops.txt` : « Gare Centrale » réunit les quais des trams et des bus, « Porte Jeune » ses quatre quais Q1 à Q4). Les noms, écrits en capitales et sans accents dans les données, sont affichés avec des majuscules initiales (« Gare Centrale », « Sainte-Barbe »). Elle résout ensuite ce que vous avez saisi : « tram 2 » est la ligne 2, « tram-train » la ligne TT, « porte jeune » l’arrêt Porte Jeune, « 290529 » l’arrêt de ce quai. Du zip, elle extrait les départs des arrêts suivis sur huit jours (`stop_times.txt` est décompressé en flux et lu ligne à ligne, sans jamais garder ses 19 Mo en mémoire). Sur sa propre minuterie, elle lit les mises à jour de courses de tout le réseau (une requête quel que soit le nombre d’arrêts) et corrige chaque départ de sa course avec l’estimation du quai ; toutes les 5 minutes, elle lit les alertes. Chaque lecture est comparée à la précédente pour lancer les déclencheurs de scène.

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

Cloud uniquement (`"transports": ["cloud"]`) : le catalogue affiche le badge cloud. L’intégration contacte `api.grandest2.cityway.fr` (horaires, Fluo Grand Est) et `proxy.transport.data.gouv.fr` (temps réel et alertes, le point d’accès national). Il n’existe pas d’accès local, donc pas de bouton « Préférer la connexion locale ».

## Appareils et fonctionnalités

| Appareil                                  | Fonctionnalité              | Catégorie / type             | Valeurs                                                             |
| ----------------------------------------- | --------------------------- | ---------------------------- | ------------------------------------------------------------------- |
| Soléa \<arrêt\>                           | Prochain passage            | `text` / `text`              | « C7 → Lesage · 7 min (+1 min de retard) »                          |
| Soléa \<arrêt\>                           | Attente, attente du suivant | `duration` / `integer`       | 0 … 180 min                                                         |
| Soléa \<arrêt\>                           | Retard du prochain passage  | `duration` / `integer`       | 0 … 120 min                                                         |
| Soléa tram / tram-train / ligne \<ligne\> | Trafic                      | `text` / `text`              | « Trafic perturbé : Ligne C6, C7 et 16 : Déviation secteur EUROPE » |
| Soléa tram / tram-train / ligne \<ligne\> | Infos trafic en cours       | `counter-sensor` / `integer` | 0 … 20                                                              |

Sans départ dans les trois heures, l’arrêt donne le premier départ du matin, avec son jour (« 1 → Chataignier · demain 04:50 (théorique) ») ; le retard n’est publié que pour un départ suivi en temps réel.

## Déclencheurs, actions et widgets

![Les deux widgets : les prochains départs à Gare Centrale et le trafic des trams, du tram-train et de lignes de bus (illustration générée, pas une capture d’écran)](docs/assets/widgets.fr.png)

**Déclencheurs de scène** (une fois par transition ; la première lecture sert de référence et ne déclenche rien) :

- **Départ bientôt** : un départ d’un arrêt suivi part dans 2, 3, 5, 10, 15 ou 20 minutes, sur son estimation en temps réel. Filtres : arrêt, minutes.
- **Départ supprimé** : une course de l’heure à venir d’un arrêt suivi est supprimée ou ne le dessert pas. Filtre : arrêt.
- **Ligne perturbée** : une ligne suivie devient perturbée ou très perturbée. Filtre : ligne.
- **Fin de perturbation** : plus aucune perturbation en cours sur la ligne. Filtre : ligne.
- **Nouveau message trafic** : Soléa publie une alerte sur une ligne suivie, en cours ou à venir. Filtres : ligne, type (information, perturbation, forte perturbation).

**Actions de scène** : **prochains départs** d’un arrêt (ligne, destination, attente, heure, temps réel ou non, retard, le suivant, une phrase) et **trafic d’une ligne** (état, messages, dernier message, une phrase).

**Widgets** : **Départs Soléa** (un arrêt suivi, plusieurs dans une liste, ou n’importe quel arrêt saisi dans les réglages) et **Trafic Soléa** (les lignes suivies, celles saisies, ou les trams et le tram-train par défaut).

Exemples :

- Quand **le bus C7 vers Lesage part d’Europe dans 10 minutes** → allumer la lampe de l’entrée en vert.
- Quand **un départ de votre arrêt est supprimé** ou que **la ligne C7 est déviée** → envoyer `{{triggerEvent.data.summary}}` sur votre téléphone.
- Chaque jour de semaine à 7 h 30 → **lire les prochains départs** de votre arrêt et faire dire le `summary` par l’enceinte de la cuisine.

## Prérequis

- Gladys Assistant **5.3.0** ou plus récent (widgets et déclencheurs de scène des intégrations externes, mots-clés et pays du catalogue de Gladys 5.3). Les instances plus anciennes ne peuvent pas installer l’intégration.
- Rien d’autre : l’open data de Soléa ne demande ni compte ni clé.

## Installation

- **Depuis le store** de Gladys (Intégrations → Intégrations externes), en un clic, une fois indexée.
- **Depuis l’URL du dépôt** : `https://github.com/William-De71/gladys-solea-mulhouse`.
- **Mode développeur** : construisez l’image en local (`docker build -t gladys-solea-mulhouse .`) et installez-la depuis Gladys.

## Configuration

| Champ                 | Description                                                                                         |
| --------------------- | --------------------------------------------------------------------------------------------------- |
| Arrêt (1 à 3)         | Un nom tel qu’écrit à l’arrêt (« Porte Jeune », « Gare Centrale ») ou un code de quai (« 290529 »). |
| Ligne                 | « 1 », « tram 2 », « TT » ou « tram-train », « C5 », « 10 ». Vide : toutes les lignes de l’arrêt.   |
| Direction             | Des mots de la destination : « Châtaignier », « Coteaux \| Nouveau Bassin ». Vide : les deux.       |
| Lignes suivies        | Six au plus, séparées par des virgules : « 1, 2, TT, C5 ».                                          |
| Lecture du temps réel | 30 s, 1 min (par défaut), 2 min ou 5 min.                                                           |
| Langue des textes     | Noms des appareils, résumés et sorties des scènes.                                                  |

Boutons : **Tester la connexion**, **Chercher un arrêt** (codes de quais et lignes de chaque arrêt trouvé), **Ajouter un arrêt**, **Retirer un arrêt**, **Lister les arrêts** (les arrêts au-delà des trois du formulaire, gardés dans la configuration de Gladys) et **Diagnostic** (écrit les arrêts, lignes, horaires gardés, derniers départs, erreurs et requêtes dans l’onglet Journaux).

## Utilisation

1. Saisissez un à trois arrêts — davantage avec **Ajouter un arrêt** — (avec leur ligne et leur direction si vous le souhaitez) et les lignes à suivre, puis enregistrez.
2. Dans l’onglet **Découvrir**, créez les appareils « Soléa … ».
3. Ajoutez les widgets **Départs Soléa** et **Trafic Soléa** à un tableau de bord, et construisez des scènes avec les déclencheurs ci-dessus.

## Développement

```bash
npm install
npm test                       # node --test, ne touche jamais le réseau
npm run lint && npm run format:check
npx github:GladysAssistant/integration-store . --skip-image-check
scripts/build-cover.sh         # cover.jpg depuis docs/assets/cover.svg
docs/illustrations/render.sh   # docs/assets/widgets.<lang>.png
node .github/scripts/release.mjs next
```

En local, le SDK lit `GLADYS_HOST_API_URL`, `GLADYS_INTEGRATION_TOKEN` et `GLADYS_INTEGRATION_SELECTOR` ; `SOLEA_GTFS_URL`, `SOLEA_TRIP_UPDATES_URL` et `SOLEA_ALERTS_URL` dirigent l’intégration vers d’autres sources (un simulateur) ; `DEBUG=gladys-integration-sdk` affiche les journaux du SDK et vérifie chaque contenu de widget. Les tests utilisent de vraies données ouvertes de Soléa, réduites (`test/fixtures/`, Licence Ouverte 2.0) : le zip est construit et les flux encodés par `test/helpers/fixtures.js`. Les règles du projet sont dans [CLAUDE.md](CLAUDE.md).

## Processus de release

![Pipeline de release (illustration)](docs/assets/release-pipeline.svg)

Chaque fusion sur `main` lance la CI, puis calcule la version d’après les [Conventional Commits](https://www.conventionalcommits.org/) depuis le dernier tag : `feat` → mineure, `fix` / `perf` → correctif, `!` ou `BREAKING CHANGE` → majeure (une mineure avant 1.0.0) ; `docs`, `chore`, `ci`, `test`, `style`, `refactor`, `build` seuls ne publient rien. La section du changelog est générée, le tag poussé, l’image multi-architecture construite, puis `main` reçoit le commit de release, la GitHub Release est créée et un dernier job vérifie l’image publique, le validateur du store et le topic.

- Le titre de la pull request devient le commit squash, puis la ligne du changelog : écrivez-le en anglais, pour l’utilisateur (`pr-title.yml` le vérifie). N’éditez jamais `CHANGELOG.md` à la main.
- La 1.0.0 est une décision : Actions → Release → Run workflow avec `release-as: 1.0.0`. `dry-run` montre la version et les notes sans rien publier.
- **Branche protégée** : des rulesets imposent une pull request sur `main` et verrouillent les tags `v*` ; seuls le mainteneur et les deploy keys passent. La release pousse avec la deploy key de l’environnement `release` (secret `RELEASE_DEPLOY_KEY`, `main` seulement) : un run lancé depuis une autre branche ne l’obtient jamais. `build.yml` et `github-release.yml` ne démarrent pas sur un tag : la release les appelle, ou lancez-les à la main (Actions → Run workflow, avec `version` pour l’image) pour terminer une release.
- Après la première release, rendez public le paquet `ghcr.io` (Package settings → Change visibility), sinon Gladys ne peut pas le télécharger.

## Dépannage

Voir [docs/fr.md](docs/fr.md#dépannage). Signalez les problèmes avec les versions de Gladys et de l’intégration, l’arrêt ou la ligne concernés, et les lignes du bouton **Diagnostic**.

## Contribuer

Issues et pull requests bienvenues. Lancez `npm run format:check && npm run lint && npm test` avant d’ouvrir une pull request, et gardez inchangés tous les identifiants externes et clés stockées (voir [CLAUDE.md](CLAUDE.md)).

## Sécurité

Voir [SECURITY.md](SECURITY.md) : signalez les vulnérabilités en privé. L’intégration n’a besoin d’aucun secret : elle ne lit que des données ouvertes publiques, et tourne en lecture seule, sous un utilisateur non root, dans son conteneur.

## Captures à venir

Les images ci-dessus sont des illustrations, pas des captures d’écran. Les vraies captures iront dans `docs/assets/screenshots/` (PNG, 1280 × 800) : `configuration.png`, `discovery.png`, `device.png`, `scene.png`.

## Licence

[Licence Apache 2.0](LICENSE) — voir aussi [NOTICE](NOTICE). Les horaires, le temps réel et les alertes sont des données ouvertes de Soléa (Mulhouse Alsace Agglomération), publiées par Fluo Grand Est sous [Licence Ouverte 2.0 (Etalab)](https://www.etalab.gouv.fr/licence-ouverte-open-licence/) : les widgets affichent la source et l’heure de chaque lecture. Merci à la documentation et au SDK de Gladys, et à Mulhouse Alsace Agglomération et Fluo Grand Est de publier ces données en temps réel.
