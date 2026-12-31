/**
 * The xTool card's devices for its test pages, as the integration registers
 * them: an F2 Ultra UV (WS-V2, no progress sensor), with each camera and its
 * settings on its own device and a SafetyPro IF2 2.0 on an accessory device,
 * and a P2 with a progress sensor.
 */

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

const xtool = (model, entities, via) => ({ name: model, model: `xTool ${model}`, via, platform: "xtool", entities });
const DEVICES = {
  dev_f2: xtool("F2 Ultra UV", F2),
  dev_f2_main: xtool("F2 Ultra UV Main camera", F2_MAIN_CAMERA, "dev_f2"),
  dev_f2_deep: xtool("F2 Ultra UV Deep camera", F2_DEEP_CAMERA, "dev_f2"),
  dev_if2: xtool("SafetyPro IF2 2.0", IF2, "dev_f2"),
  dev_p2: xtool("P2", P2),
  dev_p2_overview: xtool("P2 Overview camera", P2_OVERVIEW_CAMERA, "dev_p2"),
  dev_p2_close: xtool("P2 Close camera", P2_CLOSE_CAMERA, "dev_p2"),
  // A camera from another integration (the Cameras feature's additional camera)
  dev_garage: { name: "Garage", platform: "generic", entities: [
    ["camera.garage", undefined, "idle", { friendly_name: "Garage", access_token: "g", entity_picture: "/api/camera_proxy/camera.garage?token=g" }],
    ["number.garage_exposure", undefined, "50", { friendly_name: "Garage exposure", min: 0, max: 100, step: 1 }],
  ] },
};

// The integration's entity icons (its icons.json) for the stand-in entities
const ICONS = {
  light: {
    fill_light_1: { default: "mdi:light-recessed" },
    fill_light_2: { default: "mdi:page-layout-sidebar-right" },
    fill_light_3: { default: "mdi:page-layout-sidebar-left" },
  },
};

/** Home Assistant's hass object with these devices. changes: { entity_id: state or { state, attributes } }. */
window.makeHass = (changes = {}) => {
  const hass = makeHassFrom(DEVICES, {}, { names: NAMES });
  for (const [id, category] of Object.entries(CATEGORIES)) hass.entities[id].entity_category = category;
  // The integration's icon translations, as Home Assistant sends them to its frontend
  hass.callWS = (message) =>
    message.type === "frontend/get_icons" && message.category === "entity" && message.integration === "xtool"
      ? Promise.resolve({ resources: { xtool: ICONS } })
      : Promise.reject(new Error(`callWS stand-in: ${JSON.stringify(message)}`));
  // The changes go into this hass (the shared changed() makes a new one)
  for (const [entityId, change] of Object.entries(changes)) {
    const next = typeof change === "string" ? { state: change } : change;
    const before = hass.states[entityId];
    hass.states[entityId] = { ...before, ...next, attributes: { ...before.attributes, ...(next.attributes ?? {}) } };
  }
  return hass;
};
