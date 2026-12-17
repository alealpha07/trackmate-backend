import { t, takeFlash } from "./common.js";

const TOAST_MS = 4000;
let idCount = 0;
const uniqueId = (prefix) => `${prefix}-${++idCount}`;

// like the app's AlertDialog: onConfirm may throw to show its message, or return false to stay open
export function openDialog({ title, message, content = [], confirmLabel, danger = false, onConfirm }) {
    const dialog = document.createElement("dialog");
    dialog.className = "dialog";
    const form = document.createElement("form");

    const heading = document.createElement("h2");
    heading.id = uniqueId("dialog-title");
    heading.textContent = title;
    dialog.setAttribute("aria-labelledby", heading.id);
    form.append(heading);
    if (message) {
        const text = document.createElement("p");
        text.className = "message";
        text.textContent = message;
        form.append(text);
    }
    form.append(...content);

    const error = document.createElement("p");
    error.className = "error";
    error.setAttribute("role", "alert");
    error.hidden = true;

    const actions = document.createElement("div");
    actions.className = "actions";
    const cancel = document.createElement("button");
    cancel.type = "button";
    cancel.className = "text-button";
    cancel.textContent = t("dialog.cancel");
    cancel.addEventListener("click", () => dialog.close());
    actions.append(cancel);
    let confirm = null;
    if (confirmLabel) {
        confirm = document.createElement("button");
        confirm.type = "submit";
        confirm.className = `text-button${danger ? " danger" : ""}`;
        confirm.textContent = confirmLabel;
        actions.append(confirm);
    }
    form.append(error, actions);

    form.addEventListener("submit", async (event) => {
        event.preventDefault();
        if (!confirm) return;
        error.hidden = true;
        confirm.disabled = true;
        try {
            if ((await onConfirm?.(form)) !== false) dialog.close();
        } catch (err) {
            error.textContent = err.message;
            error.hidden = false;
        } finally {
            confirm.disabled = false;
        }
    });
    // the form fills the dialog, so a click on the dialog itself is on the backdrop
    dialog.addEventListener("click", (event) => {
        if (event.target === dialog) dialog.close();
    });
    dialog.addEventListener("close", () => dialog.remove());

    dialog.append(form);
    document.body.append(dialog);
    dialog.showModal();
    return dialog;
}

// resolves with the picked id, or null when cancelled
export function chooseOption({ title, options, current }) {
    return new Promise((resolve) => {
        const list = document.createElement("fieldset");
        list.className = "choices";
        const name = uniqueId("choice");
        let dialog = null;
        for (const option of options) {
            const label = document.createElement("label");
            const radio = document.createElement("input");
            radio.type = "radio";
            radio.name = name;
            radio.value = option.id;
            radio.checked = option.id === current;
            radio.addEventListener("change", () => {
                resolve(option.id);
                dialog.close();
            });
            label.append(radio, option.label);
            list.append(label);
        }
        dialog = openDialog({ title, content: [list] });
        dialog.addEventListener("close", () => resolve(null));
    });
}

export function textField({ label, type = "text", autocomplete, required = true }) {
    const group = document.createElement("div");
    group.className = "field-group";
    const input = document.createElement("input");
    input.id = uniqueId("field");
    input.type = type;
    input.required = required;
    if (autocomplete) input.autocomplete = autocomplete;
    const caption = document.createElement("label");
    caption.htmlFor = input.id;
    caption.textContent = label;
    const error = document.createElement("p");
    error.className = "field-error";
    error.id = uniqueId("field-error");
    error.hidden = true;
    input.setAttribute("aria-describedby", error.id);
    input.addEventListener("input", () => setFieldError(input, null));
    group.append(caption, input, error);
    return { group, input };
}

export function setFieldError(input, text) {
    const error = document.getElementById(input.getAttribute("aria-describedby"));
    error.textContent = text ?? "";
    error.hidden = !text;
    input.toggleAttribute("aria-invalid", !!text);
}

export function toast(text) {
    const box = document.createElement("div");
    box.className = "toast";
    box.setAttribute("role", "status");
    box.textContent = text;
    document.body.append(box);
    setTimeout(() => box.remove(), TOAST_MS);
}

export function showFlash() {
    const text = takeFlash();
    if (text) toast(text);
}
