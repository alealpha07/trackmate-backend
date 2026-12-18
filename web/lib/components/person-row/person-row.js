import { element } from "../../dom.js";
import { avatar } from "../user-avatar/user-avatar.js";

// a user with their picture and name; with href the whole row is the link (the leaderboard)
export function personRow({ userId, name, href, children = [] }) {
    const item = document.createElement("li");
    const row = href ? element("a", "person") : item;
    if (href) {
        row.href = href;
        item.append(row);
    } else {
        item.className = "person";
    }
    row.append(avatar(userId), element("span", "username", name), ...children);
    return item;
}
