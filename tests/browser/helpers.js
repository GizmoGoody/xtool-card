/**
 * The xTool card's own helpers for its test pages, beside the shared ones
 * (checks.js in the shared package).
 */

/**
 * Add an xTool card to the page: without an xTool style and expanded when
 * it loads unless the test sets them (the card's defaults are the model's style
 * and collapsed: see the "defaults" checks, which use addDefaultCard).
 */
window.addCard = (title, config, options) => addDefaultCard(title, { style: { model: "none" }, views: { card_load: "expanded" }, ...config }, options);

/** The config each card was last given by the checks (the card's own copy is private). */
const configs = new WeakMap();
window.configOf = (card) => configs.get(card);

/** Give a card its config with some options changed, as the editor does. */
window.reconfigure = (card, changes) => {
  const full = { ...configs.get(card), ...changes };
  card.setConfig(full);
  configs.set(card, full);
};

/** Add an xTool card to the page, with the card's own defaults. */
window.addDefaultCard = (title, config, { height = 120, width = 420, hass } = {}) => {
  const figure = document.createElement("figure");
  figure.innerHTML = `<figcaption>${title}</figcaption>`;
  const cell = document.createElement("div");
  cell.style.cssText = `width:${width}px;height:${typeof height === "number" ? `${height}px` : height}`;
  const card = document.createElement("xtool-card");
  const full = { type: "custom:xtool-card", entity: "sensor.f2_status", ...config };
  card.setConfig(full);
  configs.set(card, full);
  card.hass = hass ?? makeHass();
  cell.append(card);
  figure.append(cell);
  document.getElementById("cards").append(figure);
  return card;
};

/** Add Home Assistant's tile card (the stand-in, in its real layout) to the page, in a cell of the same size. */
window.addCoreTile = (title, config, { height = 120, width = 420, hass } = {}) => {
  const figure = document.createElement("figure");
  figure.innerHTML = `<figcaption>${title}</figcaption>`;
  const cell = document.createElement("div");
  cell.style.cssText = `width:${width}px;height:${typeof height === "number" ? `${height}px` : height}`;
  const tile = document.createElement("hui-tile-card");
  tile.setConfig({ type: "tile", entity: "sensor.f2_status", ...config });
  tile.hass = hass ?? makeHass();
  cell.append(tile);
  figure.append(cell);
  document.getElementById("cards").append(figure);
  return tile;
};

/** Add one feature on its own (as in a plain tile card) to the page. */
window.addFeature = (config, { hass, entityId = "sensor.f2_status" } = {}) => {
  const element = document.createElement(config.type.replace("custom:", ""));
  element.setConfig(config);
  element.hass = hass ?? makeHass();
  element.context = { entity_id: entityId };
  const cell = document.createElement("div");
  cell.style.cssText = "width:420px;margin:8px 0";
  cell.append(element);
  document.getElementById("cards").append(cell);
  return element;
};

/** The picture the card shows in place of the icon, decoded. */
window.pictureOf = (card) => {
  const img = card.shadowRoot.querySelector("hui-tile-card")?.shadowRoot.querySelector("ha-tile-icon").shadowRoot.querySelector("img");
  return img ? decodeURIComponent(img.getAttribute("src").replace("data:image/svg+xml,", "")) : "";
};

/** Change some of a form's values, as Home Assistant's form does: every other value is sent as it is. A group's values are changed one by one. */
window.changeForm = (form, changes) => {
  const group = (value) => value && typeof value === "object" && !Array.isArray(value);
  const merge = (data, more) => Object.fromEntries([...new Set([...Object.keys(data), ...Object.keys(more)])]
    .map((key) => [key, !(key in more) ? data[key] : group(data[key]) && group(more[key]) ? merge(data[key], more[key]) : more[key]]));
  form.dispatchEvent(new CustomEvent("value-changed", { detail: { value: merge(form.data, changes) } }));
};

/** A field of a form, by its name, in any of its sections. */
window.fieldOf = (form, name) => {
  const find = (schema) => (schema ?? []).reduce((found, field) => found ?? (field.name === name && !field.schema ? field : find(field.schema)), undefined);
  return find(form.schema);
};
