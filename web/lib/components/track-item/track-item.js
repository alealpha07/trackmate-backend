import { t } from "../../common.js";
import { ICONS } from "../../icons.js";
import { trackUrl } from "../../urls.js";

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
