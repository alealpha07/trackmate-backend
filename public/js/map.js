import * as maplibregl from "/vendor/maplibre-gl/maplibre-gl.mjs";
import { t, isDarkTheme, onSystemThemeChange } from "./common.js";

export { maplibregl };

// the whole world until the location comes, then the map flies in
const WORLD_CENTER = [0, 20];
const WORLD_TILE_SIZE = 512;
// stadia's credit is its own control so it never folds, the rest is on /credits
const ATTRIBUTION = '&copy; <a href="https://openmaptiles.org/" target="_blank">OpenMapTiles</a> '
    + '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a> '
    + `| <a href="/credits" target="_blank">${t("plan.credits")}</a>`;
// osm allows a folded credit if it starts open and folds on the first touch or after a few seconds
const ATTRIBUTION_COLLAPSE_MS = 5000;
const MAP_STYLES = [
    { id: "auto", label: "plan.styleAuto" },
    { id: "outdoors", label: "plan.styleOutdoors" },
    { id: "osm_bright", label: "plan.styleStreets" },
    { id: "alidade_smooth", label: "plan.styleLight" },
    { id: "alidade_smooth_dark", label: "plan.styleDark" },
];
const MAP_STYLE_KEY = "trackmate.mapStyle";
const AUTO_STYLES = { light: "outdoors", dark: "alidade_smooth_dark" };
// same icons as the app
const LAYERS_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11.99 18.54l-7.37-5.73L3 14.07l9 7 9-7-1.63-1.27-7.38 5.74zM12 16l7.36-5.73L21 9l-9-7-9 7 1.63 1.27L12 16z"/></svg>';
const LOCATION_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 8c-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4-1.79-4-4-4zm8.94 3A8.994 8.994 0 0 0 13 3.06V1h-2v2.06A8.994 8.994 0 0 0 3.06 11H1v2h2.06A8.994 8.994 0 0 0 11 20.94V23h2v-2.06A8.994 8.994 0 0 0 20.94 13H23v-2h-2.06zM12 19c-3.87 0-7-3.13-7-7s3.13-7 7-7 7 3.13 7 7-3.13 7-7 7z"/></svg>';
const COMPASS_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="north" d="M12 2.5 15.5 12h-7z"/><path class="south" d="M12 21.5 15.5 12h-7z"/><circle class="pivot" cx="12" cy="12" r="1.3"/></svg>';
const LOCATION_ZOOM = 16;

function savedMapStyle() {
    try {
        const id = localStorage.getItem(MAP_STYLE_KEY);
        return MAP_STYLES.find((style) => style.id === id)?.id ?? MAP_STYLES[0].id;
    } catch {
        return MAP_STYLES[0].id;
    }
}

function shownMapStyle() {
    const style = savedMapStyle();
    if (style !== "auto") return style;
    return isDarkTheme() ? AUTO_STYLES.dark : AUTO_STYLES.light;
}

function tileUrls(style) {
    const retina = devicePixelRatio > 1 ? "@2x" : "";
    // no api key needed, stadia uses domain auth
    return [`https://tiles.stadiamaps.com/tiles/${style}/{z}/{x}/{y}${retina}.png`];
}

export function cssVar(name) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

export class ButtonControl {
    constructor(className, label, icon, onClick) {
        this.container = document.createElement("div");
        this.container.className = `maplibregl-ctrl maplibregl-ctrl-group ${className}`;
        this.button = document.createElement("button");
        this.button.type = "button";
        this.button.title = label;
        this.button.setAttribute("aria-label", label);
        this.button.innerHTML = icon;
        this.button.addEventListener("click", onClick);
        this.container.append(this.button);
    }

    onAdd() {
        return this.container;
    }

    onRemove() {}
}

// a map button that opens a card of radio groups
class MenuControl {
    constructor(className, label, icon, groups) {
        this.className = className;
        this.label = label;
        this.icon = icon;
        this.groups = groups;
    }

    onAdd() {
        const container = document.createElement("div");
        container.className = `maplibregl-ctrl maplibregl-ctrl-group menu-control ${this.className}`;

        const button = document.createElement("button");
        button.type = "button";
        button.title = this.label;
        button.setAttribute("aria-label", this.label);
        button.setAttribute("aria-expanded", "false");
        button.innerHTML = this.icon;

        const menu = document.createElement("div");
        menu.className = "control-menu card";
        menu.hidden = true;
        for (const group of this.groups) {
            const fieldset = document.createElement("fieldset");
            const legend = document.createElement("legend");
            legend.textContent = group.title;
            fieldset.append(legend);
            for (const option of group.options) {
                const label = document.createElement("label");
                const radio = document.createElement("input");
                radio.type = "radio";
                radio.name = group.name;
                radio.value = option.id;
                radio.checked = option.id === group.current;
                radio.addEventListener("change", () => {
                    group.onChange(option.id);
                    toggle(false);
                });
                label.append(radio, option.label);
                fieldset.append(label);
            }
            menu.append(fieldset);
        }

        const toggle = (open) => {
            menu.hidden = !open;
            button.setAttribute("aria-expanded", String(open));
        };
        button.addEventListener("click", () => toggle(menu.hidden));
        document.addEventListener("click", (event) => {
            if (!container.contains(event.target)) toggle(false);
        });
        document.addEventListener("keydown", (event) => {
            if (event.key !== "Escape" || menu.hidden) return;
            const wasInside = container.contains(document.activeElement);
            toggle(false);
            if (wasInside) button.focus();
        });

        container.append(button, menu);
        return container;
    }

    onRemove() {}
}

class StadiaCredit {
    onAdd() {
        const container = document.createElement("div");
        container.className = "maplibregl-ctrl stadia-credit";
        container.innerHTML = '&copy; <a href="https://stadiamaps.com/" target="_blank">Stadia Maps</a>';
        return container;
    }

    onRemove() {}
}

// the planner's map: basemap with the saved style, compass, layers, locate and zoom; sources and layers go on top
export function createMap({ container = "map", sources = {}, layers = [], onLocationError = () => {}, controls = true } = {}) {
    const element = document.getElementById(container);
    // the lowest zoom where one world fills the map, so it never shows twice side by side
    const worldZoom = () => Math.max(0, Math.log2(Math.max(element.clientWidth, element.clientHeight) / WORLD_TILE_SIZE));

    const map = new maplibregl.Map({
        container: element,
        center: WORLD_CENTER,
        zoom: worldZoom(),
        minZoom: worldZoom(),
        renderWorldCopies: false,
        attributionControl: { compact: true },
        locale: {
            "NavigationControl.ZoomIn": t("map.zoomIn"),
            "NavigationControl.ZoomOut": t("map.zoomOut"),
            "AttributionControl.ToggleAttribution": t("map.toggleAttribution"),
        },
        style: {
            version: 8,
            sources: {
                basemap: { type: "raster", tiles: tileUrls(shownMapStyle()), tileSize: 256, maxzoom: 20, attribution: ATTRIBUTION },
                ...sources,
            },
            layers: [{ id: "basemap", type: "raster", source: "basemap" }, ...layers],
        },
    });

    let basemapStyle = shownMapStyle();
    function updateBasemap() {
        if (shownMapStyle() === basemapStyle) return;
        basemapStyle = shownMapStyle();
        map.getSource("basemap").setTiles(tileUrls(basemapStyle));
    }
    onSystemThemeChange(updateBasemap);

    const myLocationMarker = new maplibregl.Marker({ element: Object.assign(document.createElement("div"), { className: "my-location" }) });
    function showMyLocation(position) {
        myLocationMarker.setLngLat([position.coords.longitude, position.coords.latitude]).addTo(map);
    }

    if (controls) {
        // compass only shows when the map is rotated or tilted
        const compass = new ButtonControl("compass", t("plan.north"), COMPASS_ICON, () => map.easeTo({ bearing: 0, pitch: 0 }));
        map.addControl(compass, "top-right");
        function updateCompass() {
            compass.container.hidden = map.getBearing() === 0 && map.getPitch() === 0;
            compass.button.firstChild.style.transform = `rotate(${-map.getBearing()}deg)`;
        }
        map.on("rotate", updateCompass);
        map.on("pitch", updateCompass);
        updateCompass();

        map.addControl(new MenuControl("layers", t("plan.mapStyle"), LAYERS_ICON, [{
            name: "map-style",
            title: t("plan.mapStyle"),
            options: MAP_STYLES.map((style) => ({ id: style.id, label: t(style.label) })),
            current: savedMapStyle(),
            onChange: (id) => {
                try {
                    localStorage.setItem(MAP_STYLE_KEY, id);
                } catch {}
                updateBasemap();
            },
        }]), "top-right");

        // Geolocation needs HTTPS or localhost
        if (navigator.geolocation) {
            map.addControl(new ButtonControl("locate", t("plan.locate"), LOCATION_ICON, () => {
                navigator.geolocation.getCurrentPosition(
                    (position) => {
                        showMyLocation(position);
                        map.flyTo({ center: [position.coords.longitude, position.coords.latitude], zoom: LOCATION_ZOOM });
                    },
                    () => onLocationError(t("plan.locationUnavailable")),
                    { enableHighAccuracy: true, timeout: 10_000 },
                );
            }), "top-right");
        }
        map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    }
    map.addControl(new StadiaCredit(), "bottom-right");

    // maplibre only folds the credit on drag
    function collapseAttribution() {
        clearTimeout(collapseTimer);
        map.getCanvasContainer().removeEventListener("pointerdown", collapseAttribution);
        element.querySelector(".maplibregl-ctrl-attrib.maplibregl-compact-show .maplibregl-ctrl-attrib-button")?.click();
    }
    const collapseTimer = setTimeout(collapseAttribution, ATTRIBUTION_COLLAPSE_MS);
    map.getCanvasContainer().addEventListener("pointerdown", collapseAttribution);

    map.on("resize", () => map.setMinZoom(worldZoom()));
    return { map, showMyLocation };
}

// the round lettered pin of the planner and the app's A/B markers
export function pinElement(text) {
    const element = document.createElement("div");
    element.className = "map-pin";
    element.textContent = text;
    return element;
}

export function lineCoordinates(points) {
    return points.map((point) => [point.lng, point.lat]);
}

export function boundsOf(coordinates) {
    return coordinates.reduce((bounds, c) => bounds.extend(c), new maplibregl.LngLatBounds(coordinates[0], coordinates[0]));
}

export function lengthKm(coordinates) {
    return coordinates.slice(1).reduce((sum, c, i) => sum + maplibregl.LngLat.convert(coordinates[i]).distanceTo(maplibregl.LngLat.convert(c)), 0) / 1000;
}
