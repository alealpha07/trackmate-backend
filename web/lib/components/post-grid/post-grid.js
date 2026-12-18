import { element } from "../../dom.js";
import { postImageUrl } from "../../urls.js";

export function postGrid(posts, onOpen) {
    const grid = element("ul", "post-grid");
    for (const post of posts) {
        const item = document.createElement("li");
        const button = element("button", "post-tile");
        button.type = "button";
        button.setAttribute("aria-label", post.title);
        if (post.imageCount > 0) {
            const image = document.createElement("img");
            image.src = postImageUrl(post, 0);
            image.alt = "";
            image.loading = "lazy";
            button.append(image);
        } else {
            button.append(element("span", "tile-title", post.title));
        }
        button.addEventListener("click", () => onOpen(post));
        item.append(button);
        grid.append(item);
    }
    return grid;
}
