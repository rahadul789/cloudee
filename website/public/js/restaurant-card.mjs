import { escapeHtml as h, safeImage } from './storefront-domain.mjs';
import { clock, distanceLabel, restaurantMedia, star } from './restaurant-media.mjs';

const deliveryTruck = `<svg class="bela-icon delivery-truck" viewBox="0 0 24 24" aria-hidden="true">
  <path d="M3 6V4.5h11v12H9m-4 0H3v-2M14 8h4.5l3.5 4.5v4h-2m-4 0h-2M1 9h7m-6 3h4"/>
  <circle cx="7" cy="17" r="2.25"/><circle cx="18" cy="17" r="2.25"/>
</svg>`;

function homeImage(restaurant) {
  const url = safeImage(restaurant.coverImage?.url) || safeImage(restaurant.logo?.url);
  return url ? `<img src="${h(url)}" alt="${h(restaurant.name)}" loading="lazy" decoding="async">` : "";
}

export function restaurantCard(restaurant, { home = false } = {}) {
  const closed = restaurant.availability ? restaurant.availability.isOpen === false : restaurant.isOpen === false;
  const { images, mark } = home ? { images: homeImage(restaurant), mark: "" } : restaurantMedia(restaurant);
  const distance = distanceLabel(restaurant.distanceKm);
  const cuisine = (restaurant.cuisineTypes || []).join(" · ");
  const availability = restaurant.availability || {};
  let opensAt = availability.opensAtLabel || '';
  if (!opensAt && Number.isFinite(availability.opensAtEpochMs)) {
    opensAt = new Intl.DateTimeFormat('bn-BD', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Dhaka' }).format(availability.opensAtEpochMs);
  }
  const rating = Number(restaurant.avgRating);
  const prepTime = Number(restaurant.preparationTimeMinutes);
  return `<a class="restaurant-card${closed ? ' is-closed' : ''}" href="/restaurants/${encodeURIComponent(restaurant._id)}">
    <div class="restaurant-media">
      ${images}
      ${mark}
      ${restaurant.offerLabel ? `<span class="restaurant-offer"><span aria-hidden="true">✦</span> ${h(restaurant.offerLabel)}</span>` : ''}
      ${closed ? `<div class="closed-overlay"><strong>সাময়িকভাবে বন্ধ</strong>${opensAt ? `<span>খুলবে: ${h(opensAt)}</span>` : '<span>আবার চালু হলে অর্ডার করতে পারবেন</span>'}</div>` : ''}
    </div>
    <div class="restaurant-info">
      <div class="restaurant-name">
        <h3>${h(restaurant.name)}</h3>
        ${rating > 0 ? `<span class="restaurant-rating">${home ? '<span aria-hidden="true">★</span>' : star} ${rating.toFixed(1)}${restaurant.reviewCount ? ` <small>(${h(restaurant.reviewCount)})</small>` : ""}</span>` : '<span class="restaurant-rating is-new">নতুন</span>'}
      </div>
      ${home && cuisine ? `<p>${h(cuisine)}</p>` : ""}
      <div class="meta-row">
        ${!home && cuisine ? `<span class="card-cuisine" title="${h(cuisine)}">${h(cuisine)}</span>` : ""}
        ${prepTime > 0 ? `<span class="prep-time">${clock}${h(prepTime)} মিনিট</span>` : ""}
        <span class="delivery-charge">${deliveryTruck} ডেলিভারি ৳20</span>
        ${home ? '<svg viewBox="0 0 24 24" class="bela-icon visit-restaurant" aria-hidden="true"><path d="M4 12h16m-7-7 7 7-7 7"/></svg>' : distance ? `<span class="card-distance">${h(distance)}</span>` : ""}
      </div>
    </div>
  </a>`;
}
