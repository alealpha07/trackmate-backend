import { elevationExtent, planningBBox } from "./data/bbox.js";
import { buildGraph } from "./graph/buildGraph.js";
import { capDetour } from "./search/cappedRoute.js";
import { DISPLAY_CYCLING_SPEED_KMH, DISPLAY_WALKING_SPEED_KMH, GRAPH_CACHE_MAX_EDGES } from "./config.js";
import { markSnappable, nearestNode } from "./graph/snap.js";
import { loadDemTiles, loadElevation } from "./data/elevation.js";
import { buildAdjacency, dijkstra } from "./search/dijkstra.js";
import { edgeCost, edgePenalties, edgeRisk } from "./search/edgeWeight.js";
import { loadTiles } from "./data/tileCache.js";
import {
    GraphEdge, LatLng, PlannedRoute, Policy, Profile, RouteFilters, RouteLeg, RouteStats, RoutingGraph, TrackPoint,
} from "./types.js";

interface CachedGraph {
    graph: RoutingGraph;
    adjacency: Map<string, GraphEdge[]>;
}

// one graph per leg, moving a stop rebuilds only its legs
const graphCache = new Map<string, CachedGraph>();
let cachedEdges = 0;

async function cachedGraph(key: string, build: () => Promise<CachedGraph>): Promise<CachedGraph> {
    let entry = graphCache.get(key);
    // another request may have built it meanwhile
    if (!entry) {
        const built = await build();
        entry = graphCache.get(key);
        if (!entry) {
            entry = built;
            cachedEdges += entry.graph.edges.length;
            while (cachedEdges > GRAPH_CACHE_MAX_EDGES && graphCache.size > 0) {
                const [oldestKey, oldest] = graphCache.entries().next().value!;
                graphCache.delete(oldestKey);
                cachedEdges -= oldest.graph.edges.length;
            }
        }
    }
    // re-insert to mark as recently used
    graphCache.delete(key);
    graphCache.set(key, entry);
    return entry;
}

type SoftStats = Pick<RouteStats, "offBikeways" | "highStress" | "unpaved">;

const DISPLAY_SPEED_KMH: Record<Profile, number> = { bicycle: DISPLAY_CYCLING_SPEED_KMH, foot: DISPLAY_WALKING_SPEED_KMH };

function stats(profile: Profile, distance: number, risk: number, soft: SoftStats): RouteStats {
    return { distance, duration: distance / (DISPLAY_SPEED_KMH[profile] / 3.6), risk, ...soft };
}

function softStats(edges: GraphEdge[], filters: RouteFilters): SoftStats {
    const length = (test: (edge: GraphEdge) => boolean) => edges.reduce((sum, e) => sum + (test(e) ? e.distance : 0), 0);
    const soft: SoftStats = {};
    if (filters.cyclewaysOnly) soft.offBikeways = length((e) => !e.bikeway);
    if (filters.avoidLts4) soft.highStress = length((e) => e.lts === 4);
    if (filters.avoidUnpaved) soft.unpaved = length((e) => e.unpaved);
    return soft;
}

function latLng(graph: RoutingGraph, id: string): LatLng {
    return { lat: graph.nodes[id].lat, lng: graph.nodes[id].lon };
}

export interface PlanOptions {
    profile?: Profile;
    policy: Policy;
    filters: RouteFilters;
    maxDetour?: number | null;
    // pedestrians only: unlit ways weigh more
    night?: boolean;
}

// each leg gets its own graph, legs are joined end to end
export async function planRoute(
    points: LatLng[],
    options: PlanOptions,
    signal: AbortSignal,
    onProgress?: (done: number, total: number) => void,
): Promise<PlannedRoute | { unreachableLeg: number }> {
    const boxes = points.slice(1).map((end, i) => planningBBox(points[i], end));
    const [legTiles] = await Promise.all([loadTiles(boxes, signal, onProgress), ...boxes.map((box) => loadDemTiles(box, signal))]);
    const profile = options.profile ?? "bicycle";
    const risk = edgeRisk(profile, options.night ?? false);
    const cost = edgeCost(options.policy, risk);
    const riskOf = (edges: GraphEdge[]) => edges.reduce((sum, e) => sum + e.distance * risk(e), 0);
    const penalties = edgePenalties(options.filters, cost);

    const track: TrackPoint[] = [];
    const legs: RouteLeg[] = [];
    const routeEdges: GraphEdge[] = [];
    let joint: string | null = null;
    for (let i = 0; i < boxes.length; i++) {
        // let other requests in between legs
        if (i > 0) await new Promise((resolve) => setImmediate(resolve));
        signal.throwIfAborted();

        const { key, elements } = legTiles[i];
        const { graph, adjacency } = await cachedGraph(`${profile}|${key}`, async () => {
            const data = elements();
            const elevation = await loadElevation(elevationExtent(data, boxes[i]), signal);
            const graph = buildGraph(data, boxes[i], elevation, profile);
            const adjacency = buildAdjacency(graph);
            markSnappable(graph, adjacency);
            return { graph, adjacency };
        });

        const startId = joint !== null && graph.nodes[joint] ? joint : nearestNode(graph, points[i].lat, points[i].lng);
        const endId = nearestNode(graph, points[i + 1].lat, points[i + 1].lng);
        if (!startId || !endId) return { unreachableLeg: i };

        let result = dijkstra(adjacency, startId, endId, cost, penalties);
        if (!result) return { unreachableLeg: i };
        if (options.policy === "safest" && options.maxDetour != null) {
            result = capDetour(graph, adjacency, startId, endId, cost, penalties, options.maxDetour, result);
        }

        const nodeIds = result.nodeIds[0] === joint ? result.nodeIds.slice(1) : result.nodeIds;
        for (const id of nodeIds) {
            track.push({ lat: graph.nodes[id].lat, lng: graph.nodes[id].lon, timestamp: 0, speed: 0 });
        }
        routeEdges.push(...result.edges);
        legs.push({
            ...stats(profile, result.totalDistanceMeters, riskOf(result.edges), softStats(result.edges, options.filters)),
            from: latLng(graph, startId),
            to: latLng(graph, endId),
        });
        joint = endId;
    }

    const total = (field: "distance" | "risk") => legs.reduce((sum, l) => sum + l[field], 0);
    return { track, ...stats(profile, total("distance"), total("risk"), softStats(routeEdges, options.filters)), legs };
}
