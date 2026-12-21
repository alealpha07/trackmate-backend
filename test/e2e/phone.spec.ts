import { createTrack, createTravel, expect, logIn, newUser, STRINGS, test } from "./fixtures.js";

test.describe("the planner", () => {
    test.beforeEach(async ({ page }) => {
        await logIn(page);
        await page.goto("/web/plan");
        await page.locator("#open-planner").click();
    });

    test("the panel is a bottom sheet on the nav, the map credits sit on it", async ({ page }) => {
        const viewport = page.viewportSize()!;
        const nav = (await page.getByRole("navigation", { name: STRINGS.en["nav.label"] }).boundingBox())!;
        expect(nav.width).toBe(viewport.width);
        expect(nav.y + nav.height).toBeCloseTo(viewport.height, 0);
        const panel = (await page.locator(".panel").boundingBox())!;
        expect(panel.x).toBe(0);
        expect(panel.width).toBe(viewport.width);
        expect(panel.y + panel.height).toBeCloseTo(nav.y, 0);
        expect(panel.height).toBeLessThanOrEqual(viewport.height * 0.6 + 1);

        const credits = (await page.locator(".maplibregl-ctrl-bottom-right").boundingBox())!;
        expect(credits.y + credits.height).toBeLessThanOrEqual(panel.y + 1);
    });

    test("an open menu stays on top of the credits and the panel", async ({ page }) => {
        await page.getByRole("button", { name: STRINGS.en["plan.mapStyle"], exact: true }).click();
        const menu = page.locator(".control-menu:visible");
        await expect(menu).toBeVisible();
        const box = (await menu.boundingBox())!;
        const points = [0.1, 0.5, 0.9].map((f) => ({ x: box.x + box.width / 2, y: box.y + box.height * f }));
        for (const point of points) {
            const onTop = await page.evaluate(({ x, y }) => !!document.elementFromPoint(x, y)?.closest(".control-menu"), point);
            expect(onTop, `${point.x}, ${point.y}`).toBe(true);
        }
    });

    test("planning works in the sheet", async ({ page }) => {
        for (const [input, text] of [["#start-input", "44.7815, 9.846"], ["#end-input", "44.7815, 9.856"]]) {
            await page.locator(input).fill(text);
            await page.locator(input).press("Tab");
        }
        await page.locator("#plan").click();
        await page.locator("#distance").scrollIntoViewIfNeeded();
        await expect(page.locator("#distance")).toBeInViewport();
        await expect(page.locator("#distance")).toHaveText(/^\d+\.\d km$/);
    });

    test("on foot the night toggle fits in the sheet and is sent", async ({ page }) => {
        await page.locator("#vehicle").selectOption("foot");
        const night = page.locator("input[name=night]");
        await night.scrollIntoViewIfNeeded();
        await expect(night).toBeInViewport();
        await night.check();
        for (const [input, text] of [["#start-input", "44.7815, 9.846"], ["#end-input", "44.7815, 9.856"]]) {
            await page.locator(input).fill(text);
            await page.locator(input).press("Tab");
        }
        const request = page.waitForRequest("**/route/plan?stream=1");
        await page.locator("#plan").click();
        expect((await request).postDataJSON()).toMatchObject({ vehicle: "foot", night: true });
        await page.locator("#distance").scrollIntoViewIfNeeded();
        await expect(page.locator("#distance")).toHaveText(/^\d+\.\d km$/);
    });
});

test("the track card is a sheet on the nav, the map credits sit on it", async ({ page }) => {
    await newUser(page, "viewer");
    const id = await createTrack(page.request, "Phone lane");
    await page.goto(`/web/track?id=${id}`);
    await expect(page.getByRole("heading", { level: 2 })).toHaveText("Phone lane");
    const viewport = page.viewportSize()!;
    const nav = (await page.getByRole("navigation", { name: STRINGS.en["nav.label"] }).boundingBox())!;
    const card = (await page.locator("#track-card").boundingBox())!;
    expect(card.x).toBe(0);
    expect(card.width).toBe(viewport.width);
    expect(card.y + card.height).toBeCloseTo(nav.y, 0);
    const credits = (await page.locator(".maplibregl-ctrl-bottom-right").boundingBox())!;
    expect(credits.y + credits.height).toBeLessThanOrEqual(card.y + 1);
});

test("the fullscreen speed map covers the app bar and the nav", async ({ page }) => {
    await newUser(page, "explorer");
    const id = await createTrack(page.request, "Phone loop");
    await createTravel(page.request, id, 400, 30, 20, { speeds: [5, 15, 25] });
    await page.goto(`/web/track/details?id=${id}`);
    await page.getByRole("button", { name: STRINGS.en["map.fullscreenOpen"] }).click();
    const viewport = page.viewportSize()!;
    await expect.poll(async () => (await page.locator("#speed-map-section").boundingBox())).toEqual({ x: 0, y: 0, ...viewport });
    const navLink = page.getByRole("navigation", { name: STRINGS.en["nav.label"] }).getByRole("link").first();
    const box = (await navLink.boundingBox())!;
    const onTop = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest("#speed-map-section") != null, [box.x + box.width / 2, box.y + box.height / 2]);
    expect(onTop).toBe(true);
});
