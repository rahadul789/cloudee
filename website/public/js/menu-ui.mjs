import { escapeHtml as h, money, safeImage, itemKey } from "./storefront-domain.mjs";
import { menuItemAvailability } from "./storefront-discovery.mjs";

const trash = '<svg class="bela-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/></svg>';
const digits = n => n.toLocaleString("bn-BD");
export const customizable = item => Boolean(item.variants?.length || item.addOnGroups?.length);

export function stepper(quantity, name, { index, draft = false, disabled = false, limit = 50 } = {}) {
  const action = draft ? "data-draft" : index == null ? "data-menu-step" : `data-quantity="${index}"`;
  const remove = !draft && quantity === 1;
  return `<div class="quantity" role="group" aria-label="${h(name)}">
    <button type="button" ${action} data-delta="-1" aria-label="${h(name)} ${remove ? "সরান" : "কমান"}" ${draft && quantity === 1 ? "disabled" : ""}>${remove ? trash : "−"}</button>
    <output aria-live="polite">${digits(quantity)}</output>
    <button type="button" ${action} data-delta="1" aria-label="${h(name)} বাড়ান" ${disabled || quantity >= limit ? "disabled" : ""}>+</button>
  </div>`;
}

export function menuAction(restaurant, item, quantity) {
  const status = menuItemAvailability(restaurant, item);
  const action = quantity ? stepper(quantity, item.name, {
    disabled: status.disabled, limit: customizable(item) ? Infinity : 50
  }) : `<button type="button" class="quick-add" data-menu-step data-delta="1" ${status.disabled ? "disabled" : ""} aria-label="${h(item.name)} ${h(status.label)}">${h(status.label)}</button>`;
  return status.disabled
    ? `<span class="item-action is-unavailable" tabindex="0" aria-label="${h(status.reason)}">${action}<span class="item-tooltip" role="tooltip">${h(status.reason)}</span></span>`
    : action;
}

export function dishPicture(url, className) {
  const src = safeImage(url);
  return `<div class="${className}">${src ? `<img src="${h(src)}" alt="" decoding="async" loading="lazy">` : ""}</div>`;
}

export function menuCard(restaurant, item, quantity) {
  const price = item.markdown?.effectivePrice ?? item.basePrice;
  const oldPrice = item.markdown?.hasMarkdown ? `<del>${money(item.markdown.originalPrice)}</del>` : "";
  return `<article class="menu-card" data-menu-id="${h(item._id)}">
    <button class="menu-preview" type="button" data-item="${h(item._id)}" aria-label="${h(item.name)} বিস্তারিত দেখুন">
      ${dishPicture(item.images?.[0]?.url, "menu-photo")}
    </button>
    <div class="menu-copy">
      ${item.isPopular ? '<span class="popular-label">✦ জনপ্রিয়</span>' : ""}
      <h3><button type="button" data-item="${h(item._id)}">${h(item.name)}</button></h3>
      ${item.description ? `<p>${h(item.description)}</p>` : ""}
      <div class="menu-bottom">
        <div class="menu-price"><strong>${money(price)}</strong> ${oldPrice}${customizable(item) ? "<small>অপশন আছে</small>" : ""}</div>
        <div class="menu-action">${menuAction(restaurant, item, quantity)}</div>
      </div>
    </div>
  </article>`;
}

export function optionFields(item) {
  return [["variant", item.variants || []], ["addon", item.addOnGroups || []]].map(([kind, groups]) =>
    groups.map((group, index) => {
      const min = Number(group.minSelect || 0), max = Number(group.maxSelect ?? group.options.length);
      const hint = min === max ? `${digits(min)}টি বেছে নিন` : min ? `${digits(min)}–${digits(max)}টি বেছে নিন` : `ইচ্ছামতো · সর্বোচ্চ ${digits(max)}টি`;
      const title = /^variants?$/i.test(String(group.name || "").trim()) ? "ধরন" : group.name;
      return `<fieldset><legend>${h(title)} <small>${hint}</small></legend>${group.options.map((option, optionIndex) => {
        const delta = Number(option.priceDelta ?? option.price ?? 0);
        return `<label><input type="${max === 1 && min === 1 ? "radio" : "checkbox"}" name="${kind}-${index}" value="${optionIndex}" data-kind="${kind}" data-group="${index}">
          <span>${h(option.label)}</span><small>${delta ? (delta > 0 ? "+" : "") + money(delta) : ""}</small></label>`;
      }).join("")}</fieldset>`;
    }).join("")
  ).join("");
}

export function menuEntry(item, quantity, selections = []) {
  const chosen = { variant: [], addon: [] };
  let unitPrice = Number(item.markdown?.effectivePrice ?? item.basePrice);
  for (const { kind, groupIndex, optionIndex } of selections) {
    const group = (kind === "variant" ? item.variants : item.addOnGroups)[groupIndex];
    const option = group.options[optionIndex];
    chosen[kind].push({ groupName: group.name, optionLabel: option.label });
    unitPrice += Number(option.priceDelta ?? option.price ?? 0);
  }
  return {
    itemId: item._id, name: item.name, imageUrl: safeImage(item.images?.[0]?.url), unitPrice, quantity,
    selectedVariantOptions: chosen.variant, selectedAddOnOptions: chosen.addon
  };
}

export function addLine(items, entry) {
  const existing = items.find(i => itemKey(i) === itemKey(entry));
  if (!Number.isInteger(entry.quantity) || entry.quantity < 1 || (existing?.quantity || 0) + entry.quantity > 50)
    throw new Error("একই খাবার সর্বোচ্চ ৫০টি যোগ করা যায়।");
  if (!existing && items.length >= 50) throw new Error("কার্টে সর্বোচ্চ ৫০ ধরনের খাবার রাখা যায়।");
  if (existing) Object.assign(existing, entry, { quantity: existing.quantity + entry.quantity });
  else items.push(entry);
}

export function cartLine(item, index, quoted) {
  const total = quoted?.effectiveLineTotal ?? quoted?.lineTotal ?? (item.unitPrice != null ? item.unitPrice * item.quantity : null);
  const options = [...(item.selectedVariantOptions || []), ...(item.selectedAddOnOptions || [])];
  return `<div class="cart-line">
    ${dishPicture(item.imageUrl, "line-photo")}
    <div class="line-content">
      <div class="cart-line-top"><strong>${h(item.name)}</strong><b data-line-total>${total == null ? "" : money(total)}</b></div>
      ${options.length ? `<small>${h(options.map(s => s.optionLabel).join(" · "))}</small>` : ""}
      <div class="line-controls">${stepper(item.quantity, item.name, { index })}
        ${item.quantity > 1 ? `<button type="button" class="quiet" data-remove="${index}" aria-label="${h(item.name)} সরান">সরান</button>` : ""}
      </div>
    </div>
  </div>`;
}
