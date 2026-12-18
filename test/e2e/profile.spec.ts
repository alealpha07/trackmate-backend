import type { Page } from "@playwright/test";
import { BLANK_TILE, createPost, expect, logIn, newUser, otherUser, STRINGS, test, userId } from "./fixtures.js";
import { RIDER } from "./seed.js";

const en = STRINGS.en;
const dialog = (page: Page) => page.locator("dialog[open]");

test("your profile shows your stats and leads to settings and the editor", async ({ page }) => {
    await logIn(page);
    await page.goto("/web/profile");
    await expect(page.locator("#username")).toHaveText(RIDER.username);
    await expect(page.locator(".stats")).toContainText(en["profile.level"].replace("{0}", "0"));
    await expect(page.locator("#friends")).toHaveText(en["profile.friends.other"].replace("{0}", "0"));
    await expect(page.locator(".app-bar .back")).toBeHidden();
    const nav = page.getByRole("navigation", { name: en["nav.label"] });
    await expect(nav.locator("a[aria-current=page]")).toHaveText(en["nav.profile"]);

    await page.getByRole("link", { name: en["settings.title"] }).click();
    await expect(page).toHaveURL(/\/web\/settings$/);
    await page.locator(".app-bar .back").click();
    await expect(page).toHaveURL(/\/web\/profile$/);
    await page.getByRole("link", { name: en["profile.edit"] }).click();
    await expect(page).toHaveURL(/\/web\/profile\/edit$/);
});

test("your own id in the link is your profile", async ({ page }) => {
    await logIn(page);
    await page.goto(`/web/profile?id=${await userId(page.request)}`);
    await expect(page).toHaveURL(/\/web\/profile$/);
    await expect(page.locator("#edit")).toBeVisible();
});

test("the editor saves the photo, bio and vehicles", async ({ page }) => {
    await newUser(page, "editor");
    await page.goto("/web/profile/edit");
    const vehicles = page.locator("#vehicles input");
    await expect(vehicles).toHaveCount(4);
    await expect(page.getByLabel(en["vehicle.bicycle"])).toBeChecked();
    await expect(page.locator("#remove-photo")).toBeHidden();

    for (const vehicle of await vehicles.all()) await vehicle.uncheck();
    await page.locator("#save").click();
    await expect(page.locator("#error")).toHaveText(en["profile.vehiclesMissing"]);
    await expect(page).toHaveURL(/\/web\/profile\/edit$/);

    await page.getByLabel(en["vehicle.foot"]).check();
    await page.getByLabel(en["profile.bio"]).fill("Rides to the lake");
    await page.locator("#photo").setInputFiles({ name: "me.png", mimeType: "image/png", buffer: BLANK_TILE });
    await expect(page.locator("#remove-photo")).toBeVisible();
    await page.locator("#save").click();

    await expect(page).toHaveURL(/\/web\/profile$/);
    await expect(page.locator(".toast")).toHaveText(en["profile.updated"]);
    await expect(page.locator("#bio")).toHaveText("Rides to the lake");
    await expect(page.locator(".profile-head .avatar img")).toBeVisible();
    expect(await (await page.request.get("/user/vehicles")).json()).toEqual(["foot"]);

    await page.goto("/web/profile/edit");
    await page.locator("#remove-photo").click();
    await expect(page.locator(".toast")).toHaveText(en["photo.removed"]);
    expect((await page.request.get(`/user/image?id=${await userId(page.request)}`)).status()).toBe(404);
});

test("someone else's profile: friend button and their posts", async ({ page, baseURL }) => {
    const poster = await otherUser(baseURL!, "poster");
    await createPost(poster.api, "Lake loop", "Flat and quiet", 2);
    await logIn(page);
    await page.goto(`/web/profile?id=${poster.id}`);
    await expect(page.locator("#username")).toHaveText("poster");
    await expect(page.locator(".app-bar .back")).toBeVisible();
    await expect(page.locator("#edit")).toBeHidden();
    await expect(page.locator("#friends")).not.toHaveAttribute("href");

    const friend = page.locator("#friend");
    await expect(friend).toHaveText(en["friends.send"]);
    await friend.click();
    await expect(friend).toHaveText(en["friends.cancel"]);
    await friend.click();
    await expect(friend).toHaveText(en["friends.send"]);

    await page.getByRole("button", { name: "Lake loop" }).click();
    const post = dialog(page);
    await expect(post.getByRole("heading", { name: "Lake loop" })).toBeVisible();
    await expect(post.locator("image-carousel img")).toHaveCount(2);
    await expect(post.getByRole("button", { name: en["dialog.edit"] })).toHaveCount(0);

    const like = post.getByRole("button", { name: en["post.like"] });
    await expect(like).toHaveAttribute("aria-pressed", "false");
    await like.click();
    await expect(like).toHaveAttribute("aria-pressed", "true");
    await expect(post.locator(".likes")).toHaveText(en["post.likes.one"].replace("{0}", "1"));
    const save = post.getByRole("button", { name: en["post.save"] });
    await save.click();
    await expect(save).toHaveAttribute("aria-pressed", "true");
    const saved = await (await page.request.get("/post/saved")).json();
    expect(saved.map((p: { title: string }) => p.title)).toContain("Lake loop");

    await page.keyboard.press("Escape");
    await expect(page.locator("dialog")).toHaveCount(0);
    await poster.api.dispose();
});

test("friend requests: accept, then remove after asking", async ({ page, baseURL }) => {
    await newUser(page, "popular");
    const asker = await otherUser(baseURL!, "asker");
    const me = await userId(page.request);
    expect((await asker.api.post("/friend/request", { data: { id: me } })).ok()).toBe(true);

    await page.goto("/web/friends");
    const requests = page.locator("#requests");
    await expect(requests).toBeVisible();
    await expect(requests.locator(".person")).toHaveText(/asker/);
    await requests.getByRole("button", { name: en["friends.accept"] }).click();
    await expect(requests).toBeHidden();
    const friends = page.locator("#friend-list .person");
    await expect(friends).toHaveText(/asker/);
    await expect(friends.getByRole("link", { name: en["friends.view"] })).toHaveAttribute("href", `/web/profile?id=${asker.id}`);

    await friends.getByRole("button", { name: en["friends.remove"] }).click();
    await expect(dialog(page)).toContainText(en["friends.removeConfirm"].replace("{0}", "asker"));
    await dialog(page).getByRole("button", { name: en["friends.remove"] }).click();
    await expect(friends).toHaveCount(0);
    await asker.api.dispose();
});

test("your own post: edit and delete from its dialog", async ({ page }) => {
    await newUser(page, "author");
    await createPost(page.request, "Old title");
    await page.goto("/web/profile");
    await page.getByRole("button", { name: "Old title" }).click();
    await dialog(page).getByRole("button", { name: en["dialog.edit"] }).click();
    await expect(dialog(page)).toContainText(en["post.editMessage"].replace("{0}", "Old title"));
    await dialog(page).getByLabel(en["post.titleHint"]).fill("New title");
    // the server needs a description
    const description = dialog(page).getByLabel(en["post.descriptionHint"]);
    await description.fill("");
    await dialog(page).getByRole("button", { name: en["dialog.confirm"] }).click();
    await expect(description).toHaveJSProperty("validity.valueMissing", true);
    await description.fill("Still flat");
    await dialog(page).getByRole("button", { name: en["dialog.confirm"] }).click();
    await expect(page.getByRole("button", { name: "New title" })).toBeVisible();

    await page.getByRole("button", { name: "New title" }).click();
    await dialog(page).getByRole("button", { name: en["dialog.delete"] }).click();
    await dialog(page).getByRole("button", { name: en["dialog.yes"] }).click();
    await expect(page.locator(".post-tile")).toHaveCount(0);
});
