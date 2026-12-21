import { api, apiStream, applyTranslations, flash, LANGUAGE, store, stored, t } from "/web/lib/common.js";
import { ICONS } from "/web/lib/icons.js";
import { boundsOf, createMap, cssVar, lineCoordinates, maplibregl, pinElement } from "/web/lib/map.js";
import { isDark } from "/web/lib/sun.js";
import { LOGIN, trackUrl } from "/web/lib/urls.js";

const SEARCH_MIN_CHARS = 3;
const SEARCH_DEBOUNCE_MS = 300;
// same limit as the server
const MAX_LEG_METERS = 50_000;
const EARTH_RADIUS_METERS = 6_371_008.8;
// percent over the shortest route, null for no limit
const MAX_DETOUR_STOPS = [10, 15, 25, 50, null];
// same limits as the server
const MAX_STOPS = 10;
const MAX_NAME_LENGTH = 100;

const empty = () => ({ type: "geojson", data: { type: "FeatureCollection", features: [] } });
const { map, showMyLocation } = createMap({
    sources: { route: empty(), connectors: empty() },
    layers: [
        {
            // line from each point to the road it snapped to
            id: "connectors", type: "line", source: "connectors",
            layout: { "line-cap": "round" },
            paint: { "line-color": cssVar("--map-accent"), "line-width": 3, "line-dasharray": [0.5, 2] },
        },
        {
            id: "route", type: "line", source: "route",
            layout: { "line-cap": "round", "line-join": "round" },
            paint: { "line-color": cssVar("--map-accent"), "line-width": 5 },
        },
    ],
    onLocationError: (text) => showStatus(text, true),
});

// on phones the panel is a bottom sheet, the credits ride on top of it
const panel = document.getElementById("planner");
const openButton = document.getElementById("open-planner");
const mapButtons = document.getElementById("map-buttons");
const closeButton = document.getElementById("close-planner");
openButton.insertAdjacentHTML("afterbegin", ICONS.route);
document.getElementById("saved-tracks").insertAdjacentHTML("afterbegin", ICONS.menu);
closeButton.innerHTML = ICONS.close;

// #route is a history entry of its own, so back closes the planner like in the app
const PLANNER_HASH = "#route";
function showPlanner() {
    const open = location.hash === PLANNER_HASH;
    const wasOpen = !panel.hidden;
    panel.hidden = !open;
    mapButtons.hidden = open;
    if (open && !wasOpen) closeButton.focus();
    if (!open && wasOpen) openButton.focus();
}
openButton.addEventListener("click", () => {
    history.pushState({ planner: true }, "", PLANNER_HASH);
    showPlanner();
});
closeButton.addEventListener("click", () => {
    if (history.state?.planner) return history.back();
    history.replaceState(null, "", location.pathname + location.search);
    showPlanner();
});
addEventListener("hashchange", showPlanner);
showPlanner();
new ResizeObserver(() => document.documentElement.style.setProperty("--panel-height", `${panel.offsetHeight}px`)).observe(panel);

// #region state
const VEHICLE_KEY = "trackmate.planVehicle";
const rows = [];
// night follows the sun at the start until the user sets it
let nightTouched = false;
let activeRow = null; // the row a map tap fills
let currentRoute = null;
let planSequence = 0; // ignore responses of outdated requests
let planController = null; // to cancel the previous plan request
let listCount = 0; // for unique element ids
let stopCount = 0;

const pointList = document.getElementById("point-list");
const stopTemplate = document.getElementById("stop-template");
const planButton = document.getElementById("plan");
const status = document.getElementById("status");
const result = document.getElementById("result");
const legsList = document.getElementById("legs");
const pointsHint = document.querySelector(".points .hint");
const saveButton = document.getElementById("save");
// #endregion

function formatCoordinates({ lat, lng }) {
    return `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
}

// accepts "44.8, 10.3", "44.8 10.3", "44,8; 10,3" and "44,8, 10,3"
function coordinateNumbers(text) {
    const match = text.match(/^(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)$/)
        ?? text.match(/^(-?\d+(?:,\d+)?)\s*(?:[;\s]|,\s)\s*(-?\d+(?:,\d+)?)$/);
    return match ? [match[1], match[2]].map((value) => Number(value.replace(",", "."))) : null;
}

const inRange = ([lat, lng]) => Math.abs(lat) <= 90 && Math.abs(lng) <= 180;

function parseCoordinates(text) {
    const numbers = coordinateNumbers(text);
    if (!numbers || !inRange(numbers)) return null;
    return { lat: numbers[0], lng: numbers[1], label: null };
}

const outOfRange = (text) => {
    const numbers = coordinateNumbers(text);
    return numbers !== null && !inRange(numbers);
};

function pointText(point) {
    return point ? point.label || formatCoordinates(point) : "";
}

const isStop = (row) => row !== rows[0] && row !== rows[rows.length - 1];

function rowName(index) {
    if (index === 0) return t("plan.start");
    if (index === rows.length - 1) return t("plan.destination");
    return t("plan.stop", index);
}

function removeMarker(row) {
    row.marker?.remove();
    row.marker = null;
}

function pinLabel(row) {
    if (row === rows[0]) return "A";
    if (row === rows[rows.length - 1]) return "B";
    return String(rows.indexOf(row));
}

function drawMarker(row) {
    if (!row.point) return;
    if (!row.marker) {
        row.marker = new maplibregl.Marker({ element: pinElement(pinLabel(row)), draggable: true }).setLngLat([row.point.lng, row.point.lat]).addTo(map);
        row.marker.on("dragend", () => {
            const { lat, lng } = row.marker.getLngLat();
            setPoint(row, { lat, lng, label: null });
        });
    } else {
        row.marker.setLngLat([row.point.lng, row.point.lat]);
    }
}

function setPoint(row, point, { fly = false } = {}) {
    row.point = point;
    row.input.value = pointText(point);
    if (point) drawMarker(row);
    else removeMarker(row);
    if (fly && point) map.flyTo({ center: [point.lng, point.lat], zoom: Math.max(map.getZoom(), 14) });
    routeChanged();
}

function renumberStops() {
    rows.forEach((row, index) => {
        if (!isStop(row)) return;
        row.element.querySelector(".name").textContent = rowName(index);
        row.element.querySelector(".pin").textContent = pinLabel(row);
        if (row.marker) row.marker.getElement().textContent = pinLabel(row);
    });
}

function routeChanged() {
    presetNight();
    cancelPlanning();
    clearRoute();
    showStatus("");
    const problem = routeProblem();
    pointsHint.textContent = problem ?? t("plan.legLimitHint");
    pointsHint.classList.toggle("error", problem !== null);
    setPlanning(false);
}

function routeProblem() {
    rows.forEach((row) => row.element.classList.remove("too-far"));
    if (!rows[0].point || !rows[rows.length - 1].point) return null; // nothing to say yet
    if (rows.some((row) => !row.point)) return t("plan.emptyStop");
    for (let i = 0; i < rows.length - 1; i++) {
        const meters = haversineMeters(rows[i].point, rows[i + 1].point);
        if (meters > MAX_LEG_METERS) {
            rows[i].element.classList.add("too-far");
            rows[i + 1].element.classList.add("too-far");
            const km = new Intl.NumberFormat(LANGUAGE, { maximumFractionDigits: 1 }).format(meters / 1000);
            return t("plan.legTooFar", rowName(i), rowName(i + 1), km);
        }
    }
    return null;
}

function haversineMeters(a, b) {
    const rad = (deg) => (deg * Math.PI) / 180;
    const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2
        + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
    return 2 * EARTH_RADIUS_METERS * Math.asin(Math.sqrt(h));
}

function cancelPlanning() {
    planSequence++;
    planController?.abort();
    planController = null;
}

function setPlanning(planning) {
    planButton.classList.toggle("loading", planning);
    planButton.setAttribute("aria-busy", String(planning));
    planButton.querySelector(".label").textContent = t(planning ? "plan.planningShort" : "plan.plan");
    planButton.disabled = planning || rows.some((row) => !row.point) || routeProblem() !== null;
}

function clearRoute() {
    currentRoute = null;
    result.hidden = true;
    map.getSource("route")?.setData({ type: "FeatureCollection", features: [] });
    map.getSource("connectors")?.setData({ type: "FeatureCollection", features: [] });
}

function showStatus(text, isError = false) {
    status.textContent = text;
    status.classList.toggle("error", isError);
    status.hidden = !text;
}

function formatDistance(meters) {
    const km = new Intl.NumberFormat(LANGUAGE, { maximumFractionDigits: 1, minimumFractionDigits: 1 }).format(meters / 1000);
    return `${km} km`;
}

function formatDuration(seconds) {
    const minutes = Math.max(1, Math.round(seconds / 60));
    if (minutes < 60) return `${minutes} min`;
    return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, "0")} min`;
}

function updateFilterGroups() {
    const vehicle = document.getElementById("vehicle").value;
    const policy = document.querySelector("input[name=policy]:checked").value;
    document.querySelectorAll(".filters").forEach((group) => {
        const { policy: forPolicy } = group.dataset;
        group.hidden = forPolicy && forPolicy !== policy;
    });
    document.querySelectorAll(".options [data-vehicle]").forEach((el) => (el.hidden = el.dataset.vehicle !== vehicle));
    document.querySelectorAll("[data-i18n-title-foot]").forEach((el) => {
        el.title = t(vehicle === "foot" ? el.dataset.i18nTitleFoot : el.dataset.i18nTitle);
    });
    presetNight();
}

function presetNight() {
    const start = rows[0]?.point;
    if (nightTouched || !start) return;
    document.querySelector("input[name=night]").checked = isDark(start.lat, start.lng);
}

function maxDetour() {
    const slider = document.querySelector("input[name=maxDetour]");
    return slider.closest(".filters").hidden ? null : MAX_DETOUR_STOPS[Number(slider.value)];
}

function showMaxDetour() {
    const value = MAX_DETOUR_STOPS[Number(document.querySelector("input[name=maxDetour]").value)];
    const text = value === null ? t("plan.noLimit") : `${value}%`;
    document.getElementById("max-detour-value").textContent = text;
    document.querySelector("input[name=maxDetour]").setAttribute("aria-valuetext", text);
}

function selectedOptions() {
    const filters = {};
    const shown = [...document.querySelectorAll(".filters input[type=checkbox]")].filter((input) => !input.closest("[hidden]"));
    shown.filter((input) => input.name !== "night").forEach((input) => (filters[input.name] = input.checked));
    const options = {
        vehicle: document.getElementById("vehicle").value,
        policy: document.querySelector("input[name=policy]:checked").value,
        filters,
    };
    if (maxDetour() !== null) options.maxDetour = maxDetour();
    if (shown.some((input) => input.name === "night")) options.night = document.querySelector("input[name=night]").checked;
    return options;
}

async function plan() {
    if (rows.some((row) => !row.point) || routeProblem()) return;
    // the button is disabled while busy, which drops its focus
    const hadFocus = document.activeElement === planButton;
    cancelPlanning();
    const sequence = planSequence;
    planController = new AbortController();
    clearRoute();
    setPlanning(true);
    showStatus(t("plan.planning"));
    const [start, ...rest] = rows.map((row) => ({ lat: row.point.lat, lng: row.point.lng }));
    const end = rest.pop();
    const options = selectedOptions();
    try {
        let route = null;
        await apiStream("POST", "/route/plan", { start, via: rest, end, ...options }, {
            signal: planController.signal,
            onMessage: (message) => {
                if (sequence !== planSequence) return;
                if (message.route) route = message.route;
                const progress = message.progress;
                if (progress?.total > 0) {
                    showStatus(progress.done < progress.total
                        ? t("plan.downloading", progress.done, progress.total)
                        : t("plan.calculating"));
                }
            },
        });
        if (sequence !== planSequence) return;
        if (!route) throw new Error(t("error.generic"));
        showRoute({ ...route, vehicle: options.vehicle });
    } catch (err) {
        if (sequence !== planSequence || err.name === "AbortError") return;
        if (err.status === 401) return location.replace(LOGIN);
        showStatus(err.message, true);
    } finally {
        if (sequence === planSequence) {
            setPlanning(false);
            if (hadFocus && document.activeElement === document.body) (result.hidden ? planButton : result).focus();
        }
    }
}

function showSoftStat(id, meters) {
    document.getElementById(`${id}-item`).hidden = meters === undefined;
    if (meters !== undefined) document.getElementById(id).textContent = formatDistance(meters);
}

function showRoute(route) {
    currentRoute = route;
    const coordinates = lineCoordinates(route.track);
    map.getSource("route").setData({ type: "Feature", geometry: { type: "LineString", coordinates }, properties: {} });
    map.getSource("connectors").setData({ type: "FeatureCollection", features: connectorLines(route) });
    const bounds = boundsOf([...coordinates, ...lineCoordinates(rows.map((row) => row.point))]);
    map.fitBounds(bounds, { padding: fitPadding(), maxZoom: 16 });
    document.getElementById("distance").textContent = formatDistance(route.distance);
    document.getElementById("duration").textContent = formatDuration(route.duration);
    showSoftStat("off-bikeways", route.offBikeways);
    showSoftStat("high-stress", route.highStress);
    showSoftStat("unpaved", route.unpaved);

    legsList.replaceChildren(...(route.legs.length > 1 ? route.legs : []).map((leg, i) => {
        const li = document.createElement("li");
        const name = document.createElement("span");
        name.className = "leg-name";
        name.textContent = `${rowName(i)} → ${rowName(i + 1)}`;
        const value = document.createElement("span");
        value.className = "leg-value";
        value.textContent = `${formatDistance(leg.distance)} · ${formatDuration(leg.duration)}`;
        li.append(name, value);
        return li;
    }));
    legsList.hidden = route.legs.length < 2;
    result.hidden = false;
    showStatus("");
}

function connectorLines(route) {
    const line = (point, end) => ({
        type: "Feature",
        geometry: { type: "LineString", coordinates: [[point.lng, point.lat], [end.lng, end.lat]] },
        properties: {},
    });
    // skip tiny gaps, round caps would draw a dot
    const visible = ([a, b]) => new maplibregl.LngLat(a.lng, a.lat).distanceTo(new maplibregl.LngLat(b.lng, b.lat)) > 10;
    return route.legs
        .flatMap((leg, i) => [[rows[i].point, leg.from], [rows[i + 1].point, leg.to]])
        .filter(visible)
        .map(([point, end]) => line(point, end));
}

function fitPadding() {
    if (document.getElementById("planner").hidden) return 60;
    const panel = document.getElementById("planner").getBoundingClientRect();
    if (innerWidth <= 640) return { top: 60, right: 40, left: 40, bottom: panel.height + 40 };
    return { top: 60, right: 60, bottom: 60, left: panel.right - map.getContainer().getBoundingClientRect().left + 40 };
}

// #region place search
function setupSearch(row) {
    const { input, list } = row;
    let timer = null;
    let searchSequence = 0;
    let fullText = null; // text of the last full search
    let active = -1; // option picked with the arrow keys

    list.id = `suggestions-${++listCount}`;
    list.setAttribute("role", "listbox");
    input.setAttribute("role", "combobox");
    input.setAttribute("aria-autocomplete", "list");
    input.setAttribute("aria-controls", list.id);
    input.setAttribute("aria-expanded", "false");

    const options = () => [...list.querySelectorAll("button")];

    function highlight(index) {
        const items = options();
        active = items.length > 0 ? (index + items.length) % items.length : -1;
        items.forEach((item, i) => item.setAttribute("aria-selected", String(i === active)));
        if (active < 0) return input.removeAttribute("aria-activedescendant");
        input.setAttribute("aria-activedescendant", items[active].id);
        items[active].scrollIntoView({ block: "nearest" });
    }

    function show() {
        list.hidden = false;
        input.setAttribute("aria-expanded", "true");
        highlight(-1);
    }

    function hide() {
        list.hidden = true;
        input.setAttribute("aria-expanded", "false");
        active = -1;
        input.removeAttribute("aria-activedescendant");
    }

    function listButton(text, onClick, className = "") {
        const li = document.createElement("li");
        li.setAttribute("role", "presentation");
        const button = document.createElement("button");
        button.type = "button";
        button.className = className;
        button.textContent = text;
        // focus stays in the input, the arrow keys move between options
        button.tabIndex = -1;
        button.id = `${list.id}-${list.children.length}`;
        button.setAttribute("role", "option");
        // mousedown runs before blur hides the list
        button.addEventListener("mousedown", (event) => event.preventDefault());
        button.addEventListener("click", onClick);
        li.append(button);
        return li;
    }

    function render(items, full) {
        list.replaceChildren();
        if (items.length === 0) {
            const empty = document.createElement("li");
            empty.setAttribute("role", "presentation");
            empty.className = "empty";
            empty.textContent = t("plan.noResults");
            list.append(empty);
        }
        for (const item of items) {
            list.append(listButton(item.label, () => {
                hide();
                setPoint(row, item, { fly: true });
            }, "result"));
        }
        // stadia misses small villages
        if (!full) list.append(listButton(t("plan.searchAll"), searchAll, "search-all"));
        show();
    }

    function renderMessage(text) {
        list.replaceChildren();
        const li = document.createElement("li");
        li.setAttribute("role", "presentation");
        li.className = "empty";
        li.textContent = text;
        list.append(li);
        show();
    }

    async function search(text, full) {
        const sequence = ++searchSequence;
        const center = map.getCenter();
        const query = new URLSearchParams({ text, lat: center.lat.toFixed(4), lng: center.lng.toFixed(4) });
        if (full) query.set("full", "1");
        try {
            const items = await api("GET", `/route/geocode?${query}`);
            if (sequence !== searchSequence || document.activeElement !== input) return;
            fullText = full ? text : null;
            render(items, full);
        } catch (err) {
            if (sequence === searchSequence && document.activeElement === input) renderMessage(err.message);
        }
    }

    function searchAll() {
        const text = input.value.trim();
        if (text.length < SEARCH_MIN_CHARS) return;
        clearTimeout(timer);
        renderMessage(t("plan.searchingAll"));
        search(text, true);
    }

    function useCoordinates() {
        const text = input.value.trim();
        if (outOfRange(text)) showStatus(t("plan.coordinatesOutOfRange"), true);
        const coordinates = parseCoordinates(text);
        if (!coordinates) return false;
        hide();
        // unchanged text, keep the point
        if (text !== pointText(row.point)) setPoint(row, coordinates, { fly: true });
        return true;
    }

    input.addEventListener("focus", () => (activeRow = row));
    input.addEventListener("blur", () => {
        hide();
        if (!useCoordinates()) input.value = pointText(row.point);
    });
    input.addEventListener("keydown", (event) => {
        if (event.key === "Escape") hide();
        if ((event.key === "ArrowDown" || event.key === "ArrowUp") && !list.hidden) {
            event.preventDefault();
            highlight(active + (event.key === "ArrowDown" ? 1 : -1));
            return;
        }
        if (event.key === "Enter" && active >= 0) {
            event.preventDefault();
            options()[active].click();
            return;
        }
        if (event.key !== "Enter" || useCoordinates()) return;
        // first enter searches all places, second picks the first result
        if (fullText === input.value.trim() && !list.hidden) list.querySelector("button.result")?.click();
        else searchAll();
    });
    input.addEventListener("input", () => {
        clearTimeout(timer);
        fullText = null;
        const text = input.value.trim();
        if (text.length < SEARCH_MIN_CHARS) return hide();
        if (outOfRange(text)) return renderMessage(t("plan.coordinatesOutOfRange"));
        const coordinates = parseCoordinates(text);
        if (coordinates) return render([{ ...coordinates, label: formatCoordinates(coordinates) }], true);
        timer = setTimeout(() => search(text, false), SEARCH_DEBOUNCE_MS);
    });
}
// #endregion

// #region rows
function createRow(element) {
    const row = { element, input: element.querySelector("input"), list: element.querySelector(".suggestions"), point: null, marker: null };
    setupSearch(row);
    return row;
}

function addStop() {
    if (rows.length - 2 >= MAX_STOPS) return;
    const element = stopTemplate.content.firstElementChild.cloneNode(true);
    applyTranslations(element);
    const input = element.querySelector("input");
    input.id = `stop-input-${++stopCount}`;
    element.querySelector("label").htmlFor = input.id;
    const row = createRow(element);
    element.querySelector(".remove").addEventListener("click", () => removeStop(row));
    pointList.insertBefore(element, rows[rows.length - 1].element);
    rows.splice(rows.length - 1, 0, row);
    renumberStops();
    updateAddStop();
    activeRow = row;
    row.input.focus();
    routeChanged();
}

function updateAddStop() {
    const button = document.getElementById("add-stop");
    button.disabled = rows.length - 2 >= MAX_STOPS;
    button.title = button.disabled ? t("plan.maxStops", MAX_STOPS) : "";
}

function removeStop(row) {
    removeMarker(row);
    row.element.remove();
    rows.splice(rows.indexOf(row), 1);
    renumberStops();
    updateAddStop();
    if (activeRow === row) activeRow = firstEmptyRow() ?? rows[rows.length - 1];
    routeChanged();
}

const firstEmptyRow = () => rows.find((row) => !row.point) ?? null;

for (const element of pointList.querySelectorAll(".point")) rows.push(createRow(element));
activeRow = rows[0];
// #endregion

map.on("click", (event) => {
    if (panel.hidden) return;
    const row = activeRow;
    setPoint(row, { lat: event.lngLat.lat, lng: event.lngLat.lng, label: null });
    activeRow = firstEmptyRow() ?? row;
});

document.getElementById("add-stop").addEventListener("click", addStop);

document.getElementById("reverse").addEventListener("click", () => {
    const reversed = rows.map((row) => row.point).reverse();
    rows.forEach((row, i) => {
        removeMarker(row);
        row.point = reversed[i];
        row.input.value = pointText(row.point);
        drawMarker(row);
    });
    routeChanged();
});

async function loadVehicles() {
    const select = document.getElementById("vehicle");
    const vehicles = (await api("GET", "/vehicle")).filter((vehicle) => vehicle.plannable);
    select.replaceChildren(...vehicles.map((vehicle) => new Option(t(`vehicle.${vehicle.id}`), vehicle.id)));
    const last = stored(VEHICLE_KEY);
    if (vehicles.some((vehicle) => vehicle.id === last)) select.value = last;
    updateFilterGroups();
}

planButton.addEventListener("click", plan);
// before routeChanged, which presets night
document.querySelector("input[name=night]").addEventListener("change", () => (nightTouched = true));
document.querySelectorAll("input[name=policy], #vehicle").forEach((el) => el.addEventListener("change", updateFilterGroups));
document.getElementById("vehicle").addEventListener("change", (event) => store(VEHICLE_KEY, event.target.value));
document.querySelectorAll("input[name=policy], .filters input, #vehicle").forEach((el) => el.addEventListener("change", routeChanged));
document.querySelector("input[name=maxDetour]").addEventListener("input", showMaxDetour);
updateFilterGroups();
showMaxDetour();
loadVehicles().catch((err) => showStatus(err.message, true));

saveButton.addEventListener("click", async () => {
    if (!currentRoute) return;
    const defaultName = rows.map((row) => pointText(row.point)).join(" → ").slice(0, MAX_NAME_LENGTH);
    const name = prompt(t("plan.savePrompt"), defaultName)?.trim();
    if (!name) return;
    saveButton.disabled = true;
    let trackId = null;
    try {
        trackId = (await api("POST", "/track", { name, vehicle: currentRoute.vehicle })).id;
        const form = new FormData();
        // legs are only for this page, the file keeps the app format
        const { track, distance, duration } = currentRoute;
        form.append("file", new Blob([JSON.stringify({ track, distance, duration })], { type: "application/json" }), "track.json");
        await api("POST", `/track/file?id=${trackId}`, form);
        flash(t("plan.saved"));
        location.assign(trackUrl(trackId));
    } catch (err) {
        // no track without its file
        if (trackId !== null) api("DELETE", `/track?id=${trackId}`).catch(() => {});
        showStatus(err.message, true);
    } finally {
        saveButton.disabled = false;
    }
});

navigator.geolocation?.getCurrentPosition(
    (position) => {
        showMyLocation(position);
        if (rows[0].point) return;
        const here = { lat: position.coords.latitude, lng: position.coords.longitude, label: t("plan.myLocation") };
        map.flyTo({ center: [here.lng, here.lat], zoom: 14 });
        setPoint(rows[0], here);
        if (activeRow === rows[0]) activeRow = firstEmptyRow() ?? rows[0];
    },
    () => {},
    { enableHighAccuracy: true, timeout: 10_000 },
);
