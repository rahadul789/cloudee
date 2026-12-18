const { test } = require('node:test');
const assert = require('node:assert/strict');
const states = import('../public/js/storefront-states.mjs');
async function view(options = {}) {
  const { discoveryState } = await states;
  return discoveryState({ hasLocation: true, result: { items: [] }, ...options });
}
test('outside coverage requires a selected address and explicit backend confirmation', async () => {
  assert.equal((await view({ result: { items: [], areaHasRestaurants: false } })).kind, 'outside');
  assert.notEqual((await view()).kind, 'outside');
  assert.notEqual((await view({ hasLocation: false, result: { items: [], areaHasRestaurants: false } })).kind, 'outside');
});
test('search misses never claim the customer is outside delivery coverage', async () => {
  assert.equal((await view({ search: 'pizza', result: { items: [], areaHasRestaurants: false } })).kind, 'search');
});
test('closed restaurants and unmatched filters offer recovery instead of an outside-area message', async () => {
  assert.equal((await view({ filter: 'open', result: { items: [], areaHasRestaurants: true } })).kind, 'closed');
  assert.equal((await view({ filter: 'offers', result: { items: [], areaHasRestaurants: true } })).kind, 'filter');
});
test('available results suppress empty states and missing locations offer address selection', async () => {
  assert.equal(await view({ result: { items: [{ _id: 'one' }] } }), null);
  assert.equal((await view({ hasLocation: false })).action, 'location');
});
