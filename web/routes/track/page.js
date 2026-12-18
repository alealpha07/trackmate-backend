import { api, applyTranslations, formatNumber, t } from "/web/lib/common.js";
import { toast } from "/web/lib/dialogs.js";
import { boundsOf, createMap, cssVar, lengthKm, lineCoordinates, maplibregl, pinElement } from "/web/lib/map.js";
import { initShell } from "/web/lib/shell.js";
import { detailsUrl, formatSpeed, formatTime, leaveTrack, showTrackVehicle } from "/web/lib/tracks.js";

applyTranslations();
initShell();

const trackId = new URLSearchParams(location.search).get("id");
const card = document.getElementById("track-card");

const { map } = createMap({
    sources: { track: { type: "geojson", data: { type: "FeatureCollection", features: [] } } },
    layers: [{
        id: "track", type: "line", source: "track",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": cssVar("--map-accent"), "line-width": 5 },
    }],
    onLocationError: toast,
});
// on phones the card is a sheet at the bottom, the credits ride on top of it
new ResizeObserver(() => document.documentElement.style.setProperty("--panel-height", `${card.offsetHeight}px`)).observe(card);

function text(id, value) {
    document.getElementById(id).textContent = value;
}

function showBest(best) {
    const missing = "-";
    text("best-time", t("track.bestTime", best ? formatTime(best.time) : missing));
    text("best-average", t("track.bestAvgSpeed", best ? formatSpeed(best.averageSpeed) : missing));
    text("best-speed", t("track.bestSpeed", best ? formatSpeed(best.maxSpeed) : missing));
}

function fitPadding() {
    const box = card.getBoundingClientRect();
    if (innerWidth <= 640) return { top: 60, right: 60, left: 40, bottom: box.height + 40 };
    return { top: 60, right: 60, bottom: 60, left: box.right - map.getContainer().getBoundingClientRect().left + 40 };
}

function marker(letter, title, coordinates) {
    const element = pinElement(letter);
    element.title = title;
    element.setAttribute("role", "img");
    element.setAttribute("aria-label", title);
    new maplibregl.Marker({ element }).setLngLat(coordinates).addTo(map);
}

function showTrack(points) {
    const coordinates = lineCoordinates(points);
    const draw = () => {
        map.getSource("track").setData({ type: "Feature", geometry: { type: "LineString", coordinates }, properties: {} });
        map.fitBounds(boundsOf(coordinates), { padding: fitPadding(), maxZoom: 16, duration: 0 });
    };
    if (map.isStyleLoaded()) draw();
    else map.once("load", draw);
    marker("A", t("track.start"), coordinates[0]);
    marker("B", t("track.finish"), coordinates[coordinates.length - 1]);
    text("track-length", t("track.length", formatNumber(lengthKm(coordinates), 2)));
}

async function load() {
    if (!trackId) return leaveTrack();
    let details;
    try {
        details = await api("GET", `/track/details?id=${encodeURIComponent(trackId)}`);
    } catch (err) {
        if ([403, 404, 422].includes(err.status)) return leaveTrack();
        card.removeAttribute("aria-busy");
        return toast(err.message);
    }
    text("track-name", details.name);
    document.getElementById("more-details").href = detailsUrl(details.id);
    document.title = `TrackMate · ${details.name}`;
    if (details.vehicle) showTrackVehicle(document.getElementById("track-vehicle"), details.vehicle);
    showBest(details.userBest);
    text("track-length", t("track.lengthMissing"));
    try {
        const file = await api("GET", `/track/file?id=${details.id}`);
        if (file.track?.length > 1) showTrack(file.track);
    } catch {}
    card.removeAttribute("aria-busy");
}

load();
