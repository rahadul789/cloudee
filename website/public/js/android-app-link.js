(() => {
  if (!/Android/i.test(navigator.userAgent) || window.top !== window) return;
  const banner = document.querySelector("#app-prompt, #android-app-link");
  if (!banner) return;
  const dismissed = "foodbela-android-app-dismissed";
  const attempted = "foodbela-android-app-attempted";
  const params = new URLSearchParams(location.search);
  const path = location.pathname.replace(/\/$/, "") || "/";
  const detail = /^\/restaurants\/[a-z0-9_-]+$/i.test(path);
  const order = /^\/orders\/[a-z0-9_-]+$/i.test(path);
  const target = detail || order ? path : path === "/restaurants" ? "/(tabs)/browse" : "/";
  const store = "https://play.google.com/store/apps/details?id=com.foodbela.app";
  const intent = `intent://${target}#Intent;scheme=foodbela;package=com.foodbela.app;S.browser_fallback_url=${encodeURIComponent(store)};end`;
  const link = document.querySelector("#app-intent, #android-app-open");
  link.href = intent;
  let auto = false;
  try {
    if (params.get("web") === "1") sessionStorage.setItem(dismissed, "1");
    if (sessionStorage.getItem(dismissed)) return;
    auto = !sessionStorage.getItem(attempted);
  } catch { /* Without storage, keep a manual link to avoid repeated redirects. */ }
  banner.hidden = false;
  document.querySelector("#app-dismiss, #android-app-dismiss").addEventListener("click", () => {
    banner.hidden = true;
    try { sessionStorage.setItem(dismissed, "1"); } catch {}
  });
  // Only on entry. Keep checkout, payment returns, support and partner forms on the web.
  const landingPage = detail || ["/", "/restaurants", "/download"].includes(path);
  if (!auto || !landingPage ||
      params.has("location") || document.referrer.startsWith(location.origin + "/") ||
      document.visibilityState !== "visible") return;
  try {
    sessionStorage.setItem(attempted, "1");
    location.replace(intent);
  } catch { /* Some browsers require a tap. The same intent is available in the banner. */ }
})();
