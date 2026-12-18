import { api, t } from "/web/lib/common.js";
import { roundButton, trackItem, travelLink } from "/web/lib/components/track-item/track-item.js";
import { openDialog, toast } from "/web/lib/dialogs.js";
import { ICONS } from "/web/lib/icons.js";
import { formatDate, formatSpeed, formatTime } from "/web/lib/tracks.js";
import { loadPage } from "/web/lib/status.js";

const list = document.getElementById("travels");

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

function load() {
    return loadPage(async () => {
        list.replaceChildren(...(await api("GET", "/track/travel")).map(travelRow));
    });
}

load();
