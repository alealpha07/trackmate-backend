import { applyTranslations, t } from "./common.js";
import { showFlash } from "./dialogs.js";
import { ICONS } from "./icons.js";
import "./components/app-nav/app-nav.js";

// back like the app's arrow when we came from one of our pages, else to the link's own page
export function backWithHistory(link) {
    link.addEventListener("click", (event) => {
        const referrer = document.referrer ? new URL(document.referrer) : null;
        if (referrer?.origin !== location.origin || history.length < 2) return;
        event.preventDefault();
        history.back();
    });
}

applyTranslations();
for (const link of document.querySelectorAll("a[data-back]")) {
    link.innerHTML = ICONS.back;
    link.setAttribute("aria-label", t("nav.back"));
    link.title = t("nav.back");
    backWithHistory(link);
}
if (document.body.dataset.tab) document.body.append(document.createElement("app-nav"));
// also when back restores the page from the cache, where a leaving page put its message
addEventListener("pageshow", showFlash);
