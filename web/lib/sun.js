const RAD = Math.PI / 180;
// the sun's upper edge at the horizon, with refraction
const SUNSET_ALTITUDE = -0.833 * RAD;

// sun position from the astronomical almanac approximations (as in suncalc), good to a few minutes
export function isDark(lat, lng, date = new Date()) {
    const days = date.getTime() / 86_400_000 - 10_957.5;
    const anomaly = (357.5291 + 0.98560028 * days) * RAD;
    const center = (1.9148 * Math.sin(anomaly) + 0.02 * Math.sin(2 * anomaly) + 0.0003 * Math.sin(3 * anomaly)) * RAD;
    const longitude = anomaly + center + 102.9372 * RAD + Math.PI;
    const obliquity = 23.4397 * RAD;
    const declination = Math.asin(Math.sin(obliquity) * Math.sin(longitude));
    const ascension = Math.atan2(Math.sin(longitude) * Math.cos(obliquity), Math.cos(longitude));
    const hourAngle = (280.16 + 360.9856235 * days) * RAD + lng * RAD - ascension;
    const altitude = Math.asin(Math.sin(lat * RAD) * Math.sin(declination)
        + Math.cos(lat * RAD) * Math.cos(declination) * Math.cos(hourAngle));
    return altitude < SUNSET_ALTITUDE;
}
