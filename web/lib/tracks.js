import { flash, formatNumber, LANGUAGE, t } from "./common.js";
import { ICONS } from "./icons.js";
import { HOME } from "./urls.js";

// the vehicles that share a class may travel each other's tracks, as in the app's Vehicles.kt
const VEHICLE_CLASSES = [["car", "motorcycle"], ["bicycle"], ["foot"]];
export const VEHICLES = VEHICLE_CLASSES.flat();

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
