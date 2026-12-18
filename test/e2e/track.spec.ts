import { createPost, createTrack, createTravel, expect, logIn, newUser, otherUser, STRINGS, test } from "./fixtures.js";

const en = STRINGS.en;

test("the track page shows the route with A and B, its length and your best times", async ({ page }) => {
    await newUser(page, "viewer");
    const id = await createTrack(page.request, "Mill lane");
    await createTravel(page.request, id, 125, 31.5, 24.25);
    await page.goto(`/web/track?id=${id}`);

    await expect(page.locator("h1")).toHaveText(en["track.title"]);
    await expect(page.getByRole("heading", { level: 2 })).toHaveText("Mill lane");
    await expect(page.locator("#track-vehicle")).toHaveText("Vehicle: Bicycle");
    await expect(page.locator("#track-length")).toHaveText(/^Length: 0\.79 km$/);
    await expect(page.locator("#best-time")).toHaveText("Your best time: 00:02:05");
    await expect(page.locator("#best-average")).toHaveText("Your best avg speed: 24.25 km/h");
    await expect(page.locator("#best-speed")).toHaveText("Your best speed: 31.50 km/h");
    await expect(page.getByRole("img", { name: en["track.start"] })).toHaveText("A");
    await expect(page.getByRole("img", { name: en["track.finish"] })).toHaveText("B");
    await expect(page.getByRole("link", { name: en["track.moreDetails"] })).toHaveAttribute("href", `/web/track/details?id=${id}`);
    await expect(page.getByText(en["track.appHint"])).toBeVisible();
    const nav = page.getByRole("navigation", { name: en["nav.label"] });
    await expect(nav.locator("a[aria-current=page]")).toHaveText(en["nav.navigate"]);
});

test("▲ on a post opens its track, back returns to the feed", async ({ page, baseURL }) => {
    const pal = await otherUser(baseURL!, "pal");
    const post = await createPost(pal.api, "Bridge view");
    await logIn(page);
    await page.goto(`/web/home?post=${post}`);
    await page.locator("dialog[open]").getByRole("link", { name: en["post.navigate"] }).click();
    await expect(page).toHaveURL(/\/web\/track\?id=\d+$/);
    await expect(page.getByRole("heading", { level: 2 })).toHaveText("Bridge view");
    await expect(page.locator("#best-time")).toHaveText("Your best time: -");
    // the post's track has no file, like one saved before its upload
    await expect(page.locator("#track-length")).toHaveText(en["track.lengthMissing"]);
    await page.getByRole("link", { name: en["nav.back"] }).click();
    await expect(page).toHaveURL(/\/web\/home/);
});

test("a private track says so and goes back", async ({ page, baseURL }) => {
    const pal = await otherUser(baseURL!, "pal");
    const hidden = await createTrack(pal.api, "Secret trail");
    await logIn(page);
    await page.goto("/web/saved-tracks");
    await page.evaluate((id) => location.assign(`/web/track?id=${id}`), hidden);
    await expect(page).toHaveURL(/\/web\/saved-tracks$/);
    await expect(page.getByRole("status").filter({ hasText: en["track.unavailable"] })).toBeVisible();

    // a link from elsewhere has no page to go back to
    await page.goto("/web/track?id=abc");
    await expect(page).toHaveURL(/\/web\/home$/);
    await expect(page.getByRole("status").filter({ hasText: en["track.unavailable"] })).toBeVisible();
});

test("saving a planned route opens its track page", async ({ page }) => {
    await newUser(page, "planner");
    await page.goto("/web/plan#route");
    for (const [input, text] of [["#start-input", "44.7815, 9.846"], ["#end-input", "44.7815, 9.856"]]) {
        await page.locator(input).fill(text);
        await page.locator(input).press("Tab");
    }
    await page.locator("#plan").click();
    await expect(page.locator("#result")).toBeVisible();
    page.once("dialog", (dialog) => dialog.accept("Test ride"));
    await page.locator("#save").click();
    await expect(page).toHaveURL(/\/web\/track\?id=\d+$/);
    await expect(page.getByRole("heading", { level: 2 })).toHaveText("Test ride");
    await expect(page.getByRole("status").filter({ hasText: en["plan.saved"] })).toBeVisible();
    await expect(page.getByRole("img", { name: en["track.finish"] })).toBeVisible();
});
