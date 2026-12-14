# Water Quality Map

The team created a prototype of a unified water quality map for R4HW, combining publicly available water quality and weather data with boathouse and regatta location points. Currently, this prototype runs on the team's Cloudflare account and is not embedded on R4HW's main website, [rowersforwater.org](https://rowersforwater.org). Additionally, the club registration and sign-in feature only works inside a visitor's browser: an account a visitor creates is saved only in that browser, and R4HW never receives it. This README links to step-by-step guides for embedding the map on R4HW's website, collecting water data from clubs, and adding a real sign-in feature later.

**Table 1: Current prototypes**

| Prototype | Link |
| :- | :- |
| Current map, without the sign-in feature | [https://rowing-conditions.rowing-water-map.workers.dev](https://rowing-conditions.rowing-water-map.workers.dev/) |
| Demo of the map with the sign-in feature | [https://rowing-conditions-standalone.rowing-water-map.workers.dev](https://rowing-conditions-standalone.rowing-water-map.workers.dev/). It runs the code in this repository. Its data was last loaded on 14 December 2026, so club pins show as out of date. |

Both links run on the team's Cloudflare account and stop working on 31 December 2026.

## R4HW Water Map Next Steps

The easiest place to start is the [illustrated guide](docs/map-integration-guide.md). It covers adding the map to Squarespace, collecting club test results, and moving the map to R4HW's accounts in a web browser, with a screenshot for each step.

**Table 2: Proposed next steps**

| Proposed next step | Step-by-step guide |
| :- | :- |
| Transfer map ownership to R4HW | [Illustrated guide, Part 9](docs/map-integration-guide.md#part-9-move-the-map-to-r4hws-own-cloudflare-and-github-about-1-hour-no-code) (web browser only), or [docs/handover.md](docs/handover.md) (with a terminal) |
| Add the map to rowersforwater.org | [Illustrated guide, Parts 1 to 7](docs/map-integration-guide.md), or the short version in [docs/squarespace-embed.md](docs/squarespace-embed.md) |
| Collect water data from clubs | [Illustrated guide, Part 8](docs/map-integration-guide.md#part-8-club-logins-where-the-data-is-saved-and-how-r4hw-can-keep-and-edit-it) (copy the team's templates), or [docs/club-reports.md](docs/club-reports.md) (from scratch) |
| Add the sign-in and admin feature to the map | [docs/accounts-prototype.md](docs/accounts-prototype.md) |
| Alter existing code (if needed) | [Alter existing code](#alter-existing-code-if-needed) below |

### Transfer map ownership to R4HW

The most important next step is to move the existing map to R4HW's own accounts before 31 December 2026, when the team's copy stops working. To do this, R4HW opens a free Cloudflare account and a free GitHub account, and the map is transferred to them. Between Lauren and the team, this process should take about 90 minutes. Once transferred, the map will work as it does now, and its data will continue to refresh every 30 minutes. To do this, follow [Part 9 of the illustrated guide](docs/map-integration-guide.md#part-9-move-the-map-to-r4hws-own-cloudflare-and-github-about-1-hour-no-code), which needs only a web browser, or the steps in [docs/handover.md](docs/handover.md), which use a terminal.

### Add the map to rowersforwater.org

After transferring ownership, adding the map to R4HW's existing Squarespace site should take about 10 minutes. This can be done in one of two ways, depending on R4HW's Squarespace plan and preference:

1. **Link to the map:** instead of embedding the map in the website, R4HW can add a button or menu item that opens the map's own address. This works on any Squarespace plan. Visitors leave rowersforwater.org for the map's page.
2. **Add the map to a page:** if R4HW wants visitors to use the map without leaving [rowersforwater.org](https://rowersforwater.org), paste the code from [docs/squarespace-embed.md](docs/squarespace-embed.md) into a Code Block. Squarespace shows it only on the Core, Plus or Advanced plans (Business or Commerce on older accounts).

### Collect water data from clubs

A majority of clubs on the map have no publicly available water quality samples or sensors within five miles of their boathouse. As of November 24, 2026, only 218 of the 1,243 clubs had one. To add data to the map, R4HW can do the following:

1. **Add a club reporting form:** a Google Form, linked to a Google Sheet, where clubs send their test results. R4HW approves each submission, and approved results appear on the club's page on the map. This keeps the process transparent: results show as the club's own tests, not as an official reading. Setup takes about 10 minutes with the team's templates ([illustrated guide, Part 8](docs/map-integration-guide.md#part-8-club-logins-where-the-data-is-saved-and-how-r4hw-can-keep-and-edit-it)), or about 30 minutes from scratch with [docs/club-reports.md](docs/club-reports.md).
   - R4HW can also give the map's **Get involved** button a page on rowersforwater.org that recommends what to test, such as E. coli or enterococci. Today the button opens rowersforwater.org/action.
2. **Link existing monitoring programs:** watershed organizations, Waterkeeper groups and state monitoring programs may already sample nearby rivers and lakes. When R4HW finds one that publishes its results online, a developer can add it as a source. Its readings then show on the map under that group's name. The map shows no safety colors, so a new source never turns a pin green or red. The team has already connected 21 such public sources. If R4HW partners with sensor programs in the future, their data could be connected the same way.

### Add the sign-in and admin feature to the map

The prototype contains a club sign-in feature that R4HW could add to the final map. It would let clubs register with R4HW and report the water quality data they collect. As with the Google Form, R4HW staff would have an admin view to review new club accounts and water quality submissions. The team proposes a two-step process:

1. **Remove the current Sign in button from the prototype map:** so that clubs don't create a profile on the prototype and expect R4HW to receive it, switch the button off when the map moves. Step 4 of [docs/handover.md](docs/handover.md) explains how.
2. **Build the real feature:** this needs a developer. The plan is under "How the real version would work" in [docs/accounts-prototype.md](docs/accounts-prototype.md): staff sign in through Cloudflare Access in R4HW's Cloudflare account (free for up to 50 people, though Cloudflare asks for a card on file), and club accounts are added once clubs ask for them.

Until then, the team recommends the Google Form for collecting club data, because it needs no accounts or passwords.

## Alter existing code (if needed)

R4HW staff, or a developer working for R4HW, can change the code if needed. The rest of this README explains how it is laid out.

## Table 3: Map changes made by the team throughout the course of the project

| Change | Client feedback | Where |
| :- | :- | :- |
| The rowing outlook ("Good conditions / Row with caution / Not recommended", best time, good days) is gone. Instead, a **Today's conditions** block lists wind range and direction, strongest gust, rain, air and water temperature, river level, NWS alerts and forecast storms, each with its source and time, plus a neutral 7-day strip and an hour-by-hour table. | "People see green and they go." "Rather than saying good conditions, say these are the conditions." Wind direction matters as much as speed. | `js/conditions.js`, `js/detail.js` |
| **No safety colors on pins.** A status the map's own rules worked out (from heavy rain, or a nearby bacteria sample) shows as a neutral pin with a wave mark and the reading, and names the data source. On 24 Nov 2026 that was 28 of the 30 colored clubs (22 rain-rule reds, 6 bacteria-threshold results). Since December 2026 the other 2, flags posted by Orange County, are shown the same way: a neutral pin, and on the club page the agency's own words under "Notice posted by", without a color. Stations on the water-evidence layer lost their flag colors too, and the legend no longer lists green, caution or red flags. | "To whom is that guidance being attributed?" Flag colors removed in December 2026. | `attributeStatus` in `js/adapter.js`, `stationSignal` in `js/util.js`, `js/pravaek.js`, `js/map.js`, `js/main.js` |
| A one-time **"What this is / What it isn't"** card, a one-line disclaimer under each conditions block, and a rewritten Guide. | "Declarative language on what it is and what it isn't." | `js/main.js` |
| **Water quality is displayed first** on club, venue, regatta and spot pages, with weather, rain and river gauge data lower down. Where no water quality data is available near a club, the map says so ("No sensor or lab sample within 25 miles in our sources"), with buttons to ask for testing or suggest a source. | "Water quality data… is harder for me to find." "It's okay if we don't have as much data… it demonstrates the need for partners." | `js/detail.js`, `js/main.js` |
| "Check it in your own app" links open the same spot in **Windy** and the **NWS point forecast**. | Coaches check their trusted apps (Windy, WeatherBug and others) anyway. | `elsewhere()` in `js/conditions.js` |
| **Junior / high school** clubs are combined into one filter. | "Juniors is usually high school." (74 events carry both tags.) | `js/main.js` |
| Regatta and venue pages list the **clubs nearest the course** and show **air quality**. | Nearest clubs and air alerts around a regatta: "just the facts". | `js/detail.js` |
| The Guide's **"Help fill the gaps"** section encourages clubs to test their water, explains what happens to data they share, and shows how to report an illness after rowing to the state health department, or a spill to the National Response Center. | Make it relational, like British Rowing's reporting guidance; "if I'm inputting data… can I contribute?" | `js/main.js` |
| **Embed mode** for rowersforwater.org: `?embed=1` hides the logo and "Take action" pill; only rowersforwater.org and Squarespace may frame the map. "Get involved" points to rowersforwater.org/action (the site has no member page yet). | Put the map and scorecard on Lauren's Squarespace site. | `deploy/headers.txt`, `js/config.js`, `docs/squarespace-embed.md` |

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
| Map engine and style | **Outlook**, copied | MapLibre GL JS 5.6.2, OpenFreeMap Positron recolored to the R4HW palette (js/map.js) |
| Today's conditions (facts only; replaces Outlook's rowing outlook) | **New** in this version | js/conditions.js, js/detail.js |
| Rain bar, rain chart, NWS alerts, river gauges, USGS sensors, impaired waters, watersheds | **Outlook**, copied | js/detail.js, js/data.js |
| Club directory (1,243 clubs, ids, coordinates, location type, tide stations) | **USRowing Find a Club** (1,237 clubs): [usrowing.org/find-a-club](https://usrowing.org/find-a-club)<br>**CRWA** boathouse and flag sites (5): [crwa-flagging.herokuapp.com/boathouses](https://crwa-flagging.herokuapp.com/boathouses)<br>**Georgia Tech Crew** (1): [gtcrew.com/about](https://www.gtcrew.com/about/)<br>**NOAA CO-OPS** tide stations: [tidesandcurrents.noaa.gov](https://tidesandcurrents.noaa.gov/) | bundled src/clubs.json, replaced by the live /api/v1/snapshot directory |
| Water status (green / amber / red / gray, title, reason) | **CRWA flags** (agency advisory): [crwa-flagging.herokuapp.com/flags](https://crwa-flagging.herokuapp.com/flags)<br>**Orange County Health Care Agency** (agency advisory): [ocbeachinfo.com](https://ocbeachinfo.com/)<br>**USGS BacteriALERT**: [waterservices.usgs.gov/nwis/iv](https://waterservices.usgs.gov/nwis/iv/?format=json&sites=02335000,02335880,02336000&parameterCd=99407&siteStatus=all)<br>**NOAA MRMS radar rainfall**: [mapservices.weather.noaa.gov/raster/rest/services/obs/mrms_qpe/ImageServer](https://mapservices.weather.noaa.gov/raster/rest/services/obs/mrms_qpe/ImageServer)<br>**Bacteria samples**: the sources in the Water evidence row below | shown word for word; never recalculated; no safety colors on this map (Dec 2026) |
| Source connections (advisory, measured, predicted, weather; color-eligible vs context) | **Advisory**: CRWA flags, Orange County Health Care Agency (addresses above)<br>**Measured and predicted**: the sources in the Water evidence row below<br>**NWS** alerts: [api.weather.gov](https://api.weather.gov/)<br>**Open-Meteo** rainfall: [api.open-meteo.com](https://open-meteo.com/en/docs) | club page, "Connected sources" |
| Predicted tides (58 tidal clubs) | **NOAA CO-OPS** tide predictions (31 stations): [api.tidesandcurrents.noaa.gov/api/prod/datagetter](https://api.tidesandcurrents.noaa.gov/api/prod/) | drawn in the Outlook rain-chart style |
| AirNow AQI | **AirNow** (EPA and state and local air agencies), hourly file: [files.airnowtech.org/airnow/today/reportingarea.dat](https://files.airnowtech.org/airnow/today/reportingarea.dat) | official AQI colors kept |
| Sewer overflow reports (Charles, Portland, Seattle feeds) | **MWRA** (Charles): [mwra.com/harbor/html/cso_reporting.htm](https://www.mwra.com/harbor/html/cso_reporting.htm)<br>**City of Cambridge** (Charles): [cambridgema.gov/departments/publicworks/combinedseweroverflowreporting](https://www.cambridgema.gov/departments/publicworks/combinedseweroverflowreporting)<br>**Portland BES Big Pipe tracker** (Willamette): [portland.gov/bes/big-pipe-tracker](https://www.portland.gov/bes/big-pipe-tracker)<br>**King County** (Seattle): [your.kingcounty.gov/dnrp/library/wastewater/cso/img/CSO_metadata.CSV](https://your.kingcounty.gov/dnrp/library/wastewater/cso/img/CSO_metadata.CSV) | club page |
| Wastewater plant layer; outfalls and blooms | **EPA** map layers: [services.arcgis.com/cJ9YHowT8TU7DUyn/arcgis/rest/services](https://services.arcgis.com/cJ9YHowT8TU7DUyn/arcgis/rest/services/)<br>**Wastewater plants**: National_Sewershed_Web_Map (Clean Watersheds Needs Survey, [epa.gov/cwns](https://www.epa.gov/cwns/sewersheds?tab=map))<br>**Outfalls**: ECHO_NPDES_Facilities_Outfalls, Combined_Sewer_Overflows<br>**Blooms**: Harmful_Algal_Blooms_in_the_US, bloomWatch_Public_view ([epa.gov/habs/bloomwatch](https://www.epa.gov/habs/bloomwatch)) | drawn as Outlook layers |
| Water evidence stations, measurements, lab samples | **USGS** sensors: [api.waterdata.usgs.gov/ogcapi/v1](https://api.waterdata.usgs.gov/ogcapi/v1/collections/); upstream links: [api.water.usgs.gov/nldi](https://api.water.usgs.gov/nldi/linked-data/)<br>**USGS BacteriALERT**: [ga.water.usgs.gov/bacteria](https://ga.water.usgs.gov/bacteria/)<br>**Reservoir Center** Potomac buoys: [api.water-quality.reservoircenter.org/api](https://api.water-quality.reservoircenter.org/api)<br>**EPA Region 1** Charles River buoy: [www3.epa.gov/region1/buoys/charles/crbuoy.csv](https://www3.epa.gov/region1/buoys/charles/crbuoy.csv)<br>**EPA Water Quality Portal**: [waterqualitydata.us/data/Result/search](https://www.waterqualitydata.us/data/Result/search)<br>**CRWA** flags and monthly samples: [crwa-flagging.herokuapp.com/api/v1/boathouses](https://crwa-flagging.herokuapp.com/api/v1/boathouses), [crwa.org/river-science](https://www.crwa.org/river-science)<br>**DC Water**: [dcwater.com/water-quality-monitoring](https://www.dcwater.com/water-quality-monitoring)<br>**Potomac Riverkeeper Network** via Swim Guide: [theswimguide.org](https://www.theswimguide.org/beach/9113)<br>**Philly RiverCast**: [phillyrivercast.org](https://www.phillyrivercast.org/)<br>**King County** lakes and swim beaches: [data.kingcounty.gov](https://data.kingcounty.gov/resource/vwmt-pvjw.json)<br>**Portland Check the Rec** (8 Willamette sites): [portlandoregon.gov/bes/waterquality/results.cfm](https://www.portlandoregon.gov/bes/waterquality/results.cfm)<br>**Orange County Health Care Agency**: [ocbeachinfo.com](https://ocbeachinfo.com/)<br>**Riverkeeper** (Hudson): [data.riverkeeper.org/recreation](https://data.riverkeeper.org/recreation)<br>**Delaware River Basin Commission**: [nj.gov/drbc/programs/quality/boat-run.html](https://www.nj.gov/drbc/programs/quality/boat-run.html)<br>**ORSANCO** (Ohio River): [arcgis.com/sharing/rest/content/items/3285908b38654125826ad56925d5d55c](https://storymaps.arcgis.com/stories/3285908b38654125826ad56925d5d55c)<br>**Miami Waterkeeper** (Miami-Dade, Fort Lauderdale): [miamiwaterkeeper.org/water-quality](https://miamiwaterkeeper.org/water-quality/)<br>**Blue Water Baltimore**: [services7.arcgis.com/c8xL4vl5qpC34Rk7/arcgis/rest/services/Readings/FeatureServer/0](https://services7.arcgis.com/c8xL4vl5qpC34Rk7/arcgis/rest/services/Readings/FeatureServer/0)<br>**NYC Water Check**: [nycwatercheck.com](https://nycwatercheck.com/)<br>**City of Long Beach**: [longbeach.gov/health/inspections-and-reporting/inspections/recreational-water-samples](https://www.longbeach.gov/health/inspections-and-reporting/inspections/recreational-water-samples/)<br>**SFPUC** (Aquatic Park): [infrastructure.sfwater.org/lims.asmx/getStation](https://webapps.sfpuc.org/sapps/beachesandbay.html)<br>**San Diego Coastkeeper** (Mission Bay, San Diego Bay): [sdcoastkeeper.org](https://www.sdcoastkeeper.org/science/mission-bay-water-quality-monitoring-program/) | Outlook's drop pins and parameter chips |
| Regatta calendar (355 events, 145 venues, organizer feeds) | **row2k** regatta calendar: [row2k.com/calendar/index.cfm](https://www.row2k.com/calendar/index.cfm)<br>**OpenStreetMap Nominatim** (venue locations): [nominatim.openstreetmap.org](https://nominatim.openstreetmap.org/)<br>**USRowing** 2027–2028 schedule: [usrowing.org/news/usrowing-announces-2027-and-2028-domestic-regatta-schedule](https://usrowing.org/news/usrowing-announces-2027-and-2028-domestic-regatta-schedule)<br>**Boathouse Row** events: [boathouserow.org/events](https://boathouserow.org/events/) | same format as Outlook's; 17 USRowing 2027 championships have no map point and are listed only |
| Scorecard draft, Take action steps, sign-in links | **The team's report**, Tables 2–4 (draft practices); no outside data<br>**Sign-in links**: Pravaek's site, [r4hw-water-map.riversroots125.chatgpt.site](https://r4hw-water-map.riversroots125.chatgpt.site) | Guide tab |
| State, HUC8 watershed, club-type guess | Outlook data build | joined by club id (all 1,243 match) |
| Adapter, Worker routes, scheduled job, polling, status pins, tide chart, AQI and overflow sections, build | **New** | js/adapter.js, js/pravaek.js, worker/, backend/publish.mjs, scripts/, css/merged.css |
| Server code for colors, imports, regattas, tides, layers, AQI, overflows; water-sample collector | **Pravaek V2** and **Rowers for Water**, copied | backend/pravaek/, backend/rfw/; see backend/NOTICE.md |

Not reused from Pravaek V2: its Leaflet map, OSM raster tiles, CSS, page layout, GSAP, sign-in dashboards, report uploads and database. Account features (the Club scorecard sign-in) link to the Pravaek site instead.

## Coded Map Rules

- Gray is never green: missing, stale or failed data reads as unknown.
- A water status expires two hours after the scheduled job makes it (Pravaek's own site rebuilds per request and uses two minutes). The page checks for a new copy every 10 minutes while visible, stops in the background, and drops it to gray on expiry, so a stalled job shows gray, never an old reading. Service worker and browser caches never keep `/api/v1/` answers.
- The server's title and reason are shown as published. No averaging, no "safe to row" score, and no rowing call of our own.
- No safety colors (since December 2026). A flag a public agency posted is shown in the agency's own words, under its name, without a color. Everything else is a reading with its source.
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
| `docs/map-integration-guide.md`, `docs/images/` | Illustrated guide for Lauren: Squarespace, club report templates, and the move to R4HW's accounts in a web browser |
| `docs/squarespace-embed.md` | Putting the map on rowersforwater.org |
| `.github/workflows/refresh-data.yml` | Runs the job every 30 minutes. Skipped until the repository has the `KV_NAMESPACE_ID` variable (handover step 3) |
| `wrangler.jsonc` | New Worker `rowing-conditions`, assets `dist/`, `not_found_handling: single-page-application`, `/api/*` to the Worker first, KV binding `DATA` |
| `deploy/wrangler.standalone.jsonc` | Temporary demo Worker `rowing-conditions-standalone` with its own KV, data loaded by hand; delete at the handover |
| `deploy/headers.txt` | Security headers (Outlook's CSP; all Pravaek calls are same-origin) |
| `scripts/refresh_data.mjs`, `scripts/build.mjs`, `scripts/preflight.mjs` | Save inputs to `data/`; build `dist/` with safety checks; stop a deploy with no KV namespace |
| `data/` | Saved inputs for the build |
| `tests/` | Node tests |
