import { createTrack, createTravel, expect, newUser, STRINGS, test } from "./fixtures.js";

const en = STRINGS.en;

test("travel history opens from the profile; delete asks first; ▲ is off once the track is gone", async ({ page }) => {
    await newUser(page, "traveller");
    const river = await createTrack(page.request, "River path");
    await createTravel(page.request, river, 1423.5, 19.4, 15.8);
    const closed = await createTrack(page.request, "Closed road");
    await createTravel(page.request, closed, 600, 10, 8);
    expect((await page.request.delete(`/track?id=${closed}`)).ok()).toBe(true);

    await page.goto("/web/profile");
    await page.getByRole("link", { name: en["travels.title"] }).click();
    await expect(page).toHaveURL(/\/web\/travels$/);
    await expect(page.locator("h1")).toHaveText(en["travels.title"]);

    const row = page.locator(".track-item").filter({ hasText: "River path" });
    await expect(row).toContainText("Time: 00:23:43");
    await expect(row).toContainText("Max speed: 19.40 km/h");
    await expect(row).toContainText("Avg speed: 15.80 km/h");
    await expect(row).toContainText(/Date: \d\d\/\d\d\/\d{4}/);
    await expect(row.getByRole("link", { name: `${en["tracks.open"]}: River path` })).toHaveAttribute("href", `/web/track?id=${river}`);

    const orphan = page.locator(".track-item").filter({ hasNotText: "River path" });
    await expect(orphan.getByRole("button", { name: new RegExp(en["tracks.open"]) })).toBeDisabled();

    await orphan.getByRole("button", { name: new RegExp(en["travels.delete"]) }).click();
    const dialog = page.locator("dialog[open]");
    await expect(dialog.getByRole("heading")).toHaveText(en["travels.deleteTitle"]);
    await dialog.getByRole("button", { name: en["travels.deleteConfirm"] }).click();
    await expect(page.getByRole("status").filter({ hasText: en["travels.deleted"] })).toBeVisible();
    await expect(page.locator(".track-item")).toHaveCount(1);
    await page.reload();
    await expect(page.locator(".track-item")).toHaveCount(1);
});
