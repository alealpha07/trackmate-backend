import { t } from "../../common.js";
import { ICONS } from "../../icons.js";
import { HOME, PROFILE } from "../../urls.js";

const TABS = [
    { id: "home", href: HOME, label: "nav.home" },
    { id: "search", href: "/web/search", label: "nav.search" },
    { id: "navigate", href: "/web/plan", label: "nav.navigate" },
    { id: "quests", href: "/web/quests", label: "nav.quests" },
    { id: "profile", href: PROFILE, label: "nav.profile" },
];

function navLink(tab, current) {
    const link = document.createElement("a");
    link.href = tab.href;
    link.innerHTML = ICONS[tab.id];
    const label = document.createElement("span");
    label.className = "label";
    label.textContent = t(tab.label);
    link.append(label);
    if (tab.id === current) link.setAttribute("aria-current", "page");
    return link;
}

// the bottom nav on phones, the side rail on desktops; the current tab is the body's data-tab
class AppNav extends HTMLElement {
    connectedCallback() {
        if (this.childElementCount) return;
        this.setAttribute("role", "navigation");
        this.setAttribute("aria-label", t("nav.label"));
        const logo = document.createElement("a");
        logo.className = "rail-logo";
        logo.href = HOME;
        logo.innerHTML = '<img src="/img/icon.webp" alt="TrackMate">';
        this.append(logo, ...TABS.map((tab) => navLink(tab, document.body.dataset.tab)));
    }
}

customElements.define("app-nav", AppNav);
