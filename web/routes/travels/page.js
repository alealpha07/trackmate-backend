import { api, applyTranslations, t } from "/web/lib/common.js";
import { openDialog, toast } from "/web/lib/dialogs.js";
import { ICONS } from "/web/lib/icons.js";
import { initShell } from "/web/lib/shell.js";
import { formatDate, formatSpeed, formatTime, roundButton, trackItem, travelLink } from "/web/lib/tracks.js";

applyTranslations();
initShell();

const main = document.querySelector("main");
const list = document.getElementById("travels");
const error = document.getElementById("error");

function showError(message) {
    error.textContent = message;
    error.hidden = !message;
}

function deleteTravel(travel, item) {
    openDialog({
        title: t("travels.deleteTitle"),
        message: t("travels.deleteMessage"),
        confirmLabel: t("travels.deleteConfirm"),
        danger: true,
        onConfirm: async () => {
            await api("DELETE", `/track/travel?id=${travel.id}`);
            item.remove();
            toast(t("travels.deleted"));
        },
    });
}

function travelRow(travel) {
    const item = trackItem({
        name: travel.name,
        vehicle: travel.vehicle,
        lines: [
            t("travels.time", formatTime(travel.time)),
            t("travels.maxSpeed", formatSpeed(travel.maxSpeed)),
            t("travels.avgSpeed", formatSpeed(travel.averageSpeed)),
            t("travels.date", formatDate(travel.dateTime)),
        ],
        buttons: [
            roundButton(`${t("travels.delete")}: ${travel.name}`, ICONS.delete, () => deleteTravel(travel, item)),
            travelLink(travel.trackId, travel.name),
        ],
    });
    return item;
}

async function load() {
    try {
        list.replaceChildren(...(await api("GET", "/track/travel")).map(travelRow));
    } catch (err) {
        showError(err.message);
    } finally {
        main.removeAttribute("aria-busy");
    }
}

load();
