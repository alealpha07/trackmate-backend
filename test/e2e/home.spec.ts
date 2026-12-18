import type { Page } from "@playwright/test";
import { createPost, expect, logIn, newUser, otherUser, STRINGS, test, userId } from "./fixtures.js";

const en = STRINGS.en;
const dialog = (page: Page) => page.locator("dialog[open]");
const tab = (page: Page, name: string) => page.getByRole("tab", { name });

test("trending loads ten posts, then more at the end of the list", async ({ page, baseURL }) => {
    const feeder = await otherUser(baseURL!, "feeder");
    for (let i = 0; i < 12; i++) await createPost(feeder.api, `Feed ride ${i}`);
    await logIn(page);
    await page.goto("/");
    await expect(page).toHaveURL(/\/web\/home$/);
    const nav = page.getByRole("navigation", { name: en["nav.label"] });
    await expect(nav.locator("a:not(.rail-logo)")).toHaveText([en["nav.home"], en["nav.search"], en["nav.navigate"], en["nav.quests"], en["nav.profile"]]);
    await expect(nav.locator("a[aria-current=page]")).toHaveText(en["nav.home"]);
    await expect(tab(page, en["home.trending"])).toHaveAttribute("aria-selected", "true");

    const cards = page.locator(".feed-list > li");
    await expect(cards).toHaveCount(10);
    const next = page.waitForRequest((request) => request.url().includes("/post/trending?offset=10"));
    await page.locator("#more").scrollIntoViewIfNeeded();
    await next;
    await expect.poll(() => cards.count()).toBeGreaterThan(10);
    await expect(page.locator("#feed")).not.toHaveAttribute("aria-busy");
});

test("the friends tab shows friends' posts and stays in the URL", async ({ page, baseURL }) => {
    const pal = await otherUser(baseURL!, "pal");
    await createPost(pal.api, "Canal ride", "Along the water");
    await newUser(page, "follower");
    const me = await userId(page.request);
    expect((await pal.api.post("/friend/request", { data: { id: me } })).ok()).toBe(true);
    expect((await page.request.put("/friend/request", { data: { id: pal.id } })).ok()).toBe(true);

    await page.goto("/web/home");
    await tab(page, en["friends.title"]).click();
    await expect(page).toHaveURL(/\/web\/home\?tab=friends$/);
    const card = page.getByRole("article", { name: "Canal ride" });
    await expect(card).toBeVisible();
    await expect(card.getByRole("link", { name: "pal" })).toHaveAttribute("href", `/web/profile?id=${pal.id}`);
    await expect(card.getByRole("link", { name: en["post.navigate"] })).toHaveAttribute("href", /^\/web\/track\?id=\d+$/);

    const like = card.getByRole("button", { name: en["post.like"] });
    await like.click();
    await expect(like).toHaveAttribute("aria-pressed", "true");
    await expect(card.locator(".likes")).toHaveText(en["post.likes.one"].replace("{0}", "1"));

    await page.reload();
    await expect(tab(page, en["friends.title"])).toHaveAttribute("aria-selected", "true");
    await expect(page.getByRole("article", { name: "Canal ride" }).getByRole("button", { name: en["post.like"] }))
        .toHaveAttribute("aria-pressed", "true");
    await tab(page, en["friends.title"]).focus();
    await page.keyboard.press("ArrowLeft");
    await expect(tab(page, en["home.trending"])).toBeFocused();
    await expect(tab(page, en["home.trending"])).toHaveAttribute("aria-selected", "true");
    await expect(page).toHaveURL(/\/web\/home$/);
});

test("a shared link opens the post over the feed", async ({ page, baseURL }) => {
    const pal = await otherUser(baseURL!, "pal");
    const id = await createPost(pal.api, "Shared ride");
    await logIn(page);
    await page.goto(`/p/${id}`);
    await expect(page).toHaveURL(new RegExp(`/web/home\\?post=${id}$`));
    await expect(dialog(page).getByRole("heading", { name: "Shared ride" })).toBeVisible();
    await expect(dialog(page).locator(".dots")).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(dialog(page)).toHaveCount(0);
    await expect(page).toHaveURL(/\/web\/home$/);

    await page.goto("/p/999999");
    await expect(page.locator(".toast")).toHaveText(en["post.unavailable"]);
    await expect(page).toHaveURL(/\/web\/home$/);
});

test("dots under a post's pictures show how many there are and which one is shown", async ({ page, baseURL }) => {
    const pal = await otherUser(baseURL!, "pal");
    const id = await createPost(pal.api, "Three views", "Flat and quiet", 3);
    await logIn(page);
    await page.goto(`/web/home?post=${id}`);
    const post = dialog(page);
    const dots = post.locator(".dots .dot");
    await expect(dots).toHaveCount(3);
    await expect(post.locator(".dot.current")).toHaveCount(1);
    await expect(dots.nth(0)).toHaveClass(/current/);
    await expect(post.getByRole("img", { name: "Picture 2 of 3" })).toHaveCount(1);
    await post.getByRole("button", { name: en["post.next"] }).click();
    await expect(dots.nth(1)).toHaveClass(/current/);
    await expect(dots.nth(0)).not.toHaveClass(/current/);
    await post.getByRole("button", { name: en["post.previous"] }).click();
    await expect(dots.nth(0)).toHaveClass(/current/);
});
