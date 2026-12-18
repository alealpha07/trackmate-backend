// every page link in one place; the pages live under /web, apart from the API (src/web/index.ts)
export const HOME = "/web/home";
export const LOGIN = "/login";
export const PROFILE = "/web/profile";
export const profileUrl = (userId) => `${PROFILE}?id=${userId}`;
export const trackUrl = (trackId) => `/web/track?id=${trackId}`;
export const detailsUrl = (trackId) => `/web/track/details?id=${trackId}`;
export const postImageUrl = (post, index) => `/post/image?id=${post.id}&index=${index}`;
export const userImageUrl = (userId, version) => `/user/image?id=${userId}${version ? `&v=${version}` : ""}`;

export const query = (name) => new URLSearchParams(location.search).get(name);
