import { escapeHtml as h, money } from "./storefront-domain.mjs";
import { categoryScroller } from "./category-scroll.mjs";
import { clock, distanceLabel, icon, pin, restaurantMedia, star } from "./restaurant-media.mjs";
import { menuCard } from "./menu-ui.mjs";

// The first server response and location-specific updates use the same layout.
export function restaurantView(result, counts = new Map(), hasLocation = false) {
  const { restaurant: r, menuItems = [] } = result;
  const { images, mark, cover } = restaurantMedia(r, true);
  const address = typeof r.address === "string" ? r.address : [r.address?.address, r.address?.city].filter(Boolean).join(", ");
  const distance = distanceLabel(r.distanceKm);
  const prices = menuItems.map(item => item.markdown?.effectivePrice ?? item.basePrice).filter(Number.isFinite);
  const lowest = r.lowestMenuPrice ?? (prices.length ? Math.min(...prices) : null);
  const rating = Number(r.avgRating);
  const reviews = r.reviewCount ? `${r.reviewCount.toLocaleString("bn-BD")} রিভিউ` : "রেটিং";
  const closed = r.availability ? r.availability.isOpen === false : r.isOpen === false;
  const menuCategories = [...(result.categories || []), { _id: "__other", name: "অন্যান্য খাবার" }].map((category, index) => ({ ...category, anchor: `menu-category-${index}`, items: menuItems.filter(item => category._id === "__other" ? !(result.categories || []).some(c => c._id === item.categoryId) : item.categoryId === category._id) })).filter(category => category.items.length);

  let html = `<section class="restaurant-hero" aria-labelledby="restaurant-name">
    <div class="restaurant-cover">${images}</div>
    <div class="cover-tools">
      <a href="/restaurants" aria-label="সব রেস্টুরেন্ট">${icon("m14 6-6 6 6 6")}</a>
      ${cover ? `<button type="button" data-show-cover aria-label="পুরো ছবি দেখুন">${icon("M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5")}</button>` : ""}
      ${menuCategories.length ? `<button type="button" data-find-dish aria-label="মেনুতে খুঁজুন">${icon("M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0ZM16 16l5 5")}</button>` : ""}
      <button type="button" data-share-restaurant aria-label="রেস্টুরেন্ট শেয়ার করুন">${icon("M21 3 3 10l8 3 3 8zM11 13 21 3")}</button>
    </div>
    <div class="restaurant-identity">
      ${mark}
      <div>
        <span class="opening-status${closed ? " closed" : ""}">${closed ? "এখন বন্ধ" : "এখন খোলা"}</span>
        <h1 id="restaurant-name">${h(r.name)}</h1>
        ${r.cuisineTypes?.length ? `<p>${h(r.cuisineTypes.join(" · "))}</p>` : ""}
      </div>
    </div>
  </section>
  <div class="restaurant-intro">
    <dl class="restaurant-stats">
      <div><dt>${h(reviews)}</dt><dd>${star}${rating > 0 ? rating.toFixed(1) : "নতুন"}</dd></div>
      ${r.preparationTimeMinutes > 0 ? `<div><dt>প্রস্তুতির সময়</dt><dd>${clock}${h(r.preparationTimeMinutes)} মিনিট</dd></div>` : ""}
      ${distance ? `<div><dt>দূরত্ব</dt><dd>${pin}${h(distance)}</dd></div>` : ""}
      ${Number.isFinite(lowest) ? `<div><dt>দাম শুরু</dt><dd>${icon("M3 8h18v12H3zM3 8V5l14-2v5m4 4h-6v4h6")}${money(lowest)}</dd></div>` : ""}
    </dl>
    ${address || r.description ? `<details class="restaurant-about">
      <summary>${icon("M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v6m0-10v.2")}রেস্টুরেন্টের তথ্য${address ? " ও ঠিকানা" : ""}${icon("m6 9 6 6 6-6")}</summary>
      ${r.description ? `<p>${h(r.description)}</p>` : ""}
      ${address ? `<p>${pin} ${h(address)}</p>` : ""}
    </details>` : ""}
    ${closed && r.availability?.opensAtLabel ? `<p class="reopening">আবার খুলবে ${h(r.availability.opensAtLabel)}</p>` : ""}
    ${!hasLocation ? '<button type="button" class="check-delivery" data-location-open>ডেলিভারির ঠিকানা বেছে নিন →</button>'
      : r.isServiceableForSelectedLocation === false ? '<div class="notice">এই ঠিকানায় এই রেস্টুরেন্ট ডেলিভারি দেয় না। <button type="button" class="secondary" data-location-open>ঠিকানা বদলান</button></div>' : ""}
  </div>`;
  if (menuCategories.length) {
    html += `<div class="restaurant-menu-nav">
      <div class="menu-nav-heading"><strong>মেনু <small>${menuItems.length.toLocaleString("bn-BD")}টি খাবার</small></strong>
        <button id="view-cart" hidden type="button"><span></span> কার্ট দেখুন <b aria-hidden="true">→</b></button>
        <input type="search" id="menu-search" placeholder="মেনুতে খুঁজুন" aria-label="মেনুতে খুঁজুন" maxlength="100">
      </div>
      ${categoryScroller(`<nav class="menu-category-tabs" data-category-track aria-label="খাবারের ক্যাটাগরি">${menuCategories.map((category, index) => `<a href="#${category.anchor}" ${index === 0 ? 'aria-current="true"' : ''}>${h(category.name)}</a>`).join("")}</nav>`, 'মেনু ক্যাটাগরি')}
    </div>`;
    for (const category of menuCategories) {
      html += `<section class="menu-section" id="${category.anchor}"><h2 class="menu-category">${h(category.name)}</h2><div class="menu-grid">${category.items.map(item => menuCard(r, item, counts.get(item._id) || 0)).join("")}</div></section>`;
    }
  }
  return html;
}
