# Foodbela ওয়েব অর্ডার

## কী তৈরি হয়েছে

`/` ও `/restaurants` এখন কাস্টমারের storefront। `/restaurants/:id`-তে বাস্তব মেনু, variants/add-ons ও কার্ট; `/checkout`-এ login, delivery address, voucher, backend quote, optional fees ও Cash/bKash; `/orders` ও `/orders/:id`-তে একই customer backend-এর অর্ডার এবং status polling আছে।

ডেলিভারি লোকেশন নির্ধারণের জন্য ব্রাউজারে লোকেশনের অনুমতি দিন অথবা লগইন করে সংরক্ষিত ঠিকানা বেছে নিন। ম্যাপে পিনটি স্থির থাকে। ডেলিভারির লিখিত ঠিকানা নিশ্চিত করতে হবে। ঠিকানার লেখা বা নির্দেশনা পরিবর্তন করলে পিনের অবস্থান বদলায় না। কভারেজ ও অর্ডার যাচাই করে ব্যাকএন্ড।

অ্যাপের মতো এক রেস্টুরেন্টের কার্ট থাকে; অন্য রেস্টুরেন্টে পরিবর্তনের আগে confirmation হয়। কার্ট এই browser-এ সংরক্ষিত; app/web cart synchronization যোগ হয়নি। Customer account ও orders একই backend-এর।

পুরোনো `/foodbela` এখন `/` এবং `/areas` এখন `/restaurants`-এ 301 রিডাইরেক্ট করে। এলাকার নির্দিষ্ট ডেলিভারি ও রেস্টুরেন্টের তথ্য `/areas/:slug`-এর অধীনে আছে। `/restaurant-partner` থেকে পার্টনারশিপের ফর্ম পাওয়া যাবে।

## একই জোনভিত্তিক CMS

Browser-এর নির্বাচিত latitude/longitude `/shop-api/home` হয়ে existing `/customer/discovery/home`-এ যায়। Backend service-zone resolution ও `applyServiceAreaHomeCmsOverride` ব্যবহার করে; ওয়েব নিজে zone নির্বাচন বা CMS merge করে না।

বর্তমান হোমপেজে শুধু CMS-এর ছবিসহ deals/campaigns, food categories ও মূল restaurant list দেখানো হয়। Featured, personal offers, how-to-order, poll ও promotional modal ব্যবহারকারীর নির্দেশে হোম থেকে সরানো হয়েছে। সার্চ বারের পাশে থাকা অপশন দিয়ে sorting, open/offer filter এবং cuisine search করা যায়। HTML text ও CMS routes sanitize করা হয়। Recognized app routes ওয়েবের equivalent-এ যায়; অপরিচিত route নিরাপদে restaurant catalog-এ যায়। Native push delivery বা app-এর পুরো visual parity এখানে নেই।

বাংলা লেখায় Anek Bangla ও ইংরেজিতে Manrope ব্যবহার করা হয়। ফন্ট ও লাইসেন্স `website/public/fonts`-এ আছে। রেস্টুরেন্ট কার্ডে ডেলিভারি চার্জ ৳20 দেখানো হয়। চেকআউটে ব্যাকএন্ডের হিসাব প্রযোজ্য। সার্ভার ও ব্রাউজার একই কোড দিয়ে রেস্টুরেন্টের কার্ড ও মেনু তৈরি করে।

CMS-এর impression/click events-এর বিদ্যমান API ব্যবহার হয়। Backend-এর বর্তমান event schema zone ID গ্রহণ করে না; নতুন zone-wise web analytics dashboard তৈরি হয়নি।

আজকের deals-এর জন্য backend discovery response-এ `webDeals` যোগ হয়েছে: নির্বাচিত service zone-এর নিজস্ব explicit CMS override থাকলেই পাওয়া যায়; district বা global CMS-এ fallback হয় না। Carousel mode-এ slides খালি থাকলে পুরোনো single-image URL ব্যবহার করা হয় না। লোকেশন, সক্রিয় কনটেন্ট বা ছবি না থাকলে section লুকানো থাকে। Backend redeploy/restart না করা থাকলে নতুন field পাওয়া যাবে না এবং deals নিরাপদভাবে লুকানো থাকবে। Restaurant card-এর offer badge শুধু backend `activeOffers`-এর সংশ্লিষ্ট restaurant IDs থেকে আসে; area-wide offers প্রতিটি card-এ লাগানো হয় না।

মোবাইলে expandable filters ও fixed Home/Cart/Orders/Account navigation আছে। Restaurant detail-এ বড় cover, সীমিত requestAnimationFrame parallax, sticky restaurant name/category tabs ও smooth scrolling আছে। Reduced-motion preference মেনে animation বন্ধ থাকে।

## API ও session

`/shop-api` একটি allowlisted same-origin layer। Access ও refresh token encrypted HttpOnly, SameSite=Lax cookie-তে থাকে; browser JS/localStorage-এ token ফেরত দেওয়া হয় না। Production-এ Secure cookie হয়। Writes-এ custom header ও exact Origin যাচাই হয়; rate limiting আছে। Credentials refresh করা হয়, এবং API responses private/no-store।

ওয়েবের আলাদা ৩০ দিনের login cutoff সরানো হয়েছে। Session-এর মেয়াদ backend refresh JWT-এর `exp` অনুসরণ করে এবং refresh endpoint backend-এর revocation/account rules যাচাই করে। Persistent cookie একবারে সর্বোচ্চ ৪০০ দিনের browser window পায়; সফল ব্যবহারের সময় দৈনিক renewal হয়, কিন্তু backend token-এর প্রকৃত মেয়াদ বাড়ে না। পুরোনো বৈধ cookie-ও পরের সফল request-এ নতুন নিয়মে migrate হয়। Network/server error-এ cookie মুছে যায় না; backend refresh প্রত্যাখ্যান বা logout হলে clear হয়। Browser data মুছে ফেলা, private mode বা website session secret বদলালে পুনরায় login লাগতে পারে। Cookie lifetime reference: https://developer.chrome.com/blog/cookie-max-age-expires

Backend-এ verified client IP forward করা হয়; production topology-তে website একটি trusted reverse proxy-এর পেছনে এবং backend-এর `TRUST_PROXY_HOPS=1` ধরে compose configuration চলে। Arbitrary public access দিয়ে proxy trust বাড়াবেন না। বহু website replica হলে front-proxy/shared rate limiting যুক্ত করুন; বর্তমান website limiter process-local।

`clientOrderId` browser cart-এ রাখা হয়, যাতে একই order request retry করলে existing backend idempotency কাজে লাগে। Backend total নতুন quote-এ বদলালে আবার confirmation লাগে। Payment-এর query-string status বিশ্বাস করা হয় না; authenticated order response দিয়ে paid status যাচাই হয়।

## Configuration

Website environment:

```dotenv
BACKEND_API_BASE_URL=http://localhost:5000/api/v1
WEBSITE_BASE_URL=http://localhost:4200
WEBSITE_SESSION_SECRET=<at-least-32-random-characters>
ANDROID_APP_LINK_SHA256=<Play-app-signing-SHA-256>
```

Production-এ `WEBSITE_BASE_URL=https://foodbela.com` দিন। WEBSITE_SESSION_SECRET ছাড়া production process শুরু হবে না; সব website replica-তে একই stable secret দিতে হবে। `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` দিয়ে তৈরি করা যায়; প্রকৃত secret commit করবেন না।

Backend-এ `WEBSITE_PUBLIC_URL` প্রথম পক্ষের ওয়েব origin হবে। Local preview 4322 হলে `http://localhost:4322`; production-এ `https://foodbela.com`। bKash initiation-এ `clientPlatform=web` session snapshot-এ থাকে এবং callback শেষে `/payment-return`-এ ফেরে। App checkout-এর পুরোনো return অপরিবর্তিত। Backend restart/redeploy ছাড়া নতুন return logic চালু হবে না।

Docker Compose এই তিনটি website configuration ও backend return origin pass করে। Readiness-এর জন্য `/healthz` ব্যবহার করা হয়, যাতে homepage/backend load healthcheck বন্ধ না করে।

## Android App Links

Customer Expo config-এ `https://foodbela.com/`, `/restaurants`, `/restaurants/*`, `/orders/*` এবং `/download`-এর Android App Links আছে। রেস্টুরেন্ট তালিকা অ্যাপের Browse ট্যাবে যায়। পেমেন্ট থেকে ফেরার লিংক ওয়েবসাইটেই খোলে।

`ANDROID_APP_LINK_SHA256`-তে Play Console-এর **App signing** fingerprint দিন; upload/debug certificate দিয়ে Play build verification হবে না। Fingerprint না দিলে `/.well-known/assetlinks.json` 503 দেয়—কাল্পনিক certificate প্রকাশ হয় না। Website ও app নতুন build publish হওয়ার পর verification পরীক্ষা করতে হবে। Native directory regenerate করলে Expo config থেকে filters পুনরায় তৈরি হবে।

Android থেকে সরাসরি হোম, ডাউনলোড, রেস্টুরেন্টের তালিকা বা মেনু খুললে প্রতি সেশনে একবার অ্যাপ খোলার চেষ্টা হয়। অ্যাপ না থাকলে intent-এ Play Store লিংক দেওয়া আছে। ব্রাউজার নিজে থেকে অ্যাপ খোলার অনুমতি না দিলে ব্যানারের বোতাম ব্যবহার করা যায়। `?web=1` দিলে ওই সেশনে ওয়েবেই থাকা যায়।

## পরীক্ষা

- Website: `npm test` — SSR public menu, preserved pages, private noindex, cookie/CSRF boundary, CMS coordinates, quote failure, order retry, web payment marker, refresh concurrency, App Link certificate ও cart selection tests।
- Backend: `node node_modules/jest/bin/jest.js --runInBand tests/customer-payment-return.test.ts tests/order-flow-guards.test.ts`; `npm run typecheck`।
- Customer app: `node node_modules/jest/bin/jest.js --runInBand src/lib/native-intent.test.ts`।
- `node tests/preview.cjs` চালালে 4321-এ isolated fixture preview; কোনো SMS/payment/real order হয় না। এটি production preview নয়।

চালু localhost backend-এর discovery/search/menu read-only response structure মিলিয়ে দেখা হয়েছে। In-app browser tool পরিবেশগত ত্রুটিতে চালু হয়নি। তাই visual/mobile QA, live OTP, sandbox/real bKash callback, complete delivery lifecycle ও Android device verification এখনো সম্পন্ন হয়নি। এসব যাচাই করে production deploy করুন।
