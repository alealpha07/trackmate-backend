import { api, applyTranslations, compressImage, flash, t } from "/web/lib/common.js";
import { initShell } from "/web/lib/shell.js";
import { imageCarousel } from "/web/lib/post.js";

// a post without images is a draft the server drops on the next one
const MAX_IMAGES = 10;

applyTranslations();
initShell();

const form = document.getElementById("form");
const imageInput = document.getElementById("images");
const imageError = document.getElementById("images-error");
const preview = document.getElementById("preview");
const trackSelect = document.getElementById("track");
const create = document.getElementById("create");
const error = document.getElementById("error");
let images = [];

function showError(message) {
    error.textContent = message;
    error.hidden = !message;
}

function showImageError(message) {
    imageError.textContent = message ?? "";
    imageError.hidden = !message;
    imageInput.toggleAttribute("aria-invalid", !!message);
}

function showImages() {
    for (const image of preview.querySelectorAll("img")) URL.revokeObjectURL(image.src);
    preview.replaceChildren(images.length ? imageCarousel(images.map((file) => URL.createObjectURL(file))) : "");
}

// like the app, a new pick replaces the last one
imageInput.addEventListener("change", () => {
    const files = [...imageInput.files];
    if (files.length === 0) return;
    if (files.length > MAX_IMAGES) {
        imageInput.value = "";
        return showImageError(t("post.tooManyImages", MAX_IMAGES));
    }
    showImageError(null);
    images = files;
    showImages();
});

async function upload(postId) {
    let failed = 0;
    for (const file of images) {
        try {
            const data = new FormData();
            data.append("file", await compressImage(file), "post.jpg");
            await api("POST", `/post/image?id=${postId}`, data);
        } catch {
            failed++;
        }
    }
    return failed;
}

form.addEventListener("submit", async (event) => {
    event.preventDefault();
    showError("");
    if (images.length === 0) return showImageError(t("post.imagesMissing"));
    create.disabled = true;
    try {
        const { id } = await api("POST", "/post", {
            id: Number(trackSelect.value),
            title: form.elements.title.value.trim(),
            description: form.elements.description.value.trim(),
        });
        const failed = await upload(id);
        flash(t(failed ? "post.imageFailed" : "post.created"));
        location.href = "/web/profile";
    } catch (err) {
        showError(err.message);
        create.disabled = false;
    }
});

async function load() {
    const tracks = await api("GET", "/track");
    trackSelect.replaceChildren(...tracks.map((track) => new Option(track.name, track.id)));
    if (tracks.length === 0) {
        document.getElementById("no-tracks").hidden = false;
        trackSelect.disabled = true;
        create.disabled = true;
    }
}

load()
    .catch((err) => showError(err.message))
    .finally(() => form.removeAttribute("aria-busy"));
