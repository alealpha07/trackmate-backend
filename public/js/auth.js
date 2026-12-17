import { api, applyTranslations, HOME, legalUrl, t } from "./common.js";
import { showFlash } from "./dialogs.js";

applyTranslations();
showFlash();

const acceptText = document.getElementById("acceptText");
if (acceptText) {
    const link = (page, label) => `<a href="${legalUrl(page)}" target="_blank">${t(label)}</a>`;
    acceptText.innerHTML = t("register.accept", link("terms", "legal.terms"), link("privacy", "legal.privacy"));
}

const form = document.querySelector("form");
const error = document.getElementById("error");
const submit = form.querySelector("button[type=submit]");

// an old error would sit next to the browser's own hint
form.addEventListener("invalid", () => (error.hidden = true), true);
form.addEventListener("input", () => (error.hidden = true));

form.addEventListener("submit", async (event) => {
    event.preventDefault();
    error.hidden = true;
    submit.disabled = true;
    const data = Object.fromEntries(new FormData(form));
    try {
        if (form.dataset.mode === "register") await api("POST", "/auth/register", { ...data, acceptTerms: form.elements.acceptTerms.checked });
        await api("POST", "/auth/login", { username: data.username, password: data.password });
        location.replace(HOME);
    } catch (err) {
        error.textContent = err.message;
        error.hidden = false;
    } finally {
        submit.disabled = false;
    }
});
