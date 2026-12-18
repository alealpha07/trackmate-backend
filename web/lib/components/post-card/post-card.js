import { api, t, tn } from "../../common.js";
import { toast } from "../../dialogs.js";
import { element } from "../../dom.js";
import { ICONS } from "../../icons.js";
import { postImageUrl, profileUrl, trackUrl } from "../../urls.js";
import { iconButton, imageCarousel } from "../image-carousel/image-carousel.js";
import { avatar } from "../user-avatar/user-avatar.js";

async function share(post) {
    const url = `${location.origin}/p/${post.id}`;
    if (navigator.share) {
        try {
            await navigator.share({ title: post.title, text: t("post.shareText", post.title), url });
        } catch {}
        return;
    }
    await navigator.clipboard.writeText(url);
    toast(t("post.linkCopied"));
}

function toggle(button, on, icons) {
    button.innerHTML = on ? icons[0] : icons[1];
    button.setAttribute("aria-pressed", String(on));
}

// like or save, then flip; the button waits for the server
function onToggle(button, run, show) {
    button.addEventListener("click", async () => {
        button.disabled = true;
        try {
            await run();
            show();
        } catch (err) {
            toast(err.message);
        } finally {
            button.disabled = false;
        }
    });
}

// ports configurePostView in the app's Posts.kt
class PostCard extends HTMLElement {
    render(post, { headingLevel = 2 } = {}) {
        this.className = "post";
        this.setAttribute("role", "article");
        const author = element("a", "post-author");
        author.href = profileUrl(post.userId);
        author.append(avatar(post.userId), element("span", "username", post.username));
        const title = element(`h${headingLevel}`, "post-title", post.title);
        title.id = `post-title-${post.id}`;
        this.setAttribute("aria-labelledby", title.id);

        const actions = element("div", "post-actions");
        const like = iconButton("like", t("post.like"), "");
        const save = iconButton("save", t("post.save"), "");
        const travel = element("a", "post-action travel");
        travel.href = trackUrl(post.trackId);
        travel.title = t("post.navigate");
        travel.setAttribute("aria-label", t("post.navigate"));
        travel.innerHTML = ICONS.navigate;
        const shareButton = iconButton("share", t("post.share"), ICONS.share);
        actions.append(like, travel, element("span", "spacer"), shareButton, save);
        const likes = element("p", "likes");
        const description = element("p", "description", post.description);

        const showLike = () => {
            toggle(like, post.liked, [ICONS.thumbUp, ICONS.thumbUpOff]);
            likes.textContent = tn("post.likes", post.likeCount);
        };
        const showSave = () => toggle(save, post.saved, [ICONS.bookmark, ICONS.bookmarkBorder]);
        showLike();
        showSave();
        onToggle(like, async () => {
            if (post.liked) await api("DELETE", `/post/like?id=${post.id}`);
            else await api("POST", "/post/like", { id: post.id });
            post.liked = !post.liked;
            post.likeCount += post.liked ? 1 : -1;
        }, showLike);
        onToggle(save, async () => {
            if (post.saved) await api("DELETE", `/post/save?id=${post.id}`);
            else await api("POST", "/post/save", { id: post.id });
            post.saved = !post.saved;
        }, showSave);
        shareButton.addEventListener("click", () => share(post).catch((err) => toast(err.message)));

        const images = Array.from({ length: post.imageCount }, (_, index) => postImageUrl(post, index));
        this.replaceChildren(author, title, imageCarousel(images), actions, likes, description);
        return this;
    }
}

customElements.define("post-card", PostCard);

export const postCard = (post, options) => document.createElement("post-card").render(post, options);
