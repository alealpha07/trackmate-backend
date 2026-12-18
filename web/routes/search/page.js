import { api, applyTranslations, t, tn } from "/web/lib/common.js";
import { avatar, openPostById, postImageUrl, profileUrl } from "/web/lib/post.js";
import { initShell } from "/web/lib/shell.js";

// as in the app's Search
const DEBOUNCE_MS = 300;
const MIN_CHARS = 2;

applyTranslations();
initShell();

const form = document.getElementById("form");
const input = document.getElementById("query");
const message = document.getElementById("message");
const results = document.getElementById("results");
let timer = null;
let pending = null;

function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
}

function userRow(user) {
    const row = element("li", "person");
    const view = element("a", "button small", t("search.viewProfile"));
    view.href = profileUrl(user.id);
    view.setAttribute("aria-label", `${t("search.viewProfile")}: ${user.username}`);
    row.append(avatar(user.id), element("span", "username", user.username), view);
    return row;
}

function postRow(post) {
    const row = element("li", "post-result");
    const head = element("div", "post-result-head");
    const view = element("button", "button small", t("search.viewPost"));
    view.type = "button";
    view.setAttribute("aria-label", `${t("search.viewPost")}: ${post.title}`);
    view.addEventListener("click", () => openPostById(post.id));
    head.append(element("h2", "post-title", post.title), view);

    // search results don't say how many images a post has
    const picture = element("span", "thumbnail");
    const image = document.createElement("img");
    image.src = postImageUrl(post, 0);
    image.alt = "";
    image.loading = "lazy";
    image.addEventListener("error", () => image.remove());
    picture.append(image);

    const author = element("p", "author");
    author.append(avatar(post.userId), element("span", "", post.username));
    const details = element("div", "details");
    details.append(author, element("p", "likes", tn("post.likes", post.likesCount)), element("p", "description", post.description));
    const body = element("div", "post-result-body");
    body.append(picture, details);
    row.append(head, body);
    return row;
}

function showMessage(text) {
    message.textContent = text ?? "";
}

function keepQuery(text) {
    const url = new URL(location.href);
    if (text) url.searchParams.set("q", text);
    else url.searchParams.delete("q");
    history.replaceState(null, "", url);
}

async function search(text) {
    pending?.abort();
    keepQuery(text);
    if (text.length < MIN_CHARS) {
        results.replaceChildren();
        showMessage(null);
        return;
    }
    const controller = new AbortController();
    pending = controller;
    try {
        const items = await api("GET", `/search?text=${encodeURIComponent(text)}`, undefined, { signal: controller.signal });
        results.replaceChildren(...items.map((item) => (item.type === "user" ? userRow(item) : postRow(item))));
        showMessage(items.length === 0 ? t("search.noResults") : null);
    } catch (err) {
        if (controller.signal.aborted) return;
        results.replaceChildren();
        showMessage(err.message);
    }
}

input.addEventListener("input", () => {
    clearTimeout(timer);
    timer = setTimeout(() => search(input.value.trim()), DEBOUNCE_MS);
});

form.addEventListener("submit", (event) => {
    event.preventDefault();
    clearTimeout(timer);
    search(input.value.trim());
});

const query = new URLSearchParams(location.search).get("q");
if (query) {
    input.value = query;
    search(query.trim());
}
