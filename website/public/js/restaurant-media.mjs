import { escapeHtml as h, safeImage } from "./storefront-domain.mjs";

export const icon = path => `<svg class="bela-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`;
export const clock = icon("M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l3 2");
export const star = icon("M12 2l3 6.4 7 .9-5.1 5 1.2 7L12 18l-6.1 3.3 1.2-7L2 9.3l7-.9Z");
export const pin = icon("M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0ZM15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0");

export function distanceLabel(km) {
  if (!Number.isFinite(km) || km < 0) return "";
  return km < 1 ? `${Math.round(km * 1000)} মি` : `${Number(km.toFixed(1))} কিমি`;
}

export function restaurantMedia(restaurant, hero = false) {
  const logo = safeImage(restaurant.logo?.url);
  const photo = safeImage(restaurant.coverImage?.url);
  const cover = photo !== logo ? photo : "";
  const priority = hero ? 'fetchpriority="high"' : 'loading="lazy"';
  // The soft layer fills spare space around the original, uncropped picture.
  const images = cover ? `<img class="photo-fill" src="${h(cover)}" alt="" ${priority} decoding="async">
    <img class="photo-main" src="${h(cover)}" alt="" ${priority} decoding="async">` : "";
  const mark = `<span class="restaurant-mark" aria-hidden="true">
    ${logo ? `<img src="${h(logo)}" alt="" decoding="async" ${priority}>` : ""}
    ${icon("M4 3v5a3 3 0 0 0 6 0V3M7 3v18M19 21V3c-4 2-5 6-5 11h5")}
  </span>`;
  return { images, mark, cover };
}
