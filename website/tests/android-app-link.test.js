const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const script = fs.readFileSync(require.resolve("../public/js/android-app-link.js"), "utf8");

function visit(path, session = new Map(), userAgent = "Android") {
  const location = new URL(path, "https://foodbela.com");
  const banner = { hidden: true }, button = {}, link = {}, attempts = [];
  const window = {};
  window.top = window;
  location.replace = intent => attempts.push(intent);
  button.addEventListener = (_, callback) => { button.click = callback; };
  vm.runInNewContext(script, {
    window, location, navigator: { userAgent }, URLSearchParams,
    document: {
      referrer: "", visibilityState: "visible",
      querySelector: selector => selector.includes("dismiss") ? button : selector.includes("intent") ? link : banner,
    },
    sessionStorage: { getItem: key => session.get(key), setItem: (key, value) => session.set(key, value) },
  });
  return { attempts, banner, button, link };
}

test("Android keeps the restaurant path and Play Store fallback, with one attempt per visit", () => {
  const session = new Map();
  const { attempts, link, banner } = visit("/restaurants/abc-12", session);
  assert.equal(attempts.length, 1);
  assert.equal(link.href, attempts[0]);
  assert.match(link.href, /^intent:\/\/\/restaurants\/abc-12#Intent;scheme=foodbela;package=com.foodbela.app;/);
  assert.match(decodeURIComponent(link.href), /browser_fallback_url=https:\/\/play.google.com\/store\/apps\/details\?id=com.foodbela.app/);
  assert.equal(banner.hidden, false);
  const back = visit("/", session);
  assert.equal(back.attempts.length, 0);
  back.button.click();
  assert.equal(visit("/", session).banner.hidden, true);
});
test("web, payments, location changes and non-Android users are not redirected", () => {
  for (const path of ["/?web=1", "/restaurants?location=1", "/checkout", "/orders/abc", "/contact", "/payment-return"]) {
    assert.equal(visit(path).attempts.length, 0);
  }
  assert.equal(visit("/", new Map(), "iPhone").attempts.length, 0);
  assert.equal(visit("/download").attempts.length, 1);
});
