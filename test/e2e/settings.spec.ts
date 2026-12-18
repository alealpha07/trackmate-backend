import type { Page } from "@playwright/test";
import { expect, logIn, newUser, STRINGS, test } from "./fixtures.js";
import { RIDER } from "./seed.js";

const en = STRINGS.en;
const LIGHT_BACKGROUND = "rgb(245, 245, 245)";
const DARK_BACKGROUND = "rgb(18, 18, 18)";

async function choose(page: Page, button: "#theme" | "#language", label: string) {
    await page.locator(button).click();
    // a language reloads the page, so click instead of check
    await page.locator("dialog").getByLabel(label, { exact: true }).click();
    await expect(page.locator("dialog")).toHaveCount(0);
}

const background = (page: Page) => page.locator("body").evaluate((body) => getComputedStyle(body).backgroundColor);
const dialog = (page: Page) => page.locator("dialog[open]");

test.describe("as the rider", () => {
    test.beforeEach(async ({ page }) => {
        await logIn(page);
        await page.goto("/web/settings");
        await expect(page.locator("h1")).toHaveText(en["settings.title"]);
    });

    test("lists the app's settings, with the current theme and language", async ({ page }) => {
        await expect(page.locator(".settings-list li")).toHaveText([
            en["settings.credits"], en["legal.privacy"], en["legal.terms"],
            `${en["settings.theme"]}: ${en["settings.systemDefault"]}`, `${en["settings.language"]}: ${en["settings.systemDefault"]}`,
            en["settings.changePassword"], en["settings.export"], en["settings.deleteAccount"],
        ]);
        await expect(page.getByRole("link", { name: en["legal.privacy"] })).toHaveAttribute("href", "/privacy?lang=en");
        await expect(page.getByRole("link", { name: en["legal.terms"] })).toHaveAttribute("href", "/terms?lang=en");
        await page.getByRole("link", { name: en["settings.credits"] }).click();
        await expect(page.locator("h1")).toHaveText(en["credits.title"]);
        await page.locator("#back").click();
        await expect(page).toHaveURL(/\/web\/settings$/);
    });

    test("the language is kept across reloads and pages, and reaches the server", async ({ page }) => {
        await choose(page, "#language", "Italiano");
        await expect(page.locator("html")).toHaveAttribute("lang", "it");
        await expect(page.locator("h1")).toHaveText(STRINGS.it["settings.title"]);
        await expect(page.locator("#language")).toHaveText(`${STRINGS.it["settings.language"]}: Italiano`);
        await expect(page.getByRole("link", { name: STRINGS.it["legal.privacy"] })).toHaveAttribute("href", "/privacy?lang=it");

        const vehicles = page.waitForRequest("**/vehicle");
        await page.goto("/web/plan");
        expect((await vehicles).headers()["accept-language"]).toBe("it");
        await expect(page.locator("h1")).toHaveText(STRINGS.it["nav.navigate"]);

        await page.goto("/login");
        await expect(page).toHaveURL(/\/web\/home$/);
        await page.goto("/credits");
        await expect(page.locator("html")).toHaveAttribute("lang", "it");

        await page.goto("/web/settings");
        await choose(page, "#language", STRINGS.it["settings.systemDefault"]);
        await expect(page.locator("h1")).toHaveText(en["settings.title"]);
    });

    test("the theme applies at once and is kept across reloads and pages", async ({ page }) => {
        expect(await background(page)).toBe(LIGHT_BACKGROUND);
        await choose(page, "#theme", en["settings.themeDark"]);
        await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
        expect(await background(page)).toBe(DARK_BACKGROUND);
        await expect(page.locator("#theme")).toHaveText(`${en["settings.theme"]}: ${en["settings.themeDark"]}`);

        await page.reload();
        await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
        await page.goto("/privacy");
        expect(await background(page)).toBe(DARK_BACKGROUND);

        await page.goto("/web/settings");
        await choose(page, "#theme", en["settings.systemDefault"]);
        await expect(page.locator("html")).not.toHaveAttribute("data-theme");
        expect(await background(page)).toBe(LIGHT_BACKGROUND);
    });

    test("a cancelled choice changes nothing", async ({ page }) => {
        await page.locator("#theme").click();
        await dialog(page).getByRole("button", { name: en["dialog.cancel"] }).click();
        await expect(page.locator("dialog")).toHaveCount(0);
        await expect(page.locator("html")).not.toHaveAttribute("data-theme");
    });

    test("download my data is the export", async ({ page }) => {
        const download = page.waitForEvent("download");
        await page.locator("#export").click();
        expect((await download).suggestedFilename()).toBe(`trackmate-${RIDER.username}.zip`);
    });

    test("the change password dialog checks the new password first", async ({ page }) => {
        let asked = false;
        page.on("request", (request) => (asked ||= request.url().endsWith("/auth/password")));
        await page.locator("#change-password").click();
        await dialog(page).getByLabel(en["password.old"]).fill(RIDER.password);
        await dialog(page).getByLabel(en["password.new"]).fill("short");
        await dialog(page).getByLabel(en["password.confirm"]).fill("other");
        await dialog(page).getByRole("button", { name: en["dialog.save"] }).click();
        await expect(dialog(page).locator(".field-error:visible")).toHaveText([en["password.tooShort"], en["password.mismatch"]]);
        expect(asked).toBe(false);

        await dialog(page).getByLabel(en["password.new"]).fill("a-new-long-password");
        await dialog(page).getByLabel(en["password.confirm"]).fill("a-new-long-password");
        await dialog(page).getByLabel(en["password.old"]).fill("wrong-password");
        await dialog(page).getByRole("button", { name: en["dialog.save"] }).click();
        await expect(dialog(page).getByLabel(en["password.old"])).toHaveAttribute("aria-invalid");
        await expect(dialog(page).locator(".field-error:visible")).toHaveCount(1);
        await page.keyboard.press("Escape");
        await expect(page.locator("dialog")).toHaveCount(0);
    });

    test("log out goes back to the login page", async ({ page }) => {
        await page.locator("#logout").click();
        await expect(page).toHaveURL(/\/login$/);
        await page.goto("/web/settings");
        await expect(page).toHaveURL(/\/login$/);
    });
});

test("a changed password works at the next login", async ({ page }) => {
    const user = await newUser(page, "changer");
    await page.goto("/web/settings");
    await page.locator("#change-password").click();
    await dialog(page).getByLabel(en["password.old"]).fill(user.password);
    await dialog(page).getByLabel(en["password.new"]).fill("a-new-long-password");
    await dialog(page).getByLabel(en["password.confirm"]).fill("a-new-long-password");
    await dialog(page).getByRole("button", { name: en["dialog.save"] }).click();
    await expect(page.locator("dialog")).toHaveCount(0);
    await expect(page.locator(".toast")).toHaveText(en["password.changed"]);

    await page.request.post("/auth/logout");
    expect((await page.request.post("/auth/login", { data: user })).ok()).toBe(false);
    expect((await page.request.post("/auth/login", { data: { ...user, password: "a-new-long-password" } })).ok()).toBe(true);
});

test("deleting the account needs the password, then logs out for good", async ({ page }) => {
    const user = await newUser(page, "leaver");
    await page.goto("/web/settings");
    await page.locator("#delete-account").click();
    await expect(dialog(page)).toContainText(en["deleteAccount.message"]);
    const password = dialog(page).getByLabel(en["auth.password"]);
    await password.fill("wrong-password");
    await dialog(page).getByRole("button", { name: en["deleteAccount.confirm"] }).click();
    await expect(password).toHaveAttribute("aria-invalid");

    await password.fill(user.password);
    await dialog(page).getByRole("button", { name: en["deleteAccount.confirm"] }).click();
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.locator(".toast")).toHaveText(en["deleteAccount.done"]);
    expect((await page.request.post("/auth/login", { data: user })).ok()).toBe(false);
});

test.describe("a German browser", () => {
    test.use({ locale: "de-DE" });

    test("gets German pages and German server errors", async ({ page }) => {
        await page.goto("/login");
        await expect(page.locator("html")).toHaveAttribute("lang", "de");
        await expect(page.locator("h1")).toHaveText(STRINGS.de["login.title"]);

        await page.locator("#username").fill(RIDER.username);
        await page.locator("#password").fill("wrong-password");
        await page.locator("button[type=submit]").click();
        const german = await (await page.request.post("/auth/login", {
            data: { username: RIDER.username, password: "wrong-password" },
            headers: { "Accept-Language": "de" },
        })).text();
        await expect(page.locator("#error")).toHaveText(german);
    });
});

test("the nav links the tabs and marks the open one", async ({ page }) => {
    await logIn(page);
    await page.goto("/web/settings");
    const nav = page.getByRole("navigation", { name: en["nav.label"] });
    await expect(nav.locator("a[aria-current=page]")).toHaveText(en["nav.profile"]);
    await nav.getByRole("link", { name: en["nav.navigate"] }).click();
    await expect(page).toHaveURL(/\/web\/plan$/);
    await expect(nav.locator("a[aria-current=page]")).toHaveText(en["nav.navigate"]);

    const rail = (await nav.boundingBox())!;
    expect(rail.x).toBe(0);
    expect(rail.height).toBe(page.viewportSize()!.height);
    expect((await page.locator("#open-planner").boundingBox())!.x).toBeGreaterThan(rail.width);
    await page.locator("#open-planner").click();
    expect((await page.locator(".panel").boundingBox())!.x).toBeGreaterThan(rail.width);
});
