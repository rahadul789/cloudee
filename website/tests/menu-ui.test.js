const test = require("node:test");
const assert = require("node:assert/strict");
const menu = import("../public/js/menu-ui.mjs");
const item = {
  _id: "dish", name: "খাবার <test>", basePrice: 160,
  markdown: { effectivePrice: 150 },
  variants: [{ name: "সাইজ", minSelect: 1, maxSelect: 1, options: [{ label: "ছোট" }, { label: "বড়", priceDelta: 40 }] }],
  addOnGroups: [{ name: "সস", minSelect: 0, maxSelect: 1, options: [{ label: "ঝাল", price: 10 }] }]
};
const large = { kind: "variant", groupIndex: 0, optionIndex: 1 };
const extra = { kind: "addon", groupIndex: 0, optionIndex: 0 };

test("dish totals include all options and keep display data out of the order payload", async () => {
  const { menuEntry, optionFields } = await menu;
  const { cartPayload, validateSelections } = await import("../public/js/storefront-domain.mjs");
  const entry = menuEntry(item, 2, [large, extra]);
  assert.equal(entry.unitPrice * entry.quantity, 400);
  validateSelections(item, entry.selectedVariantOptions, entry.selectedAddOnOptions);
  const [line] = cartPayload({ restaurantId: "shop", items: [entry] }).items;
  assert.deepEqual(Object.keys(line).sort(), ["itemId", "quantity", "selectedAddOnOptions", "selectedVariantOptions"]);
  assert.match(optionFields(item), /type="radio" name="variant-0"/);
  assert.match(optionFields(item), /type="checkbox" name="addon-0"/);
});

test("identical selections merge, distinct ones stay separate and caps are enforced", async () => {
  const { addLine, menuEntry } = await menu;
  const items = [];
  addLine(items, menuEntry(item, 1, [large, extra]));
  addLine(items, menuEntry(item, 2, [extra, large]));
  addLine(items, menuEntry(item, 5, [large]));
  assert.deepEqual(items.map(i => i.quantity), [3, 5]);
  assert.throws(() => addLine(items, menuEntry(item, 48, [large, extra])));
  assert.throws(() => addLine(items, menuEntry(item, 0)));
  assert.equal(items[0].quantity, 3);
  assert.throws(() => addLine(Array.from({ length: 50 }, (_, i) => ({ itemId: String(i), quantity: 1 })), menuEntry(item, 1)));
});

test("menu controls support quick add, remove, customization and closed restaurants", async () => {
  const { customizable, menuAction, menuCard, stepper } = await menu;
  assert.ok(customizable(item));
  const simple = { ...item, variants: [], addOnGroups: [] };
  assert.equal(customizable(simple), false);
  assert.match(menuAction({}, simple, 0), /quick-add/);
  assert.match(menuAction({}, simple, 1), /সরান/);
  assert.match(menuAction({}, simple, 50), /বাড়ান" disabled/);
  assert.match(menuAction({ isOpen: false }, item, 2), /বাড়ান" disabled/);
  assert.match(menuAction({ isServiceableForSelectedLocation: false }, simple, 0), /ডেলিভারি নেই/);
  assert.match(stepper(1, "test", { draft: true }), /কমান" disabled/);
  assert.doesNotMatch(menuCard({}, item, 0), /<test>/);
});
