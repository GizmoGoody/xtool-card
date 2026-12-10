/**
 * Stand-ins for the Home Assistant frontend parts the xTool card uses, for
 * testing the card in a plain browser page.
 *
 * They use Home Assistant's element names and structure. The hass object
 * holds two lasers as the integration registers them: an F2 Ultra UV (WS-V2,
 * no progress sensor), with each camera and its settings on its own device
 * and a SafetyPro IF2 2.0 on an accessory device, and a P2 with a progress
 * sensor.
 */

// The headless browser the tests run in draws no frames, so its
// ResizeObserver never reports. This one reports each observed element's
// new size on a timer, as the browser does after a frame.
window.ResizeObserver = class {
  constructor(callback) {
    this._callback = callback;
    this._sizes = new Map();
  }

  observe(el) {
    this._sizes.set(el, undefined);
    this._timer ??= setInterval(() => {
      const entries = [];
      for (const [target, size] of this._sizes) {
        const now = `${target.clientWidth}x${target.clientHeight}`;
        if (now !== size) {
          this._sizes.set(target, now);
          entries.push({ target, contentRect: target.getBoundingClientRect() });
        }
      }
      if (entries.length) this._callback(entries, this);
    }, 10);
  }

  unobserve(el) {
    this._sizes.delete(el);
  }

  disconnect() {
    this._sizes.clear();
    clearInterval(this._timer);
    this._timer = undefined;
  }
};

// The entity categories, as the entity registry has them
const CATEGORIES = {
  "update.f2_firmware": "diagnostic", "sensor.f2_wifi_signal": "diagnostic", "sensor.f2_ip_address": "diagnostic",
  // The settings, as the integration classes them
  "switch.f2_flame": "config", "switch.f2_gap": "config", "switch.f2_moved": "config", "switch.f2_access_control": "config",
  "switch.f2_beep": "config", "switch.f2_sleep": "config", "switch.if2_buzzer": "config",
  "switch.p2_buzzer": "config", "switch.p2_exhaust_setting": "config", "select.p2_flame_level": "config",
  "update.p2_firmware": "diagnostic", "select.p2_overview_overlays": "config",
};

// The entities' own names, by translation key, as the integration's translations give them
const NAMES = {
  status: "Status", pause_job: "Pause", resume_job: "Resume job", cancel_job: "Cancel", power_switch: "Power",
  smoking_fan: "Exhaust fan", fill_light_front: "Fill light (front)", fill_light_back: "Fill light (back)", ir_led: "Red dot",
  ir_led_global: "Red dot", flame_alarm_v2: "Flame alarm", gap_check: "Stops when enclosure opened", stops_when_moved: "Stops when moved",
  md_mode: "Access control", beep_enable: "Buzzer reminders", buzzer: "Buzzer", device_sleep: "Device sleep", machine_lock: "Safety key",
  autofocus: "Autofocus", focus_height: "Focus height", camera_main: "Main camera", camera_deep: "Deep camera",
  perspective: "Perspective", accessory_ductfanv3_buzzer: "Buzzer", lid: "Lid", camera_overview: "Overview camera",
  camera_closeup: "Close camera", crop_preset: "Crop", firmware: "Firmware", exposure: "Exposure", thumbnail_refresh: "Thumbnail refresh interval",
  overlay_laser_target: "Laser target", overlay_slat_lines: "Slat lines", overlay_studio: "Studio",
  overlay_custom: "Custom", overlay_close_camera: "Close camera", wake: "Wake", exhaust_fan_setting: "Exhaust fan", flame_alarm_level: "Flame alarm",
  laser_position_x: "Laser position X", laser_position_y: "Laser position Y", move_laser: "Move laser", home_laser_head: "Home laser head",
  measure_thickness_or_distance: "Measure thickness or distance", measured_thickness_or_distance: "Measured thickness or distance",
  thickness_or_distance: "Thickness or distance", processing_mode: "Mode",
  fill_light: "Fill light", fill_light_1: "Fill light close", fill_light_2: "Fill light right", fill_light_3: "Fill light left",
  crop_width: "Crop width", crop_height: "Crop height", crop_center_x: "Crop center X", crop_center_y: "Crop center Y",
};

// [entity_id, translation_key, state, attributes]
const F2 = [
  ["sensor.f2_status", "status", "idle"],
  ["button.f2_pause", "pause_job", "unknown"],
  ["button.f2_resume", "resume_job", "unknown"],
  ["button.f2_cancel", "cancel_job", "unknown"],
  ["switch.f2_power", "power_switch", "on"],
  ["switch.f2_exhaust", "smoking_fan", "on"],
  ["binary_sensor.f2_exhaust_running", "smoking_fan_running", "on"],
  ["light.f2_fill_front", "fill_light_front", "on", { supported_color_modes: ["brightness"], brightness: 128, icon: "mdi:page-layout-footer" }],
  ["light.f2_fill_back", "fill_light_back", "off", { supported_color_modes: ["brightness"], icon: "mdi:page-layout-header" }],
  ["switch.f2_red_dot", "ir_led", "off"],
  ["switch.f2_flame", "flame_alarm_v2", "on"],
  ["switch.f2_gap", "gap_check", "on"],
  ["switch.f2_moved", "stops_when_moved", "on"],
  ["switch.f2_access_control", "md_mode", "off"],
  ["switch.f2_beep", "beep_enable", "on"],
  ["switch.f2_sleep", "device_sleep", "off"],
  ["binary_sensor.f2_alarm", "alarm", "off"],
  ["binary_sensor.f2_safety_key", "machine_lock", "on"],
  ["sensor.f2_task_time", "task_time", "1132"],
  ["update.f2_firmware", "firmware", "off", { installed_version: "40.130.023.00.ht5" }],
  ["sensor.f2_wifi_signal", "wifi_signal", "-52", { unit_of_measurement: "dBm" }],
  ["sensor.f2_ip_address", "ip_address", "192.168.0.10"],
  ["number.f2_focus_height", "focus_height", "36.1", { min: 0, max: 150, step: 0.1, unit_of_measurement: "mm", mode: "box" }],
  ["button.f2_autofocus", "autofocus", "unknown"],
  ["sensor.f2_engraving_lens", "engraving_lens", "big", { device_class: "enum", options: ["none", "small", "big"] }],
];
const F2_MAIN_CAMERA = [
  ["camera.f2_main", "camera_main", "idle", { access_token: "a", entity_picture: "/api/camera_proxy/camera.f2_main?token=a" }],
  ["number.f2_main_crop_width", "crop_width", "200", { min: 0, max: 460, step: 1, unit_of_measurement: "mm", icon: "mdi:arrow-expand-horizontal" }],
  ["number.f2_main_crop_height", "crop_height", "200", { min: 0, max: 460, step: 1, unit_of_measurement: "mm", icon: "mdi:arrow-expand-vertical" }],
  ["number.f2_main_crop_center_x", "crop_center_x", "0", { min: -200, max: 200, step: 1, unit_of_measurement: "mm", icon: "mdi:arrow-left-right" }],
  ["number.f2_main_crop_center_y", "crop_center_y", "0", { min: -200, max: 200, step: 1, unit_of_measurement: "mm", icon: "mdi:arrow-up-down" }],
];
const F2_DEEP_CAMERA = [
  ["camera.f2_deep", "camera_deep", "idle", { access_token: "b", entity_picture: "/api/camera_proxy/camera.f2_deep?token=b" }],
  ["select.f2_deep_perspective", "perspective", "straightened", { options: ["uncorrected", "rotated", "straightened"] }],
];
const IF2 = [
  ["switch.if2_buzzer", "accessory_ductfanv3_buzzer", "off"],
  ["fan.if2_fan", "accessory_ductfanv3_fan", "on", { preset_modes: ["Auto"], percentage_step: 25, percentage: 50, preset_mode: null }],
  ["sensor.if2_speed", "accessory_ductfanv3_current_speed", "60"],
];
const P2 = [
  ["sensor.p2_status", "status", "idle"],
  ["sensor.p2_progress", "task_progress", "42"],
  ["button.p2_pause", "pause_job", "unknown"],
  ["button.p2_resume", "resume_job", "unknown"],
  ["button.p2_cancel", "cancel_job", "unknown"],
  ["binary_sensor.p2_cover", "lid", "off"],
  ["sensor.p2_connection", "connection", "ethernet", { device_class: "enum", options: ["ethernet", "wifi"] }],
  ["switch.p2_red_dot", "ir_led_global", "off"],
  ["switch.p2_buzzer", "buzzer", "on"],
  ["switch.p2_exhaust_setting", "exhaust_fan_setting", "on"],
  ["select.p2_flame_level", "flame_alarm_level", "high", { options: ["low", "high"] }],
  ["number.p2_laser_x", "laser_position_x", "100", { min: 0, max: 610, step: 0.1, unit_of_measurement: "mm", mode: "box" }],
  ["number.p2_laser_y", "laser_position_y", "50", { min: 0, max: 305, step: 0.1, unit_of_measurement: "mm", mode: "box" }],
  ["button.p2_move", "move_laser", "unknown"],
  ["button.p2_home", "home_laser_head", "unknown"],
  ["button.p2_wake", "wake", "unknown"],
  ["update.p2_firmware", "firmware", "off"],
  ["light.p2_fill_right", "fill_light_2", "on", { supported_color_modes: ["brightness"], brightness: 200 }],
  ["light.p2_fill_left", "fill_light_3", "off", { supported_color_modes: ["brightness"] }],
];
const P2_OVERVIEW_CAMERA = [
  ["camera.p2_overview", "camera_overview", "idle", { access_token: "c", entity_picture: "/api/camera_proxy/camera.p2_overview?token=c",
    // The area the picture shows, in mm (as the crop numbers below)
    view: { x: 0, y: 0, width: 610, height: 305 } }],
  ["select.p2_overview_crop", "crop_preset", "uncropped", { options: ["uncropped", "sync_to_mode", "process_on_slats", "custom"] }],
  ["number.p2_thickness", "thickness_or_distance", "3", { min: 0, max: 50, step: 0.1, unit_of_measurement: "mm", mode: "box" }],
  // Measure and Measured are on the overview camera's device, as the integration has them
  ["button.p2_measure", "measure_thickness_or_distance", "unknown"],
  ["sensor.p2_measured", "measured_thickness_or_distance", "3.2", { unit_of_measurement: "mm" }],
  ["select.p2_mode", "processing_mode", "process_on_slats", { options: ["process_on_slats", "honeycomb_panel", "slats_removed"] }],
  ["number.p2_overview_crop_width", "crop_width", "610", { min: 0, max: 915, step: 1, unit_of_measurement: "mm" }],
  ["number.p2_overview_crop_height", "crop_height", "305", { min: 0, max: 460, step: 1, unit_of_measurement: "mm" }],
  ["number.p2_overview_crop_center_x", "crop_center_x", "305", { min: 0, max: 610, step: 0.5, unit_of_measurement: "mm" }],
  ["number.p2_overview_crop_center_y", "crop_center_y", "152.5", { min: 0, max: 305, step: 0.5, unit_of_measurement: "mm" }],
  ["number.p2_overview_exposure", "exposure", "128", { min: 0, max: 255, step: 1 }],
  ["number.p2_overview_thumbnail", "thumbnail_refresh", "300", { min: 5, max: 600, step: 1, unit_of_measurement: "s" }],
  // Where the integration draws an overlay's marks (in the crop's mm) and how
  ["switch.p2_overview_target", "overlay_laser_target", "off", {
    position: { target: [{ x: 100, y: 50 }] }, style: { color: [0, 0, 255], line: 3, style: "solid", icon: "mdi:crosshairs", size: 10 } }],
  ["switch.p2_overview_slats", "overlay_slat_lines", "on", {
    position: { slats: [{ x0: 200, y0: -40, x1: 200, y1: 340, label: "" }, { x0: 300, y0: -40, x1: 300, y1: 340, label: "7" }] }, style: { color: [0, 200, 255], line: 1, style: "solid", icon: null, size: null } }],
  ["select.p2_overview_overlays", "overlays", "integration", { options: ["integration", "card"] }],
  ["switch.p2_overview_close", "overlay_close_camera", "off"],
];
const P2_CLOSE_CAMERA = [
  ["camera.p2_close", "camera_closeup", "idle", { access_token: "d", entity_picture: "/api/camera_proxy/camera.p2_close?token=d",
    view: { x: -70, y: -50, width: 140, height: 100 } }],
  ["select.p2_close_crop", "crop_preset", "studio", { options: ["uncropped", "studio", "custom"] }],
  ["number.p2_close_crop_width", "crop_width", "140", { min: 0, max: 140, step: 1, unit_of_measurement: "mm" }],
  ["number.p2_close_crop_height", "crop_height", "100", { min: 0, max: 100, step: 1, unit_of_measurement: "mm" }],
  ["number.p2_close_crop_center_x", "crop_center_x", "0", { min: -70, max: 70, step: 0.5, unit_of_measurement: "mm" }],
  ["number.p2_close_crop_center_y", "crop_center_y", "0", { min: -50, max: 50, step: 0.5, unit_of_measurement: "mm" }],
  ["light.p2_close_light", "fill_light_1", "on", { supported_color_modes: ["brightness"], brightness: 90 }],
  ["number.p2_close_exposure", "exposure", "128", { min: 0, max: 255, step: 1 }],
  ["number.p2_close_thumbnail", "thumbnail_refresh", "300", { min: 5, max: 600, step: 1, unit_of_measurement: "s" }],
  ["switch.p2_close_studio", "overlay_studio", "off"],
  ["switch.p2_close_custom", "overlay_custom", "on"],
];

/**
 * A hass object. changes: { entity_id: state or { state, attributes } }.
 * Like Home Assistant's, the controls carry it and it refers back to itself.
 */
// The integration's entity icons (its icons.json) for the stand-in entities
const ICONS = {
  light: {
    fill_light_1: { default: "mdi:light-recessed" },
    fill_light_2: { default: "mdi:page-layout-sidebar-right" },
    fill_light_3: { default: "mdi:page-layout-sidebar-left" },
  },
};

window.makeHass = (changes = {}) => {
  const hass = {
    states: {},
    entities: {},
    devices: {
      dev_f2: { id: "dev_f2", model: "xTool F2 Ultra UV", via_device_id: null },
      dev_f2_main: { id: "dev_f2_main", model: "xTool F2 Ultra UV Main camera", via_device_id: "dev_f2" },
      dev_f2_deep: { id: "dev_f2_deep", model: "xTool F2 Ultra UV Deep camera", via_device_id: "dev_f2" },
      dev_if2: { id: "dev_if2", model: "xTool SafetyPro IF2 2.0", via_device_id: "dev_f2" },
      dev_p2: { id: "dev_p2", model: "xTool P2", via_device_id: null },
      dev_p2_overview: { id: "dev_p2_overview", model: "xTool P2 Overview camera", via_device_id: "dev_p2" },
      dev_p2_close: { id: "dev_p2_close", model: "xTool P2 Close camera", via_device_id: "dev_p2" },
    },
    calls: [],
    // The state (or the state given) as Home Assistant shows it: here with its unit
    formatEntityState(stateObj, state = stateObj.state) {
      const unit = stateObj.attributes.unit_of_measurement;
      return unit ? `${state} ${unit}` : state;
    },
    // The entity's own name (an entity name item of type entity), from its translation key
    formatEntityName(stateObj, item) {
      if (item?.type !== "entity") throw new Error(`formatEntityName stand-in: ${JSON.stringify(item)}`);
      return NAMES[hass.entities[stateObj.entity_id]?.translation_key] ?? "";
    },
    // The integration's icon translations, as Home Assistant sends them to its frontend
    callWS(message) {
      if (message.type === "frontend/get_icons" && message.category === "entity" && message.integration === "xtool") {
        return Promise.resolve({ resources: { xtool: ICONS } });
      }
      return Promise.reject(new Error(`callWS stand-in: ${JSON.stringify(message)}`));
    },
    // A call's target is recorded with its data, as one entity_id
    callService(domain, service, data, target) {
      hass.calls.push({ domain, service, data: { ...(data ?? {}), ...(target ?? {}) } });
      return Promise.resolve();
    },
  };
  const started = new Date(Date.now() - 728000).toISOString();  // 12:08 ago
  for (const [device, list] of [["dev_f2", F2], ["dev_f2_main", F2_MAIN_CAMERA], ["dev_f2_deep", F2_DEEP_CAMERA], ["dev_if2", IF2],
    ["dev_p2", P2], ["dev_p2_overview", P2_OVERVIEW_CAMERA], ["dev_p2_close", P2_CLOSE_CAMERA]]) {
    for (const [entity_id, translation_key, state, attributes = {}] of list) {
      hass.entities[entity_id] = { entity_id, device_id: device, platform: "xtool", translation_key, entity_category: CATEGORIES[entity_id] };
      hass.states[entity_id] = { entity_id, state, attributes: { friendly_name: entity_id, ...attributes }, last_changed: started };
    }
  }
  // A camera from another integration (the Cameras feature's additional camera)
  hass.entities["camera.garage"] = { entity_id: "camera.garage", device_id: "dev_garage", platform: "generic" };
  hass.states["camera.garage"] = { entity_id: "camera.garage", state: "idle", attributes: { friendly_name: "Garage",
    access_token: "g", entity_picture: "/api/camera_proxy/camera.garage?token=g" }, last_changed: started };
  hass.entities["number.garage_exposure"] = { entity_id: "number.garage_exposure", device_id: "dev_garage", platform: "generic" };
  hass.states["number.garage_exposure"] = { entity_id: "number.garage_exposure", state: "50",
    attributes: { friendly_name: "Garage exposure", min: 0, max: 100, step: 1 }, last_changed: started };
  for (const [entityId, change] of Object.entries(changes)) {
    const next = typeof change === "string" ? { state: change } : change;
    hass.states[entityId] = { ...hass.states[entityId], ...next, attributes: { ...hass.states[entityId].attributes, ...(next.attributes ?? {}) } };
  }
  hass.connection = { hass };
  return hass;
};

// Home Assistant's named theme colors, which the features' buttons use
document.documentElement.style.cssText = [
  "--primary-color: #03a9f4", "--red-color: #f44336", "--green-color: #4caf50", "--amber-color: #ffc107",
  "--blue-color: #2196f3", "--cyan-color: #00bcd4", "--indigo-color: #3f51b5", "--teal-color: #009688",
].join(";");

// hui-timestamp-display: Home Assistant's timestamp display (the tile card loads it)
customElements.define("hui-timestamp-display", class extends HTMLElement {});

// hui-image: Home Assistant's image element (its picture cards load it); a
// page can leave it out (window.noHuiImage) to check that the card loads it
// As Home Assistant's, it fetches its picture only while it is on screen
// (not hidden), and again each time it comes back on screen; loads counts
// the pictures it fetched.
const PIXEL = "data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==";
window.defineHuiImage = () => customElements.define("hui-image", class extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" }).innerHTML = '<div><img alt="" style="display:block;width:100%;aspect-ratio:4/3"></div>';
    const img = this.shadowRoot.querySelector("img");
    this.loads = 0;
    Object.defineProperty(img, "naturalWidth", { get: () => (this.loads ? 400 : 0) });
    Object.defineProperty(img, "naturalHeight", { get: () => (this.loads ? 300 : 0) });
    this.updateComplete = Promise.resolve();
    // Counted before anyone else hears the picture load
    this.shadowRoot.addEventListener("load", () => (this.loads += 1), true);
    this._img = img;
  }

  // Home Assistant's uses an IntersectionObserver; the test browser runs on
  // virtual time, where those are late, so this checks the layout instead
  connectedCallback() {
    const look = () => {
      if (!this.isConnected) return;
      const visible = this.checkVisibility();
      if (visible && !this._visible) this._img.src = `${PIXEL}#${this.loads + 1}`;
      this._visible = visible;
      this._look = setTimeout(look, 10);
    };
    look();
  }

  disconnectedCallback() {
    clearTimeout(this._look);
  }
});
if (!window.noHuiImage) window.defineHuiImage();

// hui-select-options-card-feature: Home Assistant's select options feature
// (it brings Home Assistant's segmented control and select menu, as its module does)
customElements.define("hui-select-options-card-feature", class extends HTMLElement {
  connectedCallback() {
    this.style.cssText = "display:block;height:42px";
    if (!customElements.get("ha-control-select")) setTimeout(() => window.defineControlSelect(), 10);
    if (!customElements.get("ha-control-select-menu")) setTimeout(() => window.defineSelectMenu(), 10);
  }
});

// ha-control-select-menu: Home Assistant's select menu, as its select
// feature shows one: the option in use, and wa-select with the item chosen
// (choose(value) is a tap on an option in its list, the one in use too)
window.defineSelectMenu = () => customElements.get("ha-control-select-menu") || customElements.define("ha-control-select-menu", class extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this.options = [];
  }

  connectedCallback() {
    this.style.cssText = "display:block;height:42px";
    this._render();
  }

  set value(value) {
    this._value = value;
    queueMicrotask(() => this._render());
  }

  get value() {
    return this._value;
  }

  _render() {
    const option = (this.options ?? []).find((o) => o.value === this._value);
    this.shadowRoot.innerHTML = `<button ${this.disabled ? "disabled" : ""}><span class="value"></span></button>`;
    this.shadowRoot.querySelector(".value").textContent = option?.label ?? "";
  }

  choose(value) {
    if (this.disabled) return;
    this.dispatchEvent(new CustomEvent("wa-select", { detail: { item: { value } }, bubbles: true, composed: true }));
  }
});

// ha-control-select: Home Assistant's segmented control. choose(value) is a
// tap on an option, which sends value-changed as Home Assistant's does
window.defineControlSelect = () => customElements.get("ha-control-select") || customElements.define("ha-control-select", class extends HTMLElement {
  connectedCallback() {
    this.style.cssText = "display:block;height:42px";
  }

  choose(value) {
    if (this.disabled) return;
    this.dispatchEvent(new CustomEvent("value-changed", { detail: { value } }));
  }
});

// Home Assistant's fan and numeric input features: a 42 px block. The
// numeric input feature brings Home Assistant's number buttons, as its
// module does
for (const name of ["fan-preset-modes", "fan-speed", "numeric-input"]) {
  customElements.define(`hui-${name}-card-feature`, class extends HTMLElement {
    connectedCallback() {
      this.style.cssText = "display:block;height:42px";
      if (name === "numeric-input" && !customElements.get("ha-control-number-buttons")) setTimeout(() => window.defineNumberButtons(), 10);
      if (name === "fan-speed" && !customElements.get("ha-control-select")) setTimeout(() => window.defineControlSelect(), 10);
    }
  });
}

// ha-control-number-buttons: Home Assistant's number buttons. press(n) is a
// tap on + (n > 0) or - (n < 0), which sends value-changed as Home Assistant's does
window.defineNumberButtons = () => customElements.get("ha-control-number-buttons") || customElements.define("ha-control-number-buttons", class extends HTMLElement {
  connectedCallback() {
    this.style.cssText = "display:block;height:42px";
  }

  press(n) {
    const value = Math.round((this.value + n * this.step) * 1000) / 1000;
    this.dispatchEvent(new CustomEvent("value-changed", { detail: { value: Math.min(this.max, Math.max(this.min, value)) } }));
  }
});

// ha-input: Home Assistant's input (its number entity row loads it)
window.defineInput = () => customElements.get("ha-input") || customElements.define("ha-input", class extends HTMLElement {});

// hui-light-brightness-card-feature: Home Assistant's light brightness
// feature. As Home Assistant's, its slider (min 1) sends value-changed,
// which the feature keeps to itself and sets the brightness with;
// slide(value) is a slide to that value
customElements.define("hui-light-brightness-card-feature", class extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" }).innerHTML = '<div class="slider" style="height:42px"></div>';
    this._slider = this.shadowRoot.firstElementChild;
    this._slider.min = 1;
    this._slider.addEventListener("value-changed", (ev) => {
      ev.stopPropagation();
      this.hass.callService("light", "turn_on", { entity_id: this.context.entity_id, brightness_pct: ev.detail.value });
    });
  }

  connectedCallback() {
    this.style.cssText = "display:block;height:42px";
  }

  slide(value) {
    this._slider.dispatchEvent(new CustomEvent("value-changed", { bubbles: true, composed: true, detail: { value } }));
  }
});

// ha-state-icon: Home Assistant's state icon, the entity's own icon (shown
// here as the entity_id and state it was given)
customElements.define("ha-state-icon", class extends HTMLElement {
  connectedCallback() {
    Object.assign(this.style, { display: "inline-block", width: "24px", height: "24px" });
  }

  set stateObj(stateObj) {
    this._stateObj = stateObj;
    this.setAttribute("entity", stateObj?.entity_id ?? "");
  }

  get stateObj() {
    return this._stateObj;
  }

  // An icon given in place of the entity's
  set icon(icon) {
    this._icon = icon;
    if (icon) this.setAttribute("icon", icon);
    else this.removeAttribute("icon");
  }

  get icon() {
    return this._icon;
  }
});

// ha-tile-icon: Home Assistant's tile icon (the tile card loads it), with
// its icon in the icon slot. Interactive, a tap sends an action event, as
// Home Assistant's action handler does
customElements.define("ha-tile-icon", class extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" }).innerHTML = `<style>
      :host { display: block; width: 36px; height: 36px; border-radius: 50%; }
    </style><slot></slot><slot name="icon"></slot>`;
    this.addEventListener("click", () => {
      if (this.interactive) this.dispatchEvent(new CustomEvent("action", { bubbles: true, composed: true, detail: { action: "tap" } }));
    });
  }
});

// ha-icon: shows its icon name
customElements.define("ha-icon", class extends HTMLElement {
  connectedCallback() {
    // Only its own size: like Home Assistant's, it keeps what the card sets (such as --spin)
    Object.assign(this.style, { display: "inline-block", width: "22px", height: "22px" });
  }
});

// ha-control-switch: Home Assistant's toggle
customElements.define("ha-control-switch", class extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" }).innerHTML = `<style>
      :host { display: block; height: var(--feature-height, 42px); }
      .switch { position: relative; height: 100%; border-radius: var(--feature-border-radius, 12px); padding: var(--control-switch-padding, 4px); }
      .switch .background { position: absolute; inset: 0; border-radius: inherit; background: #888; opacity: .2; }
      .switch .button { width: 50%; height: 100%; border-radius: 8px; background: #888; }
    </style><div class="switch"><div class="background"></div><div class="button"><ha-svg-icon></ha-svg-icon></div></div>`;
  }
});

// hui-card-feature: one feature, with Home Assistant's properties (feature,
// context, hass, color). The feature's element is made from its type, as
// Home Assistant does, and given hass, the context, the color and its configuration
customElements.define("hui-card-feature", class extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
  }

  // The tile card stand-in sets everything at once
  set setup({ config, hass, entityId }) {
    this.feature = config;
    this.context = { entity_id: entityId };
    this.hass = hass;
  }

  set feature(feature) {
    this._feature = feature;
    this._render();
  }

  get feature() {
    return this._feature;
  }

  set context(context) {
    this._context = context;
    if (this.element) this.element.context = context;
    this._render();
  }

  get context() {
    return this._context;
  }

  set hass(hass) {
    this._hass = hass;
    if (this.element) this.element.hass = hass;
    this._render();
  }

  get hass() {
    return this._hass;
  }

  _render() {
    if (this.element || !this._feature || !this._context || !this._hass) return;
    if (this._feature.type === "toggle") {
      this.shadowRoot.innerHTML = "<ha-control-switch></ha-control-switch>";
      this.element = this.shadowRoot.firstElementChild;
      return;
    }
    const type = this._feature.type;
    const element = document.createElement(type.startsWith("custom:") ? type.slice(7) : `hui-${type}-card-feature`);
    element.setConfig?.(this._feature);
    element.hass = this._hass;
    element.context = this._context;
    element.color = this.color;
    this.element = element;
    this.shadowRoot.replaceChildren(element);
  }
});

// hui-card-features: a group of features
customElements.define("hui-card-features", class extends HTMLElement {
  constructor() {
    super();
    // Home Assistant's styles (hui-card-features): a grid, a second
    // column with a divider before each feature in it, and a last feature
    // alone in its row across both columns (wide)
    this.attachShadow({ mode: "open" }).innerHTML = `<style>
      :host {
        --feature-height: 42px; --feature-columns: 1; --feature-border-radius: var(--ha-card-features-border-radius, 12px);
        --feature-button-spacing: 12px;
        --feature-column-gap: var(--ha-card-feature-column-gap, var(--ha-card-feature-gap, 12px));
        --feature-divider-inset: var(--ha-card-feature-divider-inset, 0px);
        position: relative; width: 100%; display: grid; grid-template-columns: minmax(0, 1fr);
        gap: var(--ha-card-feature-gap, 12px) var(--feature-column-gap); box-sizing: border-box; align-content: space-evenly;
      }
      :host([columns="2"]) { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      :host([columns="2"]) hui-card-feature:not(.wide) { --feature-columns: 2; }
      .wide { grid-column: 1 / -1; }
      .divided {
        box-sizing: border-box; margin-inline-start: calc(-1 * var(--feature-divider-inset));
        padding-inline-start: var(--feature-divider-inset); border-inline-start: var(--ha-card-feature-divider, 1px solid #f0f);
      }
    </style>`;
  }

  set setup({ features, hass, entityId, columns }) {
    if (columns > 1) this.setAttribute("columns", String(columns));
    this.items = features.map((config, index) => {
      const item = document.createElement("hui-card-feature");
      const column = index % columns;
      item.classList.toggle("divided", column > 0);
      item.classList.toggle("wide", column === 0 && index === features.length - 1);
      item.setup = { config, hass, entityId };
      return item;
    });
    this.shadowRoot.append(...this.items);
  }

  set hass(hass) {
    for (const item of this.items ?? []) item.hass = hass;
  }
});

// ha-tile-container: Home Assistant's tile layout, its structure and styles
// as they are (the title row's content, the feature beside it, the features
// below), so the card's layout is measured against the real one
customElements.define("ha-tile-container", class extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" }).innerHTML = `<style>
      :host { height: 100%; width: 100%; display: flex; flex-direction: column; justify-content: space-between; }
      .container { margin: calc(-1 * var(--ha-card-border-width, 1px)); display: flex; flex-direction: column; flex: 1; }
      .row { display: flex; flex-direction: column; flex: 1; min-width: 0; }
      .container.inline .row { flex-direction: row; }
      .content {
        position: relative; display: flex; flex-direction: row; align-items: center; padding: 0 10px;
        min-height: var(--row-height, 56px); flex: 1; min-width: 0; box-sizing: border-box; gap: 10px;
      }
      .vertical { flex-direction: column; text-align: center; justify-content: center; padding: 10px var(--ha-space-2, 8px); }
      .info { display: flex; width: 100%; min-width: 0; }
      .vertical .info, .vertical ::slotted([slot="info"]) { width: 100%; flex: none; }
      ::slotted([slot="icon"]) { position: relative; padding: 6px; margin: -6px; }
      ::slotted([slot="info"]) { position: relative; min-width: 0; box-sizing: border-box; }
      ::slotted([slot="features"]) { padding: 0 var(--ha-space-3, 12px) var(--ha-space-3, 12px) var(--ha-space-3, 12px); }
      .container.inline ::slotted([slot="features-inline"]) {
        width: calc(50% - var(--column-gap, 0px) / 2 - var(--ha-space-3, 12px)); --feature-columns: 2; flex: none;
        padding: 0 var(--ha-space-3, 12px); padding-inline-start: 0;
      }
      .container.inline:not(.has-features-below) ::slotted([slot="features-inline"]),
      .container.inline:not(.fixed-height) ::slotted([slot="features-inline"]) { --feature-height: var(--ha-space-9, 36px); }
      .container.inline.has-features-below ::slotted([slot="features"]) {
        --ha-card-feature-column-gap: calc(var(--column-gap, 0px) + var(--ha-space-3, 12px) * 2);
        --ha-card-feature-divider: 1px solid var(--ha-color-border-neutral-quiet, #888);
        --ha-card-feature-divider-inset: calc(var(--ha-space-3, 12px) + var(--column-gap, 0px) / 2);
      }
    </style><div class="container"><div class="row"><div class="content"><slot name="icon"></slot>
      <div class="info" id="info"><slot name="info"></slot></div></div><slot name="features-inline"></slot></div>
      <slot name="features"></slot></div>`;
  }

  /** featurePosition, vertical and whether features show below, as Home Assistant sets them. */
  set layout({ featurePosition, vertical, below }) {
    const container = this.shadowRoot.querySelector(".container");
    container.classList.toggle("inline", featurePosition === "inline");
    container.classList.toggle("has-features-below", featurePosition === "inline" && below);
    this.shadowRoot.querySelector(".content").classList.toggle("vertical", !!vertical);
  }
});

// hui-tile-card: the tile card, with the options the xTool card relies on,
// in Home Assistant's tile layout (ha-tile-container)
customElements.define("hui-tile-card", class extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this.updateComplete = Promise.resolve();
  }

  static async getConfigElement() {
    return document.createElement("hui-tile-card-editor");
  }

  setConfig(config) {
    this.config = config;
    this.built = false;
    this.render();
  }

  set hass(hass) {
    this._hass = hass;
    this.render();
  }

  get hass() {
    return this._hass;
  }

  render() {
    if (!this.config || !this._hass) return;
    const stateObj = this._hass.states[this.config.entity];
    const picture = this.config.show_entity_picture ? stateObj.attributes.entity_picture : null;
    if (!this.built) {
      this.built = true;
      this.shadowRoot.innerHTML = `<style>
        :host { display: block; height: 100%; }
        ha-card { display: block; height: 100%; box-sizing: border-box; position: relative;
          background: var(--ha-card-background, var(--card-background-color, #222));
          border: 1px solid var(--ha-card-border-color, #444); border-radius: var(--ha-card-border-radius, 12px); }
        ha-tile-icon { display: block; width: 36px; height: 36px; border-radius: 50%; flex: none; }
        img { width: 36px; height: 36px; display: block; border-radius: 50%; }
        ha-tile-info { display: block; color: var(--primary-text-color, #fff); }
        .primary { font-size: 14px; line-height: 20px; font-weight: 500; }
        .secondary { font-size: 12px; line-height: 16px; }
      </style><ha-card><ha-tile-container><ha-tile-icon slot="icon"></ha-tile-icon>
        <ha-tile-info slot="info"><div class="primary">Laser</div><div class="secondary"></div></ha-tile-info></ha-tile-container></ha-card>`;
      // Like the tile card: features below, or with "inline" the first one beside the title
      const features = this.config.features ?? [];
      // Home Assistant's computeCardFeatureLayout: with "inline" the first beside the title, the rest below in up to two columns
      const inline = this.config.features_position === "inline";
      const beside = inline ? features.slice(0, 1) : [];
      const below = inline ? features.slice(1) : features;
      const container = this.shadowRoot.querySelector("ha-tile-container");
      container.layout = { featurePosition: this.config.features_position, vertical: this.config.vertical, below: below.length > 0 };
      this.groups = [];
      for (const [list, slot] of [[beside, "features-inline"], [below, "features"]]) {
        if (!list.length) continue;
        const group = document.createElement("hui-card-features");
        group.slot = slot;
        group.setup = { features: list, hass: this._hass, entityId: this.config.entity, columns: slot === "features" && inline ? Math.min(list.length, 2) : 1 };
        container.append(group);
        this.groups.push(group);
      }
    }
    this.shadowRoot.querySelector("ha-tile-icon").innerHTML = picture ? `<img src="${picture}">` : "icon";
    // The state content: the state and the attributes chosen
    const content = [].concat(this.config.state_content ?? ["state"]);
    this.shadowRoot.querySelector("ha-tile-info .secondary").textContent =
      content.map((name) => (name === "state" ? stateObj.state : stateObj.attributes[name])).filter(Boolean).join(" · ");
    for (const group of this.groups ?? []) group.hass = this._hass;
  }

  // Home Assistant's: a row for the title (two when vertical) and one for each feature below
  getGridOptions() {
    const features = this.config?.features ?? [];
    const inline = this.config?.features_position === "inline";
    const below = inline ? features.length - 1 : features.length;
    const rows = 1 + Math.ceil(below / (inline ? Math.max(Math.min(below, 2), 1) : 1)) + (this.config?.vertical ? 1 : 0);
    return { columns: 6, rows, min_columns: this.config?.vertical ? 3 : features.length && this.config?.features_position === "inline" ? 12 : 6, min_rows: rows };
  }
});

// hui-tile-card-editor: the tile card's editor, with its form layout in _schema
customElements.define("hui-tile-card-editor", class extends HTMLElement {
  constructor() {
    super();
    this._schema = () => [
      { name: "entity", selector: { entity: {} } },
      {
        name: "content", type: "expandable", flatten: true, schema: [
          { name: "name", selector: { entity_name: {} } },
          { name: "", type: "grid", schema: [{ name: "icon" }, { name: "color" }, { name: "show_entity_picture" }, { name: "hide_state" }] },
        ],
      },
    ];
  }

  // Like Home Assistant's, it refuses options it does not know
  setConfig(config) {
    const known = ["type", "view_layout", "layout_options", "grid_options", "visibility", "entity", "name", "icon", "color",
      "show_entity_picture", "hide_state", "state_content", "vertical", "tap_action", "hold_action", "double_tap_action",
      "icon_tap_action", "icon_hold_action", "icon_double_tap_action", "features", "features_position", "time_format"];
    const unknown = Object.keys(config).find((key) => !known.includes(key));
    if (unknown) throw new Error(`At path: ${unknown} -- Expected a value of type \`never\``);
    this.config = config;
    this.schemaNames = JSON.stringify(this._schema());
  }
});

// ha-form and ha-expansion-panel: hold what they are given
customElements.define("ha-form", class extends HTMLElement {});
customElements.define("ha-expansion-panel", class extends HTMLElement {});

window.cardHelperCalls = [];
window.loadCardHelpers = async () => ({
  createCardElement: (config) => {
    window.cardHelperCalls.push(config);
    // A picture card brings hui-image with it, as in Home Assistant
    if (config.type === "picture-entity" && !customElements.get("hui-image")) setTimeout(() => window.defineHuiImage(), 10);
    return document.createElement(config.type === "tile" ? "hui-tile-card" : "div");
  },
  // An entity row: a number row brings Home Assistant's input with it
  createRowElement: (config) => {
    window.cardHelperCalls.push({ row: config });
    if (!customElements.get("ha-input")) setTimeout(() => window.defineInput(), 10);
    return document.createElement("div");
  },
});

// Home Assistant's action handling (its action mixin and handle-action): a
// hass-action with a confirmation waits for an answer (window.confirming,
// answered with window.confirming.answer(true or false)); one without is
// performed at once, with the hass of the element that sent it
window.actions = [];
window.confirming = null;
document.addEventListener("hass-action", (ev) => {
  const action = ev.detail.config.tap_action;
  const hass = ev.composedPath()[0]._hass;
  window.actions.push(ev.detail);
  const perform = () => {
    const [domain, service] = action.perform_action.split(".");
    hass.callService(domain, service, action.data, action.target);
  };
  if (!action.confirmation) {
    perform();
    return;
  }
  window.confirming = {
    ...action.confirmation,
    answer: (ok) => {
      window.confirming = null;
      if (ok) perform();
    },
  };
});
