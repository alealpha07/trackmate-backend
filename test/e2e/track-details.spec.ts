import type { Page } from "@playwright/test";
import { createTrack, createTravel, expect, logIn, newUser, otherUser, STRINGS, test } from "./fixtures.js";

const en = STRINGS.en;

function chartData(page: Page, id: string) {
    return page.evaluate((canvas) => {
        const chart = (window as any).Chart.getChart(canvas);
        return { labels: chart.data.labels, values: chart.data.datasets[0].data };
    }, id);
}

async function optionTexts(page: Page, selector: string) {
    return page.locator(`${selector} option`).allTextContents();
}

test("the details page compares speeds, shows times, the speed map and the top 10", async ({ page, baseURL }) => {
    const owner = await newUser(page, "charter");
    const id = await createTrack(page.request, "Ridge road", { vehicle: "car" });
    expect((await page.request.post("/post", { data: { id, title: "Ridge road", description: "Bends" } })).ok()).toBe(true);
    await createTravel(page.request, id, 300, 60, 40);
    await createTravel(page.request, id, 280, 70, 45, { speeds: [10, 40, 70] });
    const rival = await otherUser(baseURL!, "rival");
    await createTravel(rival.api, id, 250, 80, 50);
    await createTravel(rival.api, id, 200, 90, 60, { vehicle: "motorcycle" });

    await page.goto(`/web/track/details?id=${id}`);
    await expect(page.locator("h1")).toHaveText(en["details.title"]);
    await expect(page.locator("#track-name")).toHaveText("Ridge road");
    await expect(page.locator("#track-vehicle")).toHaveText("Vehicle: Car or Motorcycle");
    await expect(page.locator("#track-length")).toHaveText("Length: 0.79 km");
    await expect(page.locator("#travel-count")).toHaveText("Your travels: 2");
    await expect(page.getByRole("radio", { name: en["vehicle.car"] })).toBeChecked();

    await expect(page.locator("#speed-chart")).toBeVisible();
    expect((await chartData(page, "speed-chart")).values).toEqual([70, 80, 45, 50]);
    expect(await optionTexts(page, "#people")).toEqual([`${owner.username} (owner, you)`, rival.username]);
    expect((await chartData(page, "time-chart")).values).toEqual([300, 280]);

    await expect(page.locator("#travel-select option")).toHaveCount(2);
    await expect(page.locator("#speed-map-frame")).toBeVisible();
    await expect(page.locator("#speed-map").getByRole("img", { name: en["track.start"] })).toHaveText("A");
    await expect(page.locator("#speed-map").getByRole("img", { name: en["track.finish"] })).toHaveText("B");
    await expect(page.locator(".speed-labels span")).toHaveText(["10 km/h", "30 km/h", "50 km/h", "70 km/h"]);
    // the older travel has no recorded route
    await page.locator("#travel-select").selectOption({ index: 1 });
    await expect(page.locator("#speed-map-frame")).toBeHidden();
    await expect(page.locator("#speed-legend")).toBeHidden();

    const rows = page.locator("#leaderboard a");
    await expect(rows).toHaveText([`${rival.username}00:04:10`, `${owner.username}00:04:40`]);
    await expect(rows.first()).toHaveAttribute("href", `/web/profile?id=${rival.id}`);

    await page.locator("#people").selectOption({ label: rival.username });
    await expect.poll(async () => (await chartData(page, "time-chart")).values).toEqual([250]);

    await page.locator(".chip", { hasText: en["vehicle.motorcycle"] }).click();
    await expect(page.locator("#travel-count")).toHaveText("Your travels: 0");
    await expect(rows).toHaveText([`${rival.username}00:03:20`]);
    await expect.poll(async () => (await chartData(page, "speed-chart")).values).toEqual([0, 90, 0, 60]);
    expect(await optionTexts(page, "#people")).toEqual([rival.username]);
    await expect(page.locator("#travel-select option")).toHaveCount(1);

    await rows.first().click();
    await expect(page).toHaveURL(`/web/profile?id=${rival.id}`);
});

test("the speed map opens fullscreen, Esc and back close it", async ({ page }) => {
    await newUser(page, "explorer");
    const id = await createTrack(page.request, "Lake loop");
    await createTravel(page.request, id, 400, 30, 20, { speeds: [5, 15, 25] });
    await page.goto(`/web/track/details?id=${id}`);

    const section = page.locator("#speed-map-section");
    await expect(page.getByRole("radiogroup")).toBeHidden();
    await expect(page.getByRole("button", { name: en["map.zoomIn"] })).toHaveCount(0);
    await page.getByRole("button", { name: en["map.fullscreenOpen"] }).click();
    await expect(section).toHaveClass(/fullscreen/);
    await expect(page.getByRole("button", { name: en["map.zoomIn"] })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(section).not.toHaveClass(/fullscreen/);
    await expect(page.getByRole("button", { name: en["map.zoomIn"] })).toHaveCount(0);

    await page.getByRole("button", { name: en["map.fullscreenOpen"] }).click();
    await expect(section).toHaveClass(/fullscreen/);
    await page.goBack();
    await expect(section).not.toHaveClass(/fullscreen/);
    await expect(page).toHaveURL(`/web/track/details?id=${id}`);

    await page.getByRole("button", { name: en["map.fullscreenOpen"] }).click();
    await page.getByRole("button", { name: en["map.fullscreenExit"] }).click();
    await expect(section).not.toHaveClass(/fullscreen/);
});

async function redPixels(page: Page) {
    const png = [...await page.locator("#speed-map").screenshot()];
    return page.evaluate(async (bytes) => {
        const image = await createImageBitmap(new Blob([new Uint8Array(bytes)]));
        const canvas = new OffscreenCanvas(image.width, image.height);
        const context = canvas.getContext("2d")!;
        context.drawImage(image, 0, 0);
        const data = context.getImageData(0, 0, image.width, image.height).data;
        let count = 0;
        for (let i = 0; i < data.length; i += 4) if (data[i] > 200 && data[i + 1] < 110 && data[i + 2] < 100) count++;
        return count;
    }, png);
}

test("the speed map keeps the whole travel when zoomed out", async ({ page }) => {
    await newUser(page, "explorer");
    const points = Array.from({ length: 400 }, (_, i) => ({ lat: 44.7 + i * 0.0005, lng: 9.8 + 0.01 * Math.sin(i / 20) }));
    const id = await createTrack(page.request, "Long climb", { points });
    await createTravel(page.request, id, 900, 100, 90, { points, speeds: points.map((_, i) => (i ? 100 : 0)) });
    await page.goto(`/web/track/details?id=${id}`);
    await page.getByRole("button", { name: en["map.fullscreenOpen"] }).click();
    await expect.poll(() => redPixels(page)).toBeGreaterThan(500);

    for (let i = 0; i < 3; i++) await page.getByRole("button", { name: en["map.zoomOut"] }).click();
    await expect.poll(() => redPixels(page)).toBeGreaterThan(30);
});

test("a track no one has travelled shows empty sections", async ({ page }) => {
    await logIn(page);
    const id = await createTrack(page.request, "Quiet path");
    await page.goto(`/web/track/details?id=${id}`);
    await expect(page.locator("#travel-count")).toHaveText("Your travels: 0");
    await expect(page.getByText(en["details.noData"])).toHaveCount(2);
    await expect(page.locator("#speed-chart")).toBeHidden();
    await expect(page.locator("#people-section")).toBeHidden();
    await expect(page.locator("#travel-select")).toBeDisabled();
    await expect(page.locator("#speed-map-frame")).toBeHidden();
    await expect(page.locator("#leaderboard li")).toHaveCount(0);
});

test("More details opens the page, back returns to the track", async ({ page }) => {
    await logIn(page);
    const id = await createTrack(page.request, "Old mill");
    await page.goto(`/web/track?id=${id}`);
    await page.getByRole("link", { name: en["track.moreDetails"] }).click();
    await expect(page).toHaveURL(`/web/track/details?id=${id}`);
    await expect(page.locator("#track-name")).toHaveText("Old mill");
    await page.getByRole("link", { name: en["nav.back"] }).click();
    await expect(page).toHaveURL(`/web/track?id=${id}`);
});

test("a private track's details say so and leave", async ({ page, baseURL }) => {
    const pal = await otherUser(baseURL!, "pal");
    const hidden = await createTrack(pal.api, "Hidden ridge");
    await logIn(page);
    await page.goto(`/web/track/details?id=${hidden}`);
    await expect(page).toHaveURL(/\/web\/home/);
    await expect(page.getByRole("status").filter({ hasText: en["track.unavailable"] })).toBeVisible();
});
