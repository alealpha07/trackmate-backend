import { expect, logIn, STRINGS, test } from "./fixtures.js";

const en = STRINGS.en;

test.beforeEach(async ({ page }) => {
    await logIn(page);
    await page.goto("/web/plan");
});


test("opens on the map under the Navigate bar, with the planner behind Plan route", async ({ page }) => {
    const bar = (await page.getByRole("heading", { level: 1, name: en["nav.navigate"] }).locator("..").boundingBox())!;
    expect((await page.locator("#map").boundingBox())!.y).toBe(bar.y + bar.height);
    const open = page.locator("#open-planner");
    await expect(open).toHaveText(en["plan.open"]);
    await expect(page.locator("#planner")).toBeHidden();
    await page.locator("#map canvas").click({ position: { x: 300, y: 200 } });
    await expect(page.locator(".map-pin")).toHaveCount(0);

    await open.click();
    await expect(page).toHaveURL(/\/web\/plan#route$/);
    await expect(page.locator("#planner")).toBeVisible();
    await expect(open).toBeHidden();
});

test("closing keeps the planned route; back closes too", async ({ page }) => {
    await page.locator("#open-planner").click();
    for (const [input, text] of [["#start-input", "44.7815, 9.846"], ["#end-input", "44.7815, 9.856"]]) {
        await page.locator(input).fill(text);
        await page.locator(input).press("Tab");
    }
    await page.locator("#plan").click();
    await expect(page.locator("#distance")).not.toBeEmpty();

    await page.getByRole("button", { name: en["plan.close"] }).click();
    await expect(page).toHaveURL(/\/web\/plan$/);
    await expect(page.locator("#planner")).toBeHidden();
    await expect(page.locator(".map-pin")).toHaveCount(2);

    await page.locator("#open-planner").click();
    await expect(page.locator("#start-input")).toHaveValue("44.78150, 9.84600");
    await page.goBack();
    await expect(page).toHaveURL(/\/web\/plan$/);
    await expect(page.locator("#planner")).toBeHidden();
});

test("a link to #route opens the planner", async ({ page }) => {
    await page.goto("/web/plan#route");
    await expect(page.locator("#planner")).toBeVisible();
    await page.getByRole("button", { name: en["plan.close"] }).click();
    await expect(page.locator("#planner")).toBeHidden();
    await expect(page.locator("#open-planner")).toBeFocused();
});
