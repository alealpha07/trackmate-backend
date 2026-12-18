import { createTrack, createTravel, expect, newUser, otherUser, STRINGS, test } from "./fixtures.js";

const en = STRINGS.en;

test("saved tracks open from Navigate: stats, edit, delete and ▲", async ({ page }) => {
    await newUser(page, "tracker");
    const loop = await createTrack(page.request, "Canal loop");
    await createTravel(page.request, loop, 754.3, 22, 19.27);
    await createTrack(page.request, "Old road");

    await page.goto("/web/plan");
    await page.getByRole("link", { name: en["tracks.title"] }).click();
    await expect(page).toHaveURL(/\/web\/saved-tracks$/);
    await expect(page.locator("h1")).toHaveText(en["tracks.title"]);
    const nav = page.getByRole("navigation", { name: en["nav.label"] });
    await expect(nav.locator("a[aria-current=page]")).toHaveText(en["nav.navigate"]);

    const row = (name: string) => page.locator(".track-item").filter({ has: page.getByRole("heading", { name }) });
    await expect(row("Canal loop")).toContainText("Best time: 00:12:34");
    await expect(row("Canal loop")).toContainText("Max speed: 22.00 km/h");
    await expect(row("Canal loop")).toContainText("Best avg speed: 19.27 km/h");
    await expect(row("Old road")).toContainText("Best time: N/A");
    await expect(row("Old road").getByRole("img", { name: en["vehicle.bicycle"] })).toBeVisible();

    await row("Canal loop").getByRole("button", { name: `${en["tracks.edit"]}: Canal loop` }).click();
    const dialog = page.locator("dialog[open]");
    await expect(dialog.getByRole("heading")).toHaveText(en["tracks.edit"]);
    await expect(dialog.getByLabel(en["plan.vehicle"])).toHaveValue("bicycle");
    await dialog.getByLabel(en["tracks.name"]).fill("Canal ring");
    await dialog.getByRole("button", { name: en["dialog.save"] }).click();
    await expect(page.getByRole("status").filter({ hasText: en["tracks.updated"] })).toBeVisible();
    await expect(row("Canal ring")).toBeVisible();

    await row("Old road").getByRole("button", { name: `${en["tracks.delete"]}: Old road` }).click();
    await expect(dialog).toContainText("Do you really want to delete the track Old road?");
    await dialog.getByRole("button", { name: en["dialog.yes"] }).click();
    await expect(page.getByRole("status").filter({ hasText: en["tracks.deleted"] })).toBeVisible();
    await expect(page.locator(".track-item")).toHaveCount(1);

    await row("Canal ring").getByRole("link", { name: `${en["tracks.open"]}: Canal ring` }).click();
    await expect(page).toHaveURL(`/web/track?id=${loop}`);
    await expect(page.getByRole("heading", { level: 2 })).toHaveText("Canal ring");
});

test("a class the server refuses keeps the dialog open with its message", async ({ page, baseURL }) => {
    await newUser(page, "climber");
    const shared = await createTrack(page.request, "Shared hill");
    await page.request.put("/user/vehicles", { data: { vehicles: ["bicycle", "foot"] } });
    // a post makes the track visible to others, who may travel it
    expect((await page.request.post("/post", { data: { id: shared, title: "Shared hill", description: "Steep" } })).ok()).toBe(true);
    const pal = await otherUser(baseURL!, "viewer");
    await createTravel(pal.api, shared, 300, 20, 15);

    await page.goto("/web/saved-tracks");
    await page.getByRole("button", { name: `${en["tracks.edit"]}: Shared hill` }).click();
    const dialog = page.locator("dialog[open]");
    await dialog.getByLabel(en["plan.vehicle"]).selectOption("foot");
    await dialog.getByRole("button", { name: en["dialog.save"] }).click();
    await expect(dialog.getByRole("alert")).not.toBeEmpty();
    await expect(dialog).toBeVisible();
});
