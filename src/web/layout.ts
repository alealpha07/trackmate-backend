import fs from "fs";
import path from "path";

const WEB = path.join(import.meta.dirname, "..", "..", "web");
const APP_SCRIPT = "/web/lib/app.js";
const BASE_STYLE = "/web/lib/app.css";
// development reads the files on every request, so edits show without a restart
const CACHE = process.env.NODE_ENV === "production";
const IMPORT = /\b(?:from|import)\s*["']([^"']+)["']/g;

type Layout = { lang?: string; title: string; head?: string; body: string };

export function layout(values: Layout) {
    const filled: Record<string, string> = { lang: "en", head: "", ...values };
    return fs.readFileSync(path.join(WEB, "layout.html"), "utf8").replace(/\{\{(\w+)\}\}/g, (match, key) => filled[key] ?? "");
}

function fileOf(url: string) {
    if (url.startsWith("/web/lib/")) return path.join(WEB, "lib", url.slice("/web/lib/".length));
    if (url.startsWith("/web/")) return path.join(WEB, "routes", url.slice("/web/".length));
    return null;
}

// the modules a page loads, each after the ones it imports, so a component's styles come after its parts'
function moduleGraph(entries: string[]) {
    const seen = new Set<string>();
    const ordered: string[] = [];
    const visit = (url: string) => {
        const file = fileOf(url);
        if (seen.has(url) || !file || !fs.existsSync(file)) return;
        seen.add(url);
        for (const [, specifier] of fs.readFileSync(file, "utf8").matchAll(IMPORT)) {
            if (specifier.startsWith("/")) visit(specifier);
            else if (specifier.startsWith(".")) visit(new URL(specifier, `http://host${url}`).pathname);
        }
        ordered.push(url);
    };
    entries.forEach(visit);
    return ordered;
}

// a module's styles sit next to it, as x.css beside x.js: the base first, the page's own last so they win
function stylesOf(modules: string[]) {
    const styles = modules.map((url) => url.replace(/\.js$/, ".css")).filter((url) => fs.existsSync(fileOf(url)!));
    const rank = (url: string) => (url === BASE_STYLE ? 0 : url.startsWith("/web/lib/") ? 1 : 2);
    return styles.sort((a, b) => rank(a) - rank(b));
}

function renderView(name: string) {
    const text = fs.readFileSync(path.join(WEB, "routes", name, "page.html"), "utf8");
    const [, top = "", body = text] = /^([\s\S]*?)(<body[\s\S]*<\/body>)\s*$/.exec(text) ?? [];
    const titleTag = /<title>([\s\S]*?)<\/title>/.exec(top);
    const extras = top.replace(titleTag?.[0] ?? "", "").trim();
    const pageScript = `/web/${name}/page.js`;
    const entries = [APP_SCRIPT, ...(fs.existsSync(fileOf(pageScript)!) ? [pageScript] : [])];
    const modules = moduleGraph(entries);
    const head = [
        ...stylesOf(modules).map((url) => `<link rel="stylesheet" href="${url}">`),
        ...modules.filter((url) => !entries.includes(url)).map((url) => `<link rel="modulepreload" href="${url}">`),
        ...(extras ? [extras] : []),
        ...entries.map((url) => `<script type="module" src="${url}"></script>`),
    ];
    // filled per request, so the cached page serves every language
    return layout({
        lang: "{{lang}}",
        title: titleTag ? `TrackMate · ${titleTag[1].trim()}` : "TrackMate",
        head: head.map((line) => `\n    ${line}`).join(""),
        body: body.trim(),
    });
}

const rendered = new Map<string, string>();

export function view(name: string, lang: string) {
    if (!rendered.has(name) || !CACHE) rendered.set(name, renderView(name));
    return rendered.get(name)!.replace("{{lang}}", lang);
}
