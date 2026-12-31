// The card's options: their defaults, the tile card's configuration made
// from them, and the configuration as the editor saves it.
import { DOMAIN, ENABLED_COLOR } from "../const";
import {
  cardLoadOption, checkGroup, checkInteractions, checkOptions, connectionBadgeOption, doesAny, domainOf, featuresIn, featuresStyleOption, groupOf,
  inCompact, isGroup, minimalInteractions, minimalOptions, minimalTile, optionsOf, same, VIEW_ACTIONS, VIEW_DEFAULTS, withCardActions,
  type Config, type HomeAssistant, type Interactions, type OptionGroups, type View,
} from "@gizmogoody/card-package";
import { fitsBesideTitle, minimalFeatures } from "../features";
import { SAFETY_CHECKS } from "../machine/controls";
import { deviceOf } from "../machine/device";
import { checkOverlayStyles, ownStyles } from "../machine/overlays";
import { ROLES } from "../machine/roles";
import { DEFAULT_REFLECTIONS, LOOKS, STYLES } from "./looks";

// The parts the card reports as attributes for the tile card's State
// content: [attribute, role, text when on, text when off, the role read
// when the device does not have the first]
export const PART_ATTRIBUTES: [string, string, string, string, string?][] = [
  ["exhaust", "exhaust_running", "Exhaust running", "Exhaust off", "exhaust_fan"],
  ["red_dot", "red_dot", "Red dot on", "Red dot off"],
  ["power", "power", "Power on", "Power off"],
  ["buzzer_reminders", "buzzer", "Buzzer on", "Buzzer off"],
  ["device_sleep", "device_sleep", "Sleep on", "Sleep off"],
  ["access_control", "access_control", "Access control on", "Access control off"],
  ["safety_key", "safety_key", "Safety key in", "Safety key out"],
  ["if2_buzzer", "if2_buzzer", "IF2 buzzer on", "IF2 buzzer off"],
];

// The attributes the card adds for the tile card's State content, with
// examples the editor shows so they can be chosen at any time
export const JOB_ATTRIBUTES: Record<string, string> = {
  progress: "42 %", elapsed: "12:08", job_time: "18:52",
  ...Object.fromEntries(PART_ATTRIBUTES.map(([name, , on]) => [name, on])),
};

// The diagnostic entities State content offers, besides the laser's sensors
const DIAGNOSTIC_STATE_CONTENT = ["wifi_signal", "working_time", "last_job_time", "firmware", "cpu_temp"];

/**
 * The laser's own sensors and binary sensors, and the diagnostic entities
 * above, as attributes for the tile card's State content: {translation key:
 * the state as Home Assistant shows it}. The card's own entity and the parts
 * PART_ATTRIBUTES reports are left out. Unknown and unavailable states are
 * left out unless all is true (the editor offers every one).
 */
export function sensorAttributes(hass: HomeAssistant, entityId: string, all = false): Record<string, string> {
  const device = deviceOf(hass, entityId);
  if (!device.id) return {};
  const own = hass.entities![entityId].translation_key;
  const parts = PART_ATTRIBUTES.flatMap(([, role]) => ROLES[role]?.keys ?? []);
  const out: Record<string, string> = {};
  for (const e of device.entities) {
    const key = e.translation_key, domain = domainOf(e.entity_id);
    if (!key || key === own || parts.includes(key) || key in out) continue;
    const category = (e as Config).entity_category;
    const wanted = domain === "update"
      ? DIAGNOSTIC_STATE_CONTENT.includes(key)
      : ["sensor", "binary_sensor"].includes(domain) && (!category || DIAGNOSTIC_STATE_CONTENT.includes(key));
    const stateObj = wanted ? hass.states[e.entity_id] : undefined;
    if (!stateObj) continue;
    const known = !["unknown", "unavailable"].includes(stateObj.state);
    if (!known && !all) continue;
    // A firmware update entity shows its installed version
    const version = domain === "update" ? stateObj.attributes.installed_version : undefined;
    if (domain === "update" && !version && !all) continue;
    out[key] = version ?? hass.formatEntityState(stateObj);
  }
  return out;
}

// Each status the status badge can show: [id, label, whether a laser has
// what it shows (its roles)]. Alarm reads the Status entity too, so every
// laser has it. Unavailable is the connection badge's
const STATUS_BADGES: [string, string, (roles: Record<string, string>) => boolean][] = [
  ["alarm", "Alarm or fire warning", () => true],
  ["safety_key", "Safety key removed", (roles) => !!roles.safety_key],
  ["lid", "Lid open", (roles) => !!roles.lid],
  ["safety_checks", "A safety check is off", (roles) => SAFETY_CHECKS.some((role) => roles[role] && domainOf(roles[role]) === "switch")],
  ["firmware", "Firmware update available", (roles) => !!roles.firmware],
];
const DEFAULT_STATUS_BADGES = ["alarm", "safety_key", "lid", "safety_checks"];

/** The statuses this laser has for its status badge, in the editor's order. */
export const statusBadgesOf = (hass: HomeAssistant | undefined, entityId?: string): [string, string][] => {
  const { roles } = deviceOf(hass, entityId);
  return STATUS_BADGES.filter(([, , has]) => has(roles)).map(([id, label]) => [id, label]);
};

/** The status badge's default statuses, of those this laser has. */
export const defaultStatusBadges = (hass: HomeAssistant | undefined, entityId?: string): string[] =>
  DEFAULT_STATUS_BADGES.filter((id) => statusBadgesOf(hass, entityId).some(([badge]) => badge === id));

export const EDGES: [string, string][] = [["none", "None"], ["top", "Top"], ["bottom", "Bottom"], ["left", "Left"], ["right", "Right"], ["around", "Around the card"]];
export const DIRECTIONS: [string, string][] = [["clockwise", "Clockwise"], ["counterclockwise", "Counterclockwise"]];
export const SHOW_WHILE: [string, string][] = [["processing", "Processing"], ["paused", "Paused"], ["framing", "Framing"], ["finished", "Finished"], ["error", "Error"]];
export const PROGRESS_DEFAULTS: Config = {
  edge: "top", thickness: 4, starts_at: 0, ends_at: 100, direction: "clockwise", color: "state",
  show_percentage: false, show_while: ["processing", "paused"],
};
// Which way a bar fills, by edge and direction: clockwise runs around the card
export const BAR_DIRECTION: Record<string, Record<string, string>> = {
  top: { clockwise: "to right", counterclockwise: "to left" },
  bottom: { clockwise: "to left", counterclockwise: "to right" },
  left: { clockwise: "to top", counterclockwise: "to bottom" },
  right: { clockwise: "to bottom", counterclockwise: "to top" },
};
export const TRACK = "var(--disabled-color, rgba(127, 127, 127, .35))";

// Where the badges sit, as a share of the picture's radius (the same spacing as the SVS card's)
export const BADGE_RING = 16.7 / 20;

export const progressOptions = (config?: Config): Config => ({ ...PROGRESS_DEFAULTS, ...(config?.progress_edge ?? {}) });

/** The card's style: the model chosen, else the laser's own (none until Home Assistant is known). */
export const styleOf = (config: Config | undefined, hass?: HomeAssistant): string =>
  groupOf(config, "style").model ?? (hass ? deviceOf(hass, config?.entity).profile.style : "none");

// Options this card adds to the tile card's
export const OWN_KEYS = ["style", "features_options", "badges", "status_light", "progress_edge", "views", "overlay_styles"];

// The views the card changes to when the laser turns on (views.laser_on) and off (views.laser_off)
export const LASER_ON: [string, string][] = [["none", "Do nothing"], ["compact", "Compact"], ["expanded", "Expanded"]];
export const LASER_OFF: [string, string][] = [["none", "Do nothing"], ["compact", "Compact"], ["collapsed", "Collapsed"]];

/** The card's own actions for the interactions: its views. Tap shows Compact and double tap Expanded by default. */
export const INTERACTIONS: Interactions = { actions: VIEW_ACTIONS, defaults: VIEW_DEFAULTS };

/**
 * The card's own groups of options: the values each takes, its default, and
 * when it does anything. hass gives the laser, for the defaults that depend
 * on it; without it, every option does something.
 */
export function cardGroups(hass?: HomeAssistant): OptionGroups {
  const look = (c: Config) => LOOKS[styleOf(c, hass)];
  const styled = (c: Config) => !hass || !!look(c);
  const inline = (c: Config) => (c.features_position ?? DEFAULT_FEATURES_POSITION) === "inline";
  return {
    style: {
      model: { choices: STYLES, ...(hass ? { default: (c: Config) => styleOf({ entity: c.entity }, hass) } : {}) },
      // A model without a window has no reflections
      reflections: { type: "number", default: DEFAULT_REFLECTIONS, needs: (c) => !hass || !!look(c)?.glare },
    },
    features_options: {
      title_row: { type: "boolean", default: false, needs: inline },
      last_full_width: { type: "boolean", default: true, needs: inline },
      style: { ...featuresStyleOption, needs: styled },
      enabled_color: { type: "text", default: ENABLED_COLOR },
    },
    badges: {
      status: {
        choices: STATUS_BADGES.map(([id, label]) => [id, label] as const), list: true,
        default: hass ? (c: Config) => defaultStatusBadges(hass, c.entity) : DEFAULT_STATUS_BADGES,
      },
      connection: connectionBadgeOption,
    },
    views: {
      card_load: cardLoadOption,
      laser_on: { choices: LASER_ON, default: "compact" },
      laser_off: { choices: LASER_OFF, default: "collapsed" },
    },
  };
}

export const styleOptions = (config?: Config, hass?: HomeAssistant): Config => optionsOf(config, "style", cardGroups(hass));
export const featuresOptions = (config?: Config): Config => optionsOf(config, "features_options", cardGroups());
export const badgeOptions = (config?: Config, hass?: HomeAssistant): Config => optionsOf(config, "badges", cardGroups(hass));
export const viewOptions = (config?: Config): Config => optionsOf(config, "views", cardGroups());

/** Whether a tap, or another interaction, can change the card's view. */
export const viewChanges = (config?: Config): boolean => doesAny(config, Object.keys(VIEW_ACTIONS), INTERACTIONS);

/** Whether the card can show Compact, by an interaction or the laser's power, while no feature is chosen for it. */
export function compactEmpty(config: Config): boolean {
  const { laser_on, laser_off } = viewOptions(config);
  const opens = doesAny(config, ["view-compact", "view-cycle"], INTERACTIONS) || laser_on === "compact" || laser_off === "compact";
  return opens && !(Array.isArray(config.features) && config.features.some(inCompact));
}

/** Check the card's own options; a wrong one throws, naming what it can be. */
export function checkConfig(config: Config): void {
  if (!config?.entity) throw new Error("Choose an xTool entity, such as the laser's Status sensor");
  checkOptions(config, cardGroups());
  checkInteractions(config, INTERACTIONS);
  checkGroup({ status_light: config.status_light }, { status_light: { type: "boolean" } });
  checkOverlayStyles(config.overlay_styles);
  if (config.progress_edge !== undefined && !isGroup(config.progress_edge)) {
    throw new Error("progress_edge must be a set of options, such as edge: top");
  }
  const edge = progressOptions(config).edge;
  if (!EDGES.some(([id]) => id === edge)) throw new Error(`Unknown progress edge: ${edge}`);
}

// The card's defaults for the tile card's options it sets otherwise
export const DEFAULT_FEATURES_POSITION = "inline";
// The laser's name (its device's), not the Status sensor's
const DEFAULT_NAME = { type: "device" };

/**
 * The State content shown unless one is chosen: the state, the engraving
 * lens (for a laser that has one) and the time the job has run.
 */
function defaultStateContent(hass: HomeAssistant | undefined, entity?: string): string[] {
  return ["state", ...(deviceOf(hass, entity).roles.engraving_lens ? ["engraving_lens"] : []), "elapsed"];
}

/** The tile card's own options (as its editor shows them), with the card's defaults. */
export function tileConfig(config: Config, hass?: HomeAssistant): Config {
  const tile: Config = { ...config, type: "tile", show_entity_picture: true };
  for (const key of OWN_KEYS) delete tile[key];
  tile.features_position ??= DEFAULT_FEATURES_POSITION;
  tile.name ??= DEFAULT_NAME;
  tile.state_content ??= defaultStateContent(hass, config.entity);
  return tile;
}

/**
 * The tile card inside the card: the card's own actions are passed on as
 * actions the card handles, and only the features of the view are passed on.
 * With the features inline and features_options.title_row on, the first of
 * them sits beside the title, also in Collapsed. Otherwise, and for a
 * feature that does not fit there, every feature goes below the title (the
 * card arranges them there in two columns, see its _placeFeatures).
 */
export function innerTileConfig(config: Config, view: View, hass?: HomeAssistant): Config {
  const tile = withCardActions(tileConfig(config, hass), config, INTERACTIONS);
  const features: Config[] = Array.isArray(config.features) ? config.features : [];
  const shown = view === "collapsed" ? features.slice(0, 1) : featuresIn(view, features);
  const inline = tile.features_position === "inline";
  const beside = inline && featuresOptions(config).title_row && shown.length > 0 && fitsBesideTitle(shown[0]);
  if (inline && !beside) tile.features_position = "bottom";
  tile.features = view === "collapsed" && !beside ? [] : shown;
  return tile;
}

// The view of each laser's card in the editor's preview, while the editor is
// open: Home Assistant can make the preview card anew for a change, which
// keeps what was shown. A new editor starts expanded.
export const PREVIEW_VIEW = new Map<string, View>();

/** A laser device's Status sensor. */
export function laserStatus(hass: HomeAssistant | undefined, device?: string): string | undefined {
  return Object.values(hass?.entities ?? {})
    .find((e) => e.device_id === device && e.platform === DOMAIN && e.translation_key === "status")?.entity_id;
}

/** Every xTool laser's status sensor. */
export function xtoolStatusSensors(hass: HomeAssistant | undefined): string[] {
  return Object.values(hass?.entities ?? {})
    .filter((e) => e.platform === DOMAIN && e.translation_key === "status")
    .map((e) => e.entity_id)
    .sort();
}

/**
 * The configuration as the editor saves it: every option at its default left
 * out (the card applies the default), and the options that matter only for
 * a style left out without one.
 */
export function minimal(config: Config, hass?: HomeAssistant): Config {
  // A color left empty is no color: the default applies
  const given = groupOf(config, "features_options").enabled_color === ""
    ? { ...config, features_options: { ...config.features_options, enabled_color: undefined } } : config;
  const c = minimalOptions(given, cardGroups(hass));
  if (c.status_light !== false) delete c.status_light;
  if (c.progress_edge && typeof c.progress_edge === "object") {
    const edge = Object.fromEntries(Object.entries(c.progress_edge).filter(([key, value]) => !same(value, PROGRESS_DEFAULTS[key])));
    if (Object.keys(edge).length) c.progress_edge = edge;
    else delete c.progress_edge;
  }
  if (hass && Array.isArray(c.features)) c.features = minimalFeatures(c.features, hass, c.entity);
  const styles = ownStyles(c.overlay_styles);
  if (styles) c.overlay_styles = styles;
  else delete c.overlay_styles;
  return minimalTile(minimalInteractions(c, INTERACTIONS), {
    features_position: DEFAULT_FEATURES_POSITION, name: DEFAULT_NAME,
    ...(hass ? { state_content: defaultStateContent(hass, c.entity) } : {}),
  });
}

/** hass with the card's entity carrying example job attributes and its sensors, so State content can offer them. */
export function withJobAttributes(hass: HomeAssistant, entityId?: string): HomeAssistant {
  const stateObj = entityId ? hass?.states[entityId] : undefined;
  if (!stateObj) return hass;
  const attributes = { ...JOB_ATTRIBUTES, ...sensorAttributes(hass, entityId!, true), ...stateObj.attributes };
  return { ...hass, states: { ...hass.states, [entityId!]: { ...stateObj, attributes } } };
}
