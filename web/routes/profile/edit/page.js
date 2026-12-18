import { api, applyTranslations, compressImage, currentUser, flash, t } from "/web/lib/common.js";
import { toast } from "/web/lib/dialogs.js";
import { ICONS } from "/web/lib/icons.js";
import { avatar } from "/web/lib/post.js";
import { initShell } from "/web/lib/shell.js";

applyTranslations();
initShell();

const form = document.getElementById("form");
const photoInput = document.getElementById("photo");
const removeButton = document.getElementById("remove-photo");
const error = document.getElementById("error");
const vehicleSet = document.getElementById("vehicles");
let photo = null;
let picked = null;

function showError(message) {
    error.textContent = message;
    error.hidden = !message;
}

function pictureOf(box) {
    let image = box.querySelector("img");
    if (!image) {
        image = document.createElement("img");
        image.alt = t("profile.picture");
        box.append(image);
    }
    return image;
}

function vehicleCheck(vehicle, checked) {
    const label = document.createElement("label");
    label.className = "toggle";
    const input = document.createElement("input");
    input.type = "checkbox";
    input.name = "vehicle";
    input.value = vehicle.id;
    input.checked = checked;
    label.append(input);
    label.insertAdjacentHTML("beforeend", ICONS[vehicle.id]);
    label.append(t(`vehicle.${vehicle.id}`));
    return label;
}

async function load() {
    const me = await currentUser();
    photo = avatar(me.id);
    photo.querySelector("img").addEventListener("load", () => (removeButton.hidden = false));
    document.getElementById("avatar").replaceWith(photo);
    form.elements.bio.value = me.bio ?? "";
    const [vehicles, mine] = await Promise.all([api("GET", "/vehicle"), api("GET", "/user/vehicles")]);
    vehicleSet.append(...vehicles.map((vehicle) => vehicleCheck(vehicle, mine.includes(vehicle.id))));
}

photoInput.addEventListener("change", async () => {
    const file = photoInput.files[0];
    if (!file) return;
    try {
        picked = await compressImage(file);
        pictureOf(photo).src = URL.createObjectURL(picked);
        removeButton.hidden = false;
    } catch {
        showError(t("profile.imageFailed"));
    }
});

removeButton.addEventListener("click", async () => {
    picked = null;
    photoInput.value = "";
    try {
        await api("DELETE", "/user/image");
    } catch (err) {
        // 404: nothing on the server, only a picked photo
        if (err.status !== 404) return toast(err.message);
    }
    photo.querySelector("img")?.remove();
    removeButton.hidden = true;
    toast(t("photo.removed"));
});

form.addEventListener("submit", async (event) => {
    event.preventDefault();
    showError("");
    const vehicles = [...form.querySelectorAll("input[name=vehicle]:checked")].map((input) => input.value);
    if (vehicles.length === 0) return showError(t("profile.vehiclesMissing"));
    const save = document.getElementById("save");
    save.disabled = true;
    try {
        if (picked) {
            const data = new FormData();
            data.append("file", picked, "profile.jpg");
            await api("POST", "/user/image", data);
        }
        await api("PUT", "/user", { bio: form.elements.bio.value.trim() });
        await api("PUT", "/user/vehicles", { vehicles });
        flash(t("profile.updated"));
        location.href = "/web/profile";
    } catch (err) {
        showError(err.message);
        save.disabled = false;
    }
});

load()
    .catch((err) => showError(err.message))
    .finally(() => form.removeAttribute("aria-busy"));
