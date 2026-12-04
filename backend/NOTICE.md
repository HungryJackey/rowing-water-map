# Where the code in backend/ comes from

Both sources below were built within our capstone team, with Jackey and Pravaek contributing parts. They were copied here on 24 November 2026 so Rowers for Healthy Watersheds can run the map's data on its own Cloudflare account, without calling the team's earlier sites.

## `pravaek/` — Pravaek V2 (the R4HW water map)

- From Pravaek's handoff package, source snapshot `01bcbafad306131411581291cbfd1be10997db04` (20 November 2026), folder `src/`. Live site at the time: https://r4hw-water-map.riversroots125.chatgpt.site
- Their handoff lists independent hosting as one way to use the code ("Deploy the server, persistence, schedulers and client together").
- Copied: the 19 files their `build.mjs` joins into the server bundle, plus `worker.js` (20 `.js` files in all), `clubs.json` and `regattas-snapshot.json`.
- One change: the contact address in three `User-Agent` headers (`bacteria-alert.js`, `weather.js`, `services.js`) now reads `https://rowersforwater.org` instead of Pravaek's site, so data providers see who is asking.
- Not copied: the map pages, member sign-in, club dashboards, lab-report uploads and their database. The map's "Club scorecard sign-in" button still opens Pravaek's site.

## `rfw/` — Rowers for Water conditions collector

- From `rowers-for-water-main/src/` in the capstone folder, copied 24 November 2026. Live site at the time: https://rowing-conditions-snapshot.riversroots125.chatgpt.site
- Copied unchanged: `worker.js`, `collector.js`, `usgs.js`, `health.js`, `benchmark.js`, `epa.js`, `dcwater.js`, `seed.json`.
- Its README asks collaborators not to set up a replacement for its live site. This copy isn't one: it's part of the team's own handover to R4HW.

## How they run here

`build.mjs` joins Pravaek's files the same way their own build does. A test run on 24 November 2026 checked that the result matches their bundle byte for byte, apart from the contact address. `publish.mjs` runs both backends in a GitHub Actions job and stores the results in Workers KV. Their Cloudflare D1 table and R2 bucket are replaced by the stand-ins in `publish.mjs` (`recordsDB`, `bucketShim`), kept between runs in one KV value.

One deliberate difference: Pravaek's live site checks radar rainfall only for clubs someone has opened in its app. This copy checks every club in one batched NOAA request per region (`refreshRain`), then applies Pravaek's own rain rule and 48-hour hold.
