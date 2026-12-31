// Cameras: a camera, with keys to switch between the laser's cameras. The
// picture is Home Assistant's own hui-image, the element its picture cards
// show a camera with: snapshots it refreshes itself (Auto), or the camera's
// live stream (Live), filling its box (cover), so a crop can neither
// collapse nor stretch it. Home Assistant loads hui-image with its picture
// cards; the card asks the card helpers for one, as it does for the tile card.
import { html, render, unsafeCSS, type CSSResultGroup, type TemplateResult } from "lit";
import { DOMAIN, ENABLED, TIME_FORMATS } from "../const";
import {
  adopt, checkGroup, entityName, fire, hideFeature, menuField, sheetOf, showField, type Config, type HomeAssistant, type OptionGroup,
} from "@gizmogoody/card-package";
import { controlOf, CONTROLS, type Control } from "../machine/controls";
import { changedFor, deviceOf, phaseNow, type Camera, type Device } from "../machine/device";
import { lookColor, lookKind, lookName, lookOf } from "../machine/overlays";
import { CROP_ROLES } from "../machine/roles";
import { cardOf, XtoolFeature, type FeatureForm } from "./base";
import { HOLD_TIME, PENDING_TARGETS, TAP_SLOP, TARGETS } from "./field";
import { keyOf, shows, type Item } from "./keys";
import { ITEM_MIN, nameItem } from "./rows";
import { dimmable, inputOf, LightRow, lightPart, lightPartName, lightParts, OFF_AT_MINIMUM, showSlides, slideOf } from "./slides";
import { FEATURE_CSS, LIGHT_CSS } from "./styles";

const CAMERA_VIEWS: [string, string][] = [["auto", "Auto"], ["live", "Live"]];
/** A Camera view menu (the laser's cameras', or the additional camera's). */
const viewField = (name: string, chosen: unknown, lead: string): Config => menuField({
  name, label: "Camera view", choices: CAMERA_VIEWS, chosen, lead,
  help: { auto: "Auto: snapshots that Home Assistant refreshes.", live: "Live: the camera's stream." },
});
// The additional camera's settings (additional_camera)
const ADDITIONAL_GROUP: OptionGroup = { entity: { type: "text" }, exposure: { type: "text" }, view: { choices: CAMERA_VIEWS, default: "auto" } };

// The Crop selector's choices that every camera with crop numbers has: the
// camera's whole picture, and a crop of its own marked on the picture
const UNCROPPED = "uncropped";
const CUSTOM = "custom";
// The longest the picture waits for a crop sent, should no picture of it arrive (ms)
const CROP_WAIT = 30000;
// Each camera's custom crop, by its entity (mm): Custom brings it back. It
// lasts in this browser until the page is reloaded, and is learned again
// from the camera whenever it shows a custom crop
const CUSTOM_CROPS = new Map<string, Crop>();
// A custom crop's picture takes the crop's shape, from square to 21:9 (or
// the camera's own uncropped shape beyond them), as in the Prusa Connect
// card; with Keep camera aspect ratio, the camera's own shape
const SQUARE = 1;
const WIDEST = 21 / 9;
/** The shape (width / height) a crop of this shape shows in, on a camera of this uncropped shape. */
function cropAspect(crop: number, camera: number, keep: boolean): number {
  return keep ? camera : Math.min(Math.max(WIDEST, camera), Math.max(Math.min(SQUARE, camera), crop));
}
// The additional camera's id in the feature's options (camera: additional)
const ADDITIONAL = "additional";

/** The additional camera's settings (additional_camera: entity, exposure, view), or undefined. */
function additionalOf(config?: Config): { entity?: string; exposure?: string; view?: "auto" | "live" } | undefined {
  const extra = config?.additional_camera;
  if (!extra || typeof extra !== "object") return undefined;
  const text = (value: unknown) => (typeof value === "string" && value ? value : undefined);
  return { entity: text(extra.entity), exposure: text(extra.exposure), view: extra.view === "live" ? "live" : extra.view === "auto" ? "auto" : undefined };
}
// The additional camera's crop zooms only the picture inside Home
// Assistant's image (its snapshot, or its live stream), not its loading
// spinner, by the transform the card sets in --xtool-zoom (see _applyZoom)
const ZOOM_SHEET = sheetOf(`img, ha-camera-stream { transform: var(--xtool-zoom, none); transform-origin: 0 0; }`);

// The camera's controls that are Home Assistant's own features (and the
// close camera's light), among its keys: each only for a camera that has
// it, while that camera is shown
const CAMERA_INPUTS = ["mode", "crop", "exposure", ...lightParts("fill_light_close")];
// The camera's settings that are keys or fields, each only for a camera that
// has it, while that camera is shown: the deep camera's perspective, and the
// overview camera's thickness or distance and Measure (the P2's)
const CAMERA_SETTINGS = ["perspective", "thickness_or_distance", "measure_thickness_or_distance"];
// Controls chosen as one in the camera and kept side by side: the thickness
// or distance with Measure. The close fill light and its slider are chosen
// each on its own, and share a cell when both are chosen.
const CAMERA_PARTNERS: Record<string, string[]> = {
  thickness_or_distance: ["measure_thickness_or_distance"],
};
// The Crop selector: the camera's crop presets (the P2's), or Uncropped
// (the F2 Ultra UV's), and Custom
const CROP = "crop";

// How a camera crops: its crop preset select and uncropped crop (the
// laser's cameras crop at the camera), or zoom (the additional camera's
// picture is cropped by the card)
type CameraCrop = { select?: string; uncropped?: Crop; zoom?: boolean };

// The additional camera's custom crop, by its entity (shares of the
// picture's box), and the ones with Custom chosen: kept in this browser
// until the page is reloaded, as the Prusa Connect card keeps its crops
interface Share { x: number; y: number; w: number; h: number }
// (with the camera's uncropped shape, width / height, when it was marked)
const ZOOMS = new Map<string, { share: Share; camera: number }>();
const ZOOMED = new Set<string>();
// The smallest custom crop, as a share of the picture's box
const MIN_SHARE = 0.02;

/**
 * The part of an area that shows for a crop in a box of a shape (width
 * over height, in the area's units): the whole crop, widened or heightened
 * to the box's shape, centered on the crop as far as the area reaches
 * (never more than the area: then the crop loses a little at its sides).
 */
function shownArea(crop: Share, shape: number, area: Share = { x: 0, y: 0, w: 1, h: 1 }): Share {
  let w = crop.w / crop.h > shape ? crop.w : crop.h * shape;
  let h = w / shape;
  const over = Math.max(w / area.w, h / area.h);
  if (over > 1) [w, h] = [w / over, h / over];
  const start = (from: number, length: number, size: number, low: number, room: number) =>
    Math.min(low + room - size, Math.max(low, from + length / 2 - size / 2));
  return { x: start(crop.x, crop.w, w, area.x, area.w), y: start(crop.y, crop.h, h, area.y, area.h), w, h };
}

/**
 * A camera's crop, when it has the four crop numbers: its crop preset
 * select (the P2's), and the crop that shows its uncropped picture (the
 * model's crop reset). A camera without either has no Crop selector.
 */
function cropOf(profile: Device["profile"], camera: Camera): CameraCrop | undefined {
  // The additional camera: the card crops its picture itself (see _applyZoom)
  if (camera.additional) return { zoom: true };
  if (!CROP_ROLES.every((role) => camera.settings[role])) return undefined;
  const select = camera.settings.crop, uncropped = profile.cropReset[camera.key];
  return select || uncropped ? { select, uncropped } : undefined;
}

const unitOf = (id: string): string => Object.keys(CAMERA_PARTNERS).find((key) => CAMERA_PARTNERS[key].includes(id)) ?? id;
const PARTNERED = Object.values(CAMERA_PARTNERS).flat();

interface View { x: number; y: number; width: number; height: number }
interface Place { left: number; top: number }
type Crop = { width: number; height: number; center_x: number; center_y: number };
type Image = HTMLElement & {
  hass?: HomeAssistant; entity?: string; cameraImage?: string; cameraView?: string; fitMode?: string;
  updateComplete?: Promise<unknown>;
};

const CAMERA_CSS = `
  .shot {
    position: relative; display: block; width: 100%; padding: 0; border: 0; cursor: pointer;
    border-radius: var(--feature-border-radius, 12px); overflow: hidden; background: #111;
    margin-bottom: var(--ha-card-feature-gap, 12px);
  }
  .shot hui-image { display: block; }
  /* A zoomed crop: the box takes the crop's shape, and the picture is centered in it */
  .shot.zoomed { display: flex; flex-direction: column; justify-content: center; }
  .shot.zoomed hui-image { flex: none; width: 100%; }
  .shot.cropping { cursor: crosshair; }
  .slide.select ha-control-select-menu {
    box-sizing: border-box; display: block; width: 100%; min-width: 0;
    --control-select-menu-height: var(--feature-height, 42px);
    --control-select-menu-border-radius: var(--feature-border-radius, 12px);
    --control-select-menu-focus-color: var(--feature-color, ${ENABLED});
    line-height: var(--ha-line-height-condensed, 1.2);
  }
  .shot .area {
    position: absolute; pointer-events: none; box-sizing: border-box;
    border: 2px solid ${ENABLED}; box-shadow: 0 0 0 1px rgba(0, 0, 0, .6), 0 0 0 100vmax rgba(0, 0, 0, .35);
  }
  .shot .area[hidden], .shot .corner[hidden] { display: none; }
  .shot .corner {
    position: absolute; width: 10px; height: 10px; margin: -5px 0 0 -5px; border-radius: 50%; pointer-events: none;
    background: ${ENABLED}; box-shadow: 0 0 0 2px #fff, 0 0 0 3px rgba(0, 0, 0, .6);
  }
  .shot .hint {
    position: absolute; left: 0; right: 0; top: 0; padding: 6px 12px 16px; text-align: start; pointer-events: none;
    font-size: var(--ha-font-size-s, 12px); color: #fff; text-shadow: 0 1px 2px rgba(0, 0, 0, .9);
    background: linear-gradient(to bottom, rgba(0, 0, 0, .6), rgba(0, 0, 0, 0));
  }
  .shot .hint:empty { display: none; }
  .shot .time {
    position: absolute; left: 0; right: 0; bottom: 0; padding: 16px 12px 6px; text-align: start; pointer-events: none;
    font-size: var(--ha-font-size-s, 12px); color: #fff; text-shadow: 0 1px 2px rgba(0, 0, 0, .9);
    background: linear-gradient(to top, rgba(0, 0, 0, .6), rgba(0, 0, 0, 0));
  }
  .shot .time:empty { display: none; }
  .shot { touch-action: manipulation; -webkit-touch-callout: none; user-select: none; -webkit-user-select: none; }
  /* Where the laser goes: a dashed line from where it is to the target */
  .shot .target { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; overflow: visible; }
  .shot .target line, .shot .target circle { fill: none; stroke: var(--target-color, ${ENABLED}); stroke-width: 2; vector-effect: non-scaling-stroke; }
  .shot .target .path { stroke-dasharray: 6 5; }
  .shot .target .now { fill: var(--target-color, ${ENABLED}); }
  /* The overlays the card draws (see _drawLooks) */
  .shot .looks { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; overflow: hidden; }
  .shot .looks * { fill: none; vector-effect: non-scaling-stroke; stroke-linecap: round; }
  .shot .looks .label {
    fill: #fff; stroke: rgba(0, 0, 0, .85); stroke-width: 3px; paint-order: stroke; text-anchor: middle;
    font-size: var(--ha-font-size-s, 12px); font-weight: bold;
  }
  .shot .marks { position: absolute; inset: 0; pointer-events: none; overflow: hidden; }
  .shot .marks ha-icon { position: absolute; transform: translate(-50%, -50%); display: flex; filter: drop-shadow(0 0 1px rgba(0, 0, 0, .9)); }
  .row:empty { display: none; }
  /* The controls below the picture, in cells of two columns (see _layout),
     as far apart as Home Assistant's feature grid sets features: its column
     gap, which it hands its features as --feature-column-gap */
  .row.sections {
    display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); height: auto;
    row-gap: var(--ha-card-feature-gap, 12px);
    column-gap: var(--feature-column-gap, var(--ha-card-feature-column-gap, var(--ha-card-feature-gap, 12px)));
  }
  .sections > .line { min-width: 0; }
  .sections > .line.whole { grid-column: 1 / -1; }
  .sections > .line.first { grid-column-start: 1; }
  /* Every camera's controls in the top row: each half narrows its items rather than dropping any */
  .sections > .line.squeeze > *, .sections > .line.squeeze > .group > * { min-width: 0 !important; }
  /* Within a cell, keys are as far apart as in any feature */
  .sections > .line { column-gap: var(--feature-button-spacing, 12px); }
  .line > *, .line > .group > * { height: var(--feature-height, 42px); }
`;

export class XtoolCameras extends XtoolFeature {
  static override label = "Cameras";
  static override pickerName = "xTool cameras";
  // The keys to switch cameras (one for each, or one that steps to the
  // next), the camera's settings and its inputs; all but the camera toggle
  // by default
  static override controls = ["camera_buttons", "camera_toggle", ...CAMERA_SETTINGS, ...CAMERA_INPUTS];
  static override defaults = ["camera_buttons", ...CAMERA_SETTINGS, ...CAMERA_INPUTS];
  static override form = { label: "Controls", options: [OFF_AT_MINIMUM] };
  static override styles: CSSResultGroup = unsafeCSS(`${FEATURE_CSS}\n${CAMERA_CSS}\n${LIGHT_CSS}`);

  static override supports(device: Device): boolean {
    return device.cameras.length > 0;
  }

  /**
   * The cameras the feature switches between: the laser's, then the
   * additional camera (a camera from another integration), when one is set.
   */
  static camerasOf(device: Device, hass: HomeAssistant | undefined, config?: Config): Camera[] {
    const extra = additionalOf(config);
    const entityId = extra?.entity;
    if (!entityId?.startsWith("camera.") || device.cameras.some((c) => c.entityId === entityId)) return device.cameras;
    const label = entityName(hass, entityId) ?? "Camera";
    // Its exposure: the entity Exposure changes while it is shown
    const settings: Record<string, string> = extra?.exposure ? { exposure: extra.exposure } : {};
    return [...device.cameras, { entityId, key: ADDITIONAL, id: ADDITIONAL, label, settings, overlays: [], additional: true }];
  }

  /** What the cameras offer, in order, each setting named as its first camera's entity. */
  static override offered(device: Device, hass: HomeAssistant, config?: Config): { value: string; label: string }[] {
    const { profile } = device;
    const cameras = XtoolCameras.camerasOf(device, hass, config);
    const offered: { value: string; label: string }[] = [];
    if (cameras.length > 1) offered.push({ value: "camera_buttons", label: "Camera buttons" }, { value: "camera_toggle", label: "Camera toggle" });
    // A partner is chosen with its control (see CAMERA_PARTNERS)
    for (const id of [...CAMERA_SETTINGS, ...CAMERA_INPUTS].filter((id) => !PARTNERED.includes(id))) {
      if (id === CROP) {
        if (!cameras.some((camera) => cropOf(profile, camera))) continue;
        const entityId = cameras.map((camera) => camera.settings.crop).find(Boolean);
        offered.push({ value: id, label: entityName(hass, entityId) ?? (CONTROLS.crop.name as string) });
        continue;
      }
      const { light, part } = lightPart(id) ?? {};
      const entityId = cameras.map((camera) => camera.settings[light ?? id]).find(Boolean);
      if (!entityId || (part === "brightness" && !dimmable(hass, entityId))) continue;
      const name = entityName(hass, entityId) ?? (CONTROLS[light ?? id].name as string);
      offered.push({ value: id, label: lightPartName(name, part ?? "icon") ?? id });
    }
    return offered;
  }

  /**
   * The camera's form: with more than one camera, its controls in two
   * lists, as the feature shows them: All cameras (in place on a camera
   * switch) and Per camera (swapped with the camera). Saved as one list,
   * All cameras first.
   */
  static override editor(hass: HomeAssistant, entityId?: string, config: Config = {}): FeatureForm {
    const device = deviceOf(hass, entityId);
    const base = super.editor(hass, entityId, config);
    const formOf = (c: Config) => {
      const cameras = XtoolCameras.camerasOf(device, hass, c);
      const offered = XtoolCameras.offered(device, hass, c);
      const every = (id: string) => XtoolCameras.everyCamera(device, hass, id, cameras);
      return { cameras, offered, every, split: cameras.length > 1 };
    };
    const [controlsField] = base.schema.filter((f) => f.name === "controls");
    const schemaOf = (c: Config): Config[] => {
      const { cameras, offered, every, split } = formOf(c);
      const listOf = (name: string, label: string, helper: string | undefined, keep: (id: string) => boolean) => ({
        ...controlsField, name, label, ...(helper ? { helper } : {}),
        selector: { select: { ...controlsField.selector.select, options: offered.filter((o) => keep(o.value)) } },
      });
      const controlsFields = split ? [
        listOf("all_cameras", "All cameras", "These stay in place when you switch cameras.", every),
        listOf("per_camera", "Per camera", "Each shows only with the camera that has it.", (id) => !every(id)),
      ] : [listOf("controls", controlsField.label, controlsField.helper, () => true)];
      return [
        menuField({
          name: "camera", label: "Camera", lead: "The camera shown first. The camera keys switch to the others.",
          choices: cameras.map((camera) => [camera.id, entityName(hass, camera.entityId) ?? camera.label] as const), chosen: c.camera ?? cameras[0]?.id,
        }),
        viewField("camera_view", c.camera_view ?? "auto", "How the picture of the laser's cameras is shown."),
        {
          type: "expandable", name: "additional_camera", title: "Additional camera", icon: "mdi:camera-plus-outline",
          schema: [
            {
              name: "entity", label: "Camera",
              helper: "A camera from another integration, shown with the laser's cameras.",
              selector: { entity: { domain: "camera", exclude_entities: device.cameras.map((camera) => camera.entityId) } },
            },
            {
              name: "exposure", label: "Exposure",
              helper: "The setting that Exposure changes while this camera is shown. Without one, Exposure is unavailable for it.",
              selector: { entity: { domain: ["number", "input_number"] } },
            },
            viewField("view", c.additional_camera?.view ?? "auto", "How this camera's picture is shown."),
          ],
        },
        ...controlsFields,
        showField(c.show ?? "icons"),
        {
          name: "keep_aspect_ratio", label: "Keep camera aspect ratio",
          helper: "On: a crop marked with Custom keeps the camera's shape, showing a little more around it. Off: it takes its own shape (from square to 21:9), so the card's height changes with the crop.",
          selector: { boolean: {} },
        },
        // Off at minimum, as in xTool lights, while a camera's light has a slider to choose
        ...(offered.some((o) => lightPart(o.value)?.part === "brightness")
          ? base.schema.filter((f) => f.name === OFF_AT_MINIMUM.name) : []),
        {
          name: "show_last_updated", label: "Show the last updated time",
          helper: "In the Auto view, along the bottom of the picture, in the card's Time format (under Content).",
          selector: { boolean: {} },
        },
        {
          name: "full_width", label: "Full width",
          helper: "The features sit beside the title in two columns. On: the picture stretches across both. Off: it takes one column, and the next feature sits beside it.",
          selector: { boolean: {} },
        },
      ];
    };
    return {
      schema: schemaOf(config),
      data: (c) => {
        const { cameras, every, split } = formOf(c);
        const ids = cameras.map((camera) => camera.id);
        const { controls: _controls, ...rest } = base.data(c);
        const controls: string[] = Array.isArray(c.controls) ? c.controls : XtoolCameras.defaultControls(device, hass, c);
        const data: Config = {
          camera: ids.includes(c.camera) ? c.camera : ids[0],
          additional_camera: (({ entity, exposure, view } = {}) => ({
            ...(entity ? { entity } : {}), ...(exposure ? { exposure } : {}), view: view ?? "auto",
          }))(additionalOf(c)),
          camera_view: c.camera_view === "live" ? "live" : "auto",
          ...rest, controls, keep_aspect_ratio: c.keep_aspect_ratio === true, show_last_updated: c.show_last_updated !== false, full_width: c.full_width !== false,
        };
        if (!split) return data;
        const { controls: chosen, ...others } = data;
        return { ...others, all_cameras: chosen.filter(every), per_camera: chosen.filter((id: string) => !every(id)) };
      },
      save: (data) => {
        const { all_cameras: all, per_camera: per, ...rest } = data;
        if (!all && !per) return rest;
        return { ...rest, controls: [...(all ?? []), ...(per ?? [])] };
      },
    };
  }

  /** As the editor saves them: the controls every camera has first. */
  static override defaultControls(device: Device, hass: HomeAssistant, config: Config): string[] {
    const cameras = XtoolCameras.camerasOf(device, hass, config);
    const every = (id: string) => XtoolCameras.everyCamera(device, hass, id, cameras);
    const ids = super.defaultControls(device, hass, config);
    return cameras.length > 1 ? [...ids.filter(every), ...ids.filter((id) => !every(id))] : ids;
  }

  static override settings(device?: Device, hass?: HomeAssistant): OptionGroup {
    return {
      ...super.settings(device, hass),
      camera: { type: "text", ...(device ? { default: (config: Config) => XtoolCameras.camerasOf(device, hass, config)[0]?.id } : {}) },
      camera_view: { choices: CAMERA_VIEWS, default: "auto" },
      additional_camera: {},
      keep_aspect_ratio: { type: "boolean", default: false },
      show_last_updated: { type: "boolean", default: true },
      full_width: { type: "boolean", default: true },
    };
  }

  static override check(config: Config, path = ""): void {
    super.check(config, path);
    checkGroup(config.additional_camera, ADDITIONAL_GROUP, path ? `${path}.additional_camera` : "additional_camera");
  }

  /** Without a camera, the additional camera's settings do nothing: they are not saved. */
  static override minimal(config: Config, hass: HomeAssistant, entityId?: string): Config {
    const out = super.minimal(config, hass, entityId);
    const { entity, exposure, view } = out.additional_camera ?? {};
    // In the form's order
    if (entity) out.additional_camera = { entity, ...(exposure ? { exposure } : {}), ...(view === "live" ? { view } : {}) };
    else delete out.additional_camera;
    return out;
  }

  /** Whether a camera has a control, among these cameras. */
  static has(device: Device, hass: HomeAssistant | undefined, camera: Camera, id: string, cameras = device.cameras): boolean {
    if (id === "camera_buttons" || id === "camera_toggle") return cameras.length > 1;
    if (id === CROP) return !!cropOf(device.profile, camera);
    // Exposure stays in place on the additional camera: unavailable while it has no exposure entity
    if (id === "exposure" && camera.additional) return true;
    const { light, part } = lightPart(id) ?? {};
    const role = controlOf(light ?? id)?.role;
    const entityId = role ? camera.settings[role] : undefined;
    return !!entityId && (part !== "brightness" || dimmable(hass, entityId));
  }

  /** Whether every camera has a control, with its partners: it stays in place on a camera switch. */
  static everyCamera(device: Device, hass: HomeAssistant | undefined, id: string, cameras = device.cameras): boolean {
    return cameras.every((camera) => [id, ...(CAMERA_PARTNERS[id] ?? [])].every((part) => XtoolCameras.has(device, hass, camera, part, cameras)));
  }

  private _shot: HTMLButtonElement;
  private _target: SVGSVGElement;
  private _looks: SVGSVGElement;
  private _marks: HTMLElement;
  private _time: HTMLElement;
  private _area: HTMLElement;
  private _hint: HTMLElement;
  private _corners: HTMLElement[];
  private _slides = new Map<string, HTMLElement>();
  private _lights = new Map<string, LightRow>();
  // The sections' cells, made once and kept (see _layout)
  private _cells: HTMLElement[] = [];
  private _sizer: ResizeObserver;
  private _laidOutAt?: number;
  private _keyItems: Element[] = [];
  private _keysKey?: string;
  private _image?: Image;
  private _watchedRoot?: ShadowRoot;
  private _stamp?: HTMLElement & Config;
  private _loading = false;
  private _camera?: string;
  private _picked?: string;
  private _pictureAt?: Date;
  // A custom crop being marked on the camera's uncropped picture: the
  // camera, and its choice and crop before (put back if marking is cancelled)
  // (changed: the camera was sent its uncropped crop, so it is put back)
  private _marking?: { camera: string; option?: string; crop?: Crop; changed?: boolean };
  private _first?: Place & { x: number; y: number };
  // A crop sent (to mark on the uncropped picture, or the custom crop
  // marked): taps wait until a picture of it arrives (see _arrived)
  private _waiting?: { before: string; changed: boolean; text: string; timer: ReturnType<typeof setTimeout> };
  private _cropSlides = new Map<string, HTMLElement>();
  // Controls shown unavailable (see _unavailableSlide)
  private _unavailable = new Map<string, HTMLElement>();
  private _menuLoading = false;
  private _down?: { x: number; y: number };
  private _tapped?: number;
  // A press that moved (a swipe or a drag): the click it brings is not a tap
  private _swiped = false;
  private _held = false;
  private _holding?: ReturnType<typeof setTimeout>;
  private _shapesDrawn?: string;
  private _iconsDrawn?: string;
  private _onTarget = () => this._drawTarget();

  constructor() {
    super();
    this._shot = document.createElement("button");
    this._shot.type = "button";
    this._shot.className = "shot";
    this._shot.innerHTML = `<svg class="looks"></svg><span class="marks"></span><span class="area" hidden></span><span class="corner" hidden></span><span class="corner" hidden></span><svg class="target" style="display: none">
        <line class="path"></line><circle class="now" r="3"></circle>
        <g class="reticle"><circle r="14"></circle><circle r="4"></circle>
          <line x1="-22" y1="0" x2="-8" y2="0"></line><line x1="8" y1="0" x2="22" y2="0"></line>
          <line x1="0" y1="-22" x2="0" y2="-8"></line><line x1="0" y1="8" x2="0" y2="22"></line></g>
      </svg><span class="hint"></span><span class="time"></span>`;
    this._target = this._shot.querySelector(".target")!;
    this._looks = this._shot.querySelector(".looks")!;
    this._marks = this._shot.querySelector(".marks")!;
    this._time = this._shot.querySelector(".time")!;
    this._area = this._shot.querySelector(".area")!;
    this._hint = this._shot.querySelector(".hint")!;
    this._corners = [...this._shot.querySelectorAll<HTMLElement>(".corner")];
    // A tap is a pointer pressed and let go in about one place. On touch,
    // the browser then also sends mouse events and a click (iOS among
    // them, sometimes late or not at all): that click is the same tap, so
    // only a click without pointer events (a keyboard) is a tap of its own.
    // A press held in one place (see _aimable) sets the laser's position there
    this._shot.addEventListener("pointerdown", (ev) => {
      this._down = ev.button === 0 ? { x: ev.clientX, y: ev.clientY } : undefined;
      this._tapped = undefined;
      this._swiped = false;
      this._held = false;
      clearTimeout(this._holding);
      if (this._down && this._aimable()) {
        const at = { clientX: ev.clientX, clientY: ev.clientY };
        this._holding = setTimeout(() => {
          this._held = true;
          this._aim(at);
        }, HOLD_TIME);
      }
    });
    this._shot.addEventListener("pointerup", (ev) => {
      const down = this._down;
      this._down = undefined;
      clearTimeout(this._holding);
      if (!down) return;
      if (Math.hypot(ev.clientX - down.x, ev.clientY - down.y) > TAP_SLOP) {
        this._swiped = true;
        return;
      }
      this._tapped = ev.timeStamp;
      // A hold is not a tap as well
      if (!this._held) this._tap(ev);
    });
    this._shot.addEventListener("pointercancel", () => {
      this._down = undefined;
      clearTimeout(this._holding);
    });
    // A long press does not open the browser's menu where a hold aims
    this._shot.addEventListener("contextmenu", (ev) => {
      if (this._aimable()) ev.preventDefault();
    });
    this._shot.addEventListener("click", (ev) => {
      ev.stopPropagation();
      ev.preventDefault();
      if (this._tapped !== undefined || this._held || this._swiped) {
        this._tapped = undefined;
        this._held = false;
        this._swiped = false;
        return;
      }
      this._tap(ev);
    });
    // After the first corner, the rectangle follows the pointer
    this._shot.addEventListener("pointermove", (ev) => {
      if (this._down && Math.hypot(ev.clientX - this._down.x, ev.clientY - this._down.y) > TAP_SLOP) clearTimeout(this._holding);
      if (this._first) this._showArea(this._first, this._placeOf(ev));
    });
    // Sections depend on the feature's width: laid out again when it changes
    this._sizer = new ResizeObserver(() => {
      if (this.clientWidth !== this._laidOutAt) this._layout();
      this._drawTarget();
    });
    this._sizer.observe(this);
  }

  override connectedCallback(): void {
    super.connectedCallback();
    TARGETS.addEventListener("change", this._onTarget);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    TARGETS.removeEventListener("change", this._onTarget);
    // Marking stops when the card goes, and the camera gets its crop back
    this._cancelMarking(false);
  }

  /** The additional camera, outside the laser's entities. */
  protected override _watched(): string[] {
    return this._cameras.filter((camera) => camera.additional).flatMap((camera) => [camera.entityId, ...Object.values(camera.settings)]);
  }

  /** The cameras shown: the laser's and the additional camera (see camerasOf). */
  private get _cameras(): Camera[] {
    return XtoolCameras.camerasOf(this._device, this._hass, this._config);
  }

  /**
   * Home Assistant's image stops fetching photos when the connection to
   * Home Assistant drops, and after it returns does not start again while
   * it stays on screen (its spinner shows for good). A camera that was
   * unavailable can leave it on its broken picture. Either way, the image
   * is made anew.
   */
  override set hass(hass: HomeAssistant) {
    const before = this._hass;
    super.hass = hass;
    if (before && !changedFor(before, hass, this._entityId) && !this._watched().some((id) => before.states[id] !== hass.states[id])) return;
    if (before && this._image) {
      const camera = this._image.cameraImage!;
      const back = before.connected === false && hass.connected !== false;
      const returned = before.states[camera]?.state === "unavailable" && hass.states[camera] && hass.states[camera].state !== "unavailable";
      if (back || returned) this._dropImage();
    }
    // The crop sent has reached Home Assistant (or the camera put another in
    // its place): taps wait until a picture of it arrives (see _arrived)
    if (this._waiting && JSON.stringify(this._cropNow()) !== this._waiting.before) this._waiting.changed = true;
    this._showCamera();
    this._drawTarget();
  }

  override get hass(): HomeAssistant | undefined {
    return this._hass;
  }

  override setConfig(config: Config): void {
    super.setConfig(config);
    this._showCamera();
  }

  protected override render(): TemplateResult {
    const buttons = this._buttons();
    const colors = this._prepare(buttons);
    hideFeature(this, this._device.cameras.length === 0);
    // The keys, kept to be shown with the inputs in the order chosen (see _layout)
    const key = JSON.stringify([buttons.map(({ action, entities, ...b }) => (b.field ? { field: b.field } : b)), colors, this._display()]);
    if (key !== this._keysKey) {
      this._keysKey = key;
      this._keyItems = buttons.map((b, i) => (b.field ? this._group(b.field).el : this._keyElement(b, colors[i])));
    }
    for (const b of buttons) if (b.field) this._group(b.field).update(b);
    return html`${this._shot}<div class="row sections" role="group" aria-label=${this._type.label}></div>`;
  }

  protected override updated(): void {
    // The entities' icons follow their states without drawing the keys again
    for (const icon of this.renderRoot.querySelectorAll<HTMLElement & Config>("ha-state-icon[data-entity]")) {
      icon.hass = this._hass;
      icon.stateObj = this._hass!.states[icon.dataset.entity!];
    }
    this._layout();
  }

  /** A key as an element of its own, to be placed in a cell. */
  private _keyElement(b: Item, color: string | null): Element {
    const holder = document.createElement("div");
    render(this._button(b, color), holder);
    return holder.firstElementChild!;
  }

  private get _row(): HTMLElement | null {
    return this.renderRoot?.querySelector<HTMLElement>(".row.sections") ?? null;
  }

  /** A tap on the picture: while a custom crop is marked it marks a corner (and never opens the camera); otherwise it opens the camera. */
  private _tap(ev: { clientX: number; clientY: number }): void {
    // A crop on its way: taps wait for it
    if (!this._camera || this._waiting) return;
    if (this._marking) this._cropTap(ev);
    else fire(this, "hass-more-info", { entityId: this._camera });
  }

  /**
   * Whether a hold on the picture sets the laser's position: the laser has
   * the position numbers, and the shown camera has a Laser target overlay,
   * so its crop is in the laser's mm (as the target preview draws it).
   */
  private _aimable(): boolean {
    const { laser_x: x, laser_y: y } = this._device?.roles ?? {};
    return !!x && !!y && !!this._shownCamera?.overlays.some((o) => o.key === "overlay_laser_target")
      && [x, y].every((id) => this._usable(id));
  }

  /** Set the position numbers to the held point (whole mm, within their limits); Move then takes the laser there. */
  private _aim(at: { clientX: number; clientY: number }): void {
    const view = this._viewNow();
    const point = view && this._pointOf(at, view);
    if (!point) return;
    const { laser_x: x, laser_y: y } = this._device.roles;
    for (const [entityId, value] of [[x, point.x], [y, point.y]] as [string, number][]) {
      const { min = -Infinity, max = Infinity } = this._hass!.states[entityId]?.attributes ?? {};
      this._hass!.callService("number", "set_value", { entity_id: entityId, value: Math.min(max, Math.max(min, Math.round(value))) });
    }
  }

  /**
   * The laser's way to a position being set (the P2's): from where the head
   * is (the position numbers' position attribute) to the target (the
   * position being slid, or set and waiting for Move), in mm; undefined
   * when no position is being set.
   */
  private _targetNow(): { from: number[]; to: number[] } | undefined {
    const { laser_x: x, laser_y: y } = this._device.roles;
    if (!x || !y) return undefined;
    const sx = this._hass!.states[x], sy = this._hass!.states[y];
    const pending = PENDING_TARGETS.get(`${x}|${y}`);
    if (!pending && !sx?.attributes.waiting && !sy?.attributes.waiting) return undefined;
    const to = pending ?? [Number(sx?.state), Number(sy?.state)];
    const from = [Number(sx?.attributes.position ?? sx?.state), Number(sy?.attributes.position ?? sy?.state)];
    return [...to, ...from].every(Number.isFinite) ? { from, to } : undefined;
  }

  /**
   * The target on the picture, while the position is being set and the
   * shown camera's Laser target overlay is on: a reticle at the target,
   * joined to where the head is by a dashed line, all in the laser target's
   * color, placed by the camera's view (see _viewNow).
   */
  private _drawTarget(): void {
    if (!this._ready() || !this._target) return;
    this._drawLooks();
    const camera = this._shownCamera;
    const overlay = camera?.overlays.find((o) => o.key === "overlay_laser_target");
    const view = overlay && this._hass!.states[overlay.entityId]?.state === "on" ? this._viewNow() : undefined;
    const way = view && this._targetNow();
    const from = way && this._placeOfMm(way.from, view!), to = way && this._placeOfMm(way.to, view!);
    if (!from || !to) {
      this._target.style.display = "none";
      return;
    }
    const line = this._target.querySelector(".path")!;
    for (const [name, value] of Object.entries({ x1: from.left, y1: from.top, x2: to.left, y2: to.top })) line.setAttribute(name, String(value));
    const now = this._target.querySelector(".now")!;
    now.setAttribute("cx", String(from.left));
    now.setAttribute("cy", String(from.top));
    this._target.querySelector(".reticle")!.setAttribute("transform", `translate(${to.left} ${to.top})`);
    // In the laser target's color
    const own = lookOf(cardOf(this)?.config?.overlay_styles, lookName(overlay!.key));
    this._target.style.setProperty("--target-color", lookColor(own, this._hass!.states[overlay!.entityId]?.attributes.style));
    this._target.style.display = "";
  }

  /**
   * The overlays the card draws, over the picture: while the shown camera's
   * switch for one is on, and either the camera's Overlays select gives
   * them to the card or the card's Overlay styles change its style. Each
   * where its switch's position attribute says, in its style attribute's
   * style with the card's own options over it (line and size in screen
   * pixels), placed with the camera's crop. Drawn again only when changed.
   */
  private _drawLooks(): void {
    const hass = this._hass!;
    const camera = this._shownCamera, shown = camera && this._viewNow();
    const view = shown && this._onPicture(shown);
    const styles = cardOf(this)?.config?.overlay_styles;
    const byCard = hass.states[camera?.settings.overlays ?? ""]?.state === "card";
    const { laser_x: hx, laser_y: hy } = this._device.roles;
    let head: number[] | undefined = [hx, hy].map((id) => Number(hass.states[id]?.attributes.position ?? hass.states[id]?.state));
    if (!head.every(Number.isFinite)) head = undefined;
    let shapes = "", icons = "";
    for (const overlay of view ? camera!.overlays : []) {
      const stateObj = hass.states[overlay.entityId], kind = lookKind(stateObj);
      const own = lookOf(styles, lookName(overlay.key));
      if (!kind || stateObj.state !== "on" || (!byCard && !Object.keys(own).length)) continue;
      const given = stateObj.attributes.style ?? {};
      const color = lookColor(own, given);
      const line = Number(own.line ?? (given.line ?? 2) * view!.pxPerPixel);
      const size = Number(own.size ?? (given.size ?? 0) * view!.pxPerMm);
      const icon = String(own.icon ?? given.icon ?? "").replace(/[^\w:-]/g, "");
      const dash = ({ dashed: `${3 * line} ${2 * line}`, dotted: `0 ${2 * line}` } as Record<string, string>)[own.style ?? given.style] ?? "none";
      const stroke = `stroke="${color}" stroke-width="${line}" stroke-dasharray="${dash}"`;
      const at = (x: number, y: number) => view!.place(x, y);
      const mark = (p: Place) => {
        if (icon && size > 0) icons += `<ha-icon icon="${icon}" style="left:${p.left}px;top:${p.top}px;color:${color};--mdc-icon-size:${size}px"></ha-icon>`;
      };
      for (const m of stateObj.attributes.position[kind] ?? []) {
        if (kind === "areas") {
          const { x, y, width: w, height: h } = m, a = at(x, y), b = at(x + w, y + h);
          shapes += `<rect x="${a.left}" y="${a.top}" width="${b.left - a.left}" height="${b.top - a.top}" ${stroke}/>`;
          mark(a);
          mark(at(x + w / 2, y + h / 2));
        } else if (kind === "slats") {
          const { x0, y0, x1, y1, label } = m, a = at(x0, y0), b = at(x1, y1);
          shapes += `<line x1="${a.left}" y1="${a.top}" x2="${b.left}" y2="${b.top}" ${stroke}/>`;
          if (label) shapes += `<text class="label" x="${b.left}" y="${Math.min(b.top, view!.height) - 4}">${String(label).replace(/[<&]/g, "")}</text>`;
        } else if (kind === "close") {
          mark(at(m.x, m.y));
        } else if (kind === "target") {
          // Where the head is now (the position numbers, read with every
          // update of the laser), as the move preview draws it; the
          // attribute's is the picture's, which is older
          const [x, y] = head ?? [m.x, m.y];
          mark(at(x, y));
        } else {
          // A turned ellipse whose inside is the dot's size
          const { x, y, length, width, angle = 0 } = m, c = at(x, y);
          const rx = (length * view!.pxPerMm + line) / 2, ry = (width * view!.pxPerMm + line) / 2;
          shapes += `<ellipse cx="${c.left}" cy="${c.top}" rx="${rx}" ry="${ry}" transform="rotate(${angle} ${c.left} ${c.top})" ${stroke}/>`;
        }
      }
    }
    if (shapes !== this._shapesDrawn) this._looks.innerHTML = this._shapesDrawn = shapes;
    if (icons !== this._iconsDrawn) this._marks.innerHTML = this._iconsDrawn = icons;
  }

  /**
   * The area the shown camera's picture shows (mm): the camera's view
   * attribute (the P2's, for any crop), or else its crop numbers (the F2's
   * cameras, which have no view attribute); undefined while not known, or
   * with a side of the crop left whole.
   */
  private _viewNow(): View | undefined {
    const view = this._hass!.states[this._shownCamera?.entityId ?? ""]?.attributes.view;
    if (view) return view.width > 0 && view.height > 0 ? view : undefined;
    const crop = this._cropNow();
    if (!crop || !(crop.width > 0) || !(crop.height > 0)) return undefined;
    return { x: crop.center_x - crop.width / 2, y: crop.center_y - crop.height / 2, width: crop.width, height: crop.height };
  }

  /**
   * How an area's mm fall on the picture box: place(x, y) in px (as
   * _pointOf reads a point), the box's height, and the picture's scale (px
   * per mm, and per pixel of the picture as sent); undefined without a picture.
   */
  private _onPicture(view: View) {
    const img = this._image?.shadowRoot?.querySelector("img");
    if (!img?.naturalWidth) return undefined;
    const box = img.getBoundingClientRect(), shot = this._shot.getBoundingClientRect();
    const ratio = shot.width / this._shot.offsetWidth || 1;
    const scale = Math.max(box.width / img.naturalWidth, box.height / img.naturalHeight);
    const shownW = img.naturalWidth * scale, shownH = img.naturalHeight * scale;
    const left = box.left - shot.left + (box.width - shownW) / 2, top = box.top - shot.top + (box.height - shownH) / 2;
    return {
      place: (x: number, y: number): Place => ({
        left: (left + (x - view.x) / view.width * shownW) / ratio,
        top: (top + (y - view.y) / view.height * shownH) / ratio,
      }),
      height: shot.height / ratio,
      pxPerMm: shownW / view.width / ratio,
      pxPerPixel: scale / ratio,
    };
  }

  /** A point on the work surface (mm) in the picture box (px); undefined without a picture. */
  private _placeOfMm([x, y]: number[], view: View): Place | undefined {
    return this._onPicture(view)?.place(x, y);
  }

  /**
   * A chosen control's items for the camera shown: its keys, or its input
   * (Home Assistant's own feature, or the light's icon or slider, as in
   * xTool lights). An input whose entity has no value to show (unknown, or
   * a select's state that is not one of its options) is left out: Home
   * Assistant would draw it blank.
   */
  private _itemsOf(id: string): Element[] {
    const camera = this._shownCamera;
    if (!CAMERA_INPUTS.includes(id)) return this._keyItems.filter((key) => (key as HTMLElement).dataset.control === id);
    if (!camera) return [];
    if (id === CROP) return this._cropSelector(camera);
    const { light, part } = lightPart(id) ?? {};
    const control = controlOf(light ?? id)!;
    const entityId = camera.settings[control.role];
    if (!entityId && camera.additional && id === "exposure") return this._unavailableSlide(control);
    if (!entityId || !shows(this._hass!.states[entityId])) return [];
    if (light) {
      if (!this._lights.has(entityId)) this._lights.set(entityId, new LightRow(this, entityId, control));
      const row = this._lights.get(entityId)!;
      row.update();
      return part === "icon" ? (row.icon ? [row.icon] : []) : row.slide.hidden ? [] : [row.slide];
    }
    const slide = slideOf(this._slides, entityId, inputOf(control));
    (slide.firstChild as HTMLElement & Config).hass = this._hass;
    return [slide];
  }

  /**
   * A control the shown camera has no entity for (the additional camera's
   * Exposure, until one is set): Home Assistant's feature for it, as for an
   * entity that is unavailable, in its place. It is the laser camera's
   * feature for that control, shown with that entity unavailable.
   */
  private _unavailableSlide(control: Control): Element[] {
    const entityId = this._device.cameras.map((camera) => camera.settings[control.role]).find(Boolean);
    const stateObj = entityId ? this._hass!.states[entityId] : undefined;
    if (!entityId || !stateObj) return [];
    const slide = slideOf(this._unavailable, entityId, inputOf(control));
    const states = new Proxy(this._hass!.states, {
      get: (target, key) => (key === entityId ? { ...stateObj, state: "unavailable" } : Reflect.get(target, key)),
    });
    (slide.firstChild as HTMLElement & Config).hass = Object.create(this._hass!, { states: { value: states } });
    return [slide];
  }

  private _has(camera: Camera, id: string): boolean {
    return XtoolCameras.has(this._device, this._hass, camera, id, this._cameras);
  }

  /**
   * The size of controls' items as a line shows them: their least width
   * (gaps included), the shares of the line they grow by (a slider or
   * select two), and how many there are.
   */
  private _sizeOf(ids: string[], gap: number): { min: number; grow: number; count: number } {
    const items = ids.flatMap((id): [number, number][] => {
      if (id === "camera_buttons") return this._device.cameras.map(() => [ITEM_MIN.key, 1]);
      if (id === "thickness_or_distance") return [[ITEM_MIN.field, 1]];
      if (!CAMERA_INPUTS.includes(id)) return [[ITEM_MIN.key, 1]];
      const { light, part } = lightPart(id) ?? {};
      if (light) return [part === "icon" ? [ITEM_MIN.key, 1] : [ITEM_MIN.slider, 2]];
      return [[inputOf(controlOf(id)!).type === "select-options" ? ITEM_MIN.select : ITEM_MIN.slider, 2]];
    });
    return {
      min: items.reduce((sum, [min]) => sum + min, 0) + Math.max(0, items.length - 1) * gap,
      grow: items.reduce((sum, [, grow]) => sum + grow, 0),
      count: items.length,
    };
  }

  /**
   * The chosen controls below the picture, in a grid of two columns, so a
   * camera switch moves nothing that stays above the shown camera's own:
   * - Every camera: the units every camera has, first, never moving: with
   *   more than one camera, the top row alone, in the order chosen, split
   *   between its two halves.
   * - Shown camera: the units only some cameras have, after them, swapped
   *   as a whole for the camera shown.
   * A unit is a control with its partners, in the order chosen. Each unit is
   * a cell, a row of its own (see fitRow): half the width, or the whole
   * width when it does not fit in half. Keys next to keys, and inputs next
   * to inputs, share a cell while they fit in half. The camera's own cells
   * take only the rows they need: a camera with fewer leaves no empty rows,
   * and they come back with a camera that fills them. When the every-camera cells
   * leave the right half of their last row free and each camera's own
   * controls fit in one half, the shown camera's cell takes that half.
   */
  private _layout(): void {
    const box = this._row, full = this.clientWidth;
    if (!box || !full || !this._ready()) return;
    this._laidOutAt = full;
    const cameras = this._cameras;
    const gap = parseFloat(getComputedStyle(box).columnGap) || 0;
    const keyGap = parseFloat(getComputedStyle(box).getPropertyValue("--feature-button-spacing")) || 12;
    const half = (full - gap) / 2;
    const units: { key: string; ids: string[] }[] = [];
    for (const id of this._chosen()) {
      const key = unitOf(id);
      const unit = units.find((u) => u.key === key);
      if (unit) unit.ids.push(id);
      else units.push({ key, ids: [id] });
    }
    const everywhere = (unit: { ids: string[] }) => cameras.every((camera) => unit.ids.every((id) => this._has(camera, id)));
    // What shares a cell: keys with keys, inputs with inputs, a light's icon
    // with its own slider; a field keeps its own
    const kindOf = (ids: string[]) => {
      const light = ids.map((id) => lightPart(id)?.light).find(Boolean);
      return ids.includes("thickness_or_distance") ? "field" : light ? `light:${light}` : ids.some((id) => CAMERA_INPUTS.includes(id)) ? "input" : "keys";
    };
    type Cell = { ids: string[]; span: number; squeeze?: boolean };
    const cells = (list: string[][]): Cell[] => {
      const out: { kind: string; ids: string[] }[] = [];
      for (const ids of list) {
        const last = out.at(-1), kind = kindOf(ids);
        if (last && last.kind === kind && kind !== "field" && this._sizeOf([...last.ids, ...ids], keyGap).min <= half + 0.5) last.ids.push(...ids);
        else out.push({ kind, ids: [...ids] });
      }
      return out.map((cell) => ({ ids: cell.ids, span: this._sizeOf(cell.ids, keyGap).min <= half + 0.5 ? 1 : 2 }));
    };
    // With more than one camera, every camera's controls take the top row
    // alone, in the order chosen: split between its two halves where they
    // fit best, each half narrowing its items as needed (see .squeeze)
    const everyUnits = units.filter(everywhere).map((u) => u.ids);
    let every = cells(everyUnits);
    if (cameras.length > 1 && everyUnits.length > 1) {
      let best: { need: number; left: string[]; right: string[] } | undefined;
      for (let k = 1; k < everyUnits.length; k++) {
        const left = everyUnits.slice(0, k).flat(), right = everyUnits.slice(k).flat();
        const need = Math.max(this._sizeOf(left, keyGap).min, this._sizeOf(right, keyGap).min);
        if (!best || need < best.need) best = { need, left, right };
      }
      every = [{ ids: best!.left, span: 1, squeeze: true }, { ids: best!.right, span: 1, squeeze: true }];
    }
    const owns = cameras.map((camera) => cells(units.filter((u) => !everywhere(u)).map((u) => u.ids.filter((id) => this._has(camera, id))).filter((ids) => ids.length)));
    const mine = owns[cameras.findIndex((camera) => camera.entityId === this._camera)] ?? [];
    // The rows the cells take, as the grid places them (a whole-width cell after a half starts a row)
    const rowsOf = (list: { span: number }[]) => {
      let row = 0, col = 0;
      for (const { span } of list) {
        if (span === 2) {
          if (col) row += 1;
          row += 1;
          col = 0;
        } else if (++col === 2) {
          row += 1;
          col = 0;
        }
      }
      return row + (col ? 1 : 0);
    };
    // A feature's only cell fills the whole row (on every camera, so a switch moves nothing)
    if (every.length + Math.max(0, ...owns.map((own) => own.length)) === 1) for (const cell of [...every, ...owns.flat()]) cell.span = 2;
    const halfFree = every.length > 0 && rowsOf([...every, { span: 1 }]) === rowsOf(every);
    const share = halfFree && owns.every((own) => own.length <= 1 && (own[0]?.span ?? 1) === 1);
    const lines: HTMLElement[] = [...every, ...mine].map((cell, i) => {
      const line = this._cells[i] ??= Object.assign(document.createElement("div"), { className: "row line" });
      line.classList.toggle("whole", cell.span === 2);
      line.classList.toggle("squeeze", !!cell.squeeze);
      // The shown camera's controls start a row of their own, unless they share the free half
      line.classList.toggle("first", i === every.length && !share);
      const items = cell.ids.flatMap((id) => this._itemsOf(id));
      showSlides(line, items);
      // A cell with a field lays its keys out as a field's row does (flow)
      line.classList.toggle("flow", items.some((item) => item.classList.contains("group")));
      return line;
    });
    showSlides(box, lines);
    this._fitter.fit([...box.children].filter((line): line is HTMLElement => line.classList.contains("line")));
  }

  /** Show another camera. */
  private _pick(entityId: string): void {
    this._picked = entityId;
    this._keysKey = undefined;
    this._refresh();
  }

  /** Remove the image: taken off the page, Home Assistant's image stops fetching (and closes a live stream). */
  private _dropImage(): void {
    this._image?.remove();
    this._image = undefined;
    this._watchedRoot = undefined;
  }

  /** The shown camera's view: the additional camera has its own. */
  private get _view(): string {
    const view = this._shownCamera?.additional ? additionalOf(this._config)?.view : this._config?.camera_view;
    return view === "live" ? "live" : "auto";
  }

  /** The camera shown, or undefined. */
  private get _shownCamera(): Camera | undefined {
    return this._cameras.find((camera) => camera.entityId === this._camera);
  }

  override _chosen(): string[] {
    return [...new Set(super._chosen().flatMap((id) => [id, ...(CAMERA_PARTNERS[id] ?? [])]))];
  }

  override _buttons(): Item[] {
    const moment = this._moment();
    const cameras = this._cameras;
    const current = this._currentCamera(cameras);
    if (current !== this._camera) {
      // Another camera: marking on this one is cancelled (while drawing)
      this._cancelMarking(false);
      this._camera = current;
      this._pictureAt = undefined;
      this._cropDone();
      this._showCamera();
    }
    this._learnCustomCrops();
    const camera = this._shownCamera;
    const nameOf = ({ entityId, label }: Camera) => entityName(moment.hass, entityId) ?? `${label} camera`;
    const keys: Record<string, () => Item[]> = {
      // A key for each camera
      camera_buttons: () => (cameras.length < 2 ? [] : cameras.map((c) => ({
        key: c.entityId, entity: c.entityId, label: nameOf(c), text: c.label,
        pressed: c.entityId === current, disabled: !this._usable(c.entityId), action: () => this._pick(c.entityId),
      }))),
      // One key for the camera shown: a tap shows the next one that can be shown
      camera_toggle: () => {
        if (cameras.length < 2) return [];
        const at = cameras.findIndex((c) => c.entityId === current);
        const next = [...cameras.slice(at + 1), ...cameras.slice(0, at)].find((c) => this._usable(c.entityId));
        const shown = cameras[at];
        return [{
          key: "camera_toggle", entity: shown.entityId, text: shown.label,
          label: next ? `${nameOf(shown)}. Tap for ${nameOf(next)}` : nameOf(shown), pressed: false, disabled: !next,
          action: () => next && this._pick(next.entityId),
        }];
      },
      // The deep camera's perspective
      perspective: () => {
        const entityId = camera?.settings.perspective;
        const key = entityId && keyOf(this, controlOf("perspective")!, entityId, moment);
        return key ? [key] : [];
      },
      // The overview camera's thickness or distance, in a field, and Measure
      thickness_or_distance: () => {
        const entityId = camera?.settings.thickness_or_distance;
        return entityId ? [{ key: "thickness_or_distance", field: "thickness_or_distance", entities: [entityId] }] : [];
      },
      measure_thickness_or_distance: () => {
        const entityId = camera?.settings.measure_thickness_or_distance;
        const key = entityId && keyOf(this, controlOf("measure_thickness_or_distance")!, entityId, moment);
        return key ? [key] : [];
      },
    };
    // Each key knows its control, for the order chosen (see _itemsOf)
    return this._chosen().flatMap((id) => (keys[id]?.() ?? []).map((key) => ({ ...key, control: id })));
  }

  /** A camera's crop numbers now (mm), or undefined while any is not known. */
  private _cropNow(camera = this._shownCamera): Crop | undefined {
    if (!camera) return undefined;
    const crop: Record<string, number> = {};
    for (const role of CROP_ROLES) {
      const entityId = camera.settings[role];
      if (!entityId) return undefined;
      const value = Number(this._hass!.states[entityId]?.state);
      if (!Number.isFinite(value)) return undefined;
      crop[role.slice(5)] = value;
    }
    return crop as Crop;
  }

  /** What a crop sent changes: the camera's crop numbers and its crop preset. */
  private _cropKey(camera = this._shownCamera): string {
    const select = camera && cropOf(this._device.profile, camera)?.select;
    return JSON.stringify([this._cropNow(camera), select ? this._hass!.states[select]?.state : undefined]);
  }

  /** Whether a crop is the camera's uncropped crop. */
  private _isUncropped(crop: Crop | undefined, uncropped?: Crop): boolean {
    return !!crop && !!uncropped && Object.entries(uncropped).every(([side, value]) => crop[side as keyof Crop] === value);
  }

  /**
   * The Crop selector's choice for a camera now: Custom while a custom crop
   * is marked on it; else its crop preset (the P2's), or Uncropped or Custom
   * from its crop numbers; undefined while not known.
   */
  private _cropChoice(camera: Camera): string | undefined {
    if (this._marking?.camera === camera.entityId) return CUSTOM;
    const crop = cropOf(this._device.profile, camera);
    if (!crop) return undefined;
    if (crop.zoom) return ZOOMED.has(camera.entityId) ? CUSTOM : UNCROPPED;
    if (crop.select) {
      const stateObj = this._hass!.states[crop.select];
      return shows(stateObj) ? stateObj.state : undefined;
    }
    const now = this._cropNow(camera);
    return now && (this._isUncropped(now, crop.uncropped) ? UNCROPPED : CUSTOM);
  }

  /** The Crop selector's choices: the crop preset's options (named as Home Assistant names them), or Uncropped; and Custom, always. */
  private _cropOptions(camera: Camera): { value: string; label: string }[] {
    const select = cropOf(this._device.profile, camera)?.select;
    const stateObj = select ? this._hass!.states[select] : undefined;
    const values: string[] = stateObj ? [...(stateObj.attributes.options ?? [])] : [UNCROPPED];
    if (!values.includes(CUSTOM)) values.push(CUSTOM);
    const names: Record<string, string> = { [UNCROPPED]: "Uncropped", [CUSTOM]: "Custom" };
    return values.map((value) => ({ value, label: stateObj ? this._hass!.formatEntityState(stateObj, value) : names[value] }));
  }

  /**
   * The Crop selector of a camera: Home Assistant's select menu, the one
   * its select feature shows, with the camera's choices and Custom. Every
   * choice is passed on, the one in use too (Custom chosen again marks a new
   * crop), which Home Assistant's select feature would drop. Home Assistant
   * loads the menu with that feature, so until it is defined, the feature is
   * made (hidden) to load it. A crop preset that is not one of its options
   * is left out, as Home Assistant would draw it blank.
   */
  private _cropSelector(camera: Camera): Element[] {
    const crop = cropOf(this._device.profile, camera);
    if (!crop) return [];
    const value = this._cropChoice(camera);
    const options = this._cropOptions(camera);
    if (crop.select && !options.some((o) => o.value === value)) return [];
    if (!customElements.get("ha-control-select-menu")) {
      if (!this._menuLoading) {
        this._menuLoading = true;
        const loader = Object.assign(document.createElement("hui-card-feature"), {
          hass: this._hass, context: { entity_id: crop.select ?? camera.entityId }, feature: { type: "select-options" },
        });
        loader.hidden = true;
        loader.style.display = "none";
        this.renderRoot.append(loader);
        customElements.whenDefined("ha-control-select-menu").then(() => {
          loader.remove();
          this._refresh();
        });
      }
      return [];
    }
    let slide = this._cropSlides.get(camera.entityId);
    if (!slide) {
      slide = Object.assign(document.createElement("div"), { className: "slide select" });
      slide.dataset.min = String(ITEM_MIN.select);
      slide.dataset.control = CROP;
      const menu = document.createElement("ha-control-select-menu");
      menu.toggleAttribute("show-arrow", true);
      menu.toggleAttribute("hide-label", true);
      menu.addEventListener("wa-select", (ev) => {
        ev.stopPropagation();
        const detail = (ev as CustomEvent).detail;
        const chosen = detail?.item?.value ?? detail?.value;
        if (chosen) this._chooseCrop(camera.entityId, chosen);
      });
      slide.append(menu);
      this._cropSlides.set(camera.entityId, slide);
    }
    const name = entityName(this._hass, crop.select) ?? (CONTROLS.crop.name as string);
    const usable = this._usable(camera.entityId) && (crop.zoom || (crop.select ? this._usable(crop.select) : !!this._cropNow(camera)));
    Object.assign(slide.firstElementChild as HTMLElement & Config, { label: name, options, value, disabled: !usable });
    nameItem(slide, name);
    return [slide];
  }

  /**
   * A choice in the Crop selector. Custom, from another choice: the
   * camera's custom crop comes back (marked if it has none yet). Custom
   * again: a new custom crop is marked. Another choice: shown, and marking
   * (if any) is cancelled, keeping the custom crop for Custom.
   */
  private _chooseCrop(entityId: string, option: string): void {
    const camera = this._shownCamera;
    const crop = camera && camera.entityId === entityId ? cropOf(this._device.profile, camera) : undefined;
    if (!camera || !crop) return;
    if (option === CUSTOM) {
      const kept = CUSTOM_CROPS.get(entityId);
      if (this._marking || this._cropChoice(camera) === CUSTOM || !(crop.zoom ? ZOOMS.has(entityId) : kept)) this._startMarking(camera, crop);
      else if (crop.zoom) this._zoom(entityId, true);
      else this._sendCrop(entityId, kept!);
      return;
    }
    if (this._marking) this._stopMarking();
    if (crop.zoom) {
      this._zoom(entityId, false);
    } else if (crop.select) {
      if (this._hass!.states[crop.select]?.state !== option) this._hass!.callService("select", "select_option", { entity_id: crop.select, option });
    } else if (option === UNCROPPED && crop.uncropped && !this._isUncropped(this._cropNow(camera), crop.uncropped)) {
      this._sendCrop(entityId, crop.uncropped);
    }
  }

  /**
   * Mark a new custom crop: the camera shows its uncropped picture (its
   * Uncropped preset, or the crop numbers of it), and taps wait until it
   * arrives. The choice and crop before are kept, to put back if marking
   * is cancelled.
   */
  private _startMarking(camera: Camera, crop: CameraCrop): void {
    if (this._marking?.camera !== camera.entityId) {
      this._marking = { camera: camera.entityId, option: crop.select ? this._hass!.states[crop.select]?.state : undefined, crop: this._cropNow(camera) };
    }
    this._clearCorners();
    // The additional camera: its picture shows uncropped while marking (see _applyZoom)
    if (crop.zoom) {
      this._applyZoom();
      this._showHint();
      this._keysKey = undefined;
      this._refresh();
      return;
    }
    const options: string[] = crop.select ? this._hass!.states[crop.select]?.attributes.options ?? [] : [];
    if (crop.select && options.includes(UNCROPPED)) {
      if (this._hass!.states[crop.select].state !== UNCROPPED) {
        this._marking.changed = true;
        this._wait("Loading the uncropped picture");
        this._hass!.callService("select", "select_option", { entity_id: crop.select, option: UNCROPPED });
      }
    } else if (crop.uncropped && !this._isUncropped(this._cropNow(camera), crop.uncropped)) {
      this._marking.changed = true;
      this._wait("Loading the uncropped picture");
      this._sendCrop(camera.entityId, crop.uncropped);
    }
    this._showHint();
    this._keysKey = undefined;
    this._refresh();
  }

  /** Marking ends (the custom crop marked, or another choice made); drawn again unless it ends while drawing. */
  private _stopMarking(redraw = true): void {
    this._marking = undefined;
    this._cropDone();
    this._applyZoom();
    this._keysKey = undefined;
    if (redraw) this._refresh();
  }

  /** Marking is cancelled (another camera shown, or the card gone): the camera gets its choice and crop from before back. */
  private _cancelMarking(redraw = true): void {
    const marking = this._marking;
    if (!marking) return;
    this._stopMarking(redraw);
    // Nothing was changed: the camera still shows what it did
    if (!marking.changed) return;
    const camera = this._cameras.find((c) => c.entityId === marking.camera);
    const crop = camera && cropOf(this._device.profile, camera);
    if (!camera || !crop) return;
    if (crop.select && marking.option && marking.option !== CUSTOM) {
      this._hass!.callService("select", "select_option", { entity_id: crop.select, option: marking.option });
      return;
    }
    const back = marking.option === CUSTOM ? CUSTOM_CROPS.get(camera.entityId) ?? marking.crop : marking.crop;
    if (back) this._sendCrop(camera.entityId, back);
  }

  /**
   * Keep each camera's custom crop, whenever it shows one: its crop preset
   * is Custom (the P2's), or its crop numbers are not its uncropped crop.
   * Not while a crop is being marked or sent, when the numbers are on
   * their way.
   */
  private _learnCustomCrops(): void {
    for (const camera of this._device.cameras) {
      const crop = cropOf(this._device.profile, camera);
      if (!crop || this._marking?.camera === camera.entityId || (this._waiting && camera.entityId === this._camera)) continue;
      const now = this._cropNow(camera);
      if (!now || !(now.width > 0) || !(now.height > 0)) continue;
      const custom = crop.select ? this._hass!.states[crop.select]?.state === CUSTOM : !this._isUncropped(now, crop.uncropped);
      if (custom) CUSTOM_CROPS.set(camera.entityId, now);
    }
  }

  /** A point's place in the picture box (px). */
  private _placeOf(ev: { clientX: number; clientY: number }): Place {
    const box = this._shot.getBoundingClientRect();
    return { left: ev.clientX - box.left, top: ev.clientY - box.top };
  }

  /** The rectangle between two places in the picture box. */
  private _showArea(a: Place, b: Place): void {
    Object.assign(this._area.style, {
      left: `${Math.min(a.left, b.left)}px`, top: `${Math.min(a.top, b.top)}px`,
      width: `${Math.abs(b.left - a.left)}px`, height: `${Math.abs(b.top - a.top)}px`,
    });
    this._area.hidden = false;
  }

  /** A corner tapped (the first or second), shown where it was tapped. */
  private _showCorner(i: number, at: Place): void {
    const corner = this._corners[i];
    Object.assign(corner.style, { left: `${at.left}px`, top: `${at.top}px` });
    corner.hidden = false;
  }

  /** The corners and the area go. */
  private _clearCorners(): void {
    this._first = undefined;
    this._area.hidden = true;
    for (const corner of this._corners) corner.hidden = true;
  }

  /** The tapped point on the work surface (mm), or undefined off the picture. */
  private _pointOf(ev: { clientX: number; clientY: number }, view: View): (Place & { x: number; y: number }) | undefined {
    const img = this._image?.shadowRoot?.querySelector("img");
    if (!img?.naturalWidth) return undefined;
    const box = img.getBoundingClientRect();
    // The picture fills its box (cover): find the part of it that is shown
    const scale = Math.max(box.width / img.naturalWidth, box.height / img.naturalHeight);
    const shownW = img.naturalWidth * scale, shownH = img.naturalHeight * scale;
    const u = (ev.clientX - box.left - (box.width - shownW) / 2) / shownW;
    const v = (ev.clientY - box.top - (box.height - shownH) / 2) / shownH;
    if (u < 0 || u > 1 || v < 0 || v > 1) return undefined;
    return { x: view.x + u * view.width, y: view.y + v * view.height, ...this._placeOf(ev) };
  }

  // While marking: the first tap marks a corner; the second, the opposite
  // corner, which sets the custom crop and ends marking
  private _cropTap(ev: { clientX: number; clientY: number }): void {
    // The uncropped picture on its way: taps wait for it
    if (this._waiting) return;
    if (this._shownCamera?.additional) {
      this._zoomTap(ev);
      return;
    }
    const view = this._viewNow();
    const point = view && this._pointOf(ev, view);
    if (!point) return;
    if (!this._first) {
      this._first = point;
      this._showCorner(0, point);
      this._showArea(point, point);
      this._showHint();
      return;
    }
    const first = this._first;
    const width = Math.abs(point.x - first.x), height = Math.abs(point.y - first.y);
    if (!width || !height) return;
    const entityId = this._marking!.camera;
    // The camera crops: the area sent is the one marked, widened or
    // heightened to the shape its picture may take (see cropAspect), within
    // the uncropped picture shown while marking
    const marked = { x: Math.min(point.x, first.x), y: Math.min(point.y, first.y), w: width, h: height };
    const whole = { x: view!.x, y: view!.y, w: view!.width, h: view!.height };
    const sent = shownArea(marked, cropAspect(width / height, whole.w / whole.h, this._keepShape), whole);
    const crop = {
      width: Math.round(sent.w), height: Math.round(sent.h),
      center_x: Math.round(sent.x + sent.w / 2), center_y: Math.round(sent.y + sent.h / 2),
    };
    CUSTOM_CROPS.set(entityId, crop);
    this._marking = undefined;
    this._first = undefined;
    // Both corners and the area stay until a picture with the crop arrives
    // (at most CROP_WAIT, should the crop never take effect)
    this._showCorner(1, point);
    this._showArea(first, point);
    this._wait("Cropping");
    this._sendCrop(entityId, crop);
    this._keysKey = undefined;
    this._refresh();
  }

  /** A tap while marking on the additional camera: a corner, as a share of the picture's box; the second applies the crop at once. */
  private _zoomTap(ev: { clientX: number; clientY: number }): void {
    const box = this._image?.getBoundingClientRect();
    if (!box?.width || !box.height) return;
    const point = { x: (ev.clientX - box.left) / box.width, y: (ev.clientY - box.top) / box.height, ...this._placeOf(ev) };
    if (point.x < 0 || point.x > 1 || point.y < 0 || point.y > 1) return;
    if (!this._first) {
      this._first = point;
      this._showCorner(0, point);
      this._showArea(point, point);
      this._showHint();
      return;
    }
    const first = this._first;
    const share = { x: Math.min(first.x, point.x), y: Math.min(first.y, point.y), w: Math.abs(point.x - first.x), h: Math.abs(point.y - first.y) };
    if (share.w < MIN_SHARE || share.h < MIN_SHARE) return;
    const entityId = this._marking!.camera;
    ZOOMS.set(entityId, { share, camera: box.width / box.height });
    this._stopMarking();
    this._zoom(entityId, true);
  }

  /** The additional camera's custom crop on (Custom) or off (Uncropped). */
  private _zoom(entityId: string, on: boolean): void {
    if (on) ZOOMED.add(entityId);
    else ZOOMED.delete(entityId);
    this._applyZoom();
    this._keysKey = undefined;
    this._refresh();
  }

  /**
   * Show the additional camera's custom crop while Custom is chosen and it
   * is not being marked: Home Assistant's image is zoomed (only a
   * transform, so its own layout never changes), the crop centered in the
   * box as far as the picture reaches. The laser's cameras crop at the camera.
   */
  private _applyZoom(): void {
    const image = this._image;
    if (!image) return;
    const camera = this._shownCamera;
    const zoom = camera?.additional && ZOOMED.has(camera.entityId) && this._marking?.camera !== camera.entityId ? ZOOMS.get(camera.entityId) : undefined;
    // The box takes the crop's shape (see cropAspect); the picture keeps its
    // own layout, zoomed so the part shown fills the box
    const aspect = zoom && cropAspect((zoom.share.w / zoom.share.h) * zoom.camera, zoom.camera, this._keepShape);
    const shown = zoom && shownArea(zoom.share, aspect! / zoom.camera);
    const cropped = !!shown && (shown.w < 0.999 || shown.h < 0.999);
    // Only the picture is zoomed, inside Home Assistant's image (see
    // ZOOM_SHEET), so its loading spinner keeps its size and place. The
    // image is centered in the box: a box taller than the picture leaves
    // its top lower by half the difference, which the zoom takes back
    const scale = cropped ? 1 / shown!.w : 1;
    const lower = cropped ? (zoom!.camera / aspect! - 1) / 2 : 0;
    const transform = cropped ? `translate(${-shown!.x * scale * 100}%, ${-(lower + shown!.y * scale) * 100}%) scale(${scale})` : "";
    if (image.shadowRoot) adopt(image.shadowRoot, ZOOM_SHEET);
    else if (transform) Promise.resolve(image.updateComplete).then(() => this._applyZoom());
    if (image.style.getPropertyValue("--xtool-zoom") !== transform) {
      if (transform) image.style.setProperty("--xtool-zoom", transform);
      else image.style.removeProperty("--xtool-zoom");
    }
    const ratio = cropped ? String(aspect) : "";
    if (this._shot.style.aspectRatio !== ratio) this._shot.style.aspectRatio = ratio;
    this._shot.classList.toggle("zoomed", cropped);
  }

  /** Keep camera aspect ratio: a custom crop shows in the camera's own shape. */
  private get _keepShape(): boolean {
    return this._config?.keep_aspect_ratio === true;
  }

  /** Taps wait, with this hint, until a picture of the crop sent arrives (see _arrived). */
  private _wait(text: string): void {
    clearTimeout(this._waiting?.timer);
    this._waiting = { before: this._cropKey(), changed: false, text, timer: setTimeout(() => this._cropDone(), CROP_WAIT) };
    this._showHint();
  }

  /** The crop sent is shown (or was given up on): taps mark corners again, and a crop marked leaves the picture. */
  private _cropDone(): void {
    clearTimeout(this._waiting?.timer);
    this._waiting = undefined;
    if (!this._marking || !this._first) this._clearCorners();
    this._showHint();
  }

  private _sendCrop(entityId: string, crop: Crop): void {
    (this._hass!.callService as (...args: unknown[]) => unknown)(DOMAIN, "camera", {
      crop_width: crop.width, crop_height: crop.height, crop_center_x: crop.center_x, crop_center_y: crop.center_y,
    }, { entity_id: entityId });
  }

  private _showHint(): void {
    const marking = !!this._camera && this._marking?.camera === this._camera;
    this._shot.classList.toggle("cropping", marking);
    this._hint.textContent = this._waiting ? this._waiting.text : !marking ? ""
      : this._first ? "Tap the opposite corner" : "Tap two opposite corners of the crop area";
  }

  private _currentCamera(cameras: Camera[]): string | undefined {
    const ids = cameras.map((camera) => camera.entityId);
    if (this._picked && ids.includes(this._picked)) return this._picked;
    const configured = cameras.find((camera) => camera.id === this._config!.camera)?.entityId;
    return configured ?? ids[0];
  }

  private _showCamera(): void {
    if (!this._hass || !this._config || !this._camera) return;
    if (!customElements.get("hui-image")) {
      // Loaded with Home Assistant's picture cards: ask the card helpers for one
      if (!this._loading) {
        this._loading = true;
        const camera = this._camera;
        window.loadCardHelpers?.()
          .then((helpers) => helpers.createCardElement({ type: "picture-entity", entity: camera, camera_image: camera }))
          .then(() => customElements.whenDefined("hui-image"))
          .then(() => {
            this._loading = false;
            this._showCamera();
          });
      }
      return;
    }
    // One Home Assistant image, for the camera shown, as its picture cards
    // have: it fetches a new photo every 10 s while it is on screen (or
    // streams, in the Live view); another camera gets an image of its own
    if (this._image?.cameraImage !== this._camera) {
      this._dropImage();
      this._image = document.createElement("hui-image") as Image;
      Object.assign(this._image, { entity: this._camera, cameraImage: this._camera, fitMode: "cover" });
      this._shot.prepend(this._image);
    }
    if (this._image.hass !== this._hass) this._image.hass = this._hass;
    if (this._image.cameraView !== this._view) this._image.cameraView = this._view;
    // Each camera's picture takes its own shape, or its custom crop's
    this._applyZoom();
    this._showHint();
    this._shot.setAttribute("aria-label", `${this._shownCamera?.label ?? ""} camera: ${this._marking ? "crop" : "open"}`);
    this._watchPictures();
    this._showTime();
  }

  // The time shown is when the latest picture arrived in Home Assistant's image
  private _watchPictures(): void {
    const root = this._image?.shadowRoot;
    if (!root) {
      Promise.resolve(this._image?.updateComplete).then(() => this._image?.shadowRoot && this._watchPictures());
      return;
    }
    if (this._watchedRoot === root) return;
    this._watchedRoot = root;
    root.addEventListener("load", () => this._arrived(), true);
  }

  /** A picture has arrived for the shown camera. */
  private _arrived(): void {
    // The first picture after the crop changed shows it: waiting is done
    if (this._waiting?.changed) this._cropDone();
    this._drawTarget();
    const additional = !!this._shownCamera?.additional;
    // While the laser is off or asleep it takes no photos: a picture that
    // loads then is an old one Home Assistant still serves, so the time
    // stays when the last one arrived while it could take one (the
    // additional camera takes its own)
    if (!additional && ["off", "sleeping"].includes(phaseNow(this._hass, this._entityId))) return;
    this._pictureAt = new Date();
    this._showTime();
  }

  /**
   * The last updated time along the bottom of the picture (an option, for
   * the Auto view): Home Assistant's timestamp display, the element the tile
   * card shows times with, in the tile card's time formats.
   */
  private _showTime(): void {
    const shown = this._config?.show_last_updated !== false && this._view === "auto" && this._pictureAt;
    if (!shown) {
      this._time.replaceChildren();
      return;
    }
    const chosen = cardOf(this)?.config?.time_format;
    this._stamp ??= document.createElement("hui-timestamp-display") as HTMLElement & Config;
    this._stamp.hass = this._hass;
    this._stamp.ts = this._pictureAt;
    this._stamp.format = TIME_FORMATS.includes(chosen) ? chosen : undefined;
    if (this._stamp.parentNode !== this._time) this._time.replaceChildren("Updated ", this._stamp);
  }
}
