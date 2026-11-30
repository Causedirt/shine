console.log("I just want to see you Shine");


// Title: draw title.svg onto the canvas in the header.
// A canvas has its own pixel grid. For sharp edges it needs as many pixels as the screen really has:
// devicePixelRatio is screen pixels per CSS pixel (about 3 on many phones).
const titleCanvas = document.getElementById("title");
const titleImage = new Image();

function drawTitle() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(titleCanvas.clientWidth * ratio);    // clientWidth: size set by the CSS
    const height = Math.round(titleCanvas.clientHeight * ratio);
    if (width === 0 || !titleImage.complete) return;
    titleCanvas.width = width;     // setting the size also clears the canvas
    titleCanvas.height = height;
    titleCanvas.getContext("2d").drawImage(titleImage, 0, 0, width, height);
}

titleImage.addEventListener("load", drawTitle);
window.addEventListener("resize", drawTitle);   // the CSS size changes with the screen width
titleImage.src = "title.svg";


// Fetch data

const url = "https://services.swpc.noaa.gov/products/noaa-planetary-k-index-forecast.json"

let kpUpdatedAt = null;   // when Kp last loaded successfully (null = never)

// "20:15" in the user's own time zone
function formatTime(date) {
    return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

async function loadKp() {
    let data;
    try {
        data = await fetchJson(url);
    } catch (err) {
        console.warn("Kp failed:", err.message);
        showKpError();
        return;
    }

    const now = new Date();
    let current = null;

    for (const entry of data) {
        const t = new Date(entry.time_tag.replace(" ", "T") + "Z");
        if (t <= now) {
            current = entry;
        }
    }

    console.log(current);

    if (current) {
        document.getElementById("kp-now").textContent = current.kp.toFixed(2);
        currentKp = current.kp;
    }

    showForecast(data);
    drawChart(data);
    updateChance();   // after drawChart, so the forecast blocks are ready for "best time tonight"

    kpUpdatedAt = now;
    document.getElementById("updated").textContent = "Updated " + formatTime(now);
}

// If we already have data, keep it on screen and say how old it is. Otherwise explain why it's empty.
function showKpError() {
    const updated = document.getElementById("updated");
    if (kpUpdatedAt) {
        updated.textContent = `Couldn't update, showing data from ${formatTime(kpUpdatedAt)}. Trying again in 15 min.`;
    } else {
        document.getElementById("kp-now").textContent = "-";
        updated.textContent = "Couldn't reach NOAA. Trying again in 15 min.";
        document.getElementById("forecast").textContent = "Forecast not available right now.";
    }
}
loadKp();



//  Show Forecast

function showForecast(data) {
    const now = new Date();
    const table = document.createElement("table");

    // Header
    const head = document.createElement("tr");
    for (const title of ["Time", "Kp", "Type"]) {
        const th = document.createElement("th");
        th.textContent = title;
        head.append(th);
    }
    table.append(head);

    // 3-hour blocks
    for (const entry of data) {
        const t = new Date(entry.time_tag.replace(" ", "T") + "Z");
        const end = new Date(t.getTime() + 3 * 60 * 60 * 1000);
        if (end <= now) continue;

        const row = document.createElement("tr");

        const time = document.createElement("td");
        time.textContent = t.toLocaleString([], {
            weekday: "short", hour: "2-digit", minute: "2-digit"
        });

        const kp = document.createElement("td");
        kp.textContent = entry.kp.toFixed(2);

        const type= document.createElement("td");
        type.textContent = entry.observed;

        row.append(time, kp, type);
        table.append(row);
    }

    document.getElementById("forecast").replaceChildren(table);   // replace the old table, don't add another
}



// Chart
Chart.defaults.color = "rgba(230, 236, 255, 0.7)";
Chart.defaults.borderColor = "rgba(255, 255, 255, 0.1)";

let kpChart = null;          // the Chart.js object, kept so we can update it later
let forecastEntries = [];    // the blocks shown in the chart
let blockDarkness = [];      // darkness (0–1) for each block, at the chosen place

// A small Chart.js plugin: tints daylight blocks warm, so the nights stand out
const daylightShading = {
    id: "daylightShading",
    beforeDatasetsDraw(chart) {
        const { ctx, chartArea, scales } = chart;
        if (blockDarkness.length < 2) return;
        const half = (scales.x.getPixelForValue(1) - scales.x.getPixelForValue(0)) / 2;

        ctx.save();
        blockDarkness.forEach((dark, i) => {
            const light = 1 - dark;
            if (light <= 0) return;
            const center = scales.x.getPixelForValue(i);
            ctx.fillStyle = `rgba(255, 210, 140, ${0.10 * light})`;
            ctx.fillRect(center - half, chartArea.top, half * 2, chartArea.bottom - chartArea.top);
        });
        ctx.restore();
    },
};

function kpColor(kp) {
    if (kp >= 5) return "#ff6b6b";  // Storm
    if (kp >= 4) return "#ffd166";  // active
    return "#6dffb0";               // quiet
}

function drawChart(data) {
    const now = new Date();
    const entries = data.filter(entry => {
        const t = new Date(entry.time_tag.replace(" ", "T") + "Z");
        return t.getTime() + 3 * 60 * 60 * 1000 > now;
    });

    const labels = entries.map(entry => {
        const t = new Date(entry.time_tag.replace(" ", "T") + "Z");
        return t.toLocaleString([], { weekday: "short", hour: "2-digit", minute: "2-digit" });
    });
    const values = entries.map(entry => entry.kp);

    forecastEntries = entries;
    if (kpChart) kpChart.destroy();   // on a refresh: remove the old chart before drawing a new one
    kpChart = new Chart(document.getElementById("kp-chart"), {
        type: "bar",
        plugins: [daylightShading],
        data: {
            labels: labels,
            datasets: [
                {
                    label: "Kp",
                    data: values,
                    backgroundColor: values.map(kpColor),
                    yAxisID: "y",
                    order: 1,
                },
                {
                    type: "line",
                    label: "Aurora activity (%)",
                    data: [],               // filled in by updateChanceLine()
                    yAxisID: "yChance",
                    borderColor: "#b388ff",
                    backgroundColor: "#b388ff",
                    pointRadius: 0,
                    tension: 0.3,
                    order: 0,               // draw the line on top of the bars
                },
                {
                    type: "line",
                    label: "Clouds (%)",
                    data: [],               // filled in by updateChanceLine()
                    yAxisID: "yChance",     // shares the 0–100% axis with the chance line
                    borderColor: "rgba(200, 210, 230, 0.6)",
                    backgroundColor: "rgba(200, 210, 230, 0.12)",
                    fill: true,             // shade the area under the line
                    pointRadius: 0,
                    tension: 0.3,
                    order: 2,               // draw behind the bars
                },
            ],
        },
        options: {
            maintainAspectRatio: false,
            interaction: { mode: "index", intersect: false },
            plugins: {
                legend: { display: true },
            },
            scales: {
                y: { min: 0, max: 9, ticks: { stepSize: 1 }, title: { display: true, text: "Kp" } },
                yChance: {
                    position: "right",
                    min: 0,
                    max: 100,
                    grid: { drawOnChartArea: false },
                    ticks: { callback: value => value + "%" },
                },
                x: { grid: { display: false }, ticks: {maxRotation: 0, autoSkip: true } },
            },
        },
    });

    updateChanceLine();
}

// Activity and cloud lines for each forecast block, at the chosen place
function updateChanceLine() {
    if (!kpChart) return;

    // Darkness in the middle of each 3-hour block, for the shading
    blockDarkness = forecastEntries.map(entry => {
        if (!place) return 1;   // no place yet: no shading
        const start = new Date(entry.time_tag.replace(" ", "T") + "Z").getTime();
        const middle = new Date(start + 1.5 * 60 * 60 * 1000);
        return darkness(sunElevation(middle, place.lat, place.lon));
    });

    // Aurora activity at the chosen place (clouds are shown separately)
    kpChart.data.datasets[1].data = forecastEntries.map(entry => {
        if (!place) return null;
        return Math.round(auroraChance(entry.kp, place.lat, place.lon));
    });

    kpChart.data.datasets[2].data = forecastEntries.map(entry => {
        if (!place) return null;
        const start = new Date(entry.time_tag.replace(" ", "T") + "Z").getTime();
        const clouds = blockClouds(start);
        return clouds === null ? null : Math.round(clouds);
    });

    kpChart.update();
}



// Sun and darkness

const DEG = Math.PI / 180;   // multiply degrees by this to get radians

// Sun's elevation above the horizon (degrees). Standard approximation, accurate to about 1°.
function sunElevation(date, lat, lon) {
    // Days since 1 Jan 2000, 12:00 UTC (the J2000 epoch). Months start at 0 in JavaScript!
    const n = (date.getTime() - Date.UTC(2000, 0, 1, 12)) / 86400000;

    // Sun's position along the ecliptic
    const L = 280.460 + 0.9856474 * n;                  // mean longitude (°)
    const g = (357.528 + 0.9856003 * n) * DEG;          // mean anomaly
    const lambda = (L + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) * DEG;
    const eps = (23.439 - 0.0000004 * n) * DEG;         // tilt of Earth's axis

    // Right ascension and declination
    const ra = Math.atan2(Math.cos(eps) * Math.sin(lambda), Math.cos(lambda));
    const dec = Math.asin(Math.sin(eps) * Math.sin(lambda));

    // Hour angle from local sidereal time
    const gmst = 18.697374558 + 24.06570982441908 * n;  // hours
    const hourAngle = (gmst * 15 + lon) * DEG - ra;

    // sin(el) = sin φ sin δ + cos φ cos δ cos H
    const phi = lat * DEG;
    const sinEl = Math.sin(phi) * Math.sin(dec)
                + Math.cos(phi) * Math.cos(dec) * Math.cos(hourAngle);
    return Math.asin(sinEl) / DEG;
}

// 0 = too bright to see aurora (sun above -6°), 1 = properly dark (below -12°), linear in between
function darkness(elev) {
    if (elev >= -6) return 0;
    if (elev <= -12) return 1;
    return (-6 - elev) / 6;
}



// Aurora chance

// Model: the chance is 50% at geomagnetic latitude LAT50_AT_KP0 - LAT50_SHIFT * Kp.
// Fitted to rough rules of thumb: Kiruna (65.6°) ~Kp 1.5, Stockholm (58.0°) ~Kp 5, Lund (55.3°) ~Kp 6.
const MAG_POLE = { lat: 80.8, lon: -72.7 };   // approx. north geomagnetic pole (dipole)
const LAT50_AT_KP0 = 69;     // geomagnetic latitude (°) with a 50% chance at Kp 0
const LAT50_SHIFT = 2.3;     // how many degrees that line moves south per Kp step
const SOFTNESS = 1.5;        // width of the transition (°)

let currentKp = null;

function geomagLat(lat, lon) {
    const r = Math.PI / 180;
    const sinM = Math.sin(lat * r) * Math.sin(MAG_POLE.lat * r)
               + Math.cos(lat * r) * Math.cos(MAG_POLE.lat * r) * Math.cos((lon - MAG_POLE.lon) * r);
    return Math.asin(sinM) / r;
}

function auroraChance(kp, lat, lon) {
    const mlat = Math.abs(geomagLat(lat, lon));   // abs: works for the southern lights too
    const lat50 = LAT50_AT_KP0 - LAT50_SHIFT * kp;
    const d = mlat - lat50;                       // > 0 means you're poleward of the 50% line
    return 100 / (1 + Math.exp(-d / SOFTNESS));
}

// The Kp that gives a 50% activity chance at this place.
// It's the chance formula solved for Kp: mlat = LAT50_AT_KP0 - LAT50_SHIFT * kp
function kpNeeded(lat, lon) {
    const mlat = Math.abs(geomagLat(lat, lon));
    return (LAT50_AT_KP0 - mlat) / LAT50_SHIFT;
}

let cloudCover = null;          // percent, right now, for the current place
let hourlyClouds = new Map();   // UTC timestamp (ms) → cloud cover (%), for the coming days

// On a refresh the old values stay until the new ones arrive (setPlace clears them for a new place)
async function loadClouds(lat, lon) {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}`
              + `&current=cloud_cover&hourly=cloud_cover&forecast_days=4&timezone=GMT`;
    try {
        const data = await fetchJson(url);
        if (place && place.lat === lat && place.lon === lon) {   // ignore if the place changed meanwhile
            cloudCover = data.current.cloud_cover;
            // hourly.time is like "2026-11-29T13:00" in UTC (no "Z"), same idea as NOAA's time_tag
            hourlyClouds = new Map();
            data.hourly.time.forEach((t, i) => {
                hourlyClouds.set(Date.parse(t + "Z"), data.hourly.cloud_cover[i]);
            });
        }
    } catch (err) {
        console.warn("Cloud cover failed:", err.message);
    }
    updateChance();
}

// Average cloud cover over a 3-hour block starting at `start` (ms), or null if unknown
function blockClouds(start) {
    const hour = 60 * 60 * 1000;
    const values = [0, 1, 2]
        .map(h => hourlyClouds.get(start + h * hour))
        .filter(v => v !== undefined);
    if (values.length === 0) return null;
    return values.reduce((sum, v) => sum + v, 0) / values.length;
}

// Visible chance for one forecast block: activity × darkness × clear sky (in %).
// Darkness is taken in the middle of the block. Clouds are null when unknown.
function blockVisibility(entry) {
    const start = new Date(entry.time_tag.replace(" ", "T") + "Z").getTime();
    const middle = new Date(start + 1.5 * 60 * 60 * 1000);
    const activity = auroraChance(entry.kp, place.lat, place.lon);
    const dark = darkness(sunElevation(middle, place.lat, place.lon));
    const clouds = blockClouds(start);
    const clear = clouds === null ? 1 : 1 - clouds / 100;
    return { start, dark, clouds, visible: activity * dark * clear };
}

// The best 3-hour block in the coming night: from now until it gets light again (max 24 h ahead)
function updateBestTime() {
    const el = document.getElementById("best-time");
    if (!place || forecastEntries.length === 0) {
        el.textContent = "";
        return;
    }

    const now = Date.now();
    const night = [];
    for (const entry of forecastEntries) {
        const block = blockVisibility(entry);
        if (block.start > now + 24 * 60 * 60 * 1000) break;
        if (block.dark > 0) {
            night.push(block);
        } else if (night.length > 0) {
            break;   // it was dark and now it's light again: the night is over
        }
    }

    if (night.length === 0) {
        el.textContent = "No dark hours in the next 24 h (midnight sun).";
        return;
    }

    // reduce keeps whichever block has the higher chance so far
    const best = night.reduce((a, b) => (b.visible > a.visible ? b : a));
    const percent = Math.round(best.visible);
    if (percent < 1) {
        el.textContent = "Tonight: very unlikely (under 1% all night).";
        return;
    }

    const end = new Date(best.start + 3 * 60 * 60 * 1000);
    const from = best.start <= now ? "now" : formatTime(new Date(best.start));   // block already started
    const cloudNote = best.clouds === null ? " (clouds unknown)" : "";
    el.textContent = `Best tonight: ${from}–${formatTime(end)} · ${percent}%${cloudNote}`;
}

function updateChance() {
    // Kp needed here: only depends on the place, so show it even before Kp data arrives
    const needEl = document.getElementById("kp-needed");
    if (place === null) {
        needEl.textContent = "";
    } else {
        const need = kpNeeded(place.lat, place.lon);
        if (need <= 0) {
            needEl.textContent = "Aurora possible here at any Kp";
        } else if (need > 9) {
            needEl.textContent = "Needs more than Kp 9 here: extremely rare";
        } else {
            needEl.textContent = `Needed here: about Kp ${Math.round(need)}`;
        }
    }

    updateChanceLine();   // the chart line only needs the place, not the current Kp
    updateSky();
    updateBestTime();

    // Wait until both are known, and say what we're waiting for
    if (place === null || currentKp === null) {
        const missing = [];
        if (place === null) missing.push("your location");
        if (currentKp === null) missing.push("Kp data");
        document.getElementById("chance-details").textContent = `Waiting for ${missing.join(" and ")}…`;
        return;
    }

    const activity = auroraChance(currentKp, place.lat, place.lon);
    const elev = sunElevation(new Date(), place.lat, place.lon);
    let visible = activity * darkness(elev);
    let details = `Activity ${Math.round(activity)}% · Sun ${Math.round(elev)}°`;

    if (cloudCover !== null) {
        visible = visible * (1 - cloudCover / 100);
        details += ` · Clouds ${cloudCover}%`;
    } else {
        details += " · Clouds unknown";
    }

    document.getElementById("aurora-chance").textContent = `${Math.round(visible)}%`;
    document.getElementById("chance-details").textContent = details;
}



// Sky background

// Sky colors at different sun elevations (degrees), as [r, g, b]
const SKY = [
    { elev: -12, top: [5, 8, 22],     mid: [8, 18, 42],     bottom: [11, 29, 58] },    // night
    { elev: -4,  top: [20, 36, 80],   mid: [90, 70, 120],   bottom: [214, 128, 96] },  // twilight
    { elev: 8,   top: [62, 130, 210], mid: [110, 170, 230], bottom: [170, 210, 240] }, // day
];

// Linear interpolation between two colors: f = 0 gives a, f = 1 gives b
function mix(a, b, f) {
    return a.map((v, i) => Math.round(v + (b[i] - v) * f));
}

function skyColors(elev) {
    const first = SKY[0];
    const last = SKY[SKY.length - 1];
    if (elev <= first.elev) return first;
    if (elev >= last.elev) return last;

    for (let i = 0; i < SKY.length - 1; i++) {
        const a = SKY[i];
        const b = SKY[i + 1];
        if (elev <= b.elev) {
            const f = (elev - a.elev) / (b.elev - a.elev);
            return {
                top: mix(a.top, b.top, f),
                mid: mix(a.mid, b.mid, f),
                bottom: mix(a.bottom, b.bottom, f),
            };
        }
    }
}

// Scatter random stars as small circles, spread over 4 SVG layers.
// Layer 0 shines steadily; layers 1–3 twinkle, each at its own speed (set in style.css).
// Animating a few whole layers is much cheaper than animating 200 separate stars.
function makeStars(count) {
    const ns = "http://www.w3.org/2000/svg";   // SVG elements need their own "namespace"
    const layers = [];
    for (let l = 0; l < 4; l++) {
        const svg = document.createElementNS(ns, "svg");
        if (l > 0) svg.classList.add("twinkle", `twinkle-${l}`);
        layers.push(svg);
        document.getElementById("sky-stars").append(svg);
    }

    for (let i = 0; i < count; i++) {
        const svg = layers[Math.floor(Math.random() * layers.length)];   // random layer
        const star = document.createElementNS(ns, "circle");
        star.setAttribute("cx", `${Math.random() * 100}%`);
        star.setAttribute("cy", `${Math.random() * 100}%`);
        star.setAttribute("r", 0.4 + Math.random() * 1.2);
        star.setAttribute("fill", "white");
        star.setAttribute("opacity", 0.3 + Math.random() * 0.7);
        svg.append(star);
    }
}

// Draw the sky for given conditions. Try it in the Console, e.g.
// renderSky({ elev: 20, activity: 0, clouds: 40 })   or   renderSky({ elev: -20, activity: 90, clouds: 0 })
function renderSky({ elev, activity, clouds }) {
    const sky = document.getElementById("sky");
    const dark = darkness(elev);

    // Under heavy cloud by day, the blue sky turns a duller grey-blue
    const c = skyColors(elev);
    const overcast = Math.max(0, (clouds - 40) / 60) * 0.6 * (1 - dark);   // 0 below 40% cover, up to 0.6
    const grey = [112, 126, 148];
    sky.style.setProperty("--sky-top", `rgb(${mix(c.top, grey, overcast)})`);
    sky.style.setProperty("--sky-mid", `rgb(${mix(c.mid, grey, overcast)})`);
    sky.style.setProperty("--sky-bottom", `rgb(${mix(c.bottom, grey, overcast)})`);
    const clear = 1 - clouds / 100;
    const auroraStrength = Math.min(Math.max((activity - 20) / 60, 0), 1);   // 0 below 20%, 1 above 80%

    // Stars: fewer with more clouds, but never zero, so some always peek through the cracks
    document.getElementById("sky-stars").style.opacity = dark * (0.3 + 0.7 * clear);

    // Clouds block the aurora: dimmer the more clouds there are (a faint glow still shows through)
    const auroraOpacity = dark * auroraStrength * (1 - 0.85 * clouds / 100);
    document.getElementById("sky-aurora").style.opacity = auroraOpacity;
    setAuroraRunning(auroraOpacity > 0);

    // Clouds: one soft noise layer. Cloud cover moves the threshold, so more cover = more of
    // the noise becomes cloud. Color by day: soft white for a few clouds, blue-grey when overcast
    // (real overcast skies are grey, not white). At night: a light sky-blue tint.
    const dayCloud = mix([236, 241, 248], [165, 176, 194], clouds / 100);
    const cloudColor = mix(dayCloud, [150, 170, 235], dark).map(v => (v / 255).toFixed(3));
    // -2: clear sky, -1: maximum. Stopping at -1 means the thinnest parts of the noise never
    // become cloud, so even at 100% cover there are always some cracks of sky showing through.
    // The square root makes it rise quickly at low cover and level off toward 100%.
    const amount = -2 + 1.0 * Math.sqrt(clouds / 100);
    document.getElementById("cloud-matrix").setAttribute("values",
        `0 0 0 0 ${cloudColor[0]}  0 0 0 0 ${cloudColor[1]}  0 0 0 0 ${cloudColor[2]}  0 0 0 3.2 ${amount}`);
    document.getElementById("sky-clouds").style.opacity = clouds > 2 ? 0.6 - 0.05 * dark : 0;

    // Landscape colors: from daylight greens and blues to night silhouettes
    const land = {
        "--land-far":     mix([96, 128, 150], [24, 36, 79], dark),
        "--land-near":    mix([38, 62, 52], [8, 14, 32], dark),
        "--water-top":    mix([140, 185, 225], [30, 50, 110], dark),
        "--water-bottom": mix([80, 130, 180], [14, 24, 60], dark),
    };
    for (const [name, rgb] of Object.entries(land)) {
        sky.style.setProperty(name, `rgb(${rgb})`);
    }
    sky.style.setProperty("--shimmer", `rgba(${mix([255, 255, 255], [170, 190, 255], dark)}, 0.3)`);
}


// Aurora animation: curtains of thin vertical rays along slowly waving curves

const auroraCanvas = document.getElementById("sky-aurora");
const auroraCtx = auroraCanvas.getContext("2d");
let auroraRunning = false;
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// One ray, drawn once and reused. From the bottom up: a thin pink fringe, a bright
// white-green edge, green fading upward, then purple, then nothing.
const raySprite = document.createElement("canvas");
raySprite.width = 1;
raySprite.height = 256;
{
    const g = raySprite.getContext("2d");
    const grad = g.createLinearGradient(0, 256, 0, 0);   // from bottom to top
    grad.addColorStop(0,     "rgba(255, 110, 200, 0)");
    grad.addColorStop(0.015, "rgba(255, 110, 200, 0.55)");
    grad.addColorStop(0.04,  "rgba(210, 255, 225, 1)");
    grad.addColorStop(0.12,  "rgba(90, 255, 160, 0.9)");
    grad.addColorStop(0.45,  "rgba(50, 230, 140, 0.45)");
    grad.addColorStop(0.75,  "rgba(160, 90, 255, 0.25)");
    grad.addColorStop(1,     "rgba(160, 90, 255, 0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 1, 256);
}

// Performance settings
const AURORA_RES = 4;      // draw at 1/4 of the screen size; stretching it up softens it for free
const AURORA_FPS = 30;     // the aurora moves slowly, 30 frames per second is plenty
let lastAuroraFrame = 0;

// Small canvases for the glow ("bloom"): shrink the aurora into them, then stretch it back
// on top of itself. A stretched tiny image is blurry, which looks like a halo, and is very cheap.
const glowSmall = document.createElement("canvas");
const glowBig = document.createElement("canvas");

function resizeAurora() {
    auroraCanvas.width = Math.ceil(window.innerWidth / AURORA_RES);
    auroraCanvas.height = Math.ceil(window.innerHeight / AURORA_RES);
    glowSmall.width = Math.ceil(auroraCanvas.width / 3);    // tight halo
    glowSmall.height = Math.ceil(auroraCanvas.height / 3);
    glowBig.width = Math.ceil(auroraCanvas.width / 10);     // wide halo
    glowBig.height = Math.ceil(auroraCanvas.height / 10);
    // Resizing clears the canvas; without the animation loop we must redraw it ourselves
    if (auroraRunning && reduceMotion) drawAurora(performance.now());
}

function addGlow(glowCanvas, strength) {
    const g = glowCanvas.getContext("2d");
    g.clearRect(0, 0, glowCanvas.width, glowCanvas.height);
    g.drawImage(auroraCanvas, 0, 0, glowCanvas.width, glowCanvas.height);    // shrink
    auroraCtx.globalAlpha = strength;
    auroraCtx.drawImage(glowCanvas, 0, 0, auroraCanvas.width, auroraCanvas.height);   // stretch back
    auroraCtx.globalAlpha = 1;
}

function drawAurora(time) {
    // Schedule the next frame first, then skip this one if it comes too soon after the last
    if (auroraRunning && !reduceMotion) {
        requestAnimationFrame(drawAurora);
        if (time - lastAuroraFrame < 1000 / AURORA_FPS) return;
    }
    lastAuroraFrame = time;

    const W = auroraCanvas.width;
    const H = auroraCanvas.height;
    const t = time / 1000;   // seconds
    const scale = AURORA_RES / 2;   // keeps the wave shapes the same as at half resolution

    auroraCtx.clearRect(0, 0, W, H);
    auroraCtx.globalCompositeOperation = "lighter";   // overlapping light adds up, like real light

    // A broad, softly pulsing green glow behind the curtains: lights up the sky around them
    const pulse = 0.85 + 0.15 * Math.sin(t * 0.5);
    const glow = auroraCtx.createRadialGradient(W * 0.5, H * 0.4, 0, W * 0.5, H * 0.4, W * 0.6);
    glow.addColorStop(0, `rgba(60, 255, 150, ${0.22 * pulse})`);
    glow.addColorStop(0.5, `rgba(60, 220, 160, ${0.08 * pulse})`);
    glow.addColorStop(1, "rgba(60, 220, 160, 0)");
    auroraCtx.fillStyle = glow;
    auroraCtx.fillRect(0, 0, W, H);

    for (let band = 0; band < 2; band++) {
        for (let x = 0; x < W; x += 1.25) {
            const xs = x * scale;
            // Bottom edge of the curtain: a few slow waves added together
            const base = H * (0.42 + band * 0.08
                + 0.07 * Math.sin(xs * 0.006 + t * 0.15 + band * 2)
                + 0.03 * Math.sin(xs * 0.019 - t * 0.27 + band));
            // Ray height and brightness vary along the curtain and flicker slowly
            const height = H * (0.2 + 0.2 * (0.5 + 0.5 * Math.sin(xs * 0.013 + t * 0.4 + band * 3)));
            const bright = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(xs * 0.045 + t * 0.9 + band * 5), 2);

            auroraCtx.globalAlpha = bright * (band === 0 ? 0.9 : 0.6);
            auroraCtx.drawImage(raySprite, x, base - height, 1.5, height);   // a bit wider than the step: rays overlap
        }
    }
    auroraCtx.globalAlpha = 1;

    // The halos that make it radiate (replaces the slow CSS drop-shadows)
    addGlow(glowSmall, 0.7);
    addGlow(glowBig, 0.6);
}

function setAuroraRunning(on) {
    if (on && !auroraRunning) {
        auroraRunning = true;
        requestAnimationFrame(drawAurora);
    } else if (!on) {
        auroraRunning = false;   // stops the loop, so it uses no battery when hidden
    }
}

resizeAurora();
window.addEventListener("resize", resizeAurora);

// Real conditions right now at the chosen place
function updateSky() {
    if (!place) return;   // keep the default night sky until we know where
    const elev = sunElevation(new Date(), place.lat, place.lon);
    const activity = currentKp === null ? 0 : auroraChance(currentKp, place.lat, place.lon);
    const clouds = cloudCover === null ? 0 : cloudCover;
    renderSky({ elev, activity, clouds });
}

makeStars(200);



// Location

let place = null;   // { name, lat, lon }

// geolocation
function getPosition() {
    return new Promise((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {timeout: 10000 });
    });
}

function setPlace(name, lat, lon) {
    place = { name, lat, lon };
    document.getElementById("location").textContent = `${name} (${lat.toFixed(2)}°, ${lon.toFixed(2)}°)`;
    cloudCover = null;           // the old place's clouds don't apply here
    hourlyClouds = new Map();
    loadClouds(lat, lon);
    updateChance();
}

async function useMyLocation() {
    document.getElementById("location").textContent = "Finding your location...";
    try {
        const pos = await getPosition();
        setPlace("My location", pos.coords.latitude, pos.coords.longitude);
    } catch (err) {
        console.warn("Geolocation failed:", err.message);
        document.getElementById("location").textContent = "Location not available, search for a place below.";
    }
}

// Place search
const GEOCODE_URL = "https://geocoding-api.open-meteo.com/v1/search";

async function searchPlaces(query) {
    const url = `${GEOCODE_URL}?name=${encodeURIComponent(query)}&count=5&language=en&format=json`;
    const data = await fetchJson(url);
    return data.results || [];
}

// A single line of text in the results list
function showSearchMessage(text) {
    const li = document.createElement("li");
    li.textContent = text;
    document.getElementById("search-results").replaceChildren(li);
}

function showResults(results) {
    const list = document.getElementById("search-results");
    list.replaceChildren();

    if (results.length === 0) {
        showSearchMessage("No places found.");
        return;
    }

    for (const r of results) {
        const li = document.createElement("li");
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = [r.name, r.admin1, r.country].filter(Boolean).join(", ");
        button.addEventListener("click", () => {
            setPlace(r.name, r.latitude, r.longitude);
            list.replaceChildren();
        });
        li.append(button);
        list.append(li);
    }
}

document.getElementById("search-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const query = document.getElementById("search-input").value.trim();
    if (!query) return;

    showSearchMessage("Searching…");
    try {
        showResults(await searchPlaces(query));
    } catch (err) {
        console.warn("Search failed", err.message);
        showSearchMessage("Search failed. Check your connection and try again.");   // not "No places found": that would be a lie
    }
});

document.getElementById("gps-button").addEventListener("click", useMyLocation);

useMyLocation();



// Solar wind and Bz, measured by spacecraft about 1.5 million km toward the Sun.
// The solar wind takes roughly 30–60 minutes from there to Earth, so this is a short-term forecast.

const WIND_URL = "https://services.swpc.noaa.gov/json/rtsw/rtsw_wind_1m.json";
const MAG_URL = "https://services.swpc.noaa.gov/json/rtsw/rtsw_mag_1m.json";

// fetch only rejects when there's no answer at all. A "404 Not Found" still counts as an answer,
// so check response.ok (true for status 200–299) and turn anything else into an error ourselves.
async function fetchJson(url) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${response.status} from ${url}`);
    return response.json();
}

// The feeds list several spacecraft per minute, newest first. The "active" one is the one NOAA trusts
// right now. find() returns the first match, which is the newest.
function newestActive(data, field) {
    return data.find(entry => entry.active && entry[field] !== null);
}

// Each returns [level, note]. The level picks the color class in style.css.
function speedLevel(speed) {
    if (speed > 600) return ["strong", "Fast: a strong push on Earth's magnetic field"];
    if (speed >= 450) return ["good", "Faster than normal"];
    return ["quiet", "Normal, calm solar wind"];
}

function bzLevel(bz) {
    if (bz < -5) return ["strong", "Strongly south: great for aurora"];
    if (bz < 0) return ["good", "South: lets energy in, helps aurora"];
    return ["quiet", "North: blocks most of the energy"];
}

function showStat(id, text, [level, note]) {
    const el = document.getElementById(id);
    el.textContent = text;
    el.className = `big level-${level}`;
    document.getElementById(`${id}-note`).textContent = note;
}

function utcTime(timeTag) {
    return new Date(timeTag + "Z");   // these time_tags already have the "T", just add "Z"
}

// Whether each value has been shown at least once. On a failed refresh we keep the old value.
let speedShown = false;
let bzShown = false;
let windMeasured = null;   // time of the latest successful reading

async function loadSolarWind() {
    // Download both at the same time. allSettled waits for both and never throws:
    // each result is { status: "fulfilled", value } or { status: "rejected", reason }.
    // So if one feed fails, we can still show the other.
    const [wind, mag] = await Promise.allSettled([fetchJson(WIND_URL), fetchJson(MAG_URL)]);
    let failed = false;

    const speedEntry = wind.status === "fulfilled" ? newestActive(wind.value, "proton_speed") : null;
    if (speedEntry) {
        const speed = speedEntry.proton_speed;
        showStat("wind-speed", `${Math.round(speed)} km/s`, speedLevel(speed));
        speedShown = true;
        windMeasured = utcTime(speedEntry.time_tag);
    } else {
        console.warn("Solar wind speed failed:", wind.reason?.message || "no active entry");
        failed = true;
        if (!speedShown) showStat("wind-speed", "-", ["quiet", "Not available right now"]);
    }

    const bzEntry = mag.status === "fulfilled" ? newestActive(mag.value, "bz_gsm") : null;
    if (bzEntry) {
        const bz = bzEntry.bz_gsm;
        const sign = bz > 0 ? "+" : "";   // show "+3.0" so north/south is obvious
        showStat("wind-bz", `${sign}${bz.toFixed(1)} nT`, bzLevel(bz));
        bzShown = true;
        if (!speedEntry) windMeasured = utcTime(bzEntry.time_tag);
    } else {
        console.warn("Bz failed:", mag.reason?.message || "no active entry");
        failed = true;
        if (!bzShown) showStat("wind-bz", "-", ["quiet", "Not available right now"]);
    }

    let text;
    if (!windMeasured) {
        text = "Couldn't reach NOAA's solar wind data. Trying again in 15 min.";
    } else if (failed) {
        text = `Couldn't fully update, showing data from ${formatTime(windMeasured)}. Trying again in 15 min.`;
    } else {
        text = `Measured ${formatTime(windMeasured)}, reaches Earth in about 30–60 min`;
    }
    document.getElementById("wind-updated").textContent = text;
}

loadSolarWind();



// Auto-refresh

const MINUTE = 60 * 1000;   // setInterval counts in milliseconds

let lastRefresh = Date.now();   // when we last downloaded data (the first load happens above)

// Fetch new data: Kp from NOAA, clouds from Open-Meteo
function refreshData() {
    lastRefresh = Date.now();
    loadKp();
    loadSolarWind();
    if (place) loadClouds(place.lat, place.lon);
}

// Every minute: just recalculate (sun position, sky, chance). No downloads, so it's cheap.
setInterval(updateChance, MINUTE);

// Every 15 minutes: download fresh data (NOAA updates every few hours anyway, so be polite)
setInterval(refreshData, 15 * MINUTE);

// Installable app: register the service worker (sw.js). Old browsers without support just skip it.
if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("sw.js").catch((err) => {
        console.warn("Service worker failed:", err.message);
    });
}

// Install button. Chrome/Edge fire "beforeinstallprompt" when the app can be installed and isn't yet.
// We keep that event and show our own button; clicking it opens the browser's install dialog.
// Browsers without this event (Safari, Firefox) never fire it, so the button just stays hidden.
const installButton = document.getElementById("install-button");
let installPrompt = null;

window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();      // don't show Chrome's own little install bar, we have a button
    installPrompt = event;
    installButton.hidden = false;
});

installButton.addEventListener("click", async () => {
    if (!installPrompt) return;
    installPrompt.prompt();                      // the browser's "Install Shine?" dialog
    const { outcome } = await installPrompt.userChoice;   // "accepted" or "dismissed"
    console.log("Install:", outcome);
    installPrompt = null;                        // each event can only be used once
    installButton.hidden = true;
});

// Installed (by our button or from the browser menu): no need for the button any more
window.addEventListener("appinstalled", () => {
    installPrompt = null;
    installButton.hidden = true;
});

// Browsers slow timers down in hidden tabs. When the user comes back, update straight away
// (but only if the data is more than 5 minutes old, so quick tab switches don't re-download).
document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible") return;
    updateChance();
    if (Date.now() - lastRefresh > 5 * MINUTE) refreshData();
});