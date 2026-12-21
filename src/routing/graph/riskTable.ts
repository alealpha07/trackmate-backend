import { bicycleAllowed, hasSidewalk, PATH_HIGHWAYS } from "./osmTags.js";
import { BikeInfra, FootRouteType, RouteType, Tags } from "../types.js";

// injury risk relative to a major street with parked cars (1.00)
export const ROUTE_TYPE_OR: Record<RouteType, number> = {
    cycle_track: 0.11,          // bike track separated from the road
    local_bike_route: 0.49,     // local street signed as a bike route
    local: 0.51,
    major_lane: 0.54,           // no parked cars, bike lane
    bike_path: 0.59,            // off-road, bikes only
    major_shared: 0.60,         // no parked cars, shared lane
    major: 0.63,                // no parked cars
    major_parked_lane: 0.69,
    major_parked_shared: 0.71,
    multiuse_unpaved: 0.73,
    multiuse_paved: 0.79,
    sidewalk: 0.87,             // or other pedestrian path
    major_parked: 1.00,
};

// hazards multiply the road type
export const HAZARD_OR = {
    construction: 1.93,
    tracks: 3.04,               // tram or train tracks
    downhill: 2.32,
};

// streets without marked lanes
const LOCAL_HIGHWAYS = ["residential", "living_street", "unclassified", "service"];

export function routeType(tags: Tags, infra: BikeInfra, parked: boolean, paved: boolean): RouteType {
    const highway = tags.highway;
    if (PATH_HIGHWAYS.includes(highway)) {
        // A path only for bikes is a bike path, not a multi-use path
        const bikeOnly = highway === "cycleway"
            || (highway === "path" && tags.bicycle === "designated" && !["yes", "designated", "permissive"].includes(tags.foot ?? ""));
        if (bikeOnly) return tags.is_sidepath === "yes" ? "cycle_track" : "bike_path";
        // Footways shared with bikes by sign (bicycle=designated) are multi-use paths
        if ((highway === "footway" || highway === "pedestrian") && tags.bicycle !== "designated") return "sidewalk";
        return paved ? "multiuse_paved" : "multiuse_unpaved";
    }

    if (infra === "track") return "cycle_track";
    if (LOCAL_HIGHWAYS.includes(highway)) {
        return tags.bicycle_road === "yes" || tags.cyclestreet === "yes" ? "local_bike_route" : "local";
    }
    if (infra === "lane") return parked ? "major_parked_lane" : "major_lane";
    if (infra === "shared") return parked ? "major_parked_shared" : "major_shared";
    return parked ? "major_parked" : "major";
}

// pedestrian injury risk relative to walking in the carriageway of a 50 km/h road with no sidewalk (1.00)
export const FOOT_ROUTE_TYPE_OR: Record<FootRouteType, number> = {
    car_free: 0.034,            // a 48 km/h street with sidewalks (below) made low-traffic: ÷3 (Laverty 2021)
    shared_segregated: 0.034,   // no evidence of extra risk with separate space for bikes
    shared_mixed: 0.068,        // ×2: shared paths vs cycle lanes crash rate (ACT 2014)
    separate_sidewalk: 0.118,   // sidewalk RR (McMahon 2002), at the default road speed
    living_street: 1.00,        // shared surface, at walking-pace speed
    road_sidewalk: 0.118,       // sidewalk RR (McMahon 2002)
    crossing: 1.00,             // in the carriageway of the crossed road
    road_no_sidewalk: 1.00,
};

export const FOOT_HAZARD_OR = {
    unlitNight: 1.92,           // darkness +360% unlit vs +140% lit (Wanvik 2009)
    oneway: 0.61,               // Barón 2021
    refugeIsland: 0.685,        // NCHRP 841
    signals: 0.45,              // pedestrian hybrid beacon CMF (FHWA STEP), as a proxy for signals
};

// RR 1.116 per mph (McMahon 2002); beyond 20-70 km/h the regression is not stretched
export function speedOR(kmh: number): number {
    return Math.pow(1.0706, Math.min(70, Math.max(20, kmh)) - 50);
}

// Barón 2021 SLOPE coefficient, up and down alike, capped at its largest observed grade
export function slopeOR(grade: number): number {
    return Math.exp(9.59 * Math.min(0.154, Math.abs(grade)));
}

const CAR_FREE_TYPES: FootRouteType[] = ["car_free", "shared_segregated", "shared_mixed"];

export function isCarFree(type: FootRouteType): boolean {
    return CAR_FREE_TYPES.includes(type);
}

const SHARED_HIGHWAYS = ["cycleway", "path", "footway", "pedestrian"];

export function footRouteType(tags: Tags): FootRouteType {
    const highway = tags.highway;
    if (PATH_HIGHWAYS.includes(highway) || highway === "steps") {
        if ([tags.footway, tags.path, tags.cycleway].includes("crossing")) return "crossing";
        if (tags.footway === "sidewalk" || tags.path === "sidewalk" || tags.is_sidepath === "yes") return "separate_sidewalk";
        const bikes = highway === "cycleway" || bicycleAllowed(tags);
        if (!bikes || !SHARED_HIGHWAYS.includes(highway)) return "car_free";
        // untagged counts as mixed, the riskier case
        return tags.segregated === "yes" ? "shared_segregated" : "shared_mixed";
    }
    if (highway === "living_street") return "living_street";
    return hasSidewalk(tags) ? "road_sidewalk" : "road_no_sidewalk";
}

export function crossingOR(tags: Tags): number {
    const signals = tags.crossing === "traffic_signals" || tags["crossing:signals"] === "yes";
    const island = tags["crossing:island"] === "yes" || (tags.traffic_island ?? "no") !== "no";
    return (signals ? FOOT_HAZARD_OR.signals : 1) * (island ? FOOT_HAZARD_OR.refugeIsland : 1);
}
