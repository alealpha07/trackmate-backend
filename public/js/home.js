import { api, applyTranslations } from "./common.js";
import { showFlash } from "./dialogs.js";
import { openPostById, postCard } from "./post.js";
import { initShell } from "./shell.js";

// the server's page size
const PAGE_SIZE = 10;
const FEEDS = { trending: "/post/trending", friends: "/post/friends" };

applyTranslations();
initShell();
showFlash();

const main = document.getElementById("feed");
const list = document.getElementById("posts");
const error = document.getElementById("error");
const more = document.getElementById("more");
const tabs = [...document.querySelectorAll("[role=tab]")];

let feed = null;
let offset = 0;
let loading = false;
let done = false;
let shown = new Set();
// answers for a feed that is no longer open are dropped
let generation = 0;

function showUrl(post) {
    const url = new URL(location.href);
    url.searchParams.delete("post");
    if (post) url.searchParams.set("post", post);
    if (feed === "friends") url.searchParams.set("tab", feed);
    else url.searchParams.delete("tab");
    history.replaceState(null, "", url);
}

async function loadMore() {
    if (loading || done) return;
    loading = true;
    const run = generation;
    try {
        const posts = await api("GET", `${FEEDS[feed]}?offset=${offset}`);
        if (run !== generation) return;
        offset += posts.length;
        done = posts.length < PAGE_SIZE;
        // trending can reorder between pages
        for (const post of posts.filter((post) => !shown.has(post.id))) {
            shown.add(post.id);
            const item = document.createElement("li");
            item.append(postCard(post));
            list.append(item);
        }
    } catch (err) {
        if (run !== generation) return;
        error.textContent = err.message;
        error.hidden = false;
        done = true;
    } finally {
        if (run === generation) {
            loading = false;
            main.removeAttribute("aria-busy");
            // an observer reports only changes, so a page that leaves the end in view asks again here
            if (!done) {
                observer.unobserve(more);
                observer.observe(more);
            }
        }
    }
}

const observer = new IntersectionObserver((entries) => {
    if (entries.some((entry) => entry.isIntersecting)) loadMore();
}, { rootMargin: "0px 0px 600px 0px" });

function selectFeed(name, { focus = false } = {}) {
    feed = name;
    generation++;
    offset = 0;
    loading = false;
    done = false;
    shown = new Set();
    list.replaceChildren();
    error.hidden = true;
    main.setAttribute("aria-busy", "true");
    main.setAttribute("aria-labelledby", `tab-${name}`);
    for (const tab of tabs) {
        const selected = tab.dataset.feed === name;
        tab.setAttribute("aria-selected", String(selected));
        tab.tabIndex = selected ? 0 : -1;
        if (selected && focus) tab.focus();
    }
    showUrl(new URLSearchParams(location.search).get("post"));
    window.scrollTo(0, 0);
    observer.unobserve(more);
    observer.observe(more);
}

for (const [index, tab] of tabs.entries()) {
    tab.addEventListener("click", () => {
        if (tab.dataset.feed !== feed) selectFeed(tab.dataset.feed);
    });
    tab.addEventListener("keydown", (event) => {
        const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
        if (!step) return;
        event.preventDefault();
        selectFeed(tabs[(index + step + tabs.length) % tabs.length].dataset.feed, { focus: true });
    });
}

const params = new URLSearchParams(location.search);
selectFeed(params.get("tab") === "friends" ? "friends" : "trending");

const sharedPost = Number(params.get("post"));
if (sharedPost) {
    openPostById(sharedPost, { onChanged: () => selectFeed(feed) }).then((dialog) => {
        if (dialog) dialog.addEventListener("close", () => showUrl(null));
        else showUrl(null);
    });
} else if (params.has("post")) {
    showUrl(null);
}
