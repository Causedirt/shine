# Aurora Forecast

A small website that shows the chance of seeing the northern lights from a chosen location, using live NOAA space weather data.

## About the person you're working with
Oskar is a physics student in Lund, Sweden. He is building this project **to learn web development**, so he writes the code himself.

## How to help (important)
- Be direct, no riddles. Give a short explanation of the concept plus the actual code for the current small step straight away. He asks "why" when something is unclear.
- Still keep it to one small step at a time, not whole features at once.
- Review his code when he asks: point out bugs, explain why, and show the fixed code.
- Explain web terms the first time they come up (DOM, fetch, async/await, CORS, etc.).
- Keep it plain: HTML, CSS, and vanilla JavaScript. No frameworks or build tools until he asks.
- Suggest one small next step at a time.

## Project
- Files: `index.html`, `style.css`, `app.js` in one folder; open `index.html` in the browser (or use VS Code Live Server).
- Target: show the aurora chance for a chosen location, plus a Kp forecast chart. Lund is NOT the default. Location: try browser geolocation first, with a city picker as fallback and to change place. Aurora chance comes from a latitude-based formula (auroral oval / geomagnetic latitude), not hand-set per-city thresholds.
- Charts use Chart.js 4.4.1 from the jsDelivr CDN (chosen because it's what he'd use in a job).
- Title: `title.svg`, the word "Shine" in Unbounded 800 converted to outlines with the aurora gradient baked in (no web font is loaded). It's an image because Samsung Internet's forced dark mode recolors CSS text and ignores `color-scheme`. Chart.js is cached by the service worker for offline use.
- Hosted on GitHub Pages: https://causedirt.github.io/shine/ (repo Causedirt/shine). PWA: `manifest.json`, `sw.js`, `icons/`. Bump `CACHE` in `sw.js` when its file list changes.
- Later goal: installable PWA and a Play Store app via PWABuilder (see PLAN.md steps 11-13).

## Data (NOAA SWPC, free, no API key, works from the browser via fetch)
- Kp forecast (verified): `https://services.swpc.noaa.gov/products/noaa-planetary-k-index-forecast.json`
  - Array of objects: `time_tag` (UTC, no "Z"), `kp` (number), `observed` ("observed" | "estimated" | "predicted"), `noaa_scale`.
  - Roughly 10 days of 3-hour steps.
- Real-time solar wind (verified 2026-11-29; the old `/products/solar-wind/*-2-hour.json` URLs are 404):
  - Speed: `https://services.swpc.noaa.gov/json/rtsw/rtsw_wind_1m.json` → `proton_speed` (km/s), `proton_density`
  - Magnetic field: `https://services.swpc.noaa.gov/json/rtsw/rtsw_mag_1m.json` → `bz_gsm` (nT), `bt`
  - Both: arrays of objects, **newest first**, 1-minute steps, last 24 h. `time_tag` is UTC without "Z" (with a "T").
  - Several spacecraft per minute (`source`: SOLAR1, ACE, IMAP); use only entries with `active: true`.
  - Big files (about 2.7 MB and 1.5 MB), so don't fetch them more than every few minutes. CORS is `*`.

- Open-Meteo (free, no key, CORS OK; free tier is non-commercial, check terms before Play Store):
  - Place search: `https://geocoding-api.open-meteo.com/v1/search?name=...` → `results[]` with `name`, `admin1`, `country`, `latitude`, `longitude` (no `results` key when nothing matches).
  - Cloud cover: `https://api.open-meteo.com/v1/forecast?latitude=..&longitude=..&current=cloud_cover` → `current.cloud_cover` (%).

## Domain notes
- Kp runs 0 to 9. Higher means stronger geomagnetic activity, so aurora is visible further south.
- Negative Bz (southward) lets the solar wind couple to Earth's field, which helps aurora.
- Rough guess for Lund: Kp around 6 or more is needed to see aurora low in the north. This is an estimate to refine with real sightings.
- Visibility also needs darkness and clear sky. Sun elevation below about -12 degrees counts as properly dark.
