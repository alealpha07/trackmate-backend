import { api, applyTranslations, t } from "/web/lib/common.js";
import { toast } from "/web/lib/dialogs.js";
import { ICONS } from "/web/lib/icons.js";
import { initShell } from "/web/lib/shell.js";

applyTranslations();
initShell();

const main = document.querySelector("main");
const error = document.getElementById("error");

function showError(message) {
    error.textContent = message;
    error.hidden = !message;
}

// the app's three circles: the level before, this one and the next; reached ones are teal
function showLevel({ level, experience }) {
    document.getElementById("level-title").textContent = t("quests.currentLevel", level);
    const first = Math.max(level - 1, 0);
    const reached = level === 0 ? 1 : 2;
    document.querySelectorAll(".level-circle").forEach((circle, i) => {
        circle.textContent = first + i;
        circle.classList.toggle("reached", i < reached);
    });
    const bars = document.querySelectorAll(".level-bar");
    bars[0].hidden = level < 2;
    bars[1].classList.toggle("reached", level > 0);
    const progress = document.getElementById("level-progress");
    progress.value = experience;
    progress.title = `${experience} / ${progress.max}`;
}

function questItem(quest) {
    const item = document.createElement("li");
    item.className = "quest";
    const points = document.createElement("span");
    points.className = "quest-points";
    points.textContent = quest.experience;
    points.title = t("quests.points", quest.experience);
    const body = document.createElement("div");
    body.className = "quest-body";
    const description = document.createElement("p");
    description.className = "quest-description";
    if (ICONS[quest.vehicle]) {
        description.insertAdjacentHTML("afterbegin", ICONS[quest.vehicle]);
        const icon = description.firstElementChild;
        icon.removeAttribute("aria-hidden");
        icon.setAttribute("role", "img");
        icon.setAttribute("aria-label", t(`vehicle.${quest.vehicle}`));
    }
    description.append(quest.description);
    const progress = document.createElement("p");
    progress.className = "quest-progress";
    progress.textContent = `${quest.progress} / ${quest.maxProgress}`;
    body.append(description, progress);
    const collect = document.createElement("button");
    collect.type = "button";
    collect.className = "button small";
    collect.textContent = t("quests.collect");
    collect.setAttribute("aria-label", t("quests.collectLabel", quest.description));
    collect.disabled = quest.progress < quest.maxProgress;
    collect.addEventListener("click", async () => {
        collect.disabled = true;
        try {
            await api("PUT", "/quest", { id: quest.id });
        } catch (err) {
            toast(err.message);
        }
        load();
    });
    item.append(points, body, collect);
    return item;
}

async function load() {
    try {
        // the level changes with each collect, so never the cached user
        const [user, quests] = await Promise.all([api("GET", "/auth/user"), api("GET", "/quest")]);
        showLevel(user);
        document.getElementById("quest-list").replaceChildren(...quests.map(questItem));
        document.getElementById("quests-empty").hidden = quests.length > 0;
        showError("");
    } catch (err) {
        showError(err.message);
    } finally {
        main.removeAttribute("aria-busy");
    }
}

// like the app's onResume: back from another page shows fresh progress
addEventListener("pageshow", (event) => {
    if (event.persisted) load();
});
load();
