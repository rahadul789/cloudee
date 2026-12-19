const express = require("express");
const {
  faqs,
  restaurantBenefits,
  riderBenefits,
} = require("../data/site");
const {
  buildAreaIntentSeo,
  buildAreaSeo,
  absoluteUrl,
  getAreaCanonicalPath,
  buildPageSeo,
  buildRobotsTxt,
  buildSitemapXml,
  findServiceAreaBySlug,
  getAreaCuisines,
  getAreaPopularSearches,
} = require("../services/seo.service");
const { renderQrPng, renderQrSvg } = require("../services/qr-code.service");
const { getAreaRestaurants } = require("../services/website-api.service");
const { getFoodbelaFacts } = require("../services/foodbela-facts.service");

const router = express.Router();

function getSettings(res) {
  return res.locals.websiteSettings || {};
}

function getInstallTarget(settings) {
  const appInstallUrl = settings.playStoreUrl || settings.appDownloadUrl || "/download";
  if (/^https?:\/\//i.test(appInstallUrl)) {
    return appInstallUrl;
  }

  const siteUrl = String(settings.siteUrl || "https://foodbela.com").replace(/\/$/, "");
  const path = appInstallUrl.startsWith("/") ? appInstallUrl : `/${appInstallUrl}`;
  return `${siteUrl}${path}`;
}

function downloadInstallQr(req, res, next, format) {
  try {
    const installTarget = getInstallTarget(getSettings(res));
    const buffer =
      format === "svg"
        ? renderQrSvg(installTarget)
        : renderQrPng(installTarget, { size: 2400 });
    res.set({
      "Cache-Control": "public, max-age=86400",
      "Content-Disposition": `attachment; filename="foodbela-app-qr.${format}"`,
      "Content-Length": String(buffer.length),
    });
    res.type(format === "svg" ? "image/svg+xml" : "image/png").send(buffer);
  } catch (error) {
    next(error);
  }
}

function renderSeoPage(req, res, view, pageKey, options = {}) {
  const seo = buildPageSeo(req, getSettings(res), pageKey, options);
  res.render(view, {
    title: seo.title,
    description: seo.description,
    seo,
    ...options.viewData,
  });
}

router.get("/robots.txt", (req, res) => {
  res.type("text/plain").send(buildRobotsTxt(getSettings(res)));
});

router.get("/sitemap.xml", async (req, res, next) => {
  try {
    const settings = getSettings(res);
    const areas = (settings.serviceAreas || []).filter(area => area.status === "active");
    const lists = await Promise.all(areas.map(area => getAreaRestaurants(area.name, 60)));
    res.set("Cache-Control", "public, max-age=900").type("application/xml").send(buildSitemapXml(settings, lists.flat()));
  } catch (error) { next(error); }
});

router.get("/llms.txt", (req, res) => {
  const settings = getSettings(res);
  const links = [
    ["Order food online", "/"], ["Restaurants and menus", "/restaurants"],
    ...(settings.serviceAreas || []).filter(a => a.status === "active").map(a => [a.name + " food delivery", getAreaCanonicalPath(a.name)]),
    ["About Foodbela", "/about"], ["Support", "/contact"], ["Android app", "/download"], ["Public pages", "/sitemap.xml"],
  ];
  res.type("text/plain").send("# Foodbela — ফুডবেলা\n\n> Food delivery in Bangladesh. Delivery eligibility, fees and availability depend on the selected address and time. Check the current menu and checkout before ordering.\n\n" +
    links.map(([label, path]) => `- [${label.replace(/[\r\n\[\]]/g, " ")}](${absoluteUrl(settings, path)})`).join("\n") + "\n");
});

router.get("/foodbela", (_req, res) => res.redirect(301, "/"));
router.get("/areas", (_req, res) => res.redirect(301, "/restaurants"));

router.get("/download/qr.png", (req, res, next) => {
  downloadInstallQr(req, res, next, "png");
});

router.get("/download/qr.svg", (req, res, next) => {
  downloadInstallQr(req, res, next, "svg");
});

router.get("/restaurant-partner", (req, res) => {
  renderSeoPage(req, res, "pages/restaurants", "restaurants", {
    faqs: faqs.restaurants,
    breadcrumbs: [{ name: "Restaurant partner", path: "/restaurant-partner" }],
    viewData: {
      benefits: restaurantBenefits,
      faqs: faqs.restaurants,
    },
  });
});

router.get("/download", (req, res) => {
  renderSeoPage(req, res, "pages/download", "download", {
    breadcrumbs: [{ name: "Download", path: "/download" }],
  });
});

router.get("/riders", (req, res) => {
  renderSeoPage(req, res, "pages/riders", "riders", {
    faqs: faqs.riders,
    breadcrumbs: [{ name: "Riders", path: "/riders" }],
    viewData: {
      benefits: riderBenefits,
      faqs: faqs.riders,
    },
  });
});

router.get("/about", (req, res) => {
  const foodbelaFacts = getFoodbelaFacts(getSettings(res));
  renderSeoPage(req, res, "pages/about", "about", {
    faqs: foodbelaFacts,
    viewData: { foodbelaFacts },
    breadcrumbs: [{ name: "About", path: "/about" }],
  });
});

router.get("/contact", (req, res) => {
  renderSeoPage(req, res, "pages/contact", "contact", {
    breadcrumbs: [{ name: "Contact", path: "/contact" }],
  });
});

router.get("/privacy-policy", (req, res) => {
  renderSeoPage(req, res, "pages/privacy-policy", "privacyPolicy", {
    breadcrumbs: [{ name: "Privacy Policy", path: "/privacy-policy" }],
  });
});


// Keep canonical links and regional search terms in the page metadata.
function areaViewData(area, seo) {
  const searches = getAreaPopularSearches(area);
  const cuisines = getAreaCuisines(area);
  function displayLabels(items) {
    const labels = items.map(item => item
      .replace(/নেত্রকো[নণ]া(?:য়|য়|র)?|netr[ao]\s*kona/gi, "")
      .replaceAll(area.name, "").replace(/\s+/g, " ").trim());
    return [...new Set(labels.filter(Boolean))];
  }
  return {
    area,
    baseAreaPath: getAreaCanonicalPath(area.name),
    seo: { ...seo, keywords: [seo.keywords, ...searches, ...cuisines].join(", ") },
    cuisines: displayLabels(cuisines),
    popularSearches: displayLabels(searches),
  };
}

router.get("/areas/:slug/restaurants", async (req, res, next) => {
  const area = findServiceAreaBySlug(getSettings(res), req.params.slug);
  if (!area) return next();
  const restaurants = await getAreaRestaurants(area.name, 36);
  const seo = buildAreaIntentSeo(req, getSettings(res), area, "restaurants", restaurants);
  res.render("pages/area-intent", {
    title: seo.title,
    description: seo.description,
    ...areaViewData(area, seo),
    intent: "restaurants",
    restaurants,
  });
});

router.get("/areas/:slug/restaurant-partner", (req, res, next) => {
  const area = findServiceAreaBySlug(getSettings(res), req.params.slug);
  if (!area) return next();
  const seo = buildAreaIntentSeo(req, getSettings(res), area, "partner");
  res.render("pages/area-intent", {
    title: seo.title,
    description: seo.description,
    ...areaViewData(area, seo),
    intent: "partner",
    restaurants: [],
  });
});

router.get("/areas/:slug/riders", (req, res, next) => {
  const area = findServiceAreaBySlug(getSettings(res), req.params.slug);
  if (!area) return next();
  const seo = buildAreaIntentSeo(req, getSettings(res), area, "riders");
  res.render("pages/area-intent", {
    title: seo.title,
    description: seo.description,
    ...areaViewData(area, seo),
    intent: "riders",
    restaurants: [],
  });
});

router.get("/areas/:slug", (req, res, next) => {
  const area = findServiceAreaBySlug(getSettings(res), req.params.slug);
  if (!area) return next();
  const seo = buildAreaSeo(req, getSettings(res), area);
  res.render("pages/area", {
    title: seo.title,
    description: seo.description,
    ...areaViewData(area, seo),
  });
});

module.exports = router;
