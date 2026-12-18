import { Response } from "express";
import { layout } from "./layout.js";

export const escapeHtml = (text: string) =>
    text
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");

// embedded pages sit under the app's own toolbar, so no header or footer
type Page = { title: string; meta?: string; style?: string; body: string; embedded?: boolean };

// the pages rendered on the server, with the privacy and terms links in the footer
export function renderPage(res: Response, { title, meta = "", style = "", body, embedded = false }: Page) {
    const lang = res.getLocale();
    return layout({
        lang,
        title,
        head: `${meta}${style ? `
    <style>${style}
    </style>` : ""}`,
        body: `<body>${embedded ? "" : `
    <header class="app-bar"><img class="app-icon" src="/img/icon.webp" alt=""><h1>TrackMate</h1></header>`}
    <main>${body}
    </main>${embedded ? "" : `
    <footer class="legal-links"><a href="/privacy?lang=${lang}">${res.__("legal.privacy")}</a> · <a href="/terms?lang=${lang}">${res.__("legal.terms")}</a></footer>`}
</body>`,
    });
}
