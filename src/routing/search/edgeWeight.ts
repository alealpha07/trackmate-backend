import { FOOT_HAZARD_OR } from "../graph/riskTable.js";
import { GraphEdge, Policy, Profile, RouteFilters } from "../types.js";

// only pedestrians have a night hazard
export function edgeRisk(profile: Profile, night: boolean): (edge: GraphEdge) => number {
    if (profile !== "foot" || !night) return (edge) => edge.risk;
    return (edge) => (edge.lit ? edge.risk : edge.risk * FOOT_HAZARD_OR.unlitNight);
}

// safest: length times injury risk, shortest: length
export function edgeCost(policy: Policy, risk: (edge: GraphEdge) => number = (edge) => edge.risk): (edge: GraphEdge) => number {
    if (policy === "safest") return (edge) => edge.distance * risk(edge);
    return (edge) => edge.distance;
}

// soft filters, most important first: high stress, unpaved, off cycleways
export function edgePenalties(filters: RouteFilters, cost: (edge: GraphEdge) => number): ((edge: GraphEdge) => number)[] {
    const penalties: ((edge: GraphEdge) => number)[] = [];
    if (filters.avoidLts4) penalties.push((edge) => (edge.lts === 4 ? cost(edge) : 0));
    if (filters.avoidUnpaved) penalties.push((edge) => (edge.unpaved ? cost(edge) : 0));
    if (filters.cyclewaysOnly) penalties.push((edge) => (edge.bikeway ? 0 : cost(edge)));
    return penalties;
}
