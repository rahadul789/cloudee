const test = require("node:test");
const assert = require("node:assert/strict");
const view = import("../public/js/restaurant-view.mjs");
const cards = import("../public/js/restaurant-card.mjs");

const restaurant = {
  _id: "shop", name: "কিচেন <test>", address: { address: "Road & Market", city: "Netrakona" },
  logo: { url: "https://res.cloudinary.com/demo/logo.png" },
  coverImage: { url: "https://res.cloudinary.com/demo/cover.jpg" },
  preparationTimeMinutes: 25, distanceKm: 0.63, avgRating: 4.8, reviewCount: 28,
};

test("restaurant header and discovery card keep logos separate from covers", async () => {
  const { restaurantView } = await view;
  const { restaurantCard } = await cards;
  for (const render of [r => restaurantView({ restaurant: r }), restaurantCard]) {
    const html = render(restaurant);
    assert.match(html, /photo-main" src="[^"]*cover.jpg/);
    assert.match(html, /restaurant-mark[^>]*>\s*<img src="[^"]*logo.png/);
    assert.match(html, /630 মি/);
    assert.doesNotMatch(html, /<test>/);
    const logoOnly = render({ ...restaurant, coverImage: restaurant.logo });
    assert.doesNotMatch(logoOnly, /photo-main|data-show-cover/);
    assert.equal(logoOnly.match(/logo.png/g).length, 1);
  }
});

test("home cards use one photo, a separate cuisine row and the original arrow", async () => {
  const { restaurantCard } = await cards;
  const html = restaurantCard({ ...restaurant, cuisineTypes: ["Pizza", "Burger"] }, { home: true });
  assert.equal(html.match(/<img /g).length, 1);
  assert.match(html, /cover\.jpg/);
  assert.match(html, /<p>Pizza · Burger<\/p>/);
  assert.match(html, /visit-restaurant/);
  assert.doesNotMatch(html, /restaurant-mark|photo-fill|card-distance|<test>/);
  const fallback = restaurantCard({ ...restaurant, coverImage: null }, { home: true });
  assert.match(fallback, /logo\.png/);
});

test("menu shows an actual starting price, escaped address and service availability", async () => {
  const { restaurantView } = await view;
  const html = restaurantView({
    restaurant: { ...restaurant, isServiceableForSelectedLocation: false },
    menuItems: [{ _id: "dish", name: "Test dish", basePrice: 150, markdown: { effectivePrice: 125 } }],
  }, new Map(), true);
  assert.match(html, /Road &amp; Market/);
  assert.match(html, /দাম শুরু<\/dt><dd>.*৳১২৫/);
  assert.match(html, /ডেলিভারি দেয় না/);
  assert.match(html, /data-find-dish/);
  const empty = restaurantView({ restaurant: { name: "Test", coverImage: { url: "javascript:alert(1)" } } });
  assert.doesNotMatch(empty, /data-find-dish|data-show-cover|দাম শুরু|দূরত্ব|javascript:|NaN/);
  assert.match(empty, /data-location-open/);
});
