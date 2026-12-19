const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { createFixture } = require("./helpers/storefront-fixture.cjs");
let backend, server, base, fixture;
const originalFetch = global.fetch;
before(async () => {
  process.env.NODE_ENV = "test";
  fixture = createFixture(); backend = await new Promise((resolve) => { const s = fixture.app.listen(0, "127.0.0.1", () => resolve(s)); });
  process.env.BACKEND_API_BASE_URL = `http://127.0.0.1:${backend.address().port}/api/v1`;
  const app = require("../src/app");
  server = await new Promise((resolve) => { const s = app.listen(0, "127.0.0.1", () => resolve(s)); });
  base = `http://127.0.0.1:${server.address().port}`; process.env.WEBSITE_BASE_URL = base;
});
after(async () => { global.fetch = originalFetch; await Promise.all([new Promise((resolve) => server.close(resolve)), new Promise((resolve) => backend.close(resolve))]); });
async function request(path, body, cookie, extraHeaders = {}) {
  return originalFetch(`${base}${path}`, { method: body ? "POST" : "GET", headers: { ...(body ? { "Content-Type": "application/json", "X-Foodbela-Web": "1", origin: base } : {}), ...(cookie ? { cookie } : {}), ...extraHeaders }, ...(body ? { body: JSON.stringify(body) } : {}) });
}
async function login() {
  const res = await request("/shop-api/auth/phone/password", { phone: "01712345678", password: "test-password" });
  return res.headers.get("set-cookie").split(";")[0];
}
test("customer pages render public menus, preserve information pages and exclude private pages from indexing", async () => {
  for (const path of ["/", "/restaurants", "/restaurants/restaurant-test", "/checkout", "/orders", "/payment-return", "/restaurant-partner", "/about", "/areas/netrakona-food-delivery"]) {
    const res = await request(path); assert.equal(res.status, 200, path);
    const html = await res.text();
    if (["/checkout", "/orders", "/payment-return"].includes(path)) assert.match(html, /noindex,follow/);
    if (path === "/restaurants/restaurant-test") { assert.match(html, /চিকেন বিরিয়ানি/); assert.match(html, /টেস্ট কিচেন/); }
    if (path === "/") { assert.match(html, /\/restaurant-partner#apply/); assert.doesNotMatch(html, /website-modal/); assert.match(html, /class="filter-panel"/); assert.match(html, /id="mobile-cart-open"/); }
  }
  assert.equal((await request("/restaurants/missing")).status, 404);
});
test("homepage serves the dish carousel, local images and discovery controls", async () => {
  const html = await (await request("/")).text();
  assert.match(html, /id="bela-title"/);
  assert.match(html, /id="coverage-banner"/);
  assert.match(html, /data-location-open/);
  assert.match(html, /foodbela-design\.css/);
  const dishes = [...html.matchAll(/data-dish="([^"]+)"/g)].map(match => match[1]);
  assert.equal(new Set(dishes).size, 5);
  assert.doesNotMatch(html, /bela-ribbon|href="\/(areas|foodbela)"/);
  const images = [...html.matchAll(/src="(\/images\/dishes\/[^"]+)"/g)].map(match => match[1]);
  for (const path of new Set([...dishes, ...images, "/css/dish-showcase.css", "/js/dish-showcase.mjs",
    "/css/foodbela-design.css", "/images/foodbela-feast.svg", "/js/storefront-states.mjs",
    "/images/serving-dish.svg", "/images/delivery-area.svg"])) {
    assert.equal((await request(path)).status, 200, path);
  }
});
test("location picker offers GPS and address text without manual coordinate inputs", async () => {
  const html = await (await request("/")).text();
  const picker = html.match(/<dialog id="location-dialog"[\s\S]*?<\/dialog>/)[0];
  assert.match(picker, /id="use-gps"/);
  assert.match(picker, /id="saved-locations"/);
  assert.match(picker, /name="address"/);
  assert.doesNotMatch(picker, /name="(?:latitude|longitude)"|coordinate-fallback/);
});
test("home and restaurant directory share one search, availability and sort toolbar", async () => {
  for (const path of ["/", "/restaurants"]) {
    const html = await (await request(path)).text();
    assert.match(html, /class="discovery-tools"/);
    assert.equal(html.match(/id="search-form"/g)?.length, 1);
    assert.deepEqual([...html.matchAll(/data-filter="([^"]+)"/g)].map(m => m[1]), ["all", "open", "offers"]);
    assert.deepEqual([...html.matchAll(/data-sort="([^"]*)"/g)].map(m => m[1]), ["", "nearest", "topRated", "fastest"]);
    assert.doesNotMatch(html, /name="availability-filter"|id="cuisine-filters"|<select id="restaurant-filter"/);
    assert.match(html, /\/css\/discovery.css/);
    const stylesheet = path === "/" ? "/css/home-cards.css" : "/css/restaurant-list.css";
    assert.ok(html.includes(stylesheet));
    assert.equal((await request(stylesheet)).status, 200);
    assert.match(html, /\/css\/fonts.css/);
  }
  const css = await (await request("/css/fonts.css")).text();
  const fonts = [...css.matchAll(/url\("([^"]+\.woff2)"\)/g)];
  assert.ok(fonts.length >= 2);
  for (const [, path] of fonts) {
    const font = await request(path);
    assert.equal(font.status, 200, path);
    assert.equal(Buffer.from(await font.arrayBuffer()).toString("ascii", 0, 4), "wOF2");
  }
});
test("restaurant directory opens directly on discovery and preserves backend coverage flags", async () => {
  const html = await (await request("/restaurants")).text();
  assert.doesNotMatch(html, /class="dish-showcase"/);
  assert.match(html, /id="discover"/);
  for (const [latitude, served] of [[0, false], [24.88, true]]) {
    const response = await request(`/shop-api/restaurants?latitude=${latitude}&longitude=90&openStrict=1`);
    const { data } = await response.json();
    assert.equal(data.areaHasRestaurants, served);
    assert.equal(data.items.length, served ? 1 : 0);
  }
});
test("retired pages redirect once and stay out of the sitemap", async () => {
  const xml = await (await request("/sitemap.xml")).text();
  for (const [path, destination] of [["/areas", "/restaurants"], ["/foodbela", "/"]]) {
    const response = await originalFetch(base + path, { redirect: "manual" });
    assert.equal(response.status, 301);
    assert.equal(response.headers.get("location"), destination);
    assert.ok(!xml.includes("foodbela.com" + path + "</loc>"));
  }
  assert.match(xml, /restaurants\/restaurant-test<\/loc>/);
  assert.match(xml, /netrakona-food-delivery/);
});
test("visible website copy is neutral while area metadata and links remain available", async () => {
  const area = "/areas/netrakona-food-delivery";
  for (const path of ["/", "/restaurants", "/about", "/riders", "/restaurant-partner", "/contact",
    area, area + "/restaurants", area + "/riders", area + "/restaurant-partner"]) {
    const response = await request(path);
    assert.equal(response.status, 200, path);
    const html = await response.text();
    const body = html.split(/<body[^>]*>/)[1].replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, "").replace(/<[^>]+>/g, "");
    assert.doesNotMatch(body, /নেত্রকো[নণ]া|netr[ao]kona/i, path);
    if (path.startsWith(area)) {
      assert.match(html, /<title>[^<]*Netrakona/i);
      assert.ok(html.includes('href="' + area + '/restaurants"'));
    }
  }
});
test("search crawlers receive local answers, real menus and prices in public HTML", async () => {
  const home = await (await request("/")).text();
  assert.match(home, /নেত্রকোনায় অনলাইনে খাবার/);
  assert.match(home, /Netrakona \(Netrokona\)/);
  const detail = await (await request("/restaurants/restaurant-test")).text();
  assert.match(detail, /class="restaurant-loading"/);
  assert.match(detail, /data-menu-id="item-test"/);
  const graph = JSON.parse(detail.match(/application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  const menu = graph.find(node => node["@type"] === "Restaurant").hasMenu;
  assert.equal(menu.hasMenuItem[0].offers.price, 180);
  assert.equal(menu.hasMenuItem[0].offers.priceCurrency, "BDT");
  const guide = await (await request("/llms.txt")).text();
  assert.match(guide, /netrakona-food-delivery/);
  assert.doesNotMatch(guide, /shop-api|\/orders|\/checkout/);
});
test("BFF rejects cross-site writes and unknown backend paths", async () => {
  assert.equal((await request("/shop-api/cart/quote", { items: [] }, null, { origin: "https://evil.example" })).status, 403);
  assert.equal((await request("/shop-api/cart/quote", { items: [] }, null, { "X-Foodbela-Web": "" })).status, 403);
  assert.equal((await request("/shop-api/admin/users")).status, 404);
  assert.equal((await request("/shop-api/orders", { items: [] })).status, 401);
});
test("login keeps credentials in authenticated HttpOnly cookies and forwards owned requests", async () => {
  const response = await request("/shop-api/auth/phone/password", { phone: "01712345678", password: "test-password" });
  const cookie = response.headers.get("set-cookie");
  assert.match(cookie, /HttpOnly/); assert.match(cookie, /SameSite=Lax/);
  assert.doesNotMatch(cookie, /fixture-refresh-only/);
  const payload = await response.json(); assert.equal(payload.data.customer.phone, "01712345678");
  assert.equal(payload.data.accessToken, undefined); assert.equal(payload.data.refreshToken, undefined);
  assert.equal((await request("/shop-api/profile", null, cookie.split(";")[0])).status, 200);
  assert.equal((await request("/shop-api/profile", null, "foodbela_customer=tampered")).status, 401);
});
test("location goes to CMS and quote endpoints; quote errors remain blocking backend errors", async () => {
  const res = await request("/shop-api/home?latitude=24.88&longitude=90.72");
  assert.equal((await res.json()).data.homeCms.offerStrip.title, "আপনার জোনের অফার");
  const cart = { restaurantId: "restaurant-test", items: [{ itemId: "item-test", quantity: 2 }], latitude: 24.88, longitude: 90.72 };
  assert.equal((await (await request("/shop-api/cart/quote", cart)).json()).data.pricing.total, 395);
  fixture.setQuoteFailure(true);
  assert.equal((await request("/shop-api/cart/quote", cart)).status, 400);
  fixture.setQuoteFailure(false);
});
test("same clientOrderId survives retries; bKash requests are marked web", async () => {
  const cookie = await login();
  const body = { restaurantId: "restaurant-test", clientOrderId: "web-retry-test", items: [{ itemId: "item-test", quantity: 1 }], paymentMethod: "Cash", deliveryAddress: { label: "Home", addressLine: "Netrakona", latitude: 24.88, longitude: 90.72 } };
  const first = (await (await request("/shop-api/orders", body, cookie)).json()).data;
  const second = (await (await request("/shop-api/orders", body, cookie)).json()).data;
  assert.equal(first.order._id, second.order._id); assert.equal(fixture.orders.length, 1);
  await request("/shop-api/payments/bkash/initiate", { ...body, walletNumber: "01712345678", clientPlatform: "app" }, cookie);
  assert.equal(fixture.calls.findLast((c) => c.path.endsWith("/bkash/initiate")).body.clientPlatform, "web");
});
test("expired access tokens refresh once across parallel requests without exposing tokens", async () => {
  const { seal } = require("../src/services/customer-session.service");
  const expired = `test.${Buffer.from(JSON.stringify({ exp: 1 })).toString("base64url")}.test`;
  const cookie = `foodbela_customer=${seal({ accessToken: expired, refreshToken: "refresh-for-concurrency-test", expiresAt: Date.now()+60000 })}`;
  const responses = await Promise.all([request("/shop-api/profile", null, cookie), request("/shop-api/home", null, cookie)]);
  assert.ok(responses.every((res) => res.status === 200)); assert.equal(fixture.getRefreshCount(), 1);
});
test("App Links never publish made-up fingerprints", async () => {
  assert.equal((await request("/.well-known/assetlinks.json")).status, 503);
  process.env.ANDROID_APP_LINK_SHA256 = Array(32).fill("AB").join(":");
  const data = await (await request("/.well-known/assetlinks.json")).json();
  assert.equal(data[0].target.package_name, "com.foodbela.app"); delete process.env.ANDROID_APP_LINK_SHA256;
});
test("OTP start, verification and account completion reuse backend contracts", async () => {
  const start = await (await request("/shop-api/auth/phone/start", { phone: "01712345678", useOtp: true })).json();
  assert.equal(start.data.flow, "otp");
  assert.equal((await request("/shop-api/auth/phone/otp/verify", { verificationSessionId: start.data.verificationSessionId, otpCode: "0000" })).status, 400);
  const verified = await (await request("/shop-api/auth/phone/otp/verify", { verificationSessionId: start.data.verificationSessionId, otpCode: "1234" })).json();
  const completed = await request("/shop-api/auth/phone/verify", { verificationSessionId: verified.data.verificationSessionId, fullName: "টেস্ট ব্যবহারকারী" });
  assert.equal(completed.status, 200); assert.match(completed.headers.get("set-cookie"), /HttpOnly/);
  assert.equal((await completed.json()).data.accessToken, undefined);
});
test("backend revocation clears cookies but a refresh outage preserves login", async () => {
  const { seal } = require("../src/services/customer-session.service");
  const expired = `test.${Buffer.from(JSON.stringify({ exp: 1 })).toString("base64url")}.test`;
  const requestWith = token => request("/shop-api/profile", null, `foodbela_customer=${seal({ accessToken: expired, refreshToken: token, expiresAt: Date.now()+60000 })}`);
  const revoked = await requestWith("revoked-test");
  assert.equal(revoked.status, 401);
  assert.match(revoked.headers.get("set-cookie"), /Expires=Thu, 01 Jan 1970/);
  const outage = await requestWith("temporary-outage-test");
  assert.equal(outage.status, 503);
  assert.equal(outage.headers.get("set-cookie"), null);
});
test("successful visits renew older persistent cookies and logout explicitly clears them", async () => {
  const { seal } = require("../src/services/customer-session.service");
  const token = `test.${Buffer.from(JSON.stringify({ exp: Math.floor(Date.now()/1000)+86400 })).toString("base64url")}.test`;
  const cookie = `foodbela_customer=${seal({ accessToken: token, refreshToken: token, expiresAt: Date.now()+86400000, cookieRenewedAt: Date.now()-2*86400000 })}`;
  const response = await request("/shop-api/profile", null, cookie);
  assert.equal(response.status, 200);
  assert.match(response.headers.get("set-cookie"), /HttpOnly/);
  const logout = await request("/shop-api/auth/logout", {}, cookie);
  assert.equal(logout.status, 200);
  assert.match(logout.headers.get("set-cookie"), /Expires=Thu, 01 Jan 1970/);
});
