import { api, currentUser, t, tn } from "./common.js";
import { openDialog, showModal, textField, toast } from "./dialogs.js";
import { ICONS } from "./icons.js";
import { trackUrl } from "./tracks.js";

// same limits as the server
const MAX_TITLE_LENGTH = 100;
const MAX_DESCRIPTION_LENGTH = 2000;

export const profileUrl = (userId) => `/web/profile?id=${userId}`;
export const postImageUrl = (post, index) => `/post/image?id=${post.id}&index=${index}`;

// the person icon stays underneath until the picture loads; users without one get a 404
export function avatar(userId, { version } = {}) {
    const box = document.createElement("span");
    box.className = "avatar";
    box.innerHTML = ICONS.profile;
    const image = document.createElement("img");
    image.alt = t("profile.picture");
    image.src = `/user/image?id=${userId}${version ? `&v=${version}` : ""}`;
    image.addEventListener("error", () => image.remove());
    box.append(image);
    return box;
}

function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
}

function iconButton(className, label, icon) {
    const button = element("button", `post-action ${className}`);
    button.type = "button";
    button.title = label;
    button.setAttribute("aria-label", label);
    button.innerHTML = icon;
    return button;
}

export function imageCarousel(sources) {
    const box = element("div", "carousel");
    const slides = element("div", "slides");
    const several = sources.length > 1;
    sources.forEach((source, i) => {
        const image = document.createElement("img");
        image.src = source;
        image.alt = several ? t("post.pictureOf", i + 1, sources.length) : t("post.picture");
        image.loading = "lazy";
        slides.append(image);
    });
    box.append(slides);
    if (several) {
        const step = (direction) => slides.scrollBy({ left: direction * slides.clientWidth, behavior: "smooth" });
        const previous = iconButton("previous", t("post.previous"), ICONS.chevronLeft);
        const next = iconButton("next", t("post.next"), ICONS.chevronRight);
        previous.addEventListener("click", () => step(-1));
        next.addEventListener("click", () => step(1));
        box.append(previous, next);

        // only shows where you are, the alt texts say it to screen readers
        const dots = element("div", "dots");
        dots.setAttribute("aria-hidden", "true");
        dots.append(...sources.map(() => element("span", "dot")));
        const showCurrent = () => {
            const current = slides.clientWidth ? Math.round(slides.scrollLeft / slides.clientWidth) : 0;
            [...dots.children].forEach((dot, i) => dot.classList.toggle("current", i === current));
        };
        slides.addEventListener("scroll", showCurrent, { passive: true });
        showCurrent();
        box.append(dots);
    }
    return box;
}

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

// ports configurePostView in the app's Posts.kt
export function postCard(post, { headingLevel = 2 } = {}) {
    const card = element("article", "post");
    const author = element("a", "post-author");
    author.href = profileUrl(post.userId);
    author.append(avatar(post.userId), element("span", "username", post.username));
    const title = element(`h${headingLevel}`, "post-title", post.title);
    title.id = `post-title-${post.id}`;
    card.setAttribute("aria-labelledby", title.id);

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

    like.addEventListener("click", async () => {
        like.disabled = true;
        try {
            if (post.liked) await api("DELETE", `/post/like?id=${post.id}`);
            else await api("POST", "/post/like", { id: post.id });
            post.liked = !post.liked;
            post.likeCount += post.liked ? 1 : -1;
            showLike();
        } catch (err) {
            toast(err.message);
        } finally {
            like.disabled = false;
        }
    });
    save.addEventListener("click", async () => {
        save.disabled = true;
        try {
            if (post.saved) await api("DELETE", `/post/save?id=${post.id}`);
            else await api("POST", "/post/save", { id: post.id });
            post.saved = !post.saved;
            showSave();
        } catch (err) {
            toast(err.message);
        } finally {
            save.disabled = false;
        }
    });
    shareButton.addEventListener("click", () => share(post).catch((err) => toast(err.message)));

    const images = Array.from({ length: post.imageCount }, (_, index) => postImageUrl(post, index));
    card.append(author, title, imageCarousel(images), actions, likes, description);
    return card;
}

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

function editPost(post, onChanged) {
    const title = textField({ label: t("post.titleHint"), value: post.title, maxLength: MAX_TITLE_LENGTH });
    const description = textField({
        label: t("post.descriptionHint"), value: post.description, multiline: true, maxLength: MAX_DESCRIPTION_LENGTH,
    });
    openDialog({
        title: t("post.editTitle"),
        message: t("post.editMessage", post.title),
        content: [title.group, description.group],
        confirmLabel: t("dialog.confirm"),
        onConfirm: async () => {
            await api("PUT", "/post", { id: post.id, title: title.input.value.trim(), description: description.input.value.trim() });
            onChanged();
        },
    });
}

function deletePost(post, onChanged) {
    openDialog({
        title: t("post.deleteTitle"),
        message: t("post.deleteMessage", post.title),
        confirmLabel: t("dialog.yes"),
        danger: true,
        onConfirm: async () => {
            await api("DELETE", `/post?id=${post.id}`);
            onChanged();
        },
    });
}

// onChanged runs after an edit or a delete of one's own post
export async function openPost(post, { onChanged = () => {} } = {}) {
    const me = await currentUser();
    const card = postCard(post);
    const close = iconButton("close", t("dialog.cancel"), ICONS.close);
    const body = element("div", "post-dialog-body");
    body.append(card);
    if (post.userId === me.id) {
        const actions = element("div", "actions");
        const remove = element("button", "text-button danger", t("dialog.delete"));
        const edit = element("button", "text-button", t("dialog.edit"));
        remove.type = edit.type = "button";
        actions.append(remove, edit);
        body.append(actions);
        remove.addEventListener("click", () => {
            dialog.close();
            deletePost(post, onChanged);
        });
        edit.addEventListener("click", () => {
            dialog.close();
            editPost(post, onChanged);
        });
    }
    const dialog = showModal("post-dialog", close, body);
    dialog.setAttribute("aria-labelledby", `post-title-${post.id}`);
    close.addEventListener("click", () => dialog.close());
    return dialog;
}

// for links and search results, which carry only the id; resolves with the dialog, or null
export async function openPostById(id, options) {
    try {
        return await openPost(await api("GET", `/post?id=${id}`), options);
    } catch (err) {
        toast(err.status === 404 ? t("post.unavailable") : err.message);
        return null;
    }
}
