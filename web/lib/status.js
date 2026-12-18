export function showError(message) {
    const error = document.getElementById("error");
    error.textContent = message;
    error.hidden = !message;
}

// the busy part of the page (its main, or a form) stays aria-busy until the load is done, whatever the outcome
export async function loadPage(task, busy = document.querySelector("main")) {
    try {
        await task();
        showError("");
    } catch (err) {
        showError(err.message);
    } finally {
        busy.removeAttribute("aria-busy");
    }
}
