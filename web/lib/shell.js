import { HOME, t } from "./common.js";
import { showFlash } from "./dialogs.js";
import { ICONS } from "./icons.js";

// a tab joins the nav once its page exists
const TABS = [
    { id: "home", href: "/web/home", label: "nav.home" },
    { id: "search", href: "/web/search", label: "nav.search" },
    { id: "navigate", href: "/web/plan", label: "nav.navigate" },
    { id: "quests", href: "/web/quests", label: "nav.quests" },
    { id: "profile", href: "/web/profile", label: "nav.profile" },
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

function buildNav() {
    const nav = document.createElement("nav");
    nav.className = "app-nav";
    nav.setAttribute("aria-label", t("nav.label"));
    const logo = document.createElement("a");
    logo.className = "rail-logo";
    logo.href = HOME;
    logo.innerHTML = '<img src="/img/icon.webp" alt="TrackMate">';
    nav.append(logo, ...TABS.map((tab) => navLink(tab, document.body.dataset.tab)));
    document.body.append(nav);
}

// back like the app's arrow when we came from one of our pages, else to the link's own page
export function backWithHistory(link) {
    link.addEventListener("click", (event) => {
        const referrer = document.referrer ? new URL(document.referrer) : null;
        if (referrer?.origin !== location.origin || history.length < 2) return;
        event.preventDefault();
        history.back();
    });
}

function setUpBackLinks() {
    for (const link of document.querySelectorAll("a[data-back]")) {
        link.innerHTML = ICONS.back;
        link.setAttribute("aria-label", t("nav.back"));
        link.title = t("nav.back");
        backWithHistory(link);
    }
}

export function initShell() {
    buildNav();
    setUpBackLinks();
    // also when back restores the page from the cache, where a leaving page put its message
    addEventListener("pageshow", showFlash);
}
