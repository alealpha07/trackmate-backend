import { APIRequestContext, expect, Page, request, test as base } from "@playwright/test";
import { STRINGS } from "../../web/lib/strings.js";
import { RIDER, SPARE_PASSWORD, SPARE_USERS } from "./seed.js";

export { expect, STRINGS };
export type Language = "en" | "it" | "de";

// 1x1 transparent PNG, so the map loads without contacting Stadia
export const BLANK_TILE = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");
// the pages show API errors themselves, the browser logs them too
const API_ERROR = /^Failed to load resource: the server responded with a status of 4\d\d/;

interface Guards {
    outside: string[];
    consoleErrors: string[];
}

export const test = base.extend<Guards>({
    outside: [async ({ context, baseURL }, use) => {
        const outside: string[] = [];
        const origin = new URL(baseURL!).origin;
        await context.route("**/*", (route) => {
            const url = route.request().url();
            if (new URL(url).origin === origin) return route.fallback();
            if (url.startsWith("https://tiles.stadiamaps.com/")) return route.fulfill({ contentType: "image/png", body: BLANK_TILE });
            outside.push(url);
            return route.abort("blockedbyclient");
        });
        await use(outside);
        expect(outside, "requests to other hosts").toEqual([]);
    }, { auto: true }],

    // CSP violations show up here too
    consoleErrors: [async ({ page }, use) => {
        const errors: string[] = [];
        page.on("console", (message) => {
            if (message.type() === "error" && !API_ERROR.test(message.text())) errors.push(message.text());
        });
        page.on("pageerror", (error) => errors.push(error.message));
        await use(errors);
        expect(errors, "console errors").toEqual([]);
    }, { auto: true }],
});

export async function logIn(page: Page) {
    const response = await page.request.post("/auth/login", { data: RIDER });
    expect(response.ok()).toBe(true);
}

function spareUser(username: string) {
    expect(SPARE_USERS, "add the user to SPARE_USERS in seed.ts").toContain(username);
    return { username, password: SPARE_PASSWORD };
}

// a user of its own, for tests that change or delete the account
export async function newUser(page: Page, username: string) {
    const user = spareUser(username);
    expect((await page.request.post("/auth/login", { data: user })).ok()).toBe(true);
    return user;
}

// another user, with a session of its own, so the page keeps the rider's
export async function otherUser(baseURL: string, username: string) {
    const api = await request.newContext({ baseURL });
    expect((await api.post("/auth/login", { data: spareUser(username) })).ok()).toBe(true);
    const { id } = await (await api.get("/auth/user")).json();
    return { api, id: id as number, username };
}

export async function userId(api: APIRequestContext) {
    return (await (await api.get("/auth/user")).json()).id as number;
}

export async function createPost(api: APIRequestContext, title: string, description = "Flat and quiet", images = 1) {
    const track = await (await api.post("/track", { data: { name: title, vehicle: "bicycle" } })).json();
    const post = await (await api.post("/post", { data: { id: track.id, title, description } })).json();
    for (let i = 0; i < images; i++) {
        const uploaded = await api.post(`/post/image?id=${post.id}`, {
            multipart: { file: { name: "photo.png", mimeType: "image/png", buffer: BLANK_TILE } },
        });
        expect(uploaded.ok()).toBe(true);
    }
    return post.id as number;
}

// inside the planner's fixture tiles
export const TRACK_POINTS = [
    { lat: 44.7815, lng: 9.846 },
    { lat: 44.7815, lng: 9.851 },
    { lat: 44.7815, lng: 9.856 },
];

export async function createTrack(api: APIRequestContext, name: string, { vehicle = "bicycle", points = TRACK_POINTS } = {}) {
    const { id } = await (await api.post("/track", { data: { name, vehicle } })).json();
    const track = points.map((point, i) => ({ ...point, timestamp: i * 1000 }));
    const uploaded = await api.post(`/track/file?id=${id}`, {
        multipart: { file: { name: "track.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify({ track })) } },
    });
    expect(uploaded.ok()).toBe(true);
    return id as number;
}

// speeds, when given, are km/h per point and upload the recorded route too
export async function createTravel(api: APIRequestContext, trackId: number, time: number, maxSpeed: number, averageSpeed: number,
    { vehicle, speeds, points = TRACK_POINTS }: { vehicle?: string; speeds?: number[]; points?: typeof TRACK_POINTS } = {}) {
    const response = await api.post("/track/travel", { data: { id: trackId, time, maxSpeed, averageSpeed, distance: 0.8, vehicle } });
    expect(response.ok()).toBe(true);
    const { id } = await response.json();
    if (speeds) {
        const track = points.map((point, i) => ({ ...point, timestamp: i * 1000, speed: speeds[i] }));
        const uploaded = await api.post(`/track/travel/file?id=${id}`, {
            multipart: { file: { name: "travel.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify({ track })) } },
        });
        expect(uploaded.ok()).toBe(true);
    }
    return id as number;
}
