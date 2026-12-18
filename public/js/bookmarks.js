import { api, applyTranslations } from "./common.js";
import { openPost, postGrid } from "./post.js";
import { initShell } from "./shell.js";

applyTranslations();
initShell();

const main = document.querySelector("main");
const error = document.getElementById("error");

function showError(message) {
    error.textContent = message;
    error.hidden = !message;
}

// a post unsaved in the dialog leaves the grid when the dialog closes
async function open(post) {
    const dialog = await openPost(post, { onChanged: load });
    dialog.addEventListener("close", () => {
        if (!post.saved) load();
    });
}

async function load() {
    try {
        const posts = await api("GET", "/post/saved");
        document.getElementById("posts").replaceChildren(postGrid(posts, open));
        showError("");
    } catch (err) {
        showError(err.message);
    } finally {
        main.removeAttribute("aria-busy");
    }
}

load();
