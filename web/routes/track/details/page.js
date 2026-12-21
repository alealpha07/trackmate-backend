import { api, currentUser, formatNumber, isDarkTheme, onSystemThemeChange, t } from "/web/lib/common.js";
import { personRow } from "/web/lib/components/person-row/person-row.js";
import { toast } from "/web/lib/dialogs.js";
import { ICONS } from "/web/lib/icons.js";
import { boundsOf, ButtonControl, createMap, cssVar, lengthKm, lineCoordinates, maplibregl, pinElement } from "/web/lib/map.js";
import { formatDate, formatTime, leaveTrack, showTrackVehicle } from "/web/lib/tracks.js";
import { profileUrl, query, trackUrl } from "/web/lib/urls.js";

const { Chart } = window;
const trackId = query("id");
const main = document.querySelector("main");
const peopleSelect = document.getElementById("people");
const travelSelect = document.getElementById("travel-select");
const mapSlot = document.getElementById("speed-map-slot");
const mapSection = document.getElementById("speed-map-section");
const mapFrame = document.getElementById("speed-map-frame");
const legend = document.getElementById("speed-legend");

// the app's ColorTemplate.MATERIAL_COLORS
const BAR_COLORS = ["#2ecc71", "#f1c40f", "#e74c3c", "#3498db"];
const MOTOR_VEHICLES = ["car", "motorcycle"];
const MAP_HANDLERS = ["dragPan", "scrollZoom", "boxZoom", "dragRotate", "keyboard", "doubleClickZoom", "touchZoomRotate", "touchPitch"];
const EMPTY = { type: "FeatureCollection", features: [] };

let details = null;
let userId = null;
let length = null;
let allTravels = [];
let vehicle = null;
let shownTravels = [];
let personTravels = [];
let travelId = null;
let points = [];
let bounds = null;
let speedMap = null;
let endpoints = [];
let fullscreen = false;
const charts = {};

const trackQuery = (forVehicle) => `id=${encodeURIComponent(trackId)}${forVehicle ? `&vehicle=${forVehicle}` : ""}`;

function text(id, value) {
    document.getElementById(id).textContent = value;
}

function showHeader(shown) {
    text("track-name", shown.name);
    document.title = `TrackMate · ${shown.name}`;
    if (shown.vehicle) showTrackVehicle(document.getElementById("track-vehicle"), shown.vehicle);
    text("track-length", length == null ? t("track.lengthMissing") : t("track.length", formatNumber(length, 2)));
    text("travel-count", t("details.travelCount", shown.travelCount));
}

async function loadLength() {
    try {
        const file = await api("GET", `/track/file?id=${details.id}`);
        if (file.track?.length > 1) length = lengthKm(lineCoordinates(file.track));
    } catch {}
    text("track-length", length == null ? t("track.lengthMissing") : t("track.length", formatNumber(length, 2)));
}

// like the app's vehicle chips: only car and motorcycle may travel each other's tracks
function showChips(trackVehicle) {
    if (!MOTOR_VEHICLES.includes(trackVehicle)) return;
    const group = document.getElementById("vehicle-chips");
    group.replaceChildren(...MOTOR_VEHICLES.map((id) => {
        const chip = document.createElement("label");
        chip.className = "chip";
        const radio = document.createElement("input");
        radio.type = "radio";
        radio.name = "vehicle";
        radio.value = id;
        radio.checked = id === trackVehicle;
        radio.addEventListener("change", () => showVehicle(id));
        chip.append(radio);
        chip.insertAdjacentHTML("beforeend", ICONS[id]);
        chip.append(t(`vehicle.${id}`));
        return chip;
    }));
    group.hidden = false;
}

function showVehicle(shown) {
    vehicle = shown;
    loadDetails(shown);
    loadLeaderboard(shown);
    shownTravels = allTravels.filter((travel) => shown == null || travel.vehicle === shown);
    drawSpeedChart();
    showPeople();
}

// a late answer for a vehicle that is no longer picked is dropped
async function loadDetails(forVehicle) {
    try {
        const shown = await api("GET", `/track/details?${trackQuery(forVehicle)}`);
        if (forVehicle === vehicle) showHeader(shown);
    } catch {}
}

async function loadLeaderboard(forVehicle) {
    let rows;
    try {
        rows = await api("GET", `/track/leaderboard?${trackQuery(forVehicle)}`);
    } catch {
        return;
    }
    if (forVehicle !== vehicle) return;
    document.getElementById("leaderboard").replaceChildren(...rows.map((row) => {
        const time = Object.assign(document.createElement("span"), { className: "time", textContent: formatTime(row.time) });
        return personRow({ userId: row.userId, name: row.name, href: profileUrl(row.userId), children: [time] });
    }));
}

// the app writes each value above its bar or point
function valueLabels(format) {
    return {
        id: "valueLabels",
        afterDatasetsDraw(chart) {
            const { ctx } = chart;
            const values = chart.data.datasets[0].data;
            ctx.save();
            ctx.fillStyle = cssVar("--text");
            ctx.font = `13px ${cssVar("--font")}`;
            ctx.textAlign = "center";
            ctx.textBaseline = "bottom";
            chart.getDatasetMeta(0).data.forEach((element, i) => ctx.fillText(format(values[i]), element.x, element.y - 8));
            ctx.restore();
        },
    };
}

function drawChart(id, config) {
    const canvas = document.getElementById(id);
    charts[id]?.destroy();
    delete charts[id];
    canvas.hidden = !config;
    canvas.nextElementSibling.hidden = Boolean(config);
    if (!config) return;
    Chart.defaults.font.family = cssVar("--font");
    Chart.defaults.color = cssVar("--text");
    charts[id] = new Chart(canvas, config);
}

function drawSpeedChart() {
    if (!shownTravels.length) return drawChart("speed-chart", null);
    const mine = shownTravels.filter((travel) => travel.userId === userId);
    const best = (travels, key) => Math.max(0, ...travels.map((travel) => travel[key]));
    drawChart("speed-chart", {
        type: "bar",
        data: {
            labels: [t("details.myMaxSpeed"), t("details.globalMaxSpeed"), t("details.myAvgSpeed"), t("details.globalAvgSpeed")],
            datasets: [{
                label: t("details.speedComparison"),
                data: [best(mine, "maxSpeed"), best(shownTravels, "maxSpeed"), best(mine, "averageSpeed"), best(shownTravels, "averageSpeed")],
                backgroundColor: BAR_COLORS,
            }],
        },
        options: {
            maintainAspectRatio: false,
            layout: { padding: { top: 24 } },
            plugins: {
                legend: { display: false },
                tooltip: { callbacks: { label: (item) => t("speed.kmh", formatNumber(item.raw, 2)) } },
            },
            scales: {
                x: { grid: { display: false }, ticks: { maxRotation: 20, minRotation: 20 } },
                // bars from 0, or small differences look huge
                y: { beginAtZero: true, grid: { color: cssVar("--divider") }, ticks: { callback: (value) => t("speed.kmh", formatNumber(value)) } },
            },
        },
        plugins: [valueLabels((value) => formatNumber(value, 2))],
    });
}

function drawTimeChart() {
    if (!personTravels.length) return drawChart("time-chart", null);
    const line = isDarkTheme() ? "#64b5f6" : "#0000ff";
    drawChart("time-chart", {
        type: "line",
        data: {
            labels: personTravels.map((travel) => formatDate(travel.dateTime)),
            datasets: [{
                label: t("details.time"),
                data: personTravels.map((travel) => travel.time),
                borderColor: line,
                backgroundColor: `${line}33`,
                pointBackgroundColor: "#fff",
                pointBorderColor: line,
                pointBorderWidth: 3,
                pointRadius: 6,
                borderWidth: 2,
                fill: true,
            }],
        },
        options: {
            maintainAspectRatio: false,
            layout: { padding: { top: 24, right: 24 } },
            plugins: {
                legend: { position: "bottom", align: "start", labels: { boxWidth: 12 } },
                tooltip: { callbacks: { label: (item) => `${item.dataset.label}: ${formatTime(item.raw)}` } },
            },
            scales: {
                // a lone travel sits in the middle, as in the app
                x: { grid: { display: false }, offset: personTravels.length === 1 },
                y: { grid: { color: cssVar("--divider") }, ticks: { callback: (value) => formatTime(value) } },
            },
        },
        plugins: [valueLabels(formatTime)],
    });
}

// owner first, then you, then by name, as in the app
function showPeople() {
    const names = new Map(shownTravels.map((travel) => [travel.userId, travel.username ?? t("details.unknownUser", travel.userId)]));
    const ownerId = details.ownerId;
    const ids = [...names.keys()].sort((a, b) => (a !== ownerId) - (b !== ownerId) || (a !== userId) - (b !== userId)
        || names.get(a).toLowerCase().localeCompare(names.get(b).toLowerCase()));
    peopleSelect.replaceChildren(...ids.map((id) => {
        const tags = [id === ownerId && t("details.tagOwner"), id === userId && t("details.tagYou")].filter(Boolean);
        return new Option(tags.length ? `${names.get(id)} (${tags.join(", ")})` : names.get(id), id);
    }));
    document.getElementById("people-section").hidden = !ids.length;
    showPerson(ids[0] ?? null);
}

function showPerson(id) {
    personTravels = shownTravels.filter((travel) => travel.userId === id).sort((a, b) => new Date(a.dateTime) - new Date(b.dateTime));
    drawTimeChart();
    const newest = personTravels.toReversed();
    travelSelect.replaceChildren(...newest.map((travel) => new Option(`${formatDate(travel.dateTime)} - ${formatTime(travel.time)}`, travel.id)));
    travelSelect.disabled = !newest.length;
    travelId = null;
    if (newest.length) loadTravel(newest[0].id);
    else renderSpeedMap([]);
}

async function loadTravel(id) {
    if (id === travelId) return;
    travelId = id;
    let loaded = [];
    try {
        loaded = (await api("GET", `/track/travel/file?id=${id}`)).track ?? [];
    } catch {}
    if (id === travelId) renderSpeedMap(loaded);
}

function speedStops() {
    // the slowest end shows on light and dark maps
    return [isDarkTheme() ? "#ffffff" : "#000000", "#2196f3", "#4caf50", "#f44336"];
}

function speedColor(fraction, stops) {
    const scaled = Math.min(Math.max(fraction, 0), 1) * (stops.length - 1);
    const index = Math.min(Math.floor(scaled), stops.length - 2);
    const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    const from = rgb(stops[index]);
    const to = rgb(stops[index + 1]);
    return `rgb(${from.map((value, i) => Math.round(value + (to[i] - value) * (scaled - index))).join(", ")})`;
}

function speedGradient(coordinates, colors) {
    const total = lengthKm(coordinates);
    if (!total) return colors[0];
    const gradient = ["interpolate", ["linear"], ["line-progress"]];
    let walked = 0;
    let last = -1;
    coordinates.forEach((at, i) => {
        if (i) walked += lengthKm([coordinates[i - 1], at]);
        // line-progress stops must rise strictly, so points that did not move add nothing
        const progress = Math.min(walked / total, 1);
        if (progress <= last) return;
        gradient.push(progress, colors[i]);
        last = progress;
    });
    return gradient;
}

const fullscreenControl = new ButtonControl("fullscreen-control", t("map.fullscreenOpen"), ICONS.fullscreen, () => {
    if (fullscreen) history.back();
    else setFullscreen(true);
});
const zoomControl = new maplibregl.NavigationControl({ showCompass: false });

function ensureMap() {
    if (speedMap) return;
    ({ map: speedMap } = createMap({
        container: "speed-map",
        controls: false,
        // one line with a gradient: per-segment features vanish when zoomed out, as the tiler drops anything under its tolerance
        sources: { speed: { type: "geojson", data: EMPTY, lineMetrics: true } },
        layers: [{
            id: "speed", type: "line", source: "speed",
            layout: { "line-cap": "round", "line-join": "round" },
            paint: { "line-width": 5 },
        }],
    }));
    speedMap.addControl(fullscreenControl, "top-right");
    setInteractive(false);
}

// still in the page so scrolling never gets caught, like the app
function setInteractive(on) {
    for (const handler of MAP_HANDLERS) speedMap[handler][on ? "enable" : "disable"]();
}

function fitTrack() {
    // clears the fullscreen button on the right and the credits at the bottom
    if (bounds) speedMap.fitBounds(bounds, { padding: { top: 40, right: 64, bottom: 64, left: 40 }, maxZoom: 16, duration: 0 });
}

function setSpeedData(data, gradient) {
    const apply = () => {
        if (gradient) speedMap.setPaintProperty("speed", "line-gradient", gradient);
        speedMap.getSource("speed").setData(data);
    };
    if (speedMap.getSource("speed")) apply();
    else speedMap.once("load", apply);
}

function renderSpeedMap(shown) {
    points = shown;
    const hasTrack = points.length > 1;
    mapFrame.hidden = !hasTrack && !fullscreen;
    legend.hidden = !hasTrack;
    endpoints.forEach((marker) => marker.remove());
    endpoints = [];
    if (!hasTrack) {
        bounds = null;
        if (speedMap) setSpeedData(EMPTY);
        return;
    }
    ensureMap();
    speedMap.resize();

    const speeds = points.map((point) => point.speed ?? 0);
    const min = speeds.reduce((a, b) => Math.min(a, b));
    const max = speeds.reduce((a, b) => Math.max(a, b));
    const range = max - min || 1;
    const stops = speedStops();
    const coordinates = lineCoordinates(points);
    const colors = speeds.map((speed) => speedColor((speed - min) / range, stops));
    setSpeedData({ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates } }, speedGradient(coordinates, colors));
    endpoints = [["A", t("track.start"), coordinates[0]], ["B", t("track.finish"), coordinates.at(-1)]].map(([letter, title, at]) => {
        const element = pinElement(letter);
        element.classList.add("endpoint");
        element.title = title;
        element.setAttribute("role", "img");
        element.setAttribute("aria-label", title);
        return new maplibregl.Marker({ element }).setLngLat(at).addTo(speedMap);
    });
    bounds = boundsOf(coordinates);
    fitTrack();

    legend.querySelector(".speed-bar").style.background = `linear-gradient(to right, ${stops.join(", ")})`;
    const marks = [min, min + range / 3, min + range * 2 / 3, max];
    legend.querySelectorAll(".speed-labels span").forEach((label, i) => (label.textContent = t("speed.kmh", formatNumber(Math.round(marks[i])))));
}

function setFullscreen(on) {
    if (on === fullscreen) return;
    fullscreen = on;
    // keep the slot's height so the page doesn't jump
    mapSlot.style.minHeight = on ? `${mapSlot.offsetHeight}px` : "";
    mapSection.classList.toggle("fullscreen", on);
    document.documentElement.classList.toggle("no-scroll", on);
    mapFrame.hidden = !on && !bounds;
    setInteractive(on);
    if (on) speedMap.addControl(zoomControl, "top-right");
    else speedMap.removeControl(zoomControl);
    const label = t(on ? "map.fullscreenExit" : "map.fullscreenOpen");
    fullscreenControl.button.innerHTML = on ? ICONS.fullscreenExit : ICONS.fullscreen;
    fullscreenControl.button.title = label;
    fullscreenControl.button.setAttribute("aria-label", label);
    speedMap.resize();
    fitTrack();
    // the browser's back closes it, like the app's
    if (on) history.pushState({ speedMapFullscreen: true }, "");
}

addEventListener("popstate", () => setFullscreen(false));
addEventListener("keydown", (event) => {
    if (event.key === "Escape" && fullscreen) history.back();
});
peopleSelect.addEventListener("change", () => showPerson(Number(peopleSelect.value)));
travelSelect.addEventListener("change", () => loadTravel(Number(travelSelect.value)));
onSystemThemeChange(() => {
    drawSpeedChart();
    drawTimeChart();
    if (points.length) renderSpeedMap(points);
});

async function load() {
    if (!trackId) return leaveTrack();
    document.getElementById("back").href = trackUrl(trackId);
    try {
        details = await api("GET", `/track/details?${trackQuery()}`);
    } catch (err) {
        if ([403, 404, 422].includes(err.status)) return leaveTrack();
        main.removeAttribute("aria-busy");
        return toast(err.message);
    }
    showHeader(details);
    loadLength();
    try {
        [allTravels, userId] = await Promise.all([api("GET", `/track/travel/details?${trackQuery()}`), currentUser().then((user) => user.id)]);
    } catch {}
    showChips(details.vehicle);
    showVehicle(details.vehicle ?? null);
    main.removeAttribute("aria-busy");
}

load();
