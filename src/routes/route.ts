import express, { Request, Response } from "express";
import { User } from "../generated/prisma/client.js";
import { sanitizeParams, isAuthenticated } from "../utils.js";
import { haversineMeters } from "../routing/haversine.js";
import { FILTERS, MAX_PLAN_DISTANCE_METERS, MAX_PLAN_STOPS, POLICIES, PROFILE_FILTERS } from "../routing/config.js";
import { planRoute } from "../routing/plan.js";
import { PartialDownloadError } from "../routing/data/tileCache.js";
import { geocode, isGeocodingConfigured } from "../routing/geocode.js";
import { geocodeLimit, planLimit, releasePlanSlot, takePlanSlot } from "../limits.js";
import { LatLng, Policy, Profile, RouteFilters } from "../routing/types.js";
import { isPlannable, VEHICLES } from "../vehicles.js";

const router = express.Router();

function parseLatLng(value: any): LatLng | null {
    const lat = Number(value?.lat);
    const lng = Number(value?.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
    return { lat, lng };
}

// another vehicle's filter is accepted only when off, older apps send every filter
function parseFilters(value: any, profile: Profile): RouteFilters | null {
    if (value === undefined || value === null) return {};
    if (typeof value !== "object" || Array.isArray(value)) return null;
    const filters: RouteFilters = {};
    for (const [name, on] of Object.entries(value)) {
        if (!(FILTERS as readonly string[]).includes(name) || typeof on !== "boolean") return null;
        if (!(PROFILE_FILTERS[profile] as readonly string[]).includes(name)) {
            if (on) return null;
            continue;
        }
        filters[name as keyof RouteFilters] = on;
    }
    return filters;
}

function parseMaxDetour(value: any): number | null | undefined {
    if (value === undefined || value === null) return null;
    if (typeof value !== "number" || !Number.isFinite(value) || value < 1 || value > 1000) return undefined;
    return value;
}

function pointName(response: Response, index: number, count: number): string {
    if (index === 0) return response.__("route.points.start");
    if (index === count - 1) return response.__("route.points.end");
    return response.__("route.points.stop", String(index));
}

function legName(response: Response, leg: number, count: number): string {
    return `${pointName(response, leg, count)} → ${pointName(response, leg + 1, count)}`;
}

// with ?stream=1 the answer is NDJSON: progress lines, then the route or an error
router.post("/plan", isAuthenticated, planLimit, async (request: Request, response: Response): Promise<any> => {
    const stream = request.query.stream === "1";
    const fail = (status: number, message: string) => {
        if (!response.headersSent) return response.status(status).send(message);
        response.end(JSON.stringify({ error: message, status }) + "\n");
    };
    try {
        const requiredParams = ["start", "end", "vehicle", "policy"];
        const { sanitizedParams, missingParams } = sanitizeParams(requiredParams, request.body);
        if (missingParams.length > 0) {
            return response.status(422).send(response.__("server.missing-params") + missingParams.map((p => response.__(p))).join(", "));
        }

        const via = request.body.via ?? [];
        if (!Array.isArray(via)) {
            return response.status(422).send(response.__("route.errors.coordinates"));
        }
        if (via.length > MAX_PLAN_STOPS) {
            return response.status(422).send(response.__("route.errors.too-many-stops", String(MAX_PLAN_STOPS)));
        }
        const points = [sanitizedParams.start, ...via, sanitizedParams.end].map(parseLatLng);
        if (points.some((point) => !point)) {
            return response.status(422).send(response.__("route.errors.coordinates"));
        }
        const route = points as LatLng[];
        if (!isPlannable(sanitizedParams.vehicle)) {
            return response.status(422).send(response.__("route.errors.vehicle"));
        }
        const profile = VEHICLES.find((v) => v.id === sanitizedParams.vehicle)!.class as Profile;
        if (!POLICIES.includes(sanitizedParams.policy)) {
            return response.status(422).send(response.__("route.errors.policy"));
        }
        const filters = parseFilters(request.body.filters, profile);
        if (!filters) {
            return response.status(422).send(response.__("route.errors.filters"));
        }
        const maxDetour = parseMaxDetour(request.body.maxDetour);
        if (maxDetour === undefined) {
            return response.status(422).send(response.__("route.errors.max-detour"));
        }
        const night = request.body.night ?? false;
        if (typeof night !== "boolean") {
            return response.status(422).send(response.__("route.errors.night"));
        }
        // Per leg, no total
        for (let i = 0; i < route.length - 1; i++) {
            const meters = haversineMeters(route[i].lat, route[i].lng, route[i + 1].lat, route[i + 1].lng);
            if (meters > MAX_PLAN_DISTANCE_METERS) {
                return response.status(422).send(response.__(
                    "route.errors.leg-too-far",
                    legName(response, i, route.length),
                    (meters / 1000).toFixed(1),
                    String(MAX_PLAN_DISTANCE_METERS / 1000),
                ));
            }
        }

        const userId = (request.user as User).id;
        const slot = takePlanSlot(userId);
        if (slot === "running") {
            return response.status(429).send(response.__("route.errors.plan-running"));
        }
        if (slot === "busy") {
            return response.status(503).send(response.__("route.errors.plan-busy"));
        }

        // stop downloading map data when the page aborts
        const controller = new AbortController();
        const abort = () => {
            if (!response.writableFinished) controller.abort();
        };
        response.on("close", abort);
        // a client hanging up shows as 'end' before 'close'
        const socket = request.socket;
        socket.once("end", abort);
        response.on("close", () => socket.off("end", abort));

        let onProgress: ((done: number, total: number) => void) | undefined;
        if (stream) {
            response.status(200).type("application/x-ndjson");
            response.setHeader("Cache-Control", "no-cache");
            response.setHeader("X-Accel-Buffering", "no"); // nginx: don't buffer the progress lines
            response.flushHeaders();
            onProgress = (done, total) => response.write(JSON.stringify({ progress: { done, total } }) + "\n");
        }

        let planned;
        try {
            planned = await planRoute(
                route,
                { profile, policy: sanitizedParams.policy as Policy, filters, maxDetour, night },
                controller.signal,
                onProgress,
            );
        } catch (error) {
            if ((error as Error).name === "AbortError") return;
            console.error(`Route planning failed: ${(error as Error).message}`);
            if (error instanceof PartialDownloadError && error.downloaded > 0) {
                return fail(502, response.__("route.errors.map-data-partial", String(error.downloaded), String(error.total)));
            }
            return fail(502, response.__("route.errors.map-data"));
        } finally {
            releasePlanSlot(userId);
        }
        if ("unreachableLeg" in planned) {
            const leg = legName(response, planned.unreachableLeg, route.length);
            return fail(422, response.__("route.errors.no-route-leg", leg));
        }

        if (stream) response.end(JSON.stringify({ route: planned }) + "\n");
        else response.json(planned);
    } catch (error) {
        fail(500, response.__("server.error"));
        console.error(error);
    }
})

router.get("/geocode", isAuthenticated, geocodeLimit, async (request: Request, response: Response): Promise<any> => {
    try {
        const requiredParams = ["text"];
        const { sanitizedParams, missingParams } = sanitizeParams(requiredParams, request.query);
        if (missingParams.length > 0) {
            return response.status(422).send(response.__("server.missing-params") + missingParams.map((p => response.__(p))).join(", "));
        }
        if (!isGeocodingConfigured()) {
            return response.status(503).send(response.__("route.errors.geocoding-disabled"));
        }

        const focus = parseLatLng(request.query) ?? undefined;
        try {
            const full = request.query.full === "1";
            response.json(await geocode(String(sanitizedParams.text), response.getLocale(), focus, full));
        } catch (error) {
            console.error(error);
            response.status(502).send(response.__("route.errors.geocoding"));
        }
    } catch (error) {
        response.status(500).send(response.__("server.error"));
        console.error(error);
    }
})

export default router;
