const { absoluteUrl, buildItemListSchema, buildPageSeo, getAreaCanonicalPath } = require("./seo.service");

function netrakonaGuide(settings) {
  const area = settings.serviceAreas?.find(a => a?.status === "active" &&
    /^(?:netr[ao]kona|নেত্রকো[নণ]া)(?:\s|$)/i.test(String(a.name || "").trim()));
  if (!area) return null;
  return {
    path: getAreaCanonicalPath(area.name),
    faqs: [
      {
        question: "নেত্রকোনায় অনলাইনে খাবার অর্ডার করব কীভাবে?",
        displayQuestion: "অনলাইনে খাবার অর্ডার করব কীভাবে?",
        answer: "Foodbela ওয়েবসাইটে বা Android অ্যাপে ডেলিভারির ঠিকানা দিন। কাছের রেস্টুরেন্টের মেনু থেকে খাবার, সাইজ ও পরিমাণ বেছে নিন। কার্টে মোট দাম দেখে চেকআউটে অর্ডার নিশ্চিত করুন।",
      },
      {
        question: "আমার এলাকায় কোন রেস্টুরেন্ট এখন খোলা?",
        answer: "ঠিকানা দেওয়ার পর ‘এখন খোলা’ বেছে নিন। বিরিয়ানি, পিৎজা বা অন্য খাবারের নাম লিখে খুঁজতে পারেন। কোন রেস্টুরেন্ট ডেলিভারি দেবে তা আপনার ঠিকানা ও সময়ের ওপর নির্ভর করে।",
      },
      {
        question: "ডেলিভারি চার্জ আর অফার কোথায় দেখব?",
        answer: "‘অফার’ থেকে ছাড় আছে এমন রেস্টুরেন্ট দেখুন। অর্ডার নিশ্চিত করার আগে চেকআউটে আপনার ঠিকানার জন্য ডেলিভারি চার্জ, প্রযোজ্য ছাড় আর মোট বিল দেখে নিন।",
      },
    ],
  };
}

function storefrontSeo(req, settings, { page, restaurantData, restaurants, localGuide, loadError }) {
  const catalog = req.path === "/restaurants";
  const canonicalPath = req.path.replace(/\/$/, "") || "/";
  const options = { canonicalPath, structuredData: [], noindex: !["home", "restaurant"].includes(page) || Boolean(loadError) };
  if (page === "home") {
    if (catalog) options.breadcrumbs = [{ name: "রেস্টুরেন্ট", path: "/restaurants" }];
    if (localGuide) {
      options.title = catalog ? "নেত্রকোনার রেস্টুরেন্ট ও খাবারের মেনু | Foodbela" : "নেত্রকোনায় খাবার ডেলিভারি | Netrakona Food Delivery – Foodbela";
      options.description = catalog
        ? "নেত্রকোনায় এখন খোলা রেস্টুরেন্ট খুঁজুন। মেনু, খাবারের দাম, রেটিং ও অফার দেখে অনলাইনে অর্ডার করুন।"
        : "নেত্রকোনায় Foodbela দিয়ে স্থানীয় রেস্টুরেন্ট থেকে অনলাইনে খাবার অর্ডার করুন। ঠিকানা দিয়ে ডেলিভারি, মেনু, দাম ও অফার দেখুন।";
      if (!catalog) {
        options.faqs = localGuide.faqs;
        options.structuredData.push({
          "@context": "https://schema.org", "@type": "Service", name: "Foodbela – Netrakona food delivery service",
          description: "Foodbela delivers food from local restaurants in Netrakona (Netrokona), Bangladesh. Enter your address to check coverage.",
          serviceType: "Food delivery", url: absoluteUrl(settings), provider: { "@type": "Organization", name: "Foodbela", url: absoluteUrl(settings) },
          areaServed: { "@type": "Place", name: "নেত্রকোনা", alternateName: ["নেত্রকোণা", "Netrakona", "Netrokona"] },
        });
      }
    }
    options.structuredData.push(buildItemListSchema(settings, "Foodbela রেস্টুরেন্ট",
      restaurants.map(r => ({ name: r.name, path: "/restaurants/" + encodeURIComponent(r._id) }))));
  } else if (restaurantData?.restaurant) {
    const { restaurant: r, menuItems = [] } = restaurantData;
    const url = absoluteUrl(settings, canonicalPath);
    const photo = r.coverImage?.url || r.logo?.url;
    if (/^https:\/\//i.test(photo)) options.ogImageUrl = photo;
    options.title = `${r.name} – মেনু, দাম ও অনলাইন অর্ডার | Foodbela`;
    const dishes = menuItems.slice(0, 3).map(item => item.name).join(", ");
    options.description = `${r.name} এর মেনু ও দাম দেখুন। ${dishes ? dishes + " সহ " : ""}পছন্দের খাবার বেছে নিয়ে Foodbela থেকে অর্ডার করুন।`;
    options.breadcrumbs = [{ name: "রেস্টুরেন্ট", path: "/restaurants" }, { name: r.name, path: canonicalPath }];
    options.structuredData.push({
      "@context": "https://schema.org", "@type": "Restaurant", url, name: r.name, image: options.ogImageUrl,
      description: r.description || undefined, servesCuisine: r.cuisineTypes,
      hasMenu: menuItems.length ? {
        "@type": "Menu", url, hasMenuItem: menuItems.map(item => {
          const price = item.markdown?.effectivePrice ?? item.basePrice;
          return { "@type": "MenuItem", name: item.name, description: item.description || undefined,
            image: item.images?.[0]?.url, offers: Number.isFinite(price) ? { "@type": "Offer", priceCurrency: "BDT", price, url } : undefined };
        }),
      } : undefined,
    });
  }
  return buildPageSeo(req, settings, page === "home" && !catalog ? "home" : "catalog", options);
}

module.exports = { netrakonaGuide, storefrontSeo };
