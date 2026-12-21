import type { FootRouteType, RouteType } from "../src/routing/types.js";
import { FilterConfigId, FootVariantId, GroupId, HazardId, LANGUAGE, Language, TagCheckId, VariantId } from "./config.js";

export interface Strings {
    decimal: string;
    cities: Record<string, string>;
    allCities: string;
    variants: Record<VariantId, string>;
    footVariants: Record<FootVariantId, string>;
    footRouteTypes: Record<FootRouteType, string>;
    filterConfigs: Record<FilterConfigId, string>;
    groups: Record<GroupId, string>;
    routeTypes: Record<RouteType, string>;
    hazards: Record<HazardId, string>;
    tags: Record<TagCheckId, string>;
    roles: { best: string; median: string; worst: string };
    chart: {
        network: string;
        travelled: string;
        lengthShare: string;
        tagShare: string;
        travelledShare: string;
        reduction: string;
        detour: string;
        cumulative: string;
        threshold: (pct: number) => string;
        band: (pct: number) => string;
        lts4: string;
        exposure: string;
        straight: string;
        planTime: string;
        wins: string;
        medianReduction: string;
    };
    map: {
        title: (city: string, pair: number, role: string) => string;
        risk: string;
    };
    table: {
        city: string;
        hazard: string;
        roadType: string;
        graph: string;
        pair: string;
        case: string;
        shortestKm: string;
        vsShortest: string;
        vsValhalla: string;
        index: string;
        median: string;
        p95: string;
        detourGroup: string;
        withinGroup: string;
        reductionGroup: string;
        riskCaption: string;
        detourCaption: string;
        lts4Caption: string;
        hazardsCaption: string;
        timingCaption: string;
        compositionCaption: string;
        showcaseCaption: string;
        configuration: string;
        reduction: string;
        detour: string;
        riskier: string;
        lts4: string;
        bikeway: string;
        filtersCaption: string;
        day: string;
        night: string;
        unlitGroup: string;
        footRiskCaption: string;
        footDetourCaption: string;
        footTypesCaption: string;
    };
}

const it: Strings = {
    decimal: ",",
    cities: { milan: "Milano", parma: "Parma", turin: "Torino", berlin: "Berlino", munich: "Monaco", frankfurt: "Francoforte" },
    allCities: "Tutte",
    variants: { shortest: "Shortest", safest: "Safest", safest_filters: "Safest + filtri", valhalla: "Valhalla" },
    footVariants: { shortest: "Shortest", safest: "Safest", safest_night: "Safest di notte", valhalla: "Valhalla" },
    footRouteTypes: {
        car_free: "Senza auto (zona pedonale, sentiero)",
        shared_segregated: "Condiviso con bici, separato",
        shared_mixed: "Condiviso con bici, promiscuo",
        separate_sidewalk: "Marciapiede mappato a parte",
        living_street: "Zona residenziale",
        road_sidewalk: "Strada con marciapiede",
        crossing: "Attraversamento",
        road_no_sidewalk: "Strada senza marciapiede",
    },
    filterConfigs: {
        safest: "Safest",
        cap: "Safest, deviazione max 25%",
        lts4: "Safest, evita LTS 4",
        cycleways: "Safest, solo ciclabili",
        safest_filters: "Safest + filtri",
    },
    groups: {
        cycle_track: "Pista ciclabile separata",
        path: "Percorso ciclabile o misto",
        local: "Strada locale",
        major_lane: "Strada principale con corsia ciclabile",
        major: "Strada principale senza corsia",
        sidewalk: "Marciapiede o area pedonale",
    },
    routeTypes: {
        cycle_track: "Pista separata dalla strada",
        local_bike_route: "Strada locale ciclabile",
        local: "Strada locale",
        major_lane: "Principale, corsia ciclabile",
        bike_path: "Pista ciclabile in sede propria",
        major_shared: "Principale, corsia condivisa",
        major: "Principale",
        major_parked_lane: "Principale, sosta e corsia ciclabile",
        major_parked_shared: "Principale, sosta e corsia condivisa",
        multiuse_unpaved: "Percorso misto non pavimentato",
        multiuse_paved: "Percorso misto pavimentato",
        sidewalk: "Marciapiede o area pedonale",
        major_parked: "Principale con sosta",
    },
    hazards: {
        tram: "Binari tranviari (m/km)",
        crossings: "Attraversamenti ferroviari (n/10 km)",
        downhill: "Discesa oltre il 5% (m/km)",
        construction: "Cantieri (m/km)",
        lts4: "LTS 4 (m/km)",
        parked: "Principale con sosta (m/km)",
        unpaved: "Fondo non pavimentato (m/km)",
    },
    tags: {
        parking: "Indicazione della sosta (strade principali)",
        maxspeed: "Indicazione del limite di velocità (strade principali)",
        sidepath: "Indicazione della posizione delle piste ciclabili",
        designated: "Indicazione dell'uso ciclabile dei percorsi pedonali",
        surface: "Indicazione del fondo dei percorsi",
        sidewalk: "Indicazione del marciapiede (strade)",
        lit: "Indicazione dell'illuminazione",
        foot: "Indicazione dell'accesso pedonale (ciclabili e sentieri)",
        segregated: "Indicazione della separazione (percorsi condivisi)",
    },
    roles: { best: "caso migliore", median: "caso mediano", worst: "caso peggiore" },
    chart: {
        network: "rete",
        travelled: "percorsa",
        lengthShare: "Quota della lunghezza",
        tagShare: "Quota della lunghezza con il dato",
        travelledShare: "Quota della lunghezza percorsa",
        reduction: "Riduzione del rischio rispetto a Shortest",
        detour: "Deviazione rispetto a Shortest",
        cumulative: "Quota cumulata dei percorsi",
        threshold: (pct) => `Soglia ${pct}%`,
        band: (pct) => `Fascia ${pct}%`,
        lts4: "Lunghezza su LTS 4",
        exposure: "Esposizione, tutte le città",
        straight: "Distanza in linea d'aria (km)",
        planTime: "Tempo di calcolo, grafo in memoria (ms)",
        wins: "Coppie in cui la variante è la più sicura",
        medianReduction: "Riduzione mediana del rischio rispetto a Shortest",
    },
    map: {
        title: (city, pair, role) => `${city}, coppia ${pair} (${role})`,
        risk: "rischio",
    },
    table: {
        city: "Città",
        hazard: "Pericolo",
        roadType: "Tipo di strada",
        graph: "Grafo (s)",
        pair: "Coppia",
        case: "Caso",
        shortestKm: "Shortest (km)",
        vsShortest: "vs Shortest",
        vsValhalla: "vs Valhalla",
        index: "Indice",
        median: "Mediana",
        p95: "95° perc.",
        detourGroup: "Deviazione mediana (%)",
        withinGroup: "Entro la soglia (%)",
        reductionGroup: "Riduzione del rischio (%)",
        riskCaption: "Riduzione mediana del rischio rispetto a Shortest (\\%) e di Safest rispetto a Valhalla. $n$: coppie con un percorso di Valhalla confrontabile.",
        detourCaption: "Deviazione mediana rispetto a Shortest (\\%) e quota di percorsi entro la soglia di accettabilità (25\\% o 536 m).",
        lts4Caption: "Quota della lunghezza percorsa su strade ad alto stress (LTS 4, \\%).",
        hazardsCaption: "Esposizione ai singoli pericoli, su tutte le città.",
        timingCaption: "Tempi di calcolo della costruzione del grafo a freddo, in secondi, e della pianificazione con il grafo in memoria, in millisecondi. Per il grafo è riportata la mediana, per ciascuna politica la mediana e il 95° percentile.",
        compositionCaption: "Composizione della rete ciclabile nelle aree di studio per tipo di strada del modello di rischio (\\% della lunghezza).",
        showcaseCaption: "Casi showcase: per ogni città la coppia migliore, le due mediane e la peggiore per riduzione del rischio di Safest rispetto al più sicuro tra Shortest e Valhalla.",
        configuration: "Configurazione",
        reduction: "Riduzione (%)",
        detour: "Deviazione (%)",
        riskier: "Più rischiosi di Shortest",
        lts4: "LTS 4 (%)",
        bikeway: "Ciclabile (%)",
        filtersCaption: "Safest con una sola impostazione di Safest + filtri alla volta, su tutte le città: riduzione mediana del rischio e deviazione mediana rispetto a Shortest, percorsi più rischiosi di Shortest e quote della lunghezza su LTS 4 e su infrastruttura ciclabile. Le righe con un filtro includono il limite di deviazione del 25\\%.",
        day: "Giorno",
        night: "Notte",
        unlitGroup: "Non illuminato (%)",
        footRiskCaption: "A piedi: riduzione mediana del rischio rispetto a Shortest (\\%). Di giorno con il rischio diurno; di notte con le vie non illuminate pesate $\\times$1,92, per Safest pianificato di giorno e per Safest di notte. $n$: coppie con un percorso pedonale di Valhalla confrontabile.",
        footDetourCaption: "A piedi: deviazione mediana rispetto a Shortest (\\%) e quota della lunghezza su vie non illuminate (\\%).",
        footTypesCaption: "A piedi: composizione dei percorsi per tipo di via del modello di rischio pedonale, tutte le città (\\% della lunghezza).",
    },
};

const en: Strings = {
    decimal: ".",
    cities: { milan: "Milan", parma: "Parma", turin: "Turin", berlin: "Berlin", munich: "Munich", frankfurt: "Frankfurt" },
    allCities: "All",
    variants: { shortest: "Shortest", safest: "Safest", safest_filters: "Safest + filters", valhalla: "Valhalla" },
    footVariants: { shortest: "Shortest", safest: "Safest", safest_night: "Safest at night", valhalla: "Valhalla" },
    footRouteTypes: {
        car_free: "Car-free (pedestrian zone, footpath)",
        shared_segregated: "Shared with bikes, segregated",
        shared_mixed: "Shared with bikes, mixed",
        separate_sidewalk: "Sidewalk mapped on its own",
        living_street: "Living street",
        road_sidewalk: "Road with sidewalk",
        crossing: "Crossing",
        road_no_sidewalk: "Road without sidewalk",
    },
    filterConfigs: {
        safest: "Safest",
        cap: "Safest, detour up to 25%",
        lts4: "Safest, avoid LTS 4",
        cycleways: "Safest, cycleways only",
        safest_filters: "Safest + filters",
    },
    groups: {
        cycle_track: "Separated cycle track",
        path: "Bike or shared path",
        local: "Local street",
        major_lane: "Major road with bike lane",
        major: "Major road without bike lane",
        sidewalk: "Sidewalk or pedestrian area",
    },
    routeTypes: {
        cycle_track: "Cycle track beside the road",
        local_bike_route: "Local street bike route",
        local: "Local street",
        major_lane: "Major, bike lane",
        bike_path: "Off-road bike path",
        major_shared: "Major, shared lane",
        major: "Major",
        major_parked_lane: "Major, parking and bike lane",
        major_parked_shared: "Major, parking and shared lane",
        multiuse_unpaved: "Unpaved multi-use path",
        multiuse_paved: "Paved multi-use path",
        sidewalk: "Sidewalk or pedestrian area",
        major_parked: "Major with parking",
    },
    hazards: {
        tram: "Tram tracks (m/km)",
        crossings: "Rail crossings (n/10 km)",
        downhill: "Downhill over 5% (m/km)",
        construction: "Construction (m/km)",
        lts4: "LTS 4 (m/km)",
        parked: "Major with parking (m/km)",
        unpaved: "Unpaved (m/km)",
    },
    tags: {
        parking: "Parking information (major roads)",
        maxspeed: "Speed limit information (major roads)",
        sidepath: "Position information of cycleways",
        designated: "Bike use information of footways",
        surface: "Surface information of paths",
        sidewalk: "Sidewalk mapped (streets)",
        lit: "Lighting mapped",
        foot: "Foot access mapped (cycleways and paths)",
        segregated: "Segregation mapped (shared paths)",
    },
    roles: { best: "best case", median: "median case", worst: "worst case" },
    chart: {
        network: "network",
        travelled: "travelled",
        lengthShare: "Share of length",
        tagShare: "Share of length with the data",
        travelledShare: "Share of travelled length",
        reduction: "Risk reduction against Shortest",
        detour: "Detour against Shortest",
        cumulative: "Cumulative share of routes",
        threshold: (pct) => `Threshold ${pct}%`,
        band: (pct) => `Band ${pct}%`,
        lts4: "Length on LTS 4",
        exposure: "Exposure, all cities",
        straight: "Straight-line distance (km)",
        planTime: "Planning time, graph in memory (ms)",
        wins: "Pairs where the variant is the safest",
        medianReduction: "Median risk reduction against Shortest",
    },
    map: {
        title: (city, pair, role) => `${city}, pair ${pair} (${role})`,
        risk: "risk",
    },
    table: {
        city: "City",
        hazard: "Hazard",
        roadType: "Road type",
        graph: "Graph (s)",
        pair: "Pair",
        case: "Case",
        shortestKm: "Shortest (km)",
        vsShortest: "vs Shortest",
        vsValhalla: "vs Valhalla",
        index: "Index",
        median: "Median",
        p95: "95th perc.",
        detourGroup: "Median detour (%)",
        withinGroup: "Within the limit (%)",
        reductionGroup: "Risk reduction (%)",
        riskCaption: "Median risk reduction against Shortest (\\%) and of Safest against Valhalla. $n$: pairs with a comparable Valhalla route.",
        detourCaption: "Median detour against Shortest (\\%) and share of routes within the acceptable detour (25\\% or 536 m).",
        lts4Caption: "Share of the travelled length on high-stress roads (LTS 4, \\%).",
        hazardsCaption: "Exposure to each hazard, all cities.",
        timingCaption: "Computing time of the cold graph build, in seconds, and of planning with the graph in memory, in milliseconds. For the graph the median is given, for each policy the median and the 95th percentile.",
        compositionCaption: "Composition of the bike network in the study areas by road type of the risk model (\\% of length).",
        showcaseCaption: "Showcase pairs: per city the best, the two median and the worst pair by Safest's risk reduction against the safer of Shortest and Valhalla.",
        configuration: "Setting",
        reduction: "Reduction (%)",
        detour: "Detour (%)",
        riskier: "Riskier than Shortest",
        lts4: "LTS 4 (%)",
        bikeway: "Bikeway (%)",
        filtersCaption: "Safest with one setting of Safest + filters at a time, all cities: median risk reduction and median detour against Shortest, routes riskier than Shortest, and shares of length on LTS 4 and on bike infrastructure. The rows with a filter include the 25\\% detour limit.",
        day: "Day",
        night: "Night",
        unlitGroup: "Unlit (%)",
        footRiskCaption: "On foot: median risk reduction against Shortest (\\%). By day with the daytime risk; at night with unlit ways weighed $\\times$1.92, for Safest planned by day and for Safest at night. $n$: pairs with a comparable Valhalla pedestrian route.",
        footDetourCaption: "On foot: median detour against Shortest (\\%) and share of the length on unlit ways (\\%).",
        footTypesCaption: "On foot: route composition by way type of the pedestrian risk model, all cities (\\% of the length).",
    },
};

const de: Strings = {
    decimal: ",",
    cities: { milan: "Mailand", parma: "Parma", turin: "Turin", berlin: "Berlin", munich: "München", frankfurt: "Frankfurt" },
    allCities: "Alle",
    variants: { shortest: "Shortest", safest: "Safest", safest_filters: "Safest + Filter", valhalla: "Valhalla" },
    footVariants: { shortest: "Shortest", safest: "Safest", safest_night: "Safest nachts", valhalla: "Valhalla" },
    footRouteTypes: {
        car_free: "Autofrei (Fußgängerzone, Fußweg)",
        shared_segregated: "Mit Rädern geteilt, getrennt",
        shared_mixed: "Mit Rädern geteilt, gemischt",
        separate_sidewalk: "Eigenständig erfasster Gehweg",
        living_street: "Verkehrsberuhigter Bereich",
        road_sidewalk: "Straße mit Gehweg",
        crossing: "Überweg",
        road_no_sidewalk: "Straße ohne Gehweg",
    },
    filterConfigs: {
        safest: "Safest",
        cap: "Safest, Umweg bis 25%",
        lts4: "Safest, LTS 4 meiden",
        cycleways: "Safest, nur Radwege",
        safest_filters: "Safest + Filter",
    },
    groups: {
        cycle_track: "Baulicher Radweg",
        path: "Rad- oder gemeinsamer Weg",
        local: "Nebenstraße",
        major_lane: "Hauptstraße mit Radfahrstreifen",
        major: "Hauptstraße ohne Radfahrstreifen",
        sidewalk: "Gehweg oder Fußgängerzone",
    },
    routeTypes: {
        cycle_track: "Radweg neben der Straße",
        local_bike_route: "Fahrradstraße",
        local: "Nebenstraße",
        major_lane: "Hauptstraße, Radfahrstreifen",
        bike_path: "Selbstständiger Radweg",
        major_shared: "Hauptstraße, Schutzstreifen",
        major: "Hauptstraße",
        major_parked_lane: "Hauptstraße, Parken und Radfahrstreifen",
        major_parked_shared: "Hauptstraße, Parken und Schutzstreifen",
        multiuse_unpaved: "Unbefestigter gemeinsamer Weg",
        multiuse_paved: "Befestigter gemeinsamer Weg",
        sidewalk: "Gehweg oder Fußgängerzone",
        major_parked: "Hauptstraße mit Parken",
    },
    hazards: {
        tram: "Straßenbahngleise (m/km)",
        crossings: "Bahnübergänge (n/10 km)",
        downhill: "Gefälle über 5% (m/km)",
        construction: "Baustellen (m/km)",
        lts4: "LTS 4 (m/km)",
        parked: "Hauptstraße mit Parken (m/km)",
        unpaved: "Unbefestigt (m/km)",
    },
    tags: {
        parking: "Angabe zum Parken (Hauptstraßen)",
        maxspeed: "Angabe des Tempolimits (Hauptstraßen)",
        sidepath: "Angabe zur Lage der Radwege",
        designated: "Angabe zur Radnutzung der Fußwege",
        surface: "Angabe zum Belag der Wege",
        sidewalk: "Gehweg erfasst (Straßen)",
        lit: "Beleuchtung erfasst",
        foot: "Fußgängerzugang erfasst (Radwege und Pfade)",
        segregated: "Trennung erfasst (gemeinsame Wege)",
    },
    roles: { best: "bester Fall", median: "mittlerer Fall", worst: "schlechtester Fall" },
    chart: {
        network: "Netz",
        travelled: "befahren",
        lengthShare: "Anteil der Länge",
        tagShare: "Anteil der Länge mit Angabe",
        travelledShare: "Anteil der gefahrenen Länge",
        reduction: "Risikominderung gegenüber Shortest",
        detour: "Umweg gegenüber Shortest",
        cumulative: "Kumulierter Anteil der Routen",
        threshold: (pct) => `Schwelle ${pct}%`,
        band: (pct) => `Band ${pct}%`,
        lts4: "Länge auf LTS 4",
        exposure: "Exposition, alle Städte",
        straight: "Luftlinie (km)",
        planTime: "Rechenzeit, Graph im Speicher (ms)",
        wins: "Paare, in denen die Variante die sicherste ist",
        medianReduction: "Mediane Risikominderung gegenüber Shortest",
    },
    map: {
        title: (city, pair, role) => `${city}, Paar ${pair} (${role})`,
        risk: "Risiko",
    },
    table: {
        city: "Stadt",
        hazard: "Gefahr",
        roadType: "Straßentyp",
        graph: "Graph (s)",
        pair: "Paar",
        case: "Fall",
        shortestKm: "Shortest (km)",
        vsShortest: "vs Shortest",
        vsValhalla: "vs Valhalla",
        index: "Index",
        median: "Median",
        p95: "95. Perz.",
        detourGroup: "Medianer Umweg (%)",
        withinGroup: "Innerhalb der Schwelle (%)",
        reductionGroup: "Risikominderung (%)",
        riskCaption: "Mediane Risikominderung gegenüber Shortest (\\%) und von Safest gegenüber Valhalla. $n$: Paare mit vergleichbarer Valhalla-Route.",
        detourCaption: "Medianer Umweg gegenüber Shortest (\\%) und Anteil der Routen innerhalb des akzeptablen Umwegs (25\\% oder 536 m).",
        lts4Caption: "Anteil der gefahrenen Länge auf Straßen mit hohem Stress (LTS 4, \\%).",
        hazardsCaption: "Exposition gegenüber den einzelnen Gefahren, alle Städte.",
        timingCaption: "Rechenzeit des kalten Graphaufbaus, in Sekunden, und der Planung mit dem Graph im Speicher, in Millisekunden. Für den Graph ist der Median angegeben, für jede Strategie Median und 95. Perzentil.",
        compositionCaption: "Zusammensetzung des Radnetzes in den Untersuchungsgebieten nach Straßentyp des Risikomodells (\\% der Länge).",
        showcaseCaption: "Beispielpaare: pro Stadt das beste, die zwei mittleren und das schlechteste Paar nach Risikominderung von Safest gegenüber dem sichereren von Shortest und Valhalla.",
        configuration: "Einstellung",
        reduction: "Minderung (%)",
        detour: "Umweg (%)",
        riskier: "Riskanter als Shortest",
        lts4: "LTS 4 (%)",
        bikeway: "Radinfrastruktur (%)",
        filtersCaption: "Safest mit jeweils einer Einstellung von Safest + Filter, alle Städte: mediane Risikominderung und medianer Umweg gegenüber Shortest, Routen riskanter als Shortest und Anteile der Länge auf LTS 4 und auf Radinfrastruktur. Die Zeilen mit einem Filter enthalten die Umweggrenze von 25\\%.",
        day: "Tag",
        night: "Nacht",
        unlitGroup: "Unbeleuchtet (%)",
        footRiskCaption: "Zu Fuß: mediane Risikominderung gegenüber Shortest (\\%). Tagsüber mit dem Tagesrisiko; nachts mit unbeleuchteten Wegen $\\times$1,92 gewichtet, für tagsüber geplantes Safest und für Safest nachts. $n$: Paare mit einer vergleichbaren Fußgängerroute von Valhalla.",
        footDetourCaption: "Zu Fuß: medianer Umweg gegenüber Shortest (\\%) und Anteil der Länge auf unbeleuchteten Wegen (\\%).",
        footTypesCaption: "Zu Fuß: Zusammensetzung der Routen nach Wegtyp des Fußgängermodells, alle Städte (\\% der Länge).",
    },
};

export const STRINGS: Record<Language, Strings> = { it, en, de };

export const S = STRINGS[LANGUAGE];

// decimal separator of the language
export function num(x: number, digits = 1): string {
    return x.toFixed(digits).replace(".", S.decimal);
}
