import { createPost, expect, logIn, otherUser, STRINGS, test } from "./fixtures.js";

const en = STRINGS.en;

test("finds posts and users as you type, and keeps the query", async ({ page, baseURL }) => {
    const pal = await otherUser(baseURL!, "pal");
    await createPost(pal.api, "Quokka loop", "Round the island");
    await logIn(page);
    await page.goto("/web/home");
    const nav = page.getByRole("navigation", { name: en["nav.label"] });
    await nav.getByRole("link", { name: en["nav.search"] }).click();
    await expect(page).toHaveURL(/\/web\/search$/);
    await expect(nav.locator("a[aria-current=page]")).toHaveText(en["nav.search"]);
    const input = page.getByRole("searchbox", { name: en["nav.search"] });
    await expect(input).toBeFocused();
    await expect(input).toHaveAttribute("placeholder", en["search.hint"]);

    let searches = 0;
    page.on("request", (request) => (searches += request.url().includes("/search?text=") ? 1 : 0));
    await input.fill("q");
    await page.waitForTimeout(500);
    expect(searches).toBe(0);

    await input.fill("quokka");
    const post = page.locator(".post-result").filter({ hasText: "Quokka loop" });
    await expect(post).toBeVisible();
    await expect(post).toContainText("Round the island");
    await post.getByRole("button", { name: `${en["search.viewPost"]}: Quokka loop` }).click();
    const dialog = page.locator("dialog[open]");
    await expect(dialog.getByRole("heading", { name: "Quokka loop" })).toBeVisible();
    await page.keyboard.press("Escape");

    await input.fill("pal");
    await page.getByRole("link", { name: `${en["search.viewProfile"]}: pal` }).click();
    await expect(page).toHaveURL(new RegExp(`/web/profile\\?id=${pal.id}$`));
    await page.goBack();
    await expect(page).toHaveURL(/\/web\/search\?q=pal$/);
    await expect(input).toHaveValue("pal");
    await expect(page.getByRole("link", { name: `${en["search.viewProfile"]}: pal` })).toBeVisible();

    await input.fill("zzqqxx");
    await expect(page.locator("#message")).toHaveText(en["search.noResults"]);
});
