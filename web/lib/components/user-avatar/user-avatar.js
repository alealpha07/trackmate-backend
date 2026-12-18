import { t } from "../../common.js";
import { ICONS } from "../../icons.js";
import { userImageUrl } from "../../urls.js";

// the person icon stays underneath until the picture loads; users without one get a 404
export function avatar(userId, { version } = {}) {
    const box = document.createElement("span");
    box.className = "avatar";
    box.innerHTML = ICONS.profile;
    const image = document.createElement("img");
    image.alt = t("profile.picture");
    image.src = userImageUrl(userId, version);
    image.addEventListener("error", () => image.remove());
    box.append(image);
    return box;
}
