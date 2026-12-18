import { expect, logIn, newUser, STRINGS, test } from "./fixtures.js";

const en = STRINGS.en;

test("the quests tab shows the level and the quests, and collecting levels up", async ({ page }) => {
    await newUser(page, "quester");
    await page.goto("/web/home");
    const nav = page.getByRole("navigation", { name: en["nav.label"] });
    await nav.getByRole("link", { name: en["nav.quests"] }).click();
    await expect(page).toHaveURL(/\/web\/quests$/);
    await expect(nav.locator("a[aria-current=page]")).toHaveText(en["nav.quests"]);

    await expect(page.locator("#level-title")).toHaveText("Current level: 1");
    await expect(page.locator(".level-circle")).toHaveText(["0", "1", "2"]);
    await expect(page.getByLabel(en["quests.progressNext"])).toHaveJSProperty("value", 950);

    const quests = page.locator(".quest");
    await expect(quests).toHaveCount(3);
    await expect(quests.nth(0)).toContainText("Record 1 track by bicycle");
    await expect(quests.nth(0)).toContainText("1 / 1");
    await expect(quests.nth(1)).toContainText("12 / 50");
    await expect(quests.nth(2).getByRole("img", { name: en["vehicle.car"] })).toBeVisible();
    await expect(quests.nth(1).getByRole("button", { name: /^Collect/ })).toBeDisabled();
    await expect(quests.nth(2).getByRole("button", { name: /^Collect/ })).toBeDisabled();

    await quests.nth(0).getByRole("button", { name: /^Collect/ }).click();
    await expect(quests).toHaveCount(2);
    await expect(page.locator("#level-title")).toHaveText("Current level: 2");
    await expect(page.locator(".level-circle")).toHaveText(["1", "2", "3"]);
    await expect(page.getByLabel(en["quests.progressNext"])).toHaveJSProperty("value", 50);
    await expect(page.getByRole("status")).toHaveCount(0);
});

test("without quests the page says when new ones come", async ({ page }) => {
    await newUser(page, "idler");
    await page.goto("/web/quests");
    await expect(page.locator("#level-title")).toHaveText("Current level: 0");
    await expect(page.locator(".level-circle")).toHaveText(["0", "1", "2"]);
    await expect(page.locator(".level-circle.reached")).toHaveText(["0"]);
    await expect(page.getByText(en["quests.empty"])).toBeVisible();
    await expect(page.locator(".quest")).toHaveCount(0);
});

test("the quests page is in the page language", async ({ page }) => {
    await logIn(page);
    await page.addInitScript(() => localStorage.setItem("trackmate.language", "it"));
    await page.goto("/web/quests");
    await expect(page.locator("h1")).toHaveText(STRINGS.it["nav.quests"]);
    await expect(page.locator("#level-title")).toHaveText("Livello attuale: 0");
});
