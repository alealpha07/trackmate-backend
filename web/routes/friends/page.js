import { api, applyTranslations, currentUser, t } from "/web/lib/common.js";
import { openDialog, toast } from "/web/lib/dialogs.js";
import { ICONS } from "/web/lib/icons.js";
import { avatar, profileUrl } from "/web/lib/post.js";
import { initShell } from "/web/lib/shell.js";

applyTranslations();
initShell();

const main = document.querySelector("main");

function person(user, ...actions) {
    const item = document.createElement("li");
    item.className = "person";
    const name = document.createElement("span");
    name.className = "username";
    name.textContent = user.username;
    const view = document.createElement("a");
    view.className = "button small";
    view.href = profileUrl(user.id);
    view.textContent = t("friends.view");
    item.append(avatar(user.id), name, view, ...actions);
    return item;
}

function actionButton(className, label, { icon, onClick }) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = className;
    if (icon) {
        button.innerHTML = icon;
        button.title = label;
        button.setAttribute("aria-label", label);
    } else {
        button.textContent = label;
    }
    button.addEventListener("click", async () => {
        button.disabled = true;
        try {
            await onClick();
        } catch (err) {
            toast(err.message);
        } finally {
            button.disabled = false;
        }
    });
    return button;
}

function confirmRemove(user) {
    openDialog({
        title: t("friends.removeFriend"),
        message: t("friends.removeConfirm", user.username),
        confirmLabel: t("friends.remove"),
        danger: true,
        onConfirm: async () => {
            await api("DELETE", `/friend?id=${user.id}`);
            await load();
        },
    });
}

async function load() {
    const me = await currentUser();
    const [requests, friends] = await Promise.all([api("GET", "/friend/request"), api("GET", `/friend?id=${me.id}`)]);
    const senders = requests.map((request) => request.sender).filter(Boolean);

    document.getElementById("requests").hidden = senders.length === 0;
    document.getElementById("request-list").replaceChildren(...senders.map((user) => person(user,
        actionButton("icon-button accept", t("friends.accept"), {
            icon: ICONS.check,
            onClick: async () => {
                await api("PUT", "/friend/request", { id: user.id });
                await load();
            },
        }),
        actionButton("icon-button refuse", t("friends.refuse"), {
            icon: ICONS.close,
            onClick: async () => {
                await api("PATCH", "/friend/request", { id: user.id });
                await load();
            },
        }),
    )));
    document.getElementById("friend-list").replaceChildren(...friends.map((user) => person(user,
        actionButton("button secondary small", t("friends.remove"), { onClick: async () => confirmRemove(user) }),
    )));
}

load()
    .catch((err) => {
        const error = document.getElementById("error");
        error.textContent = err.message;
        error.hidden = false;
    })
    .finally(() => main.removeAttribute("aria-busy"));
