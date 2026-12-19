import { zoneDealSlides, restaurantOfferLabel, menuItemAvailability } from './storefront-discovery.mjs';
import { categoryScroller, bindCategoryScroll } from './category-scroll.mjs';
import { restaurantCard } from './restaurant-card.mjs?v=4';
import { restaurantView } from "./restaurant-view.mjs?v=2";
import { addLine, cartLine, customizable, dishPicture, menuAction, menuEntry, optionFields, stepper } from "./menu-ui.mjs";
import { initDishShowcase } from './dish-showcase.mjs';
import { discoveryState } from './storefront-states.mjs';
import { escapeHtml as h, safeImage, cmsPath, validLocation, cartPayload, validateSelections, money, statusLabel } from "./storefront-domain.mjs";
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const read = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
const save = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* Current session remains usable. */ } };
const deviceId = read("foodbela-web-device-id", null) || crypto.randomUUID();
save("foodbela-web-device-id", deviceId);
const emptyCart = () => ({ restaurantId: "", restaurantName: "", items: [], voucherCode: "" });
const state = { location: read("foodbela-web-location", null), cart: read("foodbela-web-cart", emptyCart()), customer: null, quote: null, restaurant: null, menuItems: [], search: new URLSearchParams(location.search).get("search") || "", filter: new URLSearchParams(location.search).get("filter") || "all", page: 1, busy: false, auth: {}, homeVersion: 0, quoteVersion: 0, checkoutDraft: null };
if (!validLocation(state.location)) state.location = null;
if (!state.cart || !Array.isArray(state.cart.items) || state.cart.items.length > 50) state.cart = emptyCart();
state.cart.items = state.cart.items.filter((i) => typeof i.itemId === "string" && Number.isInteger(i.quantity) && i.quantity > 0 && i.quantity <= 50);
const page = document.body.dataset.page;
const showcase = $(".dish-showcase");
if (showcase) initDishShowcase(showcase);

// Leave the reserved image area and its placeholder intact if a remote image fails.
function hideBrokenImage(img) {
  if (img.matches(".restaurant-media > img, .restaurant-cover > img, .restaurant-mark img, .menu-photo img, .dish-banner img, .line-photo img")) img.hidden = true;
  if (img.matches(".restaurant-cover .photo-main")) $("[data-show-cover]")?.remove();
  if (img.matches(".category-chip img") && !img.src.endsWith("/images/serving-dish.svg")) {
    img.src = "/images/serving-dish.svg";
    img.alt = "";
  }
  if (img.matches(".deal-card img")) {
    const section = img.closest(".daily-deals");
    img.closest(".deal-card").remove();
    if (!section.querySelector(".deal-card")) section.remove();
  }
}
document.addEventListener("error", event => {
  if (event.target instanceof HTMLImageElement) hideBrokenImage(event.target);
}, true);
$$(".restaurant-media > img, .restaurant-mark img, .restaurant-cover > img, .menu-photo img").forEach(img => {
  if (img.complete && !img.naturalWidth) hideBrokenImage(img);
});
let pollTimer, returnToCheckout = false, checkoutVersion = 0;
async function api(path, body, method = body === undefined ? "GET" : "POST") {
  const response = await fetch(`/shop-api${path}`, {
    method, credentials: "same-origin", headers: { accept: "application/json", ...(body !== undefined ? { "content-type": "application/json", "X-Foodbela-Web": "1" } : {}) },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(payload.message || "অনুরোধ সম্পন্ন হয়নি। আবার চেষ্টা করুন।");
    error.status = response.status; error.code = payload.code;
    throw error;
  }
  return payload.data;
}
function notice(message) { const el = $("#notice"); el.textContent = message; el.hidden = !message; }
function show(id) { const el = $(`#${id}`); if (!el.open) el.showModal(); }
function coordsQuery() { return state.location ? new URLSearchParams({ latitude: state.location.latitude, longitude: state.location.longitude }).toString() : ""; }
function persistCart() {
  const count = state.cart.items.reduce((sum, i) => sum + i.quantity, 0);
  const label = count.toLocaleString("bn-BD");
  $("#mobile-cart-count").textContent = $("#cart-count").textContent = label;
  updateCartButton(count, label);
  save("foodbela-web-cart", state.cart);
}
function updateCartButton(count, label) {
  const bar = $("#view-cart");
  if (bar) {
    bar.hidden = !count;
    $("span", bar).textContent = label;
  }
}
function invalidateQuote() { state.quote = null; state.quoteVersion++; }
function image(url, alt = "", attrs = "") { const src = safeImage(url); return src ? `<img src="${h(src)}" alt="${h(alt)}" loading="lazy" ${attrs}>` : ""; }
function empty(title, text = "", action = "", label = "", kind = "empty") {
  const pose = {
    cart: "mascot_empty_cart", signin: "mascot_signin", orders: "mascot_no_orders",
    error: navigator.onLine ? "mascot_error" : "mascot_offline", search: "mascot_error",
    closed: "mascot_no_orders", filter: "mascot_error", empty: "mascot_signin"
  }[kind];
  const art = kind === "outside"
    ? '<img class="coverage-art" src="/images/delivery-area.svg" alt="" width="240" height="138">'
    : `<img class="state-bela" src="/images/bela/${pose || "mascot_error"}.png" width="156" height="156" alt="">`;
  let controls = action ? `<button type="button" class="primary" data-discovery-action="${h(action)}">${h(label)}</button>` : "";
  if (kind === "cart" || kind === "orders") controls = '<a class="primary" href="/restaurants">খাবার বেছে নিন →</a>';
  if (kind === "signin") controls = '<button class="primary" id="orders-login">লগইন করুন</button>';
  return `<div class="empty-state" data-state="${h(kind)}">${art}<h3>${h(title)}</h3>${text ? `<p class="muted">${h(text)}</p>` : ""}${controls ? `<div class="bela-state-actions">${controls}</div>` : ""}</div>`;
}
function resetDiscovery() {
  state.sortBy = ""; state.filter = "all";
  applySearch("");
}
function updateCoverage(outside) {
  $("#discover").classList.toggle("is-outside", outside);
  if (!showcase) return;
  $("#coverage-banner").hidden = !outside;
  $("#browse-link").hidden = outside;
  $(".bela-hero-description").hidden = outside;
  $("#hero-location-action").textContent = state.location ? "ঠিকানা পরিবর্তন" : "ঠিকানা বেছে নিন";
}
function cardWithOffer(restaurant) { return restaurantCard({ ...restaurant, offerLabel: restaurantOfferLabel(restaurant._id, state.offers) }, { home: Boolean(showcase) }); }
async function loadRestaurants(append = false) {
  const list = $("#restaurant-list"); if (!list) return;
  updateSearchControls();
  const version = ++state.homeVersion;
  const requestedPage = append ? state.page + 1 : 1;
  const query = new URLSearchParams(coordsQuery());
  if (state.sortBy) query.set("sortBy", state.sortBy); query.set("search", state.search); query.set("filter", state.filter); query.set("page", requestedPage); query.set("pageSize", "18"); query.set("openStrict", "1");
  if (!append) {
    $("#result-count").hidden = true;
    state.listRestaurants = [];
    list.setAttribute("aria-busy", "true"); $("#load-more").hidden = true;
    list.innerHTML = '<p class="bela-loading-label" role="status">আপনার জন্য রেস্টুরেন্ট খুঁজছি…</p>' + '<div class="bela-skeleton" aria-hidden="true"></div>'.repeat(3);
  }
  try {
    const result = await api(`/restaurants?${query}`);
    if (version !== state.homeVersion) return;
    state.listRestaurants = append ? [...(state.listRestaurants || []), ...(result.items || [])] : (result.items || []); const html = state.listRestaurants.map(cardWithOffer).join("");
    let display = discoveryState({ hasLocation: Boolean(state.location), search: state.search, filter: state.filter, result });
    // A search narrows the backend's area flag. Verify the unfiltered area before hiding search controls.
    if (state.location && display?.kind === "search" && result.areaHasRestaurants === false) {
      const area = await api(`/restaurants?${coordsQuery()}&page=1&pageSize=1`).catch(() => null);
      if (version !== state.homeVersion) return;
      if (area?.areaHasRestaurants === false && !area.items?.length) {
        display = discoveryState({ hasLocation: true, result: area });
      }
    }
    list.innerHTML = html || empty(display.title, display.text, display.action, display.label, display.kind);
    notice("");
    updateCoverage(display?.kind === "outside");
    $("#result-count").hidden = !html || !Number.isInteger(result.total);
    $("#result-count").textContent = Number(result.total).toLocaleString("bn-BD");
    state.page = requestedPage;
    $("#load-more").hidden = !html || !result.hasNextPage;
  } catch (error) {
    if (version !== state.homeVersion) return;
    if (append) return notice(error.message);
    updateCoverage(false);
    list.innerHTML = empty("রেস্টুরেন্ট লোড হয়নি।", "ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন।", "retry", "আবার চেষ্টা করুন", "error");
  } finally {
    if (version === state.homeVersion) list.removeAttribute("aria-busy");
  }
}
let cmsVersion = 0, cleanupHomeArrows = () => {};
async function loadCms() {
  const root = $("#cms-content"); if (!root) return;
  const version = ++cmsVersion;
  cleanupHomeArrows();
  root.innerHTML = "";
  state.offers = []; if (state.listRestaurants?.length) $("#restaurant-list").innerHTML = state.listRestaurants.map(cardWithOffer).join("");
  try {
    const home = await api(`/home?${coordsQuery()}`);
    if (version !== cmsVersion) return;
    const cms = home.homeCms || {};
    state.offers = home.activeOffers || [];
    if (state.listRestaurants?.length) $("#restaurant-list").innerHTML = state.listRestaurants.map(cardWithOffer).join("");
    const slides = zoneDealSlides(home, Boolean(state.location));
    let html = "";
    if (slides.length) html += `<section class="daily-deals"><h2>আজকের ডিল</h2><div class="deals-track">${slides.map(slide => `<a class="deal-card" href="${h(cmsPath(slide.path))}">${image(slide.url, slide.title)}</a>`).join("")}</div></section>`;
    const categories = cms.homeCategories?.isActive ? (cms.homeCategories.items || []).filter(i => i.isActive !== false).sort((a,b) => (a.position || 0) - (b.position || 0)) : [];
    if (categories.length) html += `<section class="favourite-cuisines"><h2>${h(cms.homeCategories.title || "পছন্দের খাবার")}</h2>${categoryScroller(`<div class="cms-categories" data-category-track>${categories.map(i => `<button class="category-chip" data-search="${h(i.searchQuery || i.label)}">${image(i.imageUrl, "") || '<span class="category-fallback" aria-hidden="true"></span>'}<span>${h(i.label)}</span></button>`).join("")}</div>`, 'খাবারের ক্যাটাগরি')}</section>`;
    root.innerHTML = html;
    cleanupHomeArrows = bindCategoryScroll(root);
    updateSearchControls();
    $$("[data-search]", root).forEach(button => button.addEventListener("click", () => {
      applySearch(button.getAttribute("aria-pressed") === "true" ? "" : button.dataset.search);
    }));
    if (slides.length) void api("/cms/event", { eventType: "strip_impression" }).catch(() => {});
    $$(".deal-card").forEach(a => a.addEventListener("click", () => void api("/cms/event", { eventType: "strip_click" }).catch(() => {})));
  } catch {
    // Categories and deals are optional. Search remains available without CMS data.
  }
}
function refreshDiscovery(scrollToResults = false) {
  const url = new URL(location.href);
  for (const [key, value] of Object.entries({ search: state.search, filter: state.filter === "all" ? "" : state.filter, sortBy: state.sortBy })) {
    if (value) url.searchParams.set(key, value);
    else url.searchParams.delete(key);
  }
  history.replaceState(null, "", url);
  void loadRestaurants();
  const section = $("#restaurant-section");
  if (scrollToResults || section.getBoundingClientRect().top < $(".discovery-tools").getBoundingClientRect().bottom) {
    section.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  }
}
function applySearch(search, scrollToResults = false) {
  state.search = search.trim();
  $("#search").value = state.search;
  refreshDiscovery(scrollToResults);
}
function updateSearchControls() {
  $("#search-clear").hidden = !$("#search").value;
  $("#reset-filters").hidden = !state.search && !state.sortBy && state.filter === "all";
  const titles = { all: "সব রেস্টুরেন্ট", open: "এখন খোলা", offers: "অফার আছে" };
  $("#restaurant-title").textContent = state.search ? `“${state.search}” এর ফলাফল` : titles[state.filter];
  $$("[data-filter]").forEach(b => b.setAttribute("aria-pressed", b.dataset.filter === state.filter));
  $$("[data-search]").forEach(b => b.setAttribute("aria-pressed", b.dataset.search.toLowerCase() === state.search.toLowerCase()));
  $$("[data-sort]").forEach(b => b.setAttribute("aria-pressed", b.dataset.sort === state.sortBy));
  const label = state.sortBy ? $('[data-sort][aria-pressed="true"] span').textContent : "সাজান";
  $(".filter-panel summary span").textContent = label;
  $(".filter-panel summary").setAttribute("aria-label", state.sortBy ? `সাজানো হয়েছে — ${label}` : "রেস্টুরেন্ট সাজান");
  $(".filter-panel").classList.toggle("has-sort", Boolean(state.sortBy));
}
function clearSearch() {
  applySearch("");
  $("#search").focus({ preventScroll: true });
}
function updateLocationLabel() {
  $("#location-label").textContent = state.location?.address || "লোকেশন বাছাই করুন";
  if (page === "home") {
    updateCoverage(false);
    $("#coverage-note span").textContent = state.location?.address || "কাছের রেস্টুরেন্ট দেখতে ঠিকানা বেছে নিন";
  }
}
const locationDialog = $("#location-dialog");
const locationForm = $("#location-form");
const locationStatus = $("#location-status");
const gpsButton = $("#use-gps");
const confirmLocation = $("#location-form button[type=submit]");
let map, pin, selectedPoint, gpsRequest = 0;

function previewLocation(point) {
  // Only a stored location or a geolocation result can supply coordinates.
  gpsRequest++;
  gpsButton.disabled = false;
  selectedPoint = point;
  confirmLocation.disabled = !point;
  $("#location-map").hidden = !point || !window.L;
  if (!point || !window.L) return;

  const center = [point.latitude, point.longitude];
  if (!map) {
    map = L.map("location-map", {
      dragging: false, keyboard: false, boxZoom: false, doubleClickZoom: false,
      scrollWheelZoom: false, touchZoom: false
    });
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(map);
    pin = L.marker(center, { draggable: false, interactive: false, keyboard: false }).addTo(map);
  }
  map.invalidateSize();
  map.setView(center, 15, { animate: false });
  pin.setLatLng(center);
}

function fillLocation(location) {
  locationForm.elements.address.value = location?.address || "";
  locationForm.elements.addressDetails.value = location?.addressDetails || "";
  locationStatus.textContent = "";
  previewLocation(location);
}

async function openLocation() {
  if (state.busy) return;
  const saved = $("#saved-locations");
  saved.replaceChildren();
  show("location-dialog");
  fillLocation(state.location);
  if (!state.customer) return;
  try {
    const locations = (await api("/locations")).filter(validLocation);
    if (!locationDialog.open || !locations.length) return;
    saved.innerHTML = `<h3>আপনার সংরক্ষিত ঠিকানা</h3>${locations.map((l, i) => `<p><button type="button" class="secondary" data-saved="${i}">${h(l.label)} — ${h(l.address)}</button></p>`).join("")}`;
    $$("[data-saved]", saved).forEach(button => button.addEventListener("click", () => {
      fillLocation({ ...locations[Number(button.dataset.saved)], source: "saved" });
    }));
  } catch (error) { saved.textContent = error.message; }
}

gpsButton.addEventListener("click", () => {
  if (!navigator.geolocation) {
    locationStatus.textContent = "এই ব্রাউজারে বর্তমান লোকেশন নেওয়া যাচ্ছে না।";
    return;
  }
  const request = ++gpsRequest;
  gpsButton.disabled = true;
  confirmLocation.disabled = true;
  locationStatus.textContent = "লোকেশন নেওয়া হচ্ছে…";
  navigator.geolocation.getCurrentPosition(({ coords }) => {
    if (!locationDialog.open || request !== gpsRequest) return;
    previewLocation({ latitude: coords.latitude, longitude: coords.longitude, source: "gps" });
    locationStatus.textContent = `লোকেশন পাওয়া গেছে (প্রায় ${Math.round(coords.accuracy)} মিটার নির্ভুলতা)। ঠিকানা যাচাই করে নিশ্চিত করুন।`;
  }, () => {
    if (!locationDialog.open || request !== gpsRequest) return;
    gpsButton.disabled = false;
    confirmLocation.disabled = !selectedPoint;
    locationStatus.textContent = "লোকেশন পাওয়া যায়নি। ব্রাউজারে লোকেশনের অনুমতি দিয়ে আবার চেষ্টা করুন।";
  }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 });
});

locationForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!selectedPoint || gpsButton.disabled) return;
  const { latitude, longitude, source } = selectedPoint;
  const next = {
    address: locationForm.elements.address.value.trim(), addressDetails: locationForm.elements.addressDetails.value.trim(),
    latitude, longitude, label: "ডেলিভারির ঠিকানা", source
  };
  if (!validLocation(next)) { locationStatus.textContent = "সঠিক লোকেশন ও ঠিকানা দিন।"; return; }
  state.location = next; save("foodbela-web-location", next); updateLocationLabel(); invalidateQuote(); $("#location-dialog").close(); notice("");
  if (page === "home") await Promise.allSettled([loadCms(), loadRestaurants()]);
  if (page === "restaurant") await loadRestaurant();
  if (page === "checkout" && !$("#cart-dialog").open) await renderCheckout();
});
let menuRequest = 0;
async function loadRestaurant() {
  const version = ++menuRequest;
  cleanupRestaurantMotion();
  const id = location.pathname.split("/")[2];
  const detail = $("#restaurant-detail"); detail.setAttribute("aria-busy", "true");
  try {
    const result = await api(`/restaurants/${encodeURIComponent(id)}?${coordsQuery()}`);
    if (version !== menuRequest) return;
    state.restaurant = result.restaurant; state.menuItems = result.menuItems || [];
    notice("");
    const counts = new Map();
    if (state.cart.restaurantId === result.restaurant._id) {
      for (const line of state.cart.items) counts.set(line.itemId, (counts.get(line.itemId) || 0) + line.quantity);
    }
    let html = restaurantView(result, counts, Boolean(state.location));
    if (state.menuItems.length) {
      html += `<div id="menu-miss" hidden>${empty("এই নামে খাবার পাইনি", "অন্য নাম দিয়ে খুঁজুন বা পুরো মেনু দেখুন।", "clear-menu", "সব খাবার দেখুন", "search")}</div>`;
    } else {
      html += empty("মেনুতে একটু বিরতি।", "পরে আবার দেখুন অথবা অন্য রেস্টুরেন্ট বেছে নিন।");
    }
    detail.innerHTML = html;
    const count = state.cart.items.reduce((sum, line) => sum + line.quantity, 0);
    updateCartButton(count, count.toLocaleString("bn-BD"));
    $("#view-cart")?.addEventListener("click", openCart);
    setupRestaurantMotion();
    const search = $("#menu-search");
    search?.addEventListener("input", () => {
      const query = search.value.trim().toLowerCase();
      const sections = $$(".menu-section");
      sections.forEach(section => {
        const cards = $$(".menu-card", section);
        for (const card of cards) {
          card.hidden = ![$("h3", card), $("p", card), $("h2", section)].some(el => el?.textContent.toLowerCase().includes(query));
        }
        section.hidden = cards.every(card => card.hidden);
        $(`.menu-category-tabs a[href="#${section.id}"]`).hidden = section.hidden;
      });
      $("#menu-miss").hidden = sections.some(section => !section.hidden);
      $(".category-scroll-shell", detail).hidden = !$("#menu-miss").hidden;
      $(".restaurant-menu-nav").scrollIntoView({ block: "start" });
    });
    $('[data-discovery-action="clear-menu"]')?.addEventListener("click", () => {
      search.value = "";
      search.dispatchEvent(new Event("input"));
      search.focus();
    });
  } catch (error) {
    if (version !== menuRequest) return;
    notice(error.message);
    detail.innerHTML = '<a href="/restaurants" class="back-link">← সব রেস্টুরেন্ট</a>' + empty("মেনু লোড হয়নি।", "ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন।", "retry-menu", "আবার চেষ্টা করুন", "error");
  } finally { if (version === menuRequest) detail.removeAttribute("aria-busy"); }
}
let cleanupRestaurantMotion = () => {};
function setupRestaurantMotion() {
  cleanupRestaurantMotion();
  const nav = $(".restaurant-menu-nav"), tabs = $$(".menu-category-tabs a");
  const cleanupArrows = bindCategoryScroll($("#restaurant-detail"));
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const activate = (id) => tabs.forEach(tab => { if (tab.hash === `#${id}`) tab.setAttribute("aria-current", "true"); else tab.removeAttribute("aria-current"); });
  let sectionObserver;
  const resize = () => {
    const headerHeight = $(".shop-header").getBoundingClientRect().height;
    const navHeight = nav?.getBoundingClientRect().height || 0;
    document.documentElement.style.setProperty("--menu-nav-height", `${navHeight}px`);
    sectionObserver?.disconnect();
    if ("IntersectionObserver" in window) {
      sectionObserver = new IntersectionObserver(entries => {
        const visible = entries.filter(entry => entry.isIntersecting).sort((a,b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible.length) activate(visible[0].target.id);
      }, { rootMargin: `-${Math.ceil(headerHeight + navHeight + 8)}px 0px -40% 0px`, threshold: 0 });
      $$(".menu-section").forEach(section => sectionObserver.observe(section));
    }
  };
  tabs.forEach(tab => tab.addEventListener("click", event => {
    const target = document.getElementById(tab.hash.slice(1)); if (!target) return;
    event.preventDefault(); activate(target.id);
    target.scrollIntoView({ behavior: reduced.matches ? "instant" : "smooth", block: "start" });
  }));
  const navResize = "ResizeObserver" in window ? new ResizeObserver(resize) : null;
  if (nav) navResize?.observe(nav);
  resize(); window.addEventListener("resize", resize);
  cleanupRestaurantMotion = () => { cleanupArrows(); sectionObserver?.disconnect(); navResize?.disconnect(); window.removeEventListener("resize", resize); };
}

function askConfirmation(title, message, action) {
  const dialog = $("#confirm-dialog");
  $("#confirm-title").textContent = title;
  $("#confirm-message").textContent = message;
  $(".primary", dialog).textContent = action;
  dialog.returnValue = "cancel";
  show(dialog.id);
  return new Promise(resolve => dialog.addEventListener("close", () => resolve(dialog.returnValue === "accept"), { once: true }));
}

function menuCount(id) {
  if (state.cart.restaurantId !== state.restaurant?._id) return 0;
  return state.cart.items.reduce((sum, item) => sum + (item.itemId === id ? item.quantity : 0), 0);
}

function updateMenuControl(id, increased) {
  if (!state.restaurant || !id) return;
  const slot = $(`[data-menu-id="${CSS.escape(id)}"] .menu-action`);
  if (!slot) return;
  const item = state.menuItems.find(i => i._id === id);
  const restoreFocus = slot.contains(document.activeElement);
  const delta = document.activeElement?.dataset.delta;
  slot.innerHTML = menuAction(state.restaurant, item, menuCount(id));
  if (restoreFocus) ($(`[data-delta="${delta}"]:enabled`, slot) || $("button:enabled", slot))?.focus({ preventScroll: true });
  if (increased && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    slot.animate([{ transform: "scale(.91)" }, { transform: "scale(1.07)" }, { transform: "none" }], { duration: 260 });
    for (let i = 0; i < 8; i++) {
      const dot = document.createElement("i");
      dot.className = "add-spark";
      slot.append(dot);
      const angle = i * Math.PI / 4;
      dot.animate([{ transform: "scale(.6)" }, { transform: `translate(${34 * Math.cos(angle)}px,${34 * Math.sin(angle)}px) scale(0)` }], { duration: 460, easing: "ease-out" }).onfinish = () => dot.remove();
    }
  }
}

function cartChanged(id, increased = false) {
  delete state.cart.clientOrderId;
  invalidateQuote();
  persistCart();
  updateMenuControl(id, increased);
  $("#cart-feedback").textContent = `কার্টে মোট ${$("#cart-count").textContent}টি খাবার`;
}

async function addDish(item, entry) {
  if (state.busy || menuItemAvailability(state.restaurant, item).disabled) return;
  const switching = state.cart.items.length && state.cart.restaurantId !== state.restaurant._id;
  if (switching && !await askConfirmation("কার্ট বদলাবেন?", `${state.cart.restaurantName}-এর খাবার সরিয়ে ${state.restaurant.name}-এর খাবার যোগ করা হবে।`, "নতুন কার্ট শুরু করুন")) return;
  const cart = switching || !state.cart.items.length ? emptyCart() : state.cart;
  try {
    addLine(cart.items, entry);
  } catch (error) {
    if ($("#item-dialog").open) $("#item-status").textContent = error.message;
    else notice(error.message);
    return;
  }
  state.cart = cart;
  cart.restaurantId = state.restaurant._id;
  cart.restaurantName = state.restaurant.name;
  $("#item-dialog").close();
  cartChanged(item._id, true);
  notice("");
}

async function shareRestaurant() {
  const url = location.origin + location.pathname;
  try {
    if (navigator.share) {
      await navigator.share({ title: state.restaurant.name, url });
      return;
    }
    await navigator.clipboard.writeText(url);
    notice("রেস্টুরেন্টের লিংক কপি হয়েছে।");
  } catch (error) {
    if (error.name !== "AbortError") window.prompt("রেস্টুরেন্টের লিংক কপি করুন", url);
  }
}

$("#restaurant-detail")?.addEventListener("click", event => {
  const button = event.target.closest("button");
  if (!button || !state.restaurant) return;
  if (button.hasAttribute("data-share-restaurant")) return void shareRestaurant();
  if (button.hasAttribute("data-find-dish")) {
    $(".restaurant-menu-nav").scrollIntoView({ block: "start" });
    $("#menu-search").focus({ preventScroll: true });
    return;
  }
  if (button.hasAttribute("data-show-cover")) {
    const img = $("#cover-dialog img");
    img.src = $(".restaurant-cover .photo-main").src;
    img.alt = state.restaurant.name;
    show("cover-dialog");
    return;
  }
  const id = button?.closest("[data-menu-id]")?.dataset.menuId;
  if (!id || state.busy) return;
  const item = state.menuItems.find(i => i._id === id);
  if (button.hasAttribute("data-item")) return openItem(item);
  if (!button.hasAttribute("data-menu-step")) return;
  if (button.dataset.delta === "-1") {
    const index = state.cart.items.findIndex(i => i.itemId === id);
    if (index >= 0 && menuCount(id)) changeQuantity(index, -1);
  } else if (customizable(item)) openItem(item);
  else void addDish(item, menuEntry(item, 1));
});

const itemForm = $("#item-form");
function currentEntry(item) {
  const options = $$("input[data-kind]:checked", itemForm).map(input => ({
    kind: input.dataset.kind, groupIndex: Number(input.dataset.group), optionIndex: Number(input.value)
  }));
  return menuEntry(item, Number(itemForm.dataset.quantity), options);
}

function updateDraft(item) {
  const entry = currentEntry(item);
  const controls = $(".draft-step", itemForm);
  const delta = controls.contains(document.activeElement) && document.activeElement.dataset.delta;
  controls.innerHTML = stepper(entry.quantity, item.name, { draft: true });
  if (delta) ($(`[data-delta="${delta}"]:enabled`, controls) || $("button:enabled", controls)).focus({ preventScroll: true });
  $("#item-total").textContent = money(entry.quantity * entry.unitPrice);
  $("#item-status").textContent = "";
}

function openItem(item) {
  const status = menuItemAvailability(state.restaurant, item);
  itemForm.dataset.item = item._id;
  itemForm.dataset.quantity = "1";
  itemForm.innerHTML = `${dishPicture(item.images?.[0]?.url, "dish-banner")}
    <div class="dish-info">
      <small>${h(state.restaurant.name)}</small>
      <h2 id="item-title">${h(item.name)}</h2>
      ${item.description ? `<p class="muted">${h(item.description)}</p>` : ""}
      <strong class="dish-price">${money(item.markdown?.effectivePrice ?? item.basePrice)}</strong>
      ${optionFields(item)}
    </div>
    ${status.disabled ? `<p class="notice">${h(status.reason)}</p>` : `<div class="dish-purchase">
      <p id="item-status" role="status"></p>
      <div class="draft-step"></div>
      <button type="submit" class="primary">কার্টে যোগ করুন · <b id="item-total"></b></button>
    </div>`}`;
  if (!status.disabled) updateDraft(item);
  show("item-dialog");
  $("#item-dialog").scrollTop = 0;
}

itemForm.addEventListener("click", event => {
  const button = event.target.closest("[data-draft]");
  if (!button) return;
  itemForm.dataset.quantity = String(Math.min(50, Math.max(1, Number(itemForm.dataset.quantity) + Number(button.dataset.delta))));
  updateDraft(state.menuItems.find(i => i._id === itemForm.dataset.item));
});
itemForm.addEventListener("change", () => {
  if ($("#item-total")) updateDraft(state.menuItems.find(i => i._id === itemForm.dataset.item));
});
itemForm.addEventListener("submit", event => {
  event.preventDefault();
  const item = state.menuItems.find(i => i._id === itemForm.dataset.item);
  if (!item || !$("#item-total")) return;
  const entry = currentEntry(item);
  try { validateSelections(item, entry.selectedVariantOptions, entry.selectedAddOnOptions); }
  catch (error) { $("#item-status").textContent = error.message; return; }
  void addDish(item, entry);
});

function cartLines(quote = state.quote) {
  return state.cart.items.map((item, index) => cartLine(item, index, quote?.items?.[index])).join("");
}
function pricingHtml(quote) {
  if (!quote) return "";
  const p = quote.pricing || {};
  const rows = [["খাবারের দাম", p.subtotal], ["খাবারের ছাড়", -Number(p.menuMarkdownAmount || 0)], ["ডেলিভারি চার্জ", p.deliveryFee], ["বৃষ্টির অতিরিক্ত চার্জ", p.rainSurcharge], [quote.platformFeeInfo?.label || "প্ল্যাটফর্ম ফি", p.platformFee], [quote.urgentDeliveryInfo?.label || "জরুরি ডেলিভারি", p.urgentDeliveryFee], ["ভাউচার ছাড়", -Number(p.discountAmount || 0)], ["প্রথম অর্ডারের ছাড়", -Number(p.firstOrderDiscountAmount || 0)]];
  return rows.filter(([,v],i) => i === 0 || i === 2 || Number(v)).map(([label,value]) => `<div class="price-row"><span>${h(label)}</span><span>${money(value)}</span></div>`).join("") + `<div class="price-row price-total"><span>মোট</span><span>${money(p.total)}</span></div>${quote.minimumOrder && !quote.minimumOrder.isMet ? `<p class="notice">ন্যূনতম অর্ডার ${money(quote.minimumOrder.amount)}। আরও ${money(quote.minimumOrder.amountShort)} যোগ করুন।</p>` : ""}`;
}
async function getQuote() {
  invalidateQuote(); const version = state.quoteVersion;
  if (!state.location) throw new Error("ডেলিভারির চার্জ ও কভারেজ দেখতে ঠিকানা বাছাই করুন।");
  const result = await api("/cart/quote", { ...cartPayload(state.cart, state.location), installId: deviceId });
  if (version !== state.quoteVersion) return null;
  state.quote = result; return result;
}

function changeQuantity(index, delta) {
  const line = state.cart.items[index];
  if (!line || state.busy || line.quantity + delta > 50) return;
  line.quantity += delta;
  if (line.quantity <= 0) state.cart.items.splice(index, 1);
  cartChanged(line.itemId, delta > 0);
}

function bindCartControls(root, refresh) {
  $$("[data-quantity], [data-remove]", root).forEach(button => button.addEventListener("click", () => {
    if (state.busy) return;
    const index = Number(button.dataset.quantity ?? button.dataset.remove);
    const delta = button.dataset.delta;
    changeQuantity(index, delta ? Number(delta) : -state.cart.items[index].quantity);
    void refresh();
    const scope = document.getElementById(root.id);
    if (scope && delta) $(`[data-quantity="${index}"][data-delta="${delta}"]`, scope)?.focus({ preventScroll: true });
  }));
}

async function openCart() {
  if (state.busy) return;
  const root = $("#cart-content");
  const drawer = $("#cart-dialog");
  if (!drawer.open) {
    show("cart-dialog");
    drawer.scrollTop = 0;
  }
  if (!state.cart.items.length) {
    root.innerHTML = empty("কার্ট এখন খালি", "পছন্দের খাবার যোগ করলে এখানে দেখতে পাবেন।", "", "", "cart");
    return;
  }
  root.innerHTML = `<div class="cart-restaurant"><small>রেস্টুরেন্ট</small><h3>${h(state.cart.restaurantName)}</h3></div>
    <div id="drawer-lines">${cartLines(null)}</div>
    <div id="cart-pricing" role="status"><p class="muted">বিল হিসাব করা হচ্ছে…</p></div>
    <div class="cart-bottom"><a class="primary wide" href="/checkout">চেকআউটে যান <span>→</span></a></div>`;
  bindCartControls(root, openCart);
  const pricing = $("#cart-pricing");
  try {
    const quote = await getQuote();
    if (!quote || !pricing.isConnected) return;
    pricing.innerHTML = pricingHtml(quote);
    $$("[data-line-total]", root).forEach((el, i) => {
      const line = quote.items?.[i];
      if (line) el.textContent = money(line.effectiveLineTotal ?? line.lineTotal);
    });
  } catch (error) {
    if (!pricing.isConnected) return;
    pricing.innerHTML = `<p class="notice">${h(error.message)}</p><button class="secondary" id="cart-location">ঠিকানা বাছাই করুন</button>`;
    $("#cart-location").addEventListener("click", () => {
      drawer.close();
      $("#location-dialog").addEventListener("close", () => void openCart(), { once: true });
      void openLocation();
    });
  }
}
$("#cart-dialog").addEventListener("close", () => {
  if (page === "checkout") void renderCheckout();
});
async function loadProfile() {
  try { const result = await api("/profile"); state.customer = result.customer || result; $("#auth-open").textContent = state.customer.fullName || "আমার অ্যাকাউন্ট"; }
  catch (error) { if (error.status === 401) { state.customer = null; $("#auth-open").textContent = "লগইন"; } }
}
function openAuth() {
  if (state.busy) return;
  show("auth-dialog"); $("#auth-status").textContent = "";
  if (state.customer) {
    $("#auth-content").innerHTML = `<p>${h(state.customer.fullName || "Foodbela কাস্টমার")}</p><p>${h(state.customer.phone || "")}</p><div class="auth-actions"><a class="secondary" href="/orders">আমার অর্ডার</a><button class="secondary" id="logout">লগআউট</button></div>`;
    $("#logout").addEventListener("click", async () => { try { await api("/auth/logout", {}); state.customer = null; invalidateQuote(); $("#auth-open").textContent = "লগইন"; $("#auth-dialog").close(); if (page === "checkout") void renderCheckout(); if (page === "orders") void loadOrders(); if (page === "home") void loadCms(); } catch (error) { $("#auth-status").textContent = error.message; } }); return;
  }
  authPhone();
}
function authForm(html, handler) {
  $("#auth-content").innerHTML = `<form id="auth-form">${html}</form>`;
  $("#auth-form").addEventListener("submit", async (event) => {
    event.preventDefault(); const form = event.currentTarget; const button = $("button[type=submit]", form); if (button.disabled) return;
    button.disabled = true; $("#auth-status").textContent = "";
    try { await handler(Object.fromEntries(new FormData(form))); }
    catch (error) { $("#auth-status").textContent = error.message; }
    finally { if (button.isConnected) button.disabled = false; }
  });
}
function authPhone() {
  authForm('<label>মোবাইল নম্বর<input name="phone" type="tel" inputmode="tel" autocomplete="tel-national" pattern="01[0-9]{9}" maxlength="11" placeholder="01XXXXXXXXX" required></label><button type="submit" class="primary wide">এগিয়ে যান</button>', async ({ phone }) => {
    state.auth = { phone }; const result = await api("/auth/phone/start", { phone }); state.auth.start = result;
    if (result.flow === "password") authPassword(); else authOtp();
  });
}
function authPassword() {
  authForm(`<p>${h(state.auth.phone)}</p><label>পাসওয়ার্ড<input type="password" name="password" autocomplete="current-password" required></label><button type="submit" class="primary wide">লগইন</button><div class="auth-actions"><button type="button" id="otp-instead" class="secondary">OTP দিয়ে লগইন</button><button type="button" id="phone-back" class="quiet">নম্বর পরিবর্তন</button></div>`, async ({ password }) => { await api("/auth/phone/password", { phone: state.auth.phone, password, installId: deviceId, currentLocation: state.location || undefined }); await authComplete(); });
  $("#phone-back").addEventListener("click", authPhone);
  $("#otp-instead").addEventListener("click", async (event) => { const button = event.currentTarget; button.disabled = true; try { state.auth.start = await api("/auth/phone/start", { phone: state.auth.phone, useOtp: true }); authOtp(); } catch (error) { $("#auth-status").textContent = error.message; button.disabled = false; } });
}
function authOtp() {
  const start = state.auth.start;
  if (!start.verificationSessionId) throw new Error("OTP session পাওয়া যায়নি। আবার চেষ্টা করুন।");
  authForm(`<p>${h(state.auth.phone)} নম্বরে পাঠানো ৪ সংখ্যার কোড দিন।</p><label>OTP<input name="otpCode" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{4}" maxlength="4" required></label><button type="submit" class="primary wide">কোড যাচাই করুন</button><div class="auth-actions"><button type="button" id="resend-otp" class="secondary" disabled>আবার কোড পাঠান</button><button type="button" id="phone-back" class="quiet">নম্বর পরিবর্তন</button></div>`, async ({ otpCode }) => {
    const result = await api("/auth/phone/otp/verify", { verificationSessionId: start.verificationSessionId, otpCode });
    state.auth.verifiedId = result.verificationSessionId; authFinish();
  });
  $("#phone-back").addEventListener("click", authPhone);
  const resend = $("#resend-otp"); setTimeout(() => { if (resend.isConnected) resend.disabled = false; }, Math.max(1, start.resendAvailableInSeconds || 60) * 1000);
  resend.addEventListener("click", async () => { resend.disabled = true; try { state.auth.start = await api("/auth/phone/start", { phone: state.auth.phone, useOtp: true }); authOtp(); } catch (error) { $("#auth-status").textContent = error.message; resend.disabled = false; } });
}
function authFinish() {
  authForm(`<label>আপনার নাম<input name="fullName" autocomplete="name" maxlength="100" value="${h(state.auth.start.customer?.fullName || "")}" required></label><label>পাসওয়ার্ড (ইচ্ছা হলে)<input name="password" type="password" autocomplete="new-password" minlength="6"></label><button type="submit" class="primary wide">লগইন সম্পন্ন করুন</button>`, async (data) => { await api("/auth/phone/verify", { verificationSessionId: state.auth.verifiedId, fullName: data.fullName, ...(data.password ? { password: data.password } : {}), installId: deviceId, currentLocation: state.location || undefined }); await authComplete(); });
}
async function authComplete() {
  await loadProfile(); invalidateQuote(); $("#auth-dialog").close(); notice("লগইন হয়েছে।");
  if (returnToCheckout) { returnToCheckout = false; if (page !== "checkout") { location.href = "/checkout"; return; } }
  if (page === "checkout") await renderCheckout(); if (page === "orders") await loadOrders(); if (page === "home") void loadCms();
}
function captureDraft() {
  const form = $("#checkout-form"); if (form) state.checkoutDraft = Object.fromEntries(new FormData(form));
}
async function renderCheckout() {
  const root = $("#checkout-content"); if (!root) return;
  const version = ++checkoutVersion;
  if (!state.cart.items.length) { root.innerHTML = `<h1>চেকআউট</h1>${empty("আপনার কার্ট খালি", "রেস্টুরেন্ট থেকে খাবার যোগ করে ফিরে আসুন।", "", "", "cart")}`; return; }
  captureDraft(); const draft = state.checkoutDraft || {};
  root.innerHTML = `<h1>চেকআউট</h1><div class="checkout-layout"><section class="panel"><h2>ডেলিভারি ও পেমেন্ট</h2><p>${h(state.location?.address || "ডেলিভারির ঠিকানা দেওয়া হয়নি")}</p><button id="checkout-location" class="secondary">ঠিকানা বাছাই / পরিবর্তন</button>${!state.customer ? '<p class="notice">খাবার অর্ডার করতে আপনার মোবাইল নম্বর দিয়ে লগইন করুন।</p><button class="primary" id="checkout-login">লগইন করুন</button>' : `<p class="muted">${h(state.customer.fullName)} · ${h(state.customer.phone)}</p>`}<form id="checkout-form" class="checkout-form"><label>বাড়ি / ফ্ল্যাট / অতিরিক্ত ঠিকানা<input name="addressDetails" placeholder="ফ্ল্যাট, তলা বা কাছের পরিচিত জায়গা" maxlength="240" value="${h(draft.addressDetails ?? state.location?.addressDetails ?? "")}"></label><label>রেস্টুরেন্টের জন্য নির্দেশনা<textarea name="note" placeholder="যেমন, ঝাল কম দেবেন" maxlength="240" rows="2">${h(draft.note || "")}</textarea></label><label>কুপন কোড<input name="voucherCode" placeholder="কুপন থাকলে লিখুন" maxlength="80" value="${h(state.cart.voucherCode || "")}"></label><p><button id="apply-voucher" type="button" class="secondary">কুপন প্রয়োগ করুন</button></p><div id="fee-options"></div><h3>পেমেন্ট পদ্ধতি</h3><div id="payment-options"><p class="muted">পেমেন্ট পদ্ধতি লোড হচ্ছে…</p></div><p id="checkout-status" role="status"></p><button id="place-order" class="primary wide" type="submit" disabled>অর্ডার নিশ্চিত করুন</button></form></section><aside class="panel"><h2>${h(state.cart.restaurantName)}</h2><div id="checkout-lines">${cartLines(null)}</div><div id="checkout-pricing"><p class="muted">বিল হিসাব করা হচ্ছে…</p></div></aside></div>`;
  $("#checkout-location").addEventListener("click", () => { captureDraft(); void openLocation(); });
  $("#checkout-login")?.addEventListener("click", () => { returnToCheckout = true; openAuth(); });
  bindCartControls($("#checkout-lines"), renderCheckout);
  $("#apply-voucher").addEventListener("click", async () => { captureDraft(); state.cart.voucherCode = $("#checkout-form").elements.voucherCode.value.trim(); delete state.cart.clientOrderId; persistCart(); await renderCheckout(); });
  $("#checkout-form").addEventListener("submit", placeOrder);
  try {
    const [quote, settings] = await Promise.all([getQuote(), api("/settings")]);
    if (!quote || !$("#checkout-pricing") || version !== checkoutVersion) return;
    $("#checkout-pricing").innerHTML = pricingHtml(quote);
    $("#checkout-lines").innerHTML = cartLines(quote); bindCartControls($("#checkout-lines"), renderCheckout);
    const fees = [];
    if (quote.platformFeeInfo?.enabled && quote.platformFeeInfo.optional && quote.platformFeeInfo.amount > 0) fees.push(["platformFeeOptedIn", quote.platformFeeInfo]);
    if (quote.urgentDeliveryInfo?.enabled && quote.urgentDeliveryInfo.amount > 0) fees.push(["urgentDeliveryOptedIn", quote.urgentDeliveryInfo]);
    $("#fee-options").innerHTML = fees.map(([key, info]) => `<label class="radio-label"><input type="checkbox" data-fee="${key}" ${state.cart[key] ? "checked" : ""}>${h(info.label)} +${money(info.amount)}</label><p class="muted">${h(info.note || "")}</p>`).join("");
    $$("[data-fee]").forEach((input) => input.addEventListener("change", () => { captureDraft(); state.cart[input.dataset.fee] = input.checked; delete state.cart.clientOrderId; persistCart(); void renderCheckout(); }));
    const p = settings.payments || {};
    // Cash is always enabled by the existing backend's getPaymentMethodSettings.
    $("#payment-options").innerHTML = `<label class="radio-label"><input type="radio" name="paymentMethod" value="Cash" checked>ক্যাশ অন ডেলিভারি</label>${p.bkashEnabled ? `<label class="radio-label"><input type="radio" name="paymentMethod" value="Bkash" ${draft.paymentMethod === "Bkash" ? "checked" : ""}>${h(p.bkashLabel || "bKash")}</label><label id="bkash-wallet-label" ${draft.paymentMethod === "Bkash" ? "" : "hidden"}>bKash নম্বর<input name="walletNumber" type="tel" inputmode="tel" pattern="01[0-9]{9}" maxlength="11" value="${h(draft.walletNumber || state.customer?.phone || "")}"></label>` : ""}`;
    $$("input[name=paymentMethod]").forEach((radio) => radio.addEventListener("change", () => { if ($("#bkash-wallet-label")) $("#bkash-wallet-label").hidden = radio.value !== "Bkash"; if ($("input[name=walletNumber]")) $("input[name=walletNumber]").required = radio.value === "Bkash"; }));
    $("#place-order").disabled = !state.customer || !state.location || quote.minimumOrder?.isMet === false;
  } catch (error) { if ($("#checkout-pricing") && version === checkoutVersion) $("#checkout-pricing").innerHTML = `<p class="notice">${h(error.message)}</p>`; }
}
async function placeOrder(event) {
  event.preventDefault(); if (state.busy) return;
  if (!state.customer) { returnToCheckout = true; openAuth(); return; }
  if (!state.location) { void openLocation(); return; }
  const form = event.currentTarget, data = Object.fromEntries(new FormData(form));
  if (String(data.voucherCode || "").trim() !== String(state.cart.voucherCode || "").trim()) {
    captureDraft(); state.cart.voucherCode = String(data.voucherCode || "").trim(); delete state.cart.clientOrderId; persistCart();
    await renderCheckout(); notice("কুপন অনুযায়ী নতুন বিল যাচাই করে অর্ডার নিশ্চিত করুন।"); return;
  }
  if (data.paymentMethod === "Bkash" && !/^01\d{9}$/.test(data.walletNumber || "")) { $("#checkout-status").textContent = "সঠিক bKash নম্বর দিন।"; return; }
  state.busy = true; $("#place-order").disabled = true; $$("button,input,textarea", form).forEach((el) => el.disabled = true);
  $("#checkout-status").textContent = "অর্ডার যাচাই করা হচ্ছে…";
  try {
    const displayedTotal = state.quote?.pricing.total;
    const quote = await getQuote();
    if (!quote) throw new Error("কার্ট পরিবর্তিত হয়েছে। আবার বিল যাচাই করুন।");
    if (quote.minimumOrder && !quote.minimumOrder.isMet) throw new Error("ন্যূনতম অর্ডারের পরিমাণ পূরণ হয়নি।");
    if (displayedTotal !== quote.pricing.total) { $("#checkout-pricing").innerHTML = pricingHtml(quote); throw new Error("বিল পরিবর্তিত হয়েছে। নতুন মোট বিল দেখে আবার অর্ডার নিশ্চিত করুন।"); }
    const base = cartPayload(state.cart, state.location);
    const draftFingerprint = JSON.stringify({ ...base, paymentMethod: data.paymentMethod, walletNumber: data.walletNumber, note: data.note, addressDetails: data.addressDetails, addressLine: state.location.address });
    if (state.cart.orderFingerprint !== draftFingerprint || !state.cart.clientOrderId) { state.cart.clientOrderId = crypto.randomUUID(); state.cart.orderFingerprint = draftFingerprint; persistCart(); }
    const body = { ...base, installId: deviceId, clientOrderId: state.cart.clientOrderId, note: data.note?.trim(), deliveryAddress: { label: "ডেলিভারির ঠিকানা", addressLine: state.location.address, addressDetails: data.addressDetails?.trim(), latitude: state.location.latitude, longitude: state.location.longitude } };
    delete body.latitude; delete body.longitude;
    if (data.paymentMethod === "Bkash") {
      const result = await api("/payments/bkash/initiate", { ...body, walletNumber: data.walletNumber });
      const url = new URL(result.bkashURL);
      if (url.protocol !== "https:" || !(url.hostname === "bkash.com" || url.hostname.endsWith(".bkash.com"))) throw new Error("নিরাপদ bKash checkout ঠিকানা পাওয়া যায়নি।");
      save("foodbela-web-pending-payment", { sessionId: result.sessionId, clientOrderId: state.cart.clientOrderId });
      location.assign(url.href);
    } else {
      const result = await api("/orders", { ...body, paymentMethod: "Cash" });
      if (!result.order?._id) throw new Error("অর্ডার নিশ্চিত হয়নি। আপনার অর্ডার তালিকা যাচাই করুন।");
      state.cart = emptyCart(); persistCart(); location.assign(`/orders/${encodeURIComponent(result.order._id)}`);
    }
  } catch (error) { $("#checkout-status").textContent = `${error.message}${error.status >= 500 ? " অর্ডার তালিকা যাচাই করে একই অর্ডার পুনরায় চেষ্টা করুন।" : ""}`; if (error.status === 401) { state.customer = null; $("#checkout-status").textContent += " আবার লগইন করুন।"; } }
  finally { state.busy = false; $$("button,input,textarea", form).forEach((el) => el.disabled = false); }
}
function orderHtml(order, details = false) {
  return `<article class="order-card"><div class="cart-line-top"><h2>${h(order.orderNumber || order._id)}</h2><span class="badge">${h(statusLabel(order.status))}</span></div><p class="muted">${h(order.createdAt ? new Date(order.createdAt).toLocaleString("bn-BD") : "")}</p>${(order.itemsSnapshot || []).map((i) => `<p>${h(i.name)} × ${h(i.quantity)} <span class="muted">${money(i.unitPrice * i.quantity)}</span></p>`).join("")}<p><strong>মোট ${money(order.pricing?.total)}</strong> · ${h(order.paymentMethod)} · ${h(order.paymentStatus || "")}</p>${details ? `<p>${h(order.customerSnapshot?.deliveryAddress?.addressLine || "")}</p>${order.riderSnapshot?.name ? `<p>রাইডার: ${h(order.riderSnapshot.name)}${order.riderSnapshot.phone && order.riderPhoneVisible !== false ? ` · <a href="tel:${h(order.riderSnapshot.phone.replace(/[^+\d]/g, ""))}">${h(order.riderSnapshot.phone)}</a>` : ""}</p>` : ""}<ol class="order-timeline">${(order.history || []).map((entry) => `<li>${h(statusLabel(entry.status))}${entry.createdAt ? ` <small class="muted">${h(new Date(entry.createdAt).toLocaleTimeString("bn-BD"))}</small>` : ""}</li>`).join("")}</ol>${order.status === "New" ? `<button class="secondary" id="cancel-order">অর্ডার বাতিলের অনুরোধ</button>` : ""}` : `<a class="secondary" href="/orders/${encodeURIComponent(order._id)}">অর্ডার দেখুন →</a>`}</article>`;
}
async function loadOrders() {
  const root = $("#orders-content"); if (!root) return;
  clearTimeout(pollTimer);
  if (!state.customer) { root.innerHTML = `<h1>আপনার অর্ডার</h1>${empty("অর্ডার দেখতে লগইন করুন", "আপনার চলতি ও আগের অর্ডারগুলো এখানে পাবেন।", "", "", "signin")}`; $("#orders-login").addEventListener("click", openAuth); return; }
  const id = location.pathname.startsWith("/orders/") ? location.pathname.split("/")[2] : null;
  try {
    if (id) {
      const order = await api(`/orders/${encodeURIComponent(id)}`);
      root.innerHTML = `<a class="back-link" href="/orders">← আমার সব অর্ডার</a><h1>অর্ডারের আপডেট</h1>${orderHtml(order, true)}`;
      $("#cancel-order")?.addEventListener("click", async (event) => { const button = event.currentTarget; if (!await askConfirmation("অর্ডার বাতিল করবেন?", "রেস্টুরেন্টে বাতিলের অনুরোধ পাঠানো হবে।", "অনুরোধ পাঠান")) return; button.disabled = true; try { await api(`/orders/${encodeURIComponent(id)}/cancel`, { reason: "Customer requested cancellation from website" }); await loadOrders(); } catch (error) { notice(error.message); button.disabled = false; } });
      if (!["Delivered", "Rejected", "Cancelled"].includes(order.status)) pollTimer = setTimeout(() => { if (!document.hidden) void loadOrders(); }, 15000);
    } else {
      const orders = await api("/orders?page=1&pageSize=30");
      root.innerHTML = `<h1>আপনার অর্ডার</h1>${orders.length ? orders.map((o) => orderHtml(o)).join("") : empty("এখনো কোনো অর্ডার নেই", "আপনার পছন্দের রেস্টুরেন্ট থেকে প্রথম অর্ডারটি করুন।", "", "", "orders")}`;
      if (location.pathname === "/payment-return") {
        const query = new URLSearchParams(location.search), orderId = query.get("orderId");
        // Query-string status is never proof of payment. Confirm via owned backend orders.
        const pending = read("foodbela-web-pending-payment", null);
        const verified = orderId ? await api(`/orders/${encodeURIComponent(orderId)}`).catch(() => null) : null;
        if (verified?.paymentStatus === "paid") {
          if (pending?.sessionId && verified.paymentSnapshot?.sessionId === pending.sessionId) { state.cart = emptyCart(); persistCart(); save("foodbela-web-pending-payment", null); }
          location.replace(`/orders/${encodeURIComponent(verified._id)}`);
        }
        else notice("পেমেন্টের অবস্থা আপনার অর্ডার তালিকা থেকে যাচাই করুন। অর্ডার না দেখালে সাপোর্টে যোগাযোগ করুন; নিশ্চিত না হয়ে আবার পেমেন্ট করবেন না।");
      }
    }
  } catch (error) { if (error.status === 401) { state.customer = null; void loadOrders(); } else notice(error.message); }
}
$$("dialog.shop-dialog").forEach(dialog => dialog.addEventListener("click", event => {
  if (event.target !== dialog || state.busy) return;
  const box = dialog.getBoundingClientRect();
  if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) dialog.close();
}));
$("#location-open").addEventListener("click", () => void openLocation());
document.addEventListener("click", (event) => {
  if (event.target.closest("[data-location-open]")) void openLocation();
  const action = event.target.closest("[data-discovery-action]")?.dataset.discoveryAction;
  if (action === "location") void openLocation();
  if (action === "clear") clearSearch();
  if (action === "reset") resetDiscovery();
  if (action === "retry") void loadRestaurants();
  if (action === "retry-menu") void loadRestaurant();
});
$("#auth-open").addEventListener("click", openAuth);
$("#cart-open").addEventListener("click", () => void openCart());
$("#mobile-cart-open").addEventListener("click", () => void openCart());
$("#mobile-auth-open").addEventListener("click", openAuth);
const filterPanel = $(".filter-panel");
if (filterPanel) {
  const summary = $("summary", filterPanel);
  const dismissSort = () => { filterPanel.open = false; summary.focus({ preventScroll: true }); };
  document.addEventListener("click", event => {
    if (!filterPanel.contains(event.target)) filterPanel.open = false;
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && filterPanel.open) dismissSort();
  });
  filterPanel.addEventListener("focusout", event => {
    if (event.relatedTarget && !filterPanel.contains(event.relatedTarget)) filterPanel.open = false;
  });
  filterPanel.addEventListener("toggle", () => {
    if (filterPanel.open) $(".sort-options").scrollIntoView({ block: "nearest" });
  });
  $$("[data-sort]").forEach(button => button.addEventListener("click", () => {
    dismissSort();
    if (state.sortBy === button.dataset.sort) return;
    state.sortBy = button.dataset.sort;
    refreshDiscovery();
  }));
  $$("[data-filter]").forEach(button => button.addEventListener("click", () => {
    if (state.filter === button.dataset.filter) return;
    state.filter = button.dataset.filter;
    refreshDiscovery();
  }));
  $("#search-form").addEventListener("submit", event => {
    event.preventDefault();
    $("#search").blur();
    applySearch($("#search").value, true);
  });
  $("#search").addEventListener("input", () => { $("#search-clear").hidden = !$("#search").value; });
  $("#search-clear").addEventListener("click", clearSearch);
  $("#reset-filters").addEventListener("click", resetDiscovery);
}
function syncHeaderHeight() { document.documentElement.style.setProperty("--shop-header-height", `${Math.ceil($(".shop-header").getBoundingClientRect().height)}px`); }
if ("ResizeObserver" in window) new ResizeObserver(syncHeaderHeight).observe($(".shop-header"));
syncHeaderHeight(); window.addEventListener("resize", syncHeaderHeight);
$$('[data-close]').forEach((button) => button.addEventListener("click", () => button.closest("dialog").close()));
$("#load-more")?.addEventListener("click", async (event) => { const button = event.currentTarget; button.disabled = true; await loadRestaurants(true); button.disabled = false; });
document.addEventListener("visibilitychange", () => { if (!document.hidden && page === "orders") void loadOrders(); });
updateLocationLabel(); persistCart();
if (page === "home" || page === "restaurant") void loadProfile();
else await loadProfile();
if (page === "home") {
  $("#search").value = state.search;
  if (!$$("[data-filter]").some(b => b.dataset.filter === state.filter)) state.filter = "all";
  const sort = new URLSearchParams(location.search).get("sortBy");
  state.sortBy = $$("[data-sort]").some(b => b.dataset.sort === sort) ? sort : "";
  await Promise.allSettled([loadCms(), loadRestaurants()]);
}
if (page === "restaurant") await loadRestaurant();
if (page === "checkout") await renderCheckout();
if (page === "orders") await loadOrders();
if ((!state.location && page === "checkout") || new URLSearchParams(location.search).get("location") === "1") void openLocation();
