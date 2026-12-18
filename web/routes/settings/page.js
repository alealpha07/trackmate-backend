import {
    api, applyTranslations, flash, t, LANGUAGES, THEMES, savedLanguage, saveLanguage, savedTheme, saveTheme,
} from "/web/lib/common.js";
import { chooseOption, openDialog, setFieldError, textField, toast } from "/web/lib/dialogs.js";
import { ICONS } from "/web/lib/icons.js";
import { initShell } from "/web/lib/shell.js";

// same rule as the server and the app
const MIN_PASSWORD_LENGTH = 8;
const THEME_LABELS = { system: "settings.systemDefault", light: "settings.themeLight", dark: "settings.themeDark" };

applyTranslations();
initShell();

// after the translations, which replace the text
for (const item of document.querySelectorAll("[data-icon]")) item.insertAdjacentHTML("afterbegin", ICONS[item.dataset.icon]);

const themeButton = document.getElementById("theme");
const languageButton = document.getElementById("language");

function showValue(button, label, value) {
    button.querySelector(".value").textContent = t("settings.value", label, value);
}

function showTheme() {
    showValue(themeButton, t("settings.theme"), t(THEME_LABELS[savedTheme()]));
}

function showLanguage() {
    const name = LANGUAGES.find((language) => language.id === savedLanguage())?.name ?? t("settings.systemDefault");
    showValue(languageButton, t("settings.language"), name);
}

showTheme();
showLanguage();

themeButton.addEventListener("click", async () => {
    const theme = await chooseOption({
        title: t("settings.theme"),
        options: THEMES.map((id) => ({ id, label: t(THEME_LABELS[id]) })),
        current: savedTheme(),
    });
    if (!theme) return;
    saveTheme(theme);
    showTheme();
});

languageButton.addEventListener("click", async () => {
    const id = await chooseOption({
        title: t("settings.language"),
        options: [{ id: "system", label: t("settings.systemDefault") }, ...LANGUAGES.map(({ id, name }) => ({ id, label: name }))],
        current: savedLanguage() ?? "system",
    });
    if (!id) return;
    saveLanguage(id === "system" ? null : id);
    // every string is rendered once, so start over in the new language
    location.reload();
});

document.getElementById("change-password").addEventListener("click", () => {
    const old = textField({ label: t("password.old"), type: "password", autocomplete: "current-password" });
    const fresh = textField({ label: t("password.new"), type: "password", autocomplete: "new-password" });
    const confirm = textField({ label: t("password.confirm"), type: "password", autocomplete: "new-password" });
    openDialog({
        title: t("settings.changePassword"),
        content: [old.group, fresh.group, confirm.group],
        confirmLabel: t("dialog.save"),
        onConfirm: async () => {
            const tooShort = fresh.input.value.length < MIN_PASSWORD_LENGTH;
            const mismatch = fresh.input.value !== confirm.input.value;
            setFieldError(fresh.input, tooShort ? t("password.tooShort") : null);
            setFieldError(confirm.input, mismatch ? t("password.mismatch") : null);
            if (tooShort || mismatch) return false;
            try {
                await api("PUT", "/auth/password", { oldPassword: old.input.value, newPassword: fresh.input.value });
            } catch (err) {
                // 403 is a wrong current password, anything else is about the new one
                if (err.status === 403) setFieldError(old.input, err.message);
                else if (err.status) setFieldError(fresh.input, err.message);
                else throw err;
                return false;
            }
            toast(t("password.changed"));
        },
    });
});

document.getElementById("delete-account").addEventListener("click", () => {
    const password = textField({ label: t("auth.password"), type: "password", autocomplete: "current-password" });
    openDialog({
        title: t("settings.deleteAccount"),
        message: t("deleteAccount.message"),
        content: [password.group],
        confirmLabel: t("deleteAccount.confirm"),
        danger: true,
        onConfirm: async () => {
            try {
                await api("DELETE", "/user", { password: password.input.value });
            } catch (err) {
                if (!err.status) throw err;
                setFieldError(password.input, err.message);
                return false;
            }
            flash(t("deleteAccount.done"));
            location.replace("/login");
        },
    });
});

document.getElementById("logout").addEventListener("click", async () => {
    await api("POST", "/auth/logout").catch(() => {});
    location.replace("/login");
});
