# Learning plan

Do these in order. Each step is small and works on its own.

1. **Page skeleton.** `index.html` with a title, a heading, and empty areas for the numbers. Link `style.css` and `app.js`.
2. **Fetch one thing.** In `app.js`, use `fetch` to get the Kp forecast URL and `console.log` it. Learn `async/await` and the browser dev tools (F12, Console and Network tabs).
3. **Show the current Kp.** Find the entry for "now" in the array and put it on the page (`document.getElementById`, `textContent`).
4. **Style it.** A dark, night-sky look with CSS: colors, a card, flexbox or grid.
5. **A table or list of the forecast.** Loop over the data and build rows. Convert UTC times to local time.
6. **A chart.** Try the `<canvas>` element, or a small library like Chart.js.
7. **Location.** Try browser geolocation first; a `<select>` with a few cities as fallback and to change place.
8. **Aurora chance.** Turn Kp plus the location's geomagnetic latitude into a percentage (auroral oval edge vs. Kp), and say why you chose the formula.
9. **Solar wind and Bz.** Fetch the other two feeds and handle the case where they fail.
10. **Polish.** Auto-refresh every few minutes, mobile layout, error messages.
11. **Host it.** Put the site on GitHub Pages (free, and gives HTTPS, which the next steps need).
12. **Make it installable (PWA).** Add `manifest.json` with name, icons and colors, then a simple service worker (`sw.js`) that caches the files so the app opens offline.
13. **Play Store.** Package the hosted site with PWABuilder (Trusted Web Activity), add the generated `assetlinks.json` to the site, write a short privacy policy page, and publish through a closed test.

## Stretch ideas
- Darkness check and dynamic sky background from the sun's elevation at the chosen location.
- Cloud cover from a weather API.
- Push notification when the chance is high at the user's place (uses the service worker from step 12). Needs a small server, since GitHub Pages can't run code: Web Push + a free Cloudflare Worker with a cron timer that stores subscriptions (with locations rounded to ~10 km), checks Kp, clouds and darkness, and pushes at most once per night above a threshold (e.g. 30%). Steps: permission + test notification → Worker storing subscriptions → send a push → cron + aurora check. Mention stored locations in the privacy policy.
- Light pollution: a "City / Suburbs / Dark countryside" selector that shifts the 50% line (city ≈ +1 Kp needed, suburbs ≈ +0.5). Real data (World Atlas of night sky brightness) has no simple free API.
