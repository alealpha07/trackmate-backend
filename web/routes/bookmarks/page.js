import { api } from "/web/lib/common.js";
import { openPost } from "/web/lib/components/post-card/post-dialog.js";
import { postGrid } from "/web/lib/components/post-grid/post-grid.js";
import { loadPage } from "/web/lib/status.js";

// a post unsaved in the dialog leaves the grid when the dialog closes
async function open(post) {
    const dialog = await openPost(post, { onChanged: load });
    dialog.addEventListener("close", () => {
        if (!post.saved) load();
    });
}

function load() {
    return loadPage(async () => {
        const posts = await api("GET", "/post/saved");
        document.getElementById("posts").replaceChildren(postGrid(posts, open));
    });
}

load();
