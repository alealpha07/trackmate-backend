import { nodeExtent } from "../data/bbox.js";
import {
    CROSSING_SITE_METERS, DEFAULT_MAXSPEED_KMH, DOWNHILL_GRADE, GRADE_WINDOW_METERS, RAILWAYS, SLOW_TRAFFIC_KMH,
} from "../config.js";
import { haversineMeters } from "../haversine.js";
import { levelOfTrafficStress } from "./lts.js";
import {
    bicycleAllowed, bicycleDirection, bikeInfra, carDirection, drivingSide, drivingSideIn, footAllowed, hasConstruction,
    hasEmbeddedRails, hasParkedCars, hasSidewalk, isLit, isPaved, maxspeedKmh, PATH_HIGHWAYS, taggedMaxspeedKmh,
} from "./osmTags.js";
import {
    crossingOR, FOOT_HAZARD_OR, FOOT_ROUTE_TYPE_OR, footRouteType, HAZARD_OR, isCarFree, ROUTE_TYPE_OR, routeType,
    slopeOR, speedOR,
} from "./riskTable.js";
import {
    BBox, Direction, DrivingSide, Elevation, GraphEdge, OverpassElement, OverpassNode, OverpassWay, Profile, RoutingGraph,
    Tags,
} from "../types.js";

type EdgeProfile = Pick<GraphEdge, "routeType" | "risk" | "lts" | "bikeway" | "unpaved" | "lit"> & { roadAttached: boolean };

// the roads a foot crossing crosses, met at shared nodes
interface CrossedRoad {
    speedKmh: number;
    oneway: boolean;
}

// footways only when bikes are allowed, never steps or areas
function isBicycleRoutable(tags: Tags): boolean {
    const highway = tags.highway;
    if (!highway || highway === "steps" || tags.area === "yes") return false;
    // use_sidepath: German roads with a compulsory cycle path next to them (StVO 2(4))
    if (["no", "private", "use_sidepath"].includes(tags.bicycle ?? "")) return false;
    if ((highway === "footway" || highway === "pedestrian") && !bicycleAllowed(tags)) return false;
    const motorOnly = /^(motorway|trunk)(_link)?$/.test(highway) || tags.motorroad === "yes";
    if (motorOnly && !bicycleAllowed(tags)) return false;
    if (["no", "private"].includes(tags.access ?? "") && !bicycleAllowed(tags)) return false;
    return true;
}

function bicycleEdgeProfile(tags: Tags, direction: Direction, driving: DrivingSide): EdgeProfile {
    const infra = bikeInfra(tags, direction, driving);
    const parked = hasParkedCars(tags, direction, driving);
    const paved = isPaved(tags);
    const type = routeType(tags, infra, parked, paved);
    return {
        routeType: type,
        risk: ROUTE_TYPE_OR[type]
            * (hasConstruction(tags) ? HAZARD_OR.construction : 1)
            * (hasEmbeddedRails(tags) ? HAZARD_OR.tracks : 1),
        lts: levelOfTrafficStress(tags, direction, infra, parked),
        bikeway: type === "cycle_track" || type === "bike_path" || type === "local_bike_route"
            || infra === "lane" || tags.bicycle === "designated",
        unpaved: !paved,
        lit: isLit(tags, maxspeedKmh(tags, direction)),
        roadAttached: false,
    };
}

// steps are fine, motor roads are not, trunk roads only with a sidewalk
function isFootRoutable(tags: Tags): boolean {
    const highway = tags.highway;
    if (!highway) return false;
    if (["no", "private", "use_sidepath"].includes(tags.foot ?? "")) return false;
    if (/^motorway(_link)?$/.test(highway) || tags.motorroad === "yes") return false;
    if (/^trunk(_link)?$/.test(highway) && !hasSidewalk(tags) && !footAllowed(tags)) return false;
    if ((highway === "cycleway" || highway === "bridleway") && !footAllowed(tags)) return false;
    if (["no", "private"].includes(tags.access ?? "") && !footAllowed(tags)) return false;
    return true;
}

function footDirection(tags: Tags): Direction | null {
    const own = tags["oneway:foot"];
    if (own === "yes" || own === "true" || own === "1") return "forward";
    if (own === "-1") return "backward";
    return null;
}

const isRoad = (tags: Tags) => !PATH_HIGHWAYS.includes(tags.highway) && tags.highway !== "steps";

function roadSpeedKmh(tags: Tags, direction: Direction): number {
    if (tags.highway === "living_street") return SLOW_TRAFFIC_KMH;
    const tagged = taggedMaxspeedKmh(tags, direction);
    if (tagged === null && tags.highway === "service") return SLOW_TRAFFIC_KMH;
    return tagged ?? DEFAULT_MAXSPEED_KMH;
}

function footEdgeProfile(tags: Tags, direction: Direction, crossed: CrossedRoad | null): EdgeProfile {
    const type = footRouteType(tags);
    let speed = DEFAULT_MAXSPEED_KMH;
    let oneway = false;
    if (type === "crossing") {
        speed = crossed?.speedKmh ?? DEFAULT_MAXSPEED_KMH;
        oneway = crossed?.oneway ?? false;
    } else if (type === "living_street" || type === "road_sidewalk" || type === "road_no_sidewalk") {
        speed = roadSpeedKmh(tags, direction);
        oneway = type !== "living_street" && carDirection(tags) !== null;
    }
    const carFree = isCarFree(type);
    return {
        routeType: type,
        risk: FOOT_ROUTE_TYPE_OR[type]
            * (carFree ? 1 : speedOR(speed))
            * (oneway ? FOOT_HAZARD_OR.oneway : 1)
            * (type === "crossing" ? crossingOR(tags) : 1),
        lts: 1,
        bikeway: false,
        unpaved: !isPaved(tags),
        lit: isLit(tags, isRoad(tags) ? speed : DEFAULT_MAXSPEED_KMH),
        roadAttached: !carFree,
    };
}

// fastest limit among the roads at each node, one-way only if all of them are
function crossedRoads(ways: OverpassWay[]): Map<number, CrossedRoad> {
    const byNode = new Map<number, CrossedRoad>();
    for (const way of ways) {
        const tags = way.tags ?? {};
        if (!isRoad(tags)) continue;
        const speed = Math.max(roadSpeedKmh(tags, "forward"), roadSpeedKmh(tags, "backward"));
        const oneway = carDirection(tags) !== null;
        for (const id of way.nodes) {
            const known = byNode.get(id);
            byNode.set(id, known
                ? { speedKmh: Math.max(known.speedKmh, speed), oneway: known.oneway && oneway }
                : { speedKmh: speed, oneway });
        }
    }
    return byNode;
}

function crossedBy(way: OverpassWay, roads: Map<number, CrossedRoad>): CrossedRoad | null {
    const met = way.nodes.map((id) => roads.get(id)).filter((road) => road !== undefined);
    if (met.length === 0) return null;
    return { speedKmh: Math.max(...met.map((r) => r.speedKmh)), oneway: met.every((r) => r.oneway) };
}

// grade over GRADE_WINDOW_METERS, bridges and tunnels go straight between their ends
function wayGrades(points: OverpassNode[], tags: Tags, elevation: Elevation): number[] {
    const along = [0];
    for (let i = 1; i < points.length; i++) {
        along.push(along[i - 1] + haversineMeters(points[i - 1].lat, points[i - 1].lon, points[i].lat, points[i].lon));
    }
    const length = along[along.length - 1];
    if (length <= 0) return points.slice(1).map(() => 0);

    let heights = points.map((p) => elevation(p.lat, p.lon));
    const raised = (tags.bridge && tags.bridge !== "no") || (tags.tunnel && tags.tunnel !== "no");
    if (raised) {
        const [first, last] = [heights[0], heights[heights.length - 1]];
        heights = along.map((d) => first + ((last - first) * d) / length);
    }
    let segment = 0;
    const heightAt = (d: number) => {
        if (along[segment] > d) segment = 0;
        while (segment < along.length - 2 && along[segment + 1] < d) segment++;
        const span = along[segment + 1] - along[segment];
        const t = span > 0 ? (d - along[segment]) / span : 0;
        return heights[segment] + (heights[segment + 1] - heights[segment]) * Math.min(1, Math.max(0, t));
    };

    const window = Math.min(GRADE_WINDOW_METERS, length);
    return along.slice(1).map((end, i) => {
        const middle = (along[i] + end) / 2;
        const start = Math.min(Math.max(0, middle - window / 2), length - window);
        const grade = (heightAt(start + window) - heightAt(start)) / window;
        // unknown height beyond the loaded area counts as flat
        return Number.isFinite(grade) ? grade : 0;
    });
}

export function buildGraph(elements: OverpassElement[], bbox: BBox, elevation?: Elevation, profile: Profile = "bicycle"): RoutingGraph {
    const foot = profile === "foot";
    const nodeById = new Map<number, OverpassNode>();
    const ways: OverpassWay[] = [];
    const railNodes = new Set<number>();
    for (const el of elements) {
        if (el.type === "node") {
            nodeById.set(el.id, el);
            continue;
        }
        if (el.tags?.highway) ways.push(el);
        // a street can be a tram line too
        if (RAILWAYS.includes(el.tags?.railway ?? "")) el.nodes.forEach((id) => railNodes.add(id));
    }
    // railway crossing hazard goes on the edge arriving at the node, over the crossing site only
    const crossing = (to: number, distance: number) => (railNodes.has(to)
        ? 1 + ((HAZARD_OR.tracks - 1) * Math.min(CROSSING_SITE_METERS, distance)) / distance
        : 1);
    const graphSide = drivingSideIn(nodeExtent(elements, bbox));
    const roads = foot ? crossedRoads(ways) : new Map<number, CrossedRoad>();

    const usedNodeIds = new Set<number>();
    const edges: GraphEdge[] = [];

    for (const way of ways) {
        const tags = way.tags ?? {};
        if (!(foot ? isFootRoutable(tags) : isBicycleRoutable(tags))) continue;

        const points = way.nodes.map((id) => nodeById.get(id));
        const first = points.find(Boolean);
        if (!first) continue;
        const driving = drivingSide(tags, graphSide, first.lat, first.lon);

        const only = foot ? footDirection(tags) : bicycleDirection(tags);
        const crossed = foot && footRouteType(tags) === "crossing" ? crossedBy(way, roads) : null;
        const profileOf = (direction: Direction) => (foot
            ? footEdgeProfile(tags, direction, crossed)
            : bicycleEdgeProfile(tags, direction, driving));
        const forward = only === "backward" ? null : profileOf("forward");
        const backward = only === "forward" ? null : profileOf("backward");
        // the street is the rail line itself, its own nodes aren't crossings; rails are a bicycle hazard only
        const onRails = foot || RAILWAYS.includes(tags.railway ?? "");
        const crossingOf = (to: number, distance: number) => (onRails ? 1 : crossing(to, distance));

        const grades = elevation && points.every(Boolean)
            ? wayGrades(points as OverpassNode[], tags, elevation)
            : way.nodes.map(() => 0);
        const terrain = (grade: number, edge: EdgeProfile) => {
            if (foot) return edge.roadAttached ? slopeOR(grade) : 1;
            return grade < DOWNHILL_GRADE ? HAZARD_OR.downhill : 1;
        };

        for (let i = 0; i < way.nodes.length - 1; i++) {
            const a = nodeById.get(way.nodes[i]);
            const b = nodeById.get(way.nodes[i + 1]);
            if (!a || !b) continue;

            const distance = haversineMeters(a.lat, a.lon, b.lat, b.lon);
            if (distance <= 0) continue;

            usedNodeIds.add(a.id);
            usedNodeIds.add(b.id);

            const grade = grades[i];
            if (forward) {
                const { roadAttached, ...fields } = forward;
                edges.push({
                    id: `${way.id}:${i}:f`, from: a.id, to: b.id, distance, ...fields, grade,
                    risk: forward.risk * crossingOf(b.id, distance) * terrain(grade, forward),
                });
            }
            if (backward) {
                const { roadAttached, ...fields } = backward;
                edges.push({
                    id: `${way.id}:${i}:b`, from: b.id, to: a.id, distance, ...fields, grade: -grade,
                    risk: backward.risk * crossingOf(a.id, distance) * terrain(-grade, backward),
                });
            }
        }
    }

    const nodes: RoutingGraph["nodes"] = {};
    for (const id of usedNodeIds) {
        const n = nodeById.get(id)!;
        nodes[id] = { lat: n.lat, lon: n.lon };
    }

    return { bbox, nodes, edges };
}
