import fs from "fs";
import { planningBBox } from "../src/routing/data/bbox.js";
import { FOOT_HAZARD_OR } from "../src/routing/graph/riskTable.js";
import { planRoute } from "../src/routing/plan.js";
import { edgeCost, edgeRisk } from "../src/routing/search/edgeWeight.js";
import { decodePolyline6 } from "../src/routing/instructions/polyline.js";
import { FootRouteType, GraphEdge, LatLng } from "../src/routing/types.js";
import { CITIES, FOOT_PLANNER_VARIANTS, FootVariantId } from "./config.js";
import { edgesFromTrack, loadNetwork, matchValhalla, Network } from "./graph.js";
import { Pair, outPath, readJson, writeJson } from "./io.js";
import { ValhallaRoute, valhallaFile } from "./valhalla.js";

// meters, risks as length times risk
export interface FootScore {
    distance: number;
    risk: number;
    // unlit edges weighed as at night
    nightRisk: number;
    unlit: number;
    unpaved: number;
    types: Partial<Record<FootRouteType, number>>;
}

export interface FootVariantResult {
    ok: boolean;
    error?: string;
    // the router's own length
    distance?: number;
    // valhalla: matched risks scaled to its whole length
    risk?: number;
    nightRisk?: number;
    score?: FootScore;
    coverage?: number;
    // planner only: the scored edges add up to the planner's totals
    consistent?: boolean;
    ms?: number;
    geometry?: [number, number][];
}

export interface FootPairResult {
    pair: Pair;
    variants: Partial<Record<FootVariantId, FootVariantResult>>;
}

export function emptyFootScore(): FootScore {
    return { distance: 0, risk: 0, nightRisk: 0, unlit: 0, unpaved: 0, types: {} };
}

export function addFootScore(total: FootScore, part: FootScore): FootScore {
    total.distance += part.distance;
    total.risk += part.risk;
    total.nightRisk += part.nightRisk;
    total.unlit += part.unlit;
    total.unpaved += part.unpaved;
    for (const [type, m] of Object.entries(part.types)) {
        total.types[type as FootRouteType] = (total.types[type as FootRouteType] ?? 0) + m;
    }
    return total;
}

export function scoreFootEdges(edges: GraphEdge[]): FootScore {
    const score = emptyFootScore();
    for (const edge of edges) {
        const type = edge.routeType as FootRouteType;
        score.distance += edge.distance;
        score.risk += edge.distance * edge.risk;
        score.nightRisk += edge.distance * edge.risk * (edge.lit ? 1 : FOOT_HAZARD_OR.unlitNight);
        if (!edge.lit) score.unlit += edge.distance;
        if (edge.unpaved) score.unpaved += edge.distance;
        score.types[type] = (score.types[type] ?? 0) + edge.distance;
    }
    return score;
}

const never = new AbortController().signal;
const close = (a: number, b: number) => Math.abs(a - b) <= 1e-3 * Math.max(1, Math.abs(b));
const lngLat = (points: LatLng[]): [number, number][] => points.map((p) => [+p.lng.toFixed(6), +p.lat.toFixed(6)]);

async function plannerVariants(points: LatLng[], net: Network) {
    const results: Partial<Record<FootVariantId, FootVariantResult>> = {};
    for (const variant of FOOT_PLANNER_VARIANTS) {
        const options = { profile: "foot" as const, policy: variant.policy, filters: {}, night: variant.night };
        const start = performance.now();
        const route = await planRoute(points, options, never);
        const ms = performance.now() - start;
        if ("unreachableLeg" in route) {
            results[variant.id] = { ok: false, error: "unreachable", ms };
            continue;
        }
        const edges = edgesFromTrack(net, route.track, edgeCost(variant.policy, edgeRisk("foot", variant.night)));
        const score = scoreFootEdges(edges);
        results[variant.id] = {
            ok: true,
            distance: route.distance,
            risk: score.risk,
            nightRisk: score.nightRisk,
            score,
            consistent: close(score.distance, route.distance) && close(variant.night ? score.nightRisk : score.risk, route.risk),
            ms,
            geometry: lngLat(route.track),
        };
    }
    return results;
}

function valhallaVariant(city: string, pair: Pair, net: Network): FootVariantResult {
    const file = valhallaFile(city, pair, "pedestrian");
    if (!fs.existsSync(file)) return { ok: false, error: "no valhalla route" };
    const route = readJson<ValhallaRoute>(file);
    const match = matchValhalla(net, route.attributes.shape, route.attributes.edges);
    const score = scoreFootEdges(match.edges);
    const scale = score.distance > 0 ? route.length / score.distance : 0;
    return {
        ok: score.distance > 0,
        distance: route.length,
        // unmatched meters at the mean risk of the matched ones
        risk: score.distance > 0 ? score.risk * scale : undefined,
        nightRisk: score.distance > 0 ? score.nightRisk * scale : undefined,
        score,
        coverage: match.total > 0 ? match.matched / match.total : 0,
        ms: route.requestMs,
        geometry: lngLat(decodePolyline6(route.shape)),
    };
}

export async function runFoot() {
    const pairs = readJson<Record<string, Pair[]>>(outPath("pairs.json"));
    for (const city of CITIES) {
        const results: FootPairResult[] = [];
        for (const pair of pairs[city.id]) {
            const points = [{ lat: pair.from.lat, lng: pair.from.lng }, { lat: pair.to.lat, lng: pair.to.lng }];
            const net = await loadNetwork(planningBBox(points[0], points[1]), undefined, "foot");
            const variants = await plannerVariants(points, net);
            variants.valhalla = valhallaVariant(city.id, pair, net);
            results.push({ pair, variants });

            const line = Object.entries(variants)
                .map(([id, v]) => `${id} ${v.ok ? `${(v.distance! / 1000).toFixed(1)} km` : v.error}`
                    + (v.consistent === false ? " (MISMATCH)" : "")
                    + (v.coverage !== undefined ? ` (${(100 * v.coverage).toFixed(0)}% matched)` : ""))
                .join(", ");
            console.log(`${city.id} ${pair.id}: ${line}`);
        }
        writeJson(outPath("foot", `${city.id}.json`), results);
    }
}
