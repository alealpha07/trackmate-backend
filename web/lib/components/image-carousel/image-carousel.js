import { t } from "../../common.js";
import { element } from "../../dom.js";
import { ICONS } from "../../icons.js";

export function iconButton(className, label, icon) {
    const button = element("button", `post-action ${className}`);
    button.type = "button";
    button.title = label;
    button.setAttribute("aria-label", label);
    button.innerHTML = icon;
    return button;
}

// swipeable pictures; with several, arrows and the app's page dots
class ImageCarousel extends HTMLElement {
    set sources(sources) {
        const slides = element("div", "slides");
        const several = sources.length > 1;
        sources.forEach((source, i) => {
            const image = document.createElement("img");
            image.src = source;
            image.alt = several ? t("post.pictureOf", i + 1, sources.length) : t("post.picture");
            image.loading = "lazy";
            slides.append(image);
        });
        this.replaceChildren(slides);
        if (!several) return;
        const step = (direction) => slides.scrollBy({ left: direction * slides.clientWidth, behavior: "smooth" });
        const previous = iconButton("previous", t("post.previous"), ICONS.chevronLeft);
        const next = iconButton("next", t("post.next"), ICONS.chevronRight);
        previous.addEventListener("click", () => step(-1));
        next.addEventListener("click", () => step(1));

        // only shows where you are, the alt texts say it to screen readers
        const dots = element("div", "dots");
        dots.setAttribute("aria-hidden", "true");
        dots.append(...sources.map(() => element("span", "dot")));
        const showCurrent = () => {
            const current = slides.clientWidth ? Math.round(slides.scrollLeft / slides.clientWidth) : 0;
            [...dots.children].forEach((dot, i) => dot.classList.toggle("current", i === current));
        };
        slides.addEventListener("scroll", showCurrent, { passive: true });
        showCurrent();
        this.append(previous, next, dots);
    }
}

customElements.define("image-carousel", ImageCarousel);

export function imageCarousel(sources) {
    const carousel = document.createElement("image-carousel");
    carousel.sources = sources;
    return carousel;
}
