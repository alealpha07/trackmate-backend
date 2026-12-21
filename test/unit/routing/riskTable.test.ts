import { describe, expect, test } from "vitest";
import {
    crossingOR, FOOT_HAZARD_OR, FOOT_ROUTE_TYPE_OR, footRouteType, HAZARD_OR, ROUTE_TYPE_OR, routeType, slopeOR, speedOR,
} from "../../../src/routing/graph/riskTable.js";

describe("routeType", () => {
    test("paths", () => {
        expect(routeType({ highway: "cycleway" }, "none", false, true)).toBe("bike_path");
        expect(routeType({ highway: "cycleway", is_sidepath: "yes" }, "none", false, true)).toBe("cycle_track");
        expect(routeType({ highway: "path", bicycle: "designated" }, "none", false, true)).toBe("bike_path");
        expect(routeType({ highway: "path", bicycle: "designated", foot: "designated" }, "none", false, true)).toBe("multiuse_paved");
        expect(routeType({ highway: "footway", bicycle: "yes" }, "none", false, true)).toBe("sidewalk");
        expect(routeType({ highway: "footway", bicycle: "designated" }, "none", false, true)).toBe("multiuse_paved");
        expect(routeType({ highway: "track" }, "none", false, false)).toBe("multiuse_unpaved");
    });

    test("streets", () => {
        expect(routeType({ highway: "residential" }, "none", true, true)).toBe("local");
        expect(routeType({ highway: "residential", bicycle_road: "yes" }, "none", true, true)).toBe("local_bike_route");
        expect(routeType({ highway: "primary" }, "track", true, true)).toBe("cycle_track");
        expect(routeType({ highway: "primary" }, "lane", true, true)).toBe("major_parked_lane");
        expect(routeType({ highway: "primary" }, "lane", false, true)).toBe("major_lane");
        expect(routeType({ highway: "primary" }, "shared", false, true)).toBe("major_shared");
        expect(routeType({ highway: "primary" }, "none", true, true)).toBe("major_parked");
        expect(routeType({ highway: "primary" }, "none", false, true)).toBe("major");
    });
});

describe("risk weights", () => {
    test("relative to a major street with parked cars", () => {
        expect(ROUTE_TYPE_OR.major_parked).toBe(1);
        expect(Math.min(...Object.values(ROUTE_TYPE_OR))).toBe(ROUTE_TYPE_OR.cycle_track);
        for (const hazard of Object.values(HAZARD_OR)) expect(hazard).toBeGreaterThan(1);
    });
});

describe("footRouteType", () => {
    test("paths: car-free, shared with bikes, or along a road", () => {
        expect(footRouteType({ highway: "footway" })).toBe("car_free");
        expect(footRouteType({ highway: "pedestrian", area: "yes" })).toBe("car_free");
        expect(footRouteType({ highway: "steps" })).toBe("car_free");
        expect(footRouteType({ highway: "track", bicycle: "yes" })).toBe("car_free");
        expect(footRouteType({ highway: "path", bicycle: "designated", foot: "designated" })).toBe("shared_mixed");
        expect(footRouteType({ highway: "cycleway", foot: "yes", segregated: "yes" })).toBe("shared_segregated");
        expect(footRouteType({ highway: "pedestrian", bicycle: "yes" })).toBe("shared_mixed");
        expect(footRouteType({ highway: "footway", footway: "sidewalk", bicycle: "yes" })).toBe("separate_sidewalk");
        expect(footRouteType({ highway: "cycleway", foot: "designated", is_sidepath: "yes" })).toBe("separate_sidewalk");
        expect(footRouteType({ highway: "footway", footway: "crossing" })).toBe("crossing");
        expect(footRouteType({ highway: "cycleway", cycleway: "crossing", foot: "yes" })).toBe("crossing");
    });

    test("roads: with or without a sidewalk", () => {
        expect(footRouteType({ highway: "living_street" })).toBe("living_street");
        expect(footRouteType({ highway: "residential", sidewalk: "both" })).toBe("road_sidewalk");
        expect(footRouteType({ highway: "primary", "sidewalk:right": "yes" })).toBe("road_sidewalk");
        expect(footRouteType({ highway: "residential" })).toBe("road_no_sidewalk");
        // the sidewalk is its own way, the road edge is the carriageway
        expect(footRouteType({ highway: "residential", sidewalk: "separate" })).toBe("road_no_sidewalk");
    });
});

describe("foot risk weights", () => {
    test("relative to a 50 km/h road with no sidewalk", () => {
        expect(FOOT_ROUTE_TYPE_OR.road_no_sidewalk * speedOR(50)).toBe(1);
        expect(Math.min(...Object.values(FOOT_ROUTE_TYPE_OR))).toBe(FOOT_ROUTE_TYPE_OR.car_free);
        expect(FOOT_ROUTE_TYPE_OR.shared_mixed).toBeGreaterThan(FOOT_ROUTE_TYPE_OR.shared_segregated);
        expect(FOOT_HAZARD_OR.unlitNight).toBeGreaterThan(1);
    });

    test("speed: RR 1.116 per mph, held within 20-70 km/h", () => {
        expect(speedOR(30)).toBeCloseTo(0.256, 3);
        expect(speedOR(70)).toBeCloseTo(3.91, 2);
        expect(speedOR(7)).toBe(speedOR(20));
        expect(speedOR(130)).toBe(speedOR(70));
    });

    test("slope: either way, capped at 15.4%", () => {
        expect(slopeOR(0)).toBe(1);
        expect(slopeOR(0.05)).toBeCloseTo(1.62, 2);
        expect(slopeOR(-0.05)).toBe(slopeOR(0.05));
        expect(slopeOR(0.3)).toBe(slopeOR(0.154));
    });

    test("crossings: signals and islands lower the risk, markings alone don't", () => {
        expect(crossingOR({ crossing: "uncontrolled" })).toBe(1);
        expect(crossingOR({ crossing: "traffic_signals" })).toBe(FOOT_HAZARD_OR.signals);
        expect(crossingOR({ crossing: "traffic_signals", "crossing:island": "yes" }))
            .toBeCloseTo(FOOT_HAZARD_OR.signals * FOOT_HAZARD_OR.refugeIsland);
        expect(crossingOR({ crossing: "marked", traffic_island: "no" })).toBe(1);
    });
});
