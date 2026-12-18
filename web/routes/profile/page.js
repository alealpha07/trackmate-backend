import { api, currentUser, formatNumber, t, tn } from "/web/lib/common.js";
import { openPost } from "/web/lib/components/post-card/post-dialog.js";
import { postGrid } from "/web/lib/components/post-grid/post-grid.js";
import { avatar } from "/web/lib/components/user-avatar/user-avatar.js";
import { toast } from "/web/lib/dialogs.js";
import { ICONS } from "/web/lib/icons.js";
import { PROFILE, query } from "/web/lib/urls.js";

const requestedId = Number(query("id")) || null;
// someone else's profile is not the Profile tab
if (requestedId) delete document.body.dataset.tab;

document.getElementById("travels").innerHTML = ICONS.history;
document.getElementById("bookmarks").innerHTML = ICONS.bookmark;
document.getElementById("settings").innerHTML = ICONS.settings;

const main = document.querySelector("main");
const friendButton = document.getElementById("friend");

// what the app's UserProfile offers for each friendship state
const FRIEND_ACTIONS = {
    friend: { label: "friends.removeFriend", run: (id) => api("DELETE", `/friend?id=${id}`) },
    received: { label: "friends.accept", run: (id) => api("PUT", "/friend/request", { id }) },
    sent: { label: "friends.cancel", run: (id) => api("DELETE", `/friend?id=${id}`) },
    none: { label: "friends.send", run: (id) => api("POST", "/friend/request", { id }) },
};

async function friendState(userId, me) {
    const [sent, received, friends] = await Promise.all([
        api("GET", "/friend/request/sent"),
        api("GET", "/friend/request"),
        api("GET", `/friend?id=${me.id}`),
    ]);
    if (friends.some((friend) => friend.id === userId)) return "friend";
    if (received.some((request) => request.senderId === userId)) return "received";
    if (sent.some((request) => request.receiverId === userId)) return "sent";
    return "none";
}

async function showFriendButton(userId, me) {
    const action = FRIEND_ACTIONS[await friendState(userId, me)];
    friendButton.textContent = t(action.label);
    friendButton.hidden = false;
    friendButton.onclick = async () => {
        friendButton.disabled = true;
        try {
            await action.run(userId);
            await showFriendButton(userId, me);
        } catch (err) {
            toast(err.message);
        } finally {
            friendButton.disabled = false;
        }
    };
}

async function showPosts(userId) {
    const posts = await api("GET", `/post/user?id=${userId}`);
    const open = (post) => openPost(post, { onChanged: () => showPosts(userId).catch((err) => toast(err.message)) });
    document.getElementById("posts").replaceChildren(postGrid(posts, open));
}

async function load() {
    const me = await currentUser();
    const userId = requestedId ?? me.id;
    const own = userId === me.id;
    if (own && requestedId) history.replaceState(null, "", PROFILE);

    const profile = await api("GET", `/user?id=${userId}`);
    document.getElementById("username").textContent = profile.username;
    document.getElementById("avatar").replaceWith(avatar(userId));
    document.getElementById("level").textContent = t("profile.level", profile.level);
    document.getElementById("km").textContent = t("profile.km", formatNumber(profile.totalTravelledLength));
    document.getElementById("bio").textContent = profile.bio;
    const friends = document.getElementById("friends");
    friends.textContent = tn("profile.friends", profile.friendsNumber);
    // only your own friends list is open to you
    if (!own) friends.removeAttribute("href");

    document.getElementById("own-actions").hidden = !own;
    document.getElementById("edit").hidden = !own;
    document.getElementById("new-post").hidden = !own;
    document.querySelector(".app-bar .back").hidden = own;
    await Promise.all([showPosts(userId), own ? null : showFriendButton(userId, me)]);
}

load()
    .catch((err) => {
        const error = document.getElementById("error");
        error.textContent = err.message;
        error.hidden = false;
    })
    .finally(() => main.removeAttribute("aria-busy"));
