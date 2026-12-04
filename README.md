# Rowing Water Map

A map of U.S. rowing clubs and regattas that shows the public water-quality data near each one, with its source and date. Our capstone team built it for Rowers for Healthy Watersheds (R4HW) in fall 2026. This copy also has a prototype of sign-in, registration and staff admin. The prototype works only inside each visitor's own browser and sends nothing anywhere.

| | |
| --- | --- |
| Demo with sign-in | https://rowing-conditions-standalone.rowing-water-map.workers.dev. Runs this code. Its data was loaded by hand, last on 28 Nov 2026, so club pins show as out of date. |
| Current public map | https://rowing-conditions.rowing-water-map.workers.dev. The same map without the sign-in prototype. It gets its data from Pravaek's site. |

Both links run on our team's Cloudflare account and come down at the end of the project. To keep the map running, see section 1 below. The map is unlisted: a `noindex` header and `robots.txt` keep it out of search engines.

| If you want to | Step-by-step guide |
| --- | --- |
| Put the map on rowersforwater.org | [`docs/squarespace-embed.md`](docs/squarespace-embed.md) |
| Move the map to R4HW's own accounts so it keeps running | [`docs/handover.md`](docs/handover.md) |
| Collect water tests from clubs | [`docs/club-reports.md`](docs/club-reports.md) |
| Try the sign-in and admin prototype | [`docs/accounts-prototype.md`](docs/accounts-prototype.md) |
| Change the code | [For developers](#for-developers) below |

## R4HW Water Map Next Steps

Four things are left with R4HW. The first has a deadline, the end of the project. The others can wait until R4HW is ready.

### 1. Decide who runs the map after the project

- **Move it to R4HW's own accounts (our recommendation).** R4HW opens a free Cloudflare account and a free GitHub account, and one of us moves the map into them. It takes about an hour and a half, split between Lauren and us, and costs nothing. After that, the map refreshes its data every 30 minutes without anyone doing anything. Steps: [`docs/handover.md`](docs/handover.md).
- **Leave it.** Both links stop working when we take our copies down. The code stays in this repository, so anyone can set it up later with the same steps.

All the code belongs to our capstone team, with Jackey and Pravaek contributing parts, so R4HW can run its own copy. One link on the team's earlier site has to change first. [`docs/handover.md`](docs/handover.md) explains it under "Before you start".

### 2. Put the map on rowersforwater.org

We haven't added the map to the website. Whoever edits the Squarespace site can do it in about 10 minutes, in one of two ways:

- **Show it inside a page.** Paste the code from [`docs/squarespace-embed.md`](docs/squarespace-embed.md) into a Code block. Visitors use the map without leaving rowersforwater.org, and any change to the map shows up there by itself. The code points at our team's address until the map moves (section 1). After the move, change the address in the code.
- **Link to it.** Add a button or menu item that opens the map's address. This works on any Squarespace plan, and visitors get the full screen on a phone.

Either way:

- The map's Guide tab already explains what the map is and what it isn't, so the website page can stay short.
- The map's **Get involved** button opens rowersforwater.org/action, because the site has no member sign-up page yet. When R4HW adds one, change `R4HW_JOIN` in `app/js/config.js` to its address.

### 3. Choose what to do with sign-in

The prototype shows the screens a real system would need. Club members register and report a water test. Staff review new accounts, approve tests and fix club pins. It can't run R4HW's accounts, because everything stays in the browser it was entered in. Three options:

- **Hide it on the public map.** Build with `ACCOUNTS_PROTOTYPE=0`, and the Sign in button disappears ([`docs/handover.md`](docs/handover.md), step 4). We suggest this until a real version exists. Otherwise visitors may register and expect R4HW to see what they send.
- **Keep it as a demo.** Use it to show clubs, funders or a developer what accounts could look like.
- **Build the real version.** Staff sign in through Cloudflare Access with a one-time code sent by email. It's free for up to 50 people, though Cloudflare asks for a card on file. Add club accounts once clubs ask for them. This needs a developer. The plan is in [`docs/accounts-prototype.md`](docs/accounts-prototype.md), under "How the real version would work".

### 4. Get more clubs testing their water

Most clubs on the map have no public water sample or sensor within 5 miles. On 24 Nov 2026, 218 of 1,243 clubs had one. The map can't close that gap itself. New data comes from clubs that test and from groups that already sample. In the client meeting Lauren said having less data is fine, because it "demonstrates the need for partners." Ways to start, from least work to most:

- **Turn on the club report form.** It's a Google Form and sheet in R4HW's Google account, and setup takes about 30 minutes ([`docs/club-reports.md`](docs/club-reports.md)). Clubs send their results without an account. Someone at R4HW approves each one, and approved results appear on the club's page under the club's name. They never change a pin's color. The same form lets a club with no results ask about starting to test. Set it up after the move in section 1, because the map's data job reads the form's sheet.
- **Give "Get involved" a page about testing.** The Guide's "Help fill the gaps" section asks clubs to test their water and sends them to rowersforwater.org/action. When we checked on 30 Nov 2026, that page didn't mention water testing. A short page could cover:
  - what to test: the bacteria EPA's recreational water criteria use, E. coli or enterococci in fresh water and enterococci in salt water;
  - where to send a sample: a certified lab, or a field test kit;
  - the link to the report form.
- **Ask regatta hosts first.** Visiting crews row on a regatta course without knowing the water, and each regatta's page on the map already lists the clubs near the course. Ask host clubs, or the watershed councils that host regattas, to sample the course in the week before the event and send the result through the form.
- **Bring in data that's already collected.** Watershed associations, Waterkeeper groups and state volunteer monitoring programs already sample many rivers and lakes. If one of them publishes its results online, a developer can add it as a source in `backend/`. Its readings then show on the map under that group's name. The map already reads 21 public sources this way. When talking to clubs, ask which groups sample near them.
- **Add sensor partners.** We told Lauren in the client meeting that data from testing partners would appear on the map under the partner's name. The sensor prototype discussed then was expected around April 2027. Each new partner's feed needs a developer to connect it, the same way as the sources above.
- **Show the gap when presenting the map.** When showing the map to a club, US Rowing or British Rowing, open a club with no data nearby. Its page says there is no sensor or lab sample within 25 miles in the map's sources. Then ask who already tests near that club.

## For developers

Everything below is for whoever maintains the code.

The map was built in late November 2026 from the team's earlier versions: Pravaek V2's data shown in the Outlook interface. It was then changed after the client meeting that month (transcripts 34 and 35). It deploys as its own Cloudflare Worker with its own link.

## What changed, and why

| Change | Client feedback | Where |
| --- | --- | --- |
| The rowing outlook ("Good conditions / Row with caution / Not recommended", best time, good days) is gone. A **Today's conditions** block lists wind range and direction, strongest gust, rain, air and water temperature, river level, NWS alerts and forecast storms, each with its source and time, plus a neutral 7-day strip and an hour-by-hour table. | "People see green and they go." "Rather than saying good conditions, say these are the conditions." Wind direction matters as much as speed. | `js/conditions.js`, `js/detail.js` |
| **Only agency flags keep a color.** A status that Pravaek V2's own rules produced (rain rule, nearby bacteria sample) shows as a neutral pin with a wave mark and the reading, naming the data source. On 24 Nov 2026 that was 28 of the 30 colored clubs (22 rain-rule reds, 6 bacteria-threshold results); 2 Orange County flags kept their color. | "To whom is that guidance being attributed?" | `attributeStatus` in `js/adapter.js`, `js/pravaek.js`, `js/map.js` |
| One-time **"What this is / What it isn't"** card, a one-line disclaimer under each conditions block, and a rewritten Guide ("What it is", "What it isn't", "Colors on club pins"). | "Declarative language on what it is and what it isn't." | `js/main.js` |
| **Water quality first** on club, venue, regatta and spot pages. Weather, rain and river gauges fold into one section that opens by itself when the NWS has an alert out. Empty areas say so: "No sensor or lab sample within 25 miles in our sources", with buttons to ask for testing or suggest a source. The Clubs tab shows how many clubs have any public sample or sensor within 5 miles (218 of 1,243 on 24 Nov). | "Water quality data… is harder for me to find." "It's okay if we don't have as much data… it demonstrates the need for partners." | `js/detail.js`, `js/main.js` |
| "Check it in your own app" links open the same spot in **Windy** and the **NWS point forecast**, next to the lightning map. | Coaches check their trusted apps (Windy, WeatherBug and others) anyway. | `elsewhere()` in `js/conditions.js` |
| **Junior / high school** is one regatta and club filter. | "Juniors is usually high school." (74 events carry both tags.) | `js/main.js` |
| Regatta and venue pages list the **clubs near the course** and show **air quality** outside the weather fold. | Nearest clubs and air alerts around a regatta: "just the facts". | `js/detail.js` |
| Guide **"Help fill the gaps"**: what happens to data you share, ask for testing, share a club weather station or sensor (prefilled email), got sick after rowing (state health department), report a spill (National Response Center, EPA). | Make it relational, like British Rowing's reporting guidance; "if I'm inputting data… can I contribute?" | `js/main.js` |
| **Embed mode** for rowersforwater.org: `?embed=1` hides the logo and "Take action" pill; only rowersforwater.org and Squarespace may frame the map. "Get involved" points to rowersforwater.org/action (the site has no member page yet). | Put the map and scorecard on Lauren's Squarespace site. | `deploy/headers.txt`, `js/config.js`, `docs/squarespace-embed.md` |

On-screen copy was written and checked with the Sepia no-slop pass: plain wording, no filler vocabulary, one disclaimer per page, and no claims the data can't back (for example "most clubs on this map have no public sample nearby" rather than a national claim).

## Run it locally

Wrangler is pinned to 4.86.0, the last version that runs on Node 20.17 (the Node on this computer).

```bash
npm run build
```

```bash
npx wrangler@4.86.0 dev --port 8795
```

Open http://127.0.0.1:8795/ (or the port you pass). `wrangler dev` serves `dist/` and runs `worker/index.js`, which answers `/api/*` from a local copy of Workers KV. Fill it first, and again whenever you want fresh data:

```bash
npm run data:local
```

That runs the scheduled job once (under a minute after the first run) and loads its results into local KV. `npm run dev` builds and starts the server. Rebuild after editing anything in `app/`.

```bash
npm test
```

Runs 70 tests: the conditions facts (no levels or verdict wording), status attribution, util, the adapter, the Worker routes, the scheduled job's pieces, club reports, the accounts prototype's rules, American spelling and source credits in on-screen text, and checks on the built folder.

## Deploy

```bash
npm run deploy
```

Checks that `wrangler.jsonc` has a KV namespace id (`scripts/preflight.mjs`), builds, runs the tests, then `wrangler deploy`. Needs a Cloudflare sign-in (`npx wrangler@4.86.0 whoami`). Moving to R4HW's account, including the KV namespace and the GitHub job, is in `docs/handover.md`. The Worker name in `wrangler.jsonc` is `rowing-conditions`, so this creates or updates that Worker only and gets its own `*.workers.dev` address. It cannot overwrite `rowing-v2-outlook`, `rowing-outlook` or `rowing-water-map`: never pass `--name` to this command.

## Refresh the saved data

```bash
npm run data
```

Copies Pravaek's bundled directory and scorecard from `backend/pravaek/`, runs Pravaek's server code locally for the regatta calendar, station readings and latest lab samples, and takes state, HUC8 watershed and the club-type guess from `../rowers-for-water-app/data/clubs.json` when that folder is present (otherwise the saved copy stays). Then `npm run build`. The record of what was saved and when is `data/sources.json`. The browser always tries the current published data first; the saved copy is the offline fallback. Colors are never saved.

## How the data flows

```
browser (Outlook interface: app/)
  ├─ static files: dist/ ── data/pravaek_clubs.json, club_enrichment.json, regattas.json, evidence_snapshot.json
  ├─ /api/* (same origin) ── worker/index.js → worker/api.js
  │     from Workers KV (written by the scheduled job):
  │       /api/v1/snapshot, /api/v1/colors      clubs, water status, connections, sources
  │       /api/regattas, /api/conditions        calendar, stations and measurements
  │       /api/air-quality, /api/context/live-overflows   nearest AirNow area; overflow notices (worker/stored.js)
  │       /api/health                           when the job last ran and which parts worked
  │     live, with Pravaek V2's own code (backend/pravaek/services.js):
  │       /api/context/tides, /api/layers (pollution|blooms|wastewater)
  └─ direct (Outlook's own feeds, unchanged): Open-Meteo, NWS alerts, NOAA rain/gauges, USGS, EPA ATTAINS, OpenFreeMap tiles
            │
     app/js/adapter.js turns every answer into the shapes the Outlook screens draw

GitHub Actions, every 30 minutes (.github/workflows/refresh-data.yml)
  └─ backend/publish.mjs: Rowers for Water collector + Pravaek V2 server, run in Node → Workers KV
```

Each route checks its parameters and refuses everything else (sign-in, uploads, admin, refresh triggers). No request reaches Pravaek's site. The Worker keeps a KV value in memory for about a minute per instance, so KV is read about once a minute, not once per visitor.

## The scheduled job

Pravaek V2's site and the Rowers for Water collector used to build the map's data on request. Their code now runs in `backend/` (origins and the one change in `backend/NOTICE.md`), from a GitHub Actions job every 30 minutes, and the results go to Workers KV. The job, not the Worker, does the heavy work because Cloudflare's free plan gives a Worker 10 ms of CPU per request, and building the snapshot takes about 30 ms (400 ms when the sources are first read).

```bash
node backend/publish.mjs --to local
```

One run, written to `backend/out/` (the `--to kv` form needs `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN` and `KV_NAMESPACE_ID`). It prints each part, how many clubs have radar rain, which import sources failed, and the color counts. `/api/health` on the deployed map shows the same summary for the last run.

What it does, in order: the collector (EPA every run, other live sources hourly, labs daily); radar rain for every club; all 21 public import sources, each on Pravaek's own 5-hour interval; Pravaek's snapshot, water evidence and regatta calendar (organizer pages twice a day); AirNow's hourly file; King County, Charles River and Portland overflow notices; the water tests clubs reported through R4HW's form and R4HW approved (`backend/club-reports.mjs`, set up as in `docs/club-reports.md`). A part that fails keeps its previous value, and a failed snapshot fails the GitHub run, which emails the workflow's owner.

Compared with Pravaek's live site on 24 Nov 2026: same club list, regatta calendar (355 events), water evidence (25 stations, 90 measurements) and import source states; 1,216 of 1,244 colors the same. The differences come from three things:
- **Rain holds.** Pravaek keeps a 48-hour red hold after ≥ 1 in of rain in 24 hours. NOAA publishes only the latest 24-hour total, so this copy's holds start from its first run; 21 clubs held on Pravaek that day were not held here.
- **Rain coverage.** Pravaek checks radar rain only for clubs someone opened in its app. This copy checks every club in a few batched requests (4 more clubs had ≥ 0.5 in that day).
- **Fresher samples.** Pravaek's cached Miami Waterkeeper import was older; this copy had the 23 Nov samples (2 clubs differ).

## What came from where

| Part | Source | Notes |
| --- | --- | --- |
| Page layout, header, tabs, bottom sheet, layer switches, legends, search, routing, install prompt | **Outlook**, copied | `index.html`, `css/app.css` byte for byte, `js/main.js` |
| Map engine and style | **Outlook**, copied | MapLibre GL JS 5.6.2, OpenFreeMap Positron recolored to the R4HW palette (`js/map.js`) |
| Today's conditions (facts only; replaces Outlook's rowing outlook) | **New** in this version | `js/conditions.js`, `js/detail.js` |
| Rain bar, rain chart, NWS alerts, river gauges, USGS sensors, impaired waters, watersheds | **Outlook**, copied | `js/detail.js`, `js/data.js` |
| Club directory (1,243 clubs, ids, coordinates, location type, tide stations) | **Pravaek V2** | bundled `src/clubs.json`, replaced by the live `/api/v1/snapshot` directory |
| Water status (green / amber / red / gray, title, reason) | **Pravaek V2** | shown word for word; never recalculated |
| Source connections (advisory, measured, predicted, weather; color-eligible vs context) | **Pravaek V2** | club page, "Connected sources" |
| Predicted tides (58 tidal clubs) | **Pravaek V2** data | drawn in the Outlook rain-chart style |
| AirNow AQI | **Pravaek V2** data | official AQI colors kept |
| Sewer overflow reports (Charles, Portland, Seattle feeds) | **Pravaek V2** | club page |
| Wastewater plant layer; outfalls and blooms | **Pravaek V2** layer definitions | drawn as Outlook layers |
| Water evidence stations, measurements, lab samples | **Pravaek V2** `/api/conditions`, `/api/public-sources` | Outlook's drop pins and parameter chips |
| Regatta calendar (355 events, 145 venues, organizer feeds) | **Pravaek V2** `/api/regattas` | same format as Outlook's; 17 USRowing 2027 championships have no map point and are listed only |
| Scorecard draft, Take action steps, sign-in links | **Pravaek V2** | Guide tab |
| State, HUC8 watershed, club-type guess | Outlook data build | joined by club id (all 1,243 match) |
| Adapter, Worker routes, scheduled job, polling, status pins, tide chart, AQI and overflow sections, build | **New** | `js/adapter.js`, `js/pravaek.js`, `worker/`, `backend/publish.mjs`, `scripts/`, `css/merged.css` |
| Server code for colors, imports, regattas, tides, layers, AQI, overflows; water-sample collector | **Pravaek V2** and **Rowers for Water**, copied | `backend/pravaek/`, `backend/rfw/`; see `backend/NOTICE.md` |

Not reused from Pravaek V2: its Leaflet map, OSM raster tiles, CSS, page layout, GSAP, sign-in dashboards, report uploads and database. Account features (the Club scorecard sign-in) link to the Pravaek site instead.

## Rules kept

- Gray is never green. Missing, stale or failed data reads as unknown.
- A color expires two hours after the scheduled job makes it (Pravaek's own site rebuilds per request and uses two minutes). The page checks for a new copy every 10 minutes while visible, stops in the background, and drops it to gray on expiry, so a stalled job shows gray, never an old color. Service worker and browser caches never keep `/api/v1/` answers.
- The server's title and reason are shown as published. No averaging, no "safe to row" score, and no rowing call of our own.
- A safety color only when an agency posted it. Everything else is a reading with its source.
- Measured samples, model estimates, predictions and advisories stay separate. AQI and tides say nothing about water quality.
- Plant and outfall pins are locations, not overflows.

## Known limits

- **USRowing directory permission.** Pravaek V2 publishes the full directory, and all but a handful of its 1,243 pins come from USRowing's list. The team's own Outlook links stayed pilot-only until permission is confirmed. Decide this before sharing the link widely.
- **Every 30 minutes, not live.** Colors and readings are as of the last job run, and GitHub can start scheduled runs late. Each figure keeps its own observation time.
- **Pravaek data issues seen on 20 Nov 2026:** the live API carries a "Trial Checklist Club (TEST ONLY)" record (filtered out here); the PNRA record has water body "dre"; the CRWA source was "stale", so Charles clubs read gray.
- **Coordinates.** Pravaek's pins are used as published. The Outlook pilot list has better boathouse coordinates for about 14 clubs.
- **Testing partners** layer from Pravaek is left out: the public platform lists 0 partners.
- **Basemap warning.** MapLibre logs "Expected value to be of type number, but found null" when zoomed in. It comes from the OpenFreeMap tiles and also appears on the Outlook map.
- **Service worker in the desktop preview pane** does not register on `127.0.0.1`. Test install and offline in a normal browser or on the deployed link.

## Files

| Path | Purpose |
| --- | --- |
| `app/` | Front end. Outlook files plus `js/adapter.js`, `js/pravaek.js`, `js/reports.js` (club-reported tests), `css/merged.css` |
| `worker/index.js`, `worker/api.js`, `worker/stored.js` | Cloudflare Worker: static files, SPA fallback, read-only `/api/` routes from KV plus live tides and layers |
| `backend/` | The scheduled job (`publish.mjs`, `build.mjs`, `club-reports.mjs`) and the copied Pravaek V2 and Rowers for Water server code |
| `app/js/account.js`, `app/js/accounts-core.js` | Sign-in, registration and staff admin **prototype**: everything stays in the browser, nothing is sent. Off with `ACCOUNTS_PROTOTYPE=0` at build |
| `docs/accounts-prototype.md` | Step-by-step test of the accounts prototype, and how the real version would work |
| `docs/club-reports.md` | R4HW's setup for the club report form: Google Form, review sheet, published Public tab, two GitHub variables |
| `docs/handover.md` | Moving the map to R4HW's own Cloudflare and GitHub accounts |
| `docs/squarespace-embed.md` | Putting the map on rowersforwater.org |
| `.github/workflows/refresh-data.yml` | Runs the job every 30 minutes. Skipped until the repository has the `KV_NAMESPACE_ID` variable (handover step 3) |
| `wrangler.jsonc` | New Worker `rowing-conditions`, assets `dist/`, `not_found_handling: single-page-application`, `/api/*` to the Worker first, KV binding `DATA` |
| `deploy/wrangler.standalone.jsonc` | Temporary demo Worker `rowing-conditions-standalone` with its own KV, data loaded by hand; delete at the handover |
| `deploy/headers.txt` | Security headers (Outlook's CSP; all Pravaek calls are same-origin) |
| `scripts/refresh_data.mjs`, `scripts/build.mjs`, `scripts/preflight.mjs` | Save inputs to `data/`; build `dist/` with safety checks; stop a deploy with no KV namespace |
| `data/` | Saved inputs for the build |
| `tests/` | Node tests |
