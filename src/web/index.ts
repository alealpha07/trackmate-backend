import express, { NextFunction, Request, Response } from "express";
import fs from "fs";
import path from "path";
import { view } from "./layout.js";

const ROOT = path.join(import.meta.dirname, "..", "..");
const ROUTES = path.join(ROOT, "web", "routes");
// same as HOME in web/lib/urls.js
export const HOME = "/web/home";
export const LOGIN = "/login";
// the pages a visitor needs before logging in stay outside /web
const ROOT_PAGES = new Set(["login", "register", "credits"]);
const LOGIN_PAGES = new Set(["login", "register"]);

// every folder of web/routes with a page.html is a page, at the URL of its path
function findPages(directory = ROUTES): string[] {
    return fs.readdirSync(directory, { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .flatMap((entry) => {
            const folder = path.join(directory, entry.name);
            const page = fs.existsSync(path.join(folder, "page.html")) ? [path.relative(ROUTES, folder).split(path.sep).join("/")] : [];
            return [...page, ...findPages(folder)];
        });
}

// decided here, so the pages never ask /auth/user and log a 401
function access(name: string) {
    if (LOGIN_PAGES.has(name)) return (request: Request, response: Response, next: NextFunction) => (request.isAuthenticated() ? response.redirect(HOME) : next());
    if (ROOT_PAGES.has(name)) return (request: Request, response: Response, next: NextFunction) => next();
    return (request: Request, response: Response, next: NextFunction) => (request.isAuthenticated() ? next() : response.redirect(LOGIN));
}

// only scripts and styles: a page.html is served through its route
const assets = (directory: string) => {
    const serve = express.static(directory, { index: false });
    return (request: Request, response: Response, next: NextFunction) =>
        (/\.(js|css)$/.test(request.path) ? serve(request, response, next) : next());
};

// served from here so browsers never contact Google Fonts or a CDN (GDPR)
const vendor = (pkg: string) => express.static(path.join(ROOT, "node_modules", pkg));
const licence = (file: string) => (request: Request, response: Response) =>
    response.type("text/plain").sendFile(path.join(ROOT, "node_modules", file));

const router = express.Router();

for (const name of findPages()) {
    router.get(ROOT_PAGES.has(name) ? `/${name}` : `/web/${name}`, access(name), (request, response) => response.type("html").send(view(name, response.getLocale())));
}
router.use("/web/lib", assets(path.join(ROOT, "web", "lib")));
router.use("/web", assets(ROUTES));
router.use(express.static(path.join(ROOT, "public")));
router.use("/vendor/maplibre-gl", vendor("maplibre-gl/dist"));
// the licences are at the package roots, outside dist
router.use("/vendor/maplibre-gl/LICENSE.txt", licence("maplibre-gl/LICENSE.txt"));
router.use("/vendor/roboto", vendor("@fontsource/roboto"));
router.use("/vendor/chart.js", vendor("chart.js/dist"));
router.use("/vendor/chart.js/LICENSE.md", licence("chart.js/LICENSE.md"));
router.get("/", (request, response) => response.redirect(request.isAuthenticated() ? HOME : LOGIN));

export default router;
