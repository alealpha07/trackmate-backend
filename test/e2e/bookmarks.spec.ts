import { createPost, expect, newUser, otherUser, STRINGS, test } from "./fixtures.js";

const en = STRINGS.en;

test("saved posts open from the profile, and an unsaved one leaves the grid", async ({ page, baseURL }) => {
    const pal = await otherUser(baseURL!, "pal");
    const id = await createPost(pal.api, "Bookmark me");
    await newUser(page, "saver");
    expect((await page.request.post("/post/save", { data: { id } })).ok()).toBe(true);

    await page.goto("/web/profile");
    await page.getByRole("link", { name: en["bookmarks.title"] }).click();
    await expect(page).toHaveURL(/\/web\/bookmarks$/);
    await expect(page.locator("h1")).toHaveText(en["bookmarks.title"]);
    const nav = page.getByRole("navigation", { name: en["nav.label"] });
    await expect(nav.locator("a[aria-current=page]")).toHaveText(en["nav.profile"]);

    const tile = page.getByRole("button", { name: "Bookmark me" });
    await tile.click();
    const dialog = page.locator("dialog[open]");
    const save = dialog.getByRole("button", { name: en["post.save"] });
    await expect(save).toHaveAttribute("aria-pressed", "true");
    await save.click();
    await expect(save).toHaveAttribute("aria-pressed", "false");
    await page.keyboard.press("Escape");
    await expect(tile).toHaveCount(0);
});
