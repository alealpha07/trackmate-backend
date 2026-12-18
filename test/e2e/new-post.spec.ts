import { BLANK_TILE, expect, newUser, STRINGS, test, userId } from "./fixtures.js";

const en = STRINGS.en;
const image = (name: string) => ({ name, mimeType: "image/png", buffer: BLANK_TILE });

test("without a saved track there is nothing to post", async ({ page }) => {
    await newUser(page, "trackless");
    await page.goto("/web/profile");
    await page.getByRole("link", { name: en["post.new"] }).click();
    await expect(page).toHaveURL(/\/web\/post\/new$/);
    await expect(page.locator("#no-tracks")).toBeVisible();
    await expect(page.locator("#no-tracks a")).toHaveAttribute("href", "/web/plan");
    await expect(page.getByRole("button", { name: en["post.create"] })).toBeDisabled();
});

test("a post needs one to ten images, then shows on the profile", async ({ page }) => {
    await newUser(page, "creator");
    expect((await page.request.post("/track", { data: { name: "Lakeside", vehicle: "bicycle" } })).ok()).toBe(true);
    await page.goto("/web/post/new");
    await expect(page.getByLabel(en["post.chooseTrack"])).toHaveValue(/\d+/);
    await expect(page.getByLabel(en["post.chooseTrack"]).locator("option")).toHaveText(["Lakeside"]);
    await page.getByLabel(en["post.titleHint"]).fill("Lakeside ride");
    await page.getByLabel(en["post.descriptionHint"]).fill("Flat and quiet");

    const create = page.getByRole("button", { name: en["post.create"] });
    await create.click();
    await expect(page.locator("#images-error")).toHaveText(en["post.imagesMissing"]);

    const picker = page.locator("#images");
    await picker.setInputFiles(Array.from({ length: 11 }, (_, i) => image(`${i}.png`)));
    await expect(page.locator("#images-error")).toHaveText(en["post.tooManyImages"].replace("{0}", "10"));
    await picker.setInputFiles([image("a.png"), image("b.png")]);
    await expect(page.locator("#images-error")).toBeHidden();
    await expect(page.locator("#preview img")).toHaveCount(2);

    await create.click();
    await expect(page).toHaveURL(/\/web\/profile$/);
    await expect(page.locator(".toast")).toHaveText(en["post.created"]);
    await expect(page.getByRole("button", { name: "Lakeside ride" })).toBeVisible();
    const posts = await (await page.request.get(`/post/user?id=${await userId(page.request)}`)).json();
    expect(posts.map((post: { title: string; imageCount: number }) => [post.title, post.imageCount])).toEqual([["Lakeside ride", 2]]);
});
