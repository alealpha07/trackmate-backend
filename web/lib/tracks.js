import { flash, formatNumber, HOME, LANGUAGE, t } from "./common.js";
import { ICONS } from "./icons.js";

// the vehicles that share a class may travel each other's tracks, as in the app's Vehicles.kt
const VEHICLE_CLASSES = [["car", "motorcycle"], ["bicycle"], ["foot"]];
export const VEHICLES = VEHICLE_CLASSES.flat();

export const trackUrl = (trackId) => `/web/track?id=${trackId}`;
export const detailsUrl = (trackId) => `/web/track/details?id=${trackId}`;

// like the app: someone else's track without a post, a deleted one, or a bad link
export function leaveTrack() {
    flash(t("track.unavailable"));
    const referrer = document.referrer ? new URL(document.referrer) : null;
    if (referrer?.origin === location.origin && history.length > 1) history.back();
    else location.replace(HOME);
}

// the app's formatTime: hh:mm:ss
export function formatTime(seconds) {
    if (seconds == null) return t("value.missing");
    const total = Math.trunc(seconds);
    return [Math.trunc(total / 3600), Math.trunc((total % 3600) / 60), total % 60].map((n) => String(n).padStart(2, "0")).join(":");
}

export function formatSpeed(kmh) {
    return kmh == null ? t("value.missing") : t("speed.kmh", formatNumber(kmh, 2));
}

// day first like the app, also in English
export function formatDate(value) {
    return new Intl.DateTimeFormat(LANGUAGE === "en" ? "en-GB" : LANGUAGE, { day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date(value));
}

export function classVehicles(vehicle) {
    const vehicles = VEHICLE_CLASSES.find((group) => group.includes(vehicle)) ?? [vehicle];
    return [vehicle, ...vehicles.filter((other) => other !== vehicle)];
}

export function vehicleClassLabel(vehicle) {
    const names = classVehicles(vehicle).map((id) => t(`vehicle.${id}`));
    return names.length === 2 ? t("vehicle.or", ...names) : names[0];
}

// the app's showTrackVehicle: the class's icons, then "Vehicle: car or motorcycle"
export function showTrackVehicle(line, vehicle) {
    line.innerHTML = classVehicles(vehicle).map((id) => ICONS[id] ?? "").join("");
    line.append(t("track.vehicle", vehicleClassLabel(vehicle)));
    line.hidden = false;
}

// ▲, a link to the track page; disabled when the track is gone
export function travelLink(trackId, name) {
    const link = document.createElement(trackId == null ? "button" : "a");
    link.className = "travel-link";
    link.innerHTML = ICONS.navigate;
    link.title = t("tracks.open");
    link.setAttribute("aria-label", `${t("tracks.open")}: ${name}`);
    if (trackId == null) {
        link.type = "button";
        link.disabled = true;
    } else {
        link.href = trackUrl(trackId);
    }
    return link;
}

export function roundButton(label, icon, onClick) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "icon-button round";
    button.title = label;
    button.setAttribute("aria-label", label);
    button.innerHTML = icon;
    button.addEventListener("click", onClick);
    return button;
}

// a row of the app's item_track and item_travel: vehicle and name, stat lines, buttons on the right
export function trackItem({ name, vehicle, lines, buttons }) {
    const item = document.createElement("li");
    item.className = "track-item";
    const heading = document.createElement("h2");
    if (ICONS[vehicle]) {
        heading.insertAdjacentHTML("afterbegin", ICONS[vehicle]);
        const icon = heading.firstElementChild;
        icon.removeAttribute("aria-hidden");
        icon.setAttribute("role", "img");
        icon.setAttribute("aria-label", t(`vehicle.${vehicle}`));
    }
    heading.append(name);
    const details = document.createElement("div");
    details.className = "track-lines";
    details.append(...lines.map((text) => Object.assign(document.createElement("p"), { textContent: text })));
    const actions = document.createElement("div");
    actions.className = "track-actions";
    actions.append(...buttons);
    item.append(heading, actions, details);
    return item;
}
