import { api, applyTranslations, t } from "/web/lib/common.js";
import { openDialog, textField, toast } from "/web/lib/dialogs.js";
import { ICONS } from "/web/lib/icons.js";
import { initShell } from "/web/lib/shell.js";
import { formatSpeed, formatTime, roundButton, trackItem, travelLink, VEHICLES } from "/web/lib/tracks.js";

applyTranslations();
initShell();

// same limit as the server
const MAX_NAME_LENGTH = 100;

const main = document.querySelector("main");
const list = document.getElementById("tracks");
const error = document.getElementById("error");

function showError(message) {
    error.textContent = message;
    error.hidden = !message;
}

function vehicleField(current, profile) {
    const group = document.createElement("div");
    group.className = "field-group";
    const select = document.createElement("select");
    select.id = "track-vehicle";
    const label = Object.assign(document.createElement("label"), { htmlFor: select.id, textContent: t("plan.vehicle") });
    // the track's own vehicle stays selectable, as in the app
    const ids = VEHICLES.filter((id) => profile.includes(id) || id === current);
    select.append(...ids.map((id) => new Option(t(`vehicle.${id}`), id, false, id === current)));
    group.append(label, select);
    return { group, select };
}

async function editTrack(track) {
    let profile = [];
    try {
        profile = await api("GET", "/user/vehicles");
    } catch {}
    const name = textField({ label: t("tracks.name"), value: track.name, maxLength: MAX_NAME_LENGTH });
    const vehicle = vehicleField(track.vehicle, profile);
    openDialog({
        title: t("tracks.edit"),
        message: t("tracks.editMessage", track.name),
        content: [name.group, vehicle.group],
        confirmLabel: t("dialog.save"),
        // the server refuses a class change if others travelled the track, its message shows in the dialog
        onConfirm: async () => {
            await api("PUT", "/track", { id: track.id, name: name.input.value.trim(), vehicle: vehicle.select.value });
            toast(t("tracks.updated"));
            load();
        },
    });
}

function deleteTrack(track) {
    openDialog({
        title: t("tracks.delete"),
        message: t("tracks.deleteMessage", track.name),
        confirmLabel: t("dialog.yes"),
        danger: true,
        onConfirm: async () => {
            await api("DELETE", `/track?id=${track.id}`);
            toast(t("tracks.deleted"));
            load();
        },
    });
}

function trackRow(track) {
    return trackItem({
        name: track.name,
        vehicle: track.vehicle,
        lines: [
            t("tracks.bestTime", formatTime(track.bestTime)),
            t("tracks.maxSpeed", formatSpeed(track.maxSpeed)),
            t("tracks.bestAvgSpeed", formatSpeed(track.bestAverageSpeed)),
        ],
        buttons: [
            roundButton(`${t("tracks.delete")}: ${track.name}`, ICONS.delete, () => deleteTrack(track)),
            roundButton(`${t("tracks.edit")}: ${track.name}`, ICONS.edit, () => editTrack(track)),
            travelLink(track.id, track.name),
        ],
    });
}

async function load() {
    try {
        const tracks = await api("GET", "/track");
        list.replaceChildren(...tracks.map(trackRow));
        showError("");
    } catch (err) {
        showError(err.message);
    } finally {
        main.removeAttribute("aria-busy");
    }
}

load();
