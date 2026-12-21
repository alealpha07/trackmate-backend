# Trackmate Backend

The API behind the Trackmate Android app, plus a web version of the app (everything but recording and navigation). For what the app does, see the
[frontend README](https://github.com/alealpha07/trackmate-frontend).

## Tech stack

- Node.js 24, TypeScript 7 (ES modules), Express 5
- Prisma 7 with SQLite (better-sqlite3 driver adapter)
- Passport for login sessions
- OpenStreetMap data from Overpass, Copernicus elevation data, Stadia Maps and Photon for place search
- Web app in plain HTML, CSS and JavaScript modules with no build step, MapLibre GL and Chart.js, light and dark, in
  English, Italian and German

## Development

You need Node.js 24 and npm.

```bash
git clone https://github.com/alealpha07/trackmate-backend.git
cd trackmate-backend
cp example.env .env   # then fill in the values
npm install
npm run db:generate   # Prisma client, into src/generated
npm run db:migrate
npm run db:seed       # optional
npm run dev           # tsx, restarts on changes
```

`npm run build` compiles to `dist/` and `npm start` runs it. Prisma 7 no longer generates the client or seeds after a
migration, so run `db:generate` again after changing `prisma/schema.prisma`.

The server listens on the port set in `.env` (3000 in the example). The seed creates three users, giulia (Parma),
marco (Milano) and lena (Berlin), all with the password `trackmate`. Each has three tracks around their city, two
of them posted, plus friends, likes and each other's travels. The web app is at http://localhost:3000.

## Web app

The API stays at the root, the web pages live under `/web`. Only the pages a visitor needs before logging in
(`/login`, `/register`, `/credits`) and the public ones (`/privacy`, `/terms`, shared posts at `/p/:id`) are
outside it. The folders follow SvelteKit's layout:

```
web/
  layout.html                 the shell of every page: head, fonts, theme
  routes/<path>/page.html     the page at /web/<path>, a fragment: <title>, extra head tags, then <body>
  routes/<path>/page.js|css   its script and styles
  lib/                        shared modules: api and i18n (common.js, strings.js), page links (urls.js), dialogs, map
  lib/components/<name>/      reusable pieces, a custom element or a function, with their own CSS
public/                       images only
```

`src/web/index.ts` serves every folder of `web/routes` that has a `page.html`, and sends logged-out visitors to
`/login`. `src/web/layout.ts` puts the page into `layout.html` and follows the imports of `page.js` and
`lib/app.js`: each module's sibling `.css` file is linked, and the modules are preloaded. A component's styles
therefore load on exactly the pages that use it, with no build step.

## Tests

```bash
npm test               # type-checks the tests, then runs them with Vitest
npm run test:watch
npm run test:coverage  # report in coverage/
npm run test:e2e       # the web pages in headless Chromium, with Playwright
```

The tests run offline: each test file gets its own migrated SQLite database, upload folder and
caches in a temporary directory. Outside services point at a closed local port, and any request to a public host
fails. Route planning runs on two OpenStreetMap tiles in `test/fixtures/osm/`.

`test/unit/` tests the routing and helpers directly, `test/http/` calls the API with supertest: authorization on every
route, owner checks, the data export and account deletion, and each feature. Valhalla, Photon and Overpass are
replaced by small local fakes.

`test/e2e/` drives every web page in Chromium, on desktop and phone sizes. Playwright
starts its own server on port 3917 with a temporary database. Map tiles are replaced by a blank image, and a test
fails on any request to another host or any console error. The first time, install the browser with
`npx playwright install chromium`.

## Routing benchmark

```bash
npm run benchmark                                # every stage
npm run benchmark -- --only routes,analyze       # some stages: data, valhalla, routes, filters, foot, analyze, figures
npm run benchmark -- --cities milan,parma        # some cities
npm run benchmark -- --only analyze,figures --lang en  # tables, charts and maps in en, it or de
```

Uses the Overpass and Valhalla servers set in `.env`, with its own frozen tile cache in `benchmark/cache`. Compares
Shortest, Safest and Safest with the app's default filters, and Valhalla's bicycle routes, in Milan, Parma,
Turin, Berlin, Munich and Frankfurt. There are 30 seeded random pairs per city, 1.5 to 6 km apart in a straight line.
The planner runs in process. Every route is scored with the same risk model, and Valhalla's route is matched onto the
OpenStreetMap graph through its way ids. The data stage also measures, per city, how much of the map carries the tags
the risk model otherwise fills in with a default. The filters stage plans Safest again with one setting of the app's
filters at a time, to show what each one costs. The foot stage plans the same pairs on foot (Shortest, Safest and
Safest at night) against Valhalla's pedestrian routes, scored with the pedestrian risk model, by day and with unlit
ways weighed as at night.

## Docker

```bash
cp example.docker-compose.yml docker-compose.yml   # then fill in the values
docker compose up --build
```

The database, uploads and map caches are kept in the folders mounted by the compose file. The image is built in two
stages: the final one, on `node:24-slim`, holds only the compiled server, the production packages and the files it
serves.

## Credits and data licences

- Map tiles © [Stadia Maps](https://stadiamaps.com/), map style © [OpenMapTiles](https://openmaptiles.org/), map data
  © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under the Open Database License.
- Routes are planned on OpenStreetMap data read through the [Overpass API](https://overpass-api.de/), on the instances
  run by NextGIS OÜ and FOSSGIS e.V.
- Turn-by-turn directions come from [Valhalla](https://github.com/valhalla/valhalla) on the FOSSGIS e.V. server.
- Place search uses [Stadia Maps](https://stadiamaps.com/) and [Photon](https://photon.komoot.io/) by komoot.
- Elevation data produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH
  2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved. The organisations in charge
  of the Copernicus programme by law or by delegation do not incur any liability for any use of the Copernicus
  WorldDEM-30.
- The web app uses [MapLibre GL JS](https://github.com/maplibre/maplibre-gl-js) (BSD-3-Clause),
  [Chart.js](https://www.chartjs.org/) (MIT) and [Roboto](https://github.com/googlefonts/roboto) (SIL Open Font
  License 1.1), all served by the backend.

The same credits are on the web at `/credits` and in the app.

## License

MIT, see [LICENSE](LICENSE).

## Author

Alessandro Prati
