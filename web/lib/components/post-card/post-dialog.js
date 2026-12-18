import { api, currentUser, t } from "../../common.js";
import { openDialog, showModal, textField, toast } from "../../dialogs.js";
import { element } from "../../dom.js";
import { ICONS } from "../../icons.js";
import { iconButton } from "../image-carousel/image-carousel.js";
import { postCard } from "./post-card.js";

// same limits as the server
const MAX_TITLE_LENGTH = 100;
const MAX_DESCRIPTION_LENGTH = 2000;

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
    const close = iconButton("close", t("dialog.cancel"), ICONS.close);
    const body = element("div", "post-dialog-body");
    body.append(postCard(post));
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
