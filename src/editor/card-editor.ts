// The card's editor: the laser (a device of the integration), the tile
// card's own editor without the options the card decides, and the card's
// own options under xTool.
import { css, html, LitElement, type TemplateResult } from "lit";
import { DOMAIN, ENABLED_COLOR, STATE_COLORS, TILE_EDITOR_TYPE } from "../const";
import {
  choiceHelp, connectionBadgeField, deviceField, editorStyles, featuresStyleField, fieldHelper, fieldLabel, fire, fromForm, groupOf, innerSection, memo,
  menuField, noteFeatures, productSection, select, StatesProvider, toForm, type Config, type HomeAssistant,
} from "@gizmogoody/card-package";
import { INTEGRATION, LOOK_OPTIONS, lookOf, overlayLooks, overlayStylesField, ownStyles } from "../machine/overlays";
import { LOOKS, STYLES } from "../card/looks";
import {
  badgeOptions, cardGroups, DEFAULT_FEATURES_POSITION, DIRECTIONS, EDGES, featuresOptions, laserStatus, minimal, OWN_KEYS, PREVIEW_OPEN, PROGRESS_DEFAULTS,
  progressOptions, SHOW_WHILE, statusBadgesOf, styleOf, tileConfig, withJobAttributes, xtoolStatusSensors,
} from "../card/options";

// Tile card options this card sets itself, so they are left out of its editor:
// the laser is chosen above it (as a device), and the icon is the state picture
const HIDDEN_TILE_OPTIONS = ["entity", "icon", "show_entity_picture"];

function hideOptions(schema: Config[], entities?: string[]): Config[] {
  return schema
    .filter((item) => !HIDDEN_TILE_OPTIONS.includes(item.name))
    .map((item) => {
      if (Array.isArray(item.schema)) return { ...item, schema: hideOptions(item.schema, entities) };
      // The entity picker offers the lasers' status sensors
      if (item.name === "entity" && entities) return { ...item, selector: { entity: { include_entities: entities } } };
      return item;
    });
}

type TileEditor = HTMLElement & { hass?: HomeAssistant; lovelace?: unknown; xtoolEntities?: string[]; setConfig(config: Config): void };
type TileCard = { getConfigElement(): Promise<TileEditor> };

/**
 * The tile card's editor, with the options above left out. It is the tile
 * card's own editor class, so it keeps every future change to it. If a Home
 * Assistant update renames its form layout, the editor still works and
 * simply shows those options again.
 */
function tileEditorType(): string | null {
  if (customElements.get(TILE_EDITOR_TYPE)) return TILE_EDITOR_TYPE;
  const Base = customElements.get("hui-tile-card-editor") as (new () => TileEditor & { _schema?: unknown }) | undefined;
  if (!Base) return null;
  customElements.define(TILE_EDITOR_TYPE, class extends Base {
    constructor() {
      super();
      const original = this._schema;
      if (typeof original !== "function") return;
      let lastIn: unknown, lastKey: string | undefined, lastOut: unknown;
      this._schema = (...args: unknown[]) => {
        const schema = original.apply(this, args);
        const key = (this.xtoolEntities ?? []).join(",");
        if (schema !== lastIn || key !== lastKey) {
          lastIn = schema;
          lastKey = key;
          lastOut = Array.isArray(schema) ? hideOptions(schema, this.xtoolEntities) : schema;
        }
        return lastOut;
      };
    }
  });
  return TILE_EDITOR_TYPE;
}

export class XtoolCardEditor extends LitElement {
  static override styles = [editorStyles, css`
    #tile { display: block; }
    .row { display: flex; align-items: center; gap: 12px; }
  `];

  private _hass?: HomeAssistant;
  private _config?: Config;
  private _lovelace?: unknown;
  private _tileEditor?: TileEditor;
  private _loading?: Promise<void>;
  private _statesProvider = new StatesProvider(this);

  constructor() {
    super();
    // A new editor: its preview starts expanded
    PREVIEW_OPEN.clear();
  }

  set hass(hass: HomeAssistant) {
    this._hass = hass;
    this._setTileEditorHass();
    this._refresh();
  }

  get hass(): HomeAssistant | undefined {
    return this._hass;
  }

  set lovelace(lovelace: unknown) {
    this._lovelace = lovelace;
    if (this._tileEditor) this._tileEditor.lovelace = lovelace;
  }

  get lovelace(): unknown {
    return this._lovelace;
  }

  setConfig(config: Config): void {
    noteFeatures(this._config?.features, config.features);
    this._config = minimal(config, this._hass);
    this._setTileEditorHass();
    this._setTileEditorConfig();
    this._refresh();
    if (JSON.stringify(this._config) !== JSON.stringify(config)) this._fire();
  }

  /** Draw now once on the page: a change shows in the form as it is made. */
  private _refresh(): void {
    this.requestUpdate();
    if (this.hasUpdated && this.isConnected) this.performUpdate();
  }

  /** The tile editor gets Home Assistant's own hass (its action editors need all of it); the states context, which its State content picker reads, carries the card's attributes. */
  private _setTileEditorHass(): void {
    if (!this._hass) return;
    this._statesProvider.states = withJobAttributes(this._hass, this._config?.entity).states;
    if (this._tileEditor) this._tileEditor.hass = this._hass;
  }

  private async _setTileEditorConfig(): Promise<void> {
    this._loading ??= this._loadTileEditor();
    await this._loading;
    if (this._config) this._tileEditor?.setConfig(tileConfig(this._config, this._hass));
  }

  private async _loadTileEditor(): Promise<void> {
    const helpers = await window.loadCardHelpers!();
    helpers.createCardElement({ type: "tile", entity: this._config?.entity });
    await customElements.whenDefined("hui-tile-card");
    const original = await (customElements.get("hui-tile-card") as unknown as TileCard).getConfigElement();
    const type = tileEditorType();
    const editor = type ? document.createElement(type) as TileEditor : original;
    editor.id = "tile";
    editor.addEventListener("config-changed", (ev) => {
      // The tile card's options changed: keep ours and pass the whole card on
      ev.stopPropagation();
      const c = this._config!;
      const detail = (ev as CustomEvent).detail.config;
      const own = Object.fromEntries(OWN_KEYS.filter((k) => k in c).map((k) => [k, c[k]]));
      const next: Config = { ...detail, ...own, type: c.type };
      delete next.show_entity_picture; // always on: the state picture is shown there
      this._config = minimal(next, this._hass);
      this._fire();
      // Some of the card's options show only for some tile options (Features position)
      this._refresh();
      // The tile editor shows a change only once its configuration is handed back
      editor.setConfig(tileConfig(this._config, this._hass));
      if (detail.entity) this._setTileEditorHass();
    });
    editor.xtoolEntities = xtoolStatusSensors(this._hass);
    if (this._lovelace) editor.lovelace = this._lovelace;
    this._tileEditor = editor;
    this._setTileEditorHass();
    this._refresh();
  }

  protected override render(): TemplateResult {
    const c = this._config;
    const hass = this._hass;
    const model = c ? styleOf(c, hass) : "none";
    const look = LOOKS[model];
    return html`
      ${deviceField({
        hass, label: "Laser",
        filter: { integration: DOMAIN, entity: [{ integration: DOMAIN, domain: "sensor", device_class: "enum" }] },
        entity: c?.entity,
        entityOf: (device) => laserStatus(this._hass, device),
        picked: (entity) => this._update({ entity }),
      })}
      ${this._tileEditor ?? html`<div id="tile"></div>`}
      ${productSection(hass, DOMAIN, "xTool", html`
        ${innerSection("Style", html`
          <ha-form id="style" .hass=${hass} .schema=${memo(this._styleSchema(model))} .data=${{ model }}
            .computeLabel=${fieldLabel} .computeHelper=${fieldHelper} @value-changed=${this._styleChanged}></ha-form>
          <div class="row" id="row" style=${look?.glare ? "" : "display: none"}><ha-button id="randomize" @click=${this._randomize}>Randomize reflections</ha-button></div>`,
          { id: "style-panel" })}
        <ha-form id="form" .hass=${hass} .schema=${c ? memo(this._schema(c, !!look)) : []} .data=${c ? this._data(c) : {}}
          .computeLabel=${fieldLabel} .computeHelper=${fieldHelper} @value-changed=${this._changed}></ha-form>`)}`;
  }

  private _styleSchema(model: string): Config[] {
    const lead = "The body and window drawn behind the card. Defaults to your laser's model.";
    return [{
      ...menuField({ name: "model", label: "Style", choices: STYLES, chosen: model }),
      helper: choiceHelp(lead, model === "none" ? "none" : "model", {
        none: "None: the card follows your theme.", model: "The model's own body and window colors.",
      }),
    }];
  }

  private _schema(c: Config, styled: boolean): Config[] {
    return [
      {
        type: "expandable", name: "features_options", title: "Features options",
        schema: [
          ...((c.features_position ?? DEFAULT_FEATURES_POSITION) === "inline" ? [{
            name: "last_full_width", label: "Last feature full width",
            helper: "The features sit beside the title in two columns. When the last one ends up alone in its row, it stretches across both columns instead of leaving the other empty.",
            selector: { boolean: {} },
          }] : []),
          ...(styled ? [featuresStyleField(featuresOptions(c).style, "body")] : []),
          {
            name: "enabled_color", label: "Enabled color",
            helper: "The color of keys that are on, and of sliders. Job keys and safety warnings keep their own colors.",
            selector: { ui_color: { default_color: ENABLED_COLOR, extra_options: STATE_COLORS } },
          },
        ],
      },
      {
        type: "expandable", name: "badges", title: "Badges",
        schema: [
          {
            name: "status", label: "Status badge",
            helper: "Shown at the top right of the card's icon. When several of the statuses chosen apply, the badge shows the first one in this list; when none applies, the badge is hidden.",
            selector: { select: { multiple: true, reorder: true, mode: "dropdown", options: statusBadgesOf(this._hass, c.entity).map(([value, text]) => ({ value, label: text })) } },
          },
          connectionBadgeField(badgeOptions(c).connection, "laser", {
            true: "Show: how Home Assistant reaches the laser (Ethernet, Wi-Fi or USB), or Unavailable while the laser is unavailable.",
            disconnected: "Show only when not connected: only while the laser is unavailable.",
          }),
          {
            name: "status_light", label: "Status light",
            helper: "A thin ring around the card's icon that copies the color and pattern of the laser's own status light.",
            selector: { boolean: {} },
          },
        ],
      },
      {
        name: "collapsible", label: "Collapsible",
        helper: "Tapping the card shows or hides its features, in place of the card's Tap behavior (under Interactions). Tapping the icon still works as set.",
        selector: { boolean: {} },
      },
      ...(c.collapsible !== false ? [
        { name: "expanded_at_load", label: "Expanded at load", selector: { boolean: {} } },
        { name: "expand_when_powered_on", label: "Expand when powered on", selector: { boolean: {} } },
        { name: "collapse_when_powered_off", label: "Collapse when powered off", selector: { boolean: {} } },
      ] : []),
      {
        type: "expandable", name: "progress_edge", title: "Progress edge",
        schema: [
          { name: "edge", label: "Edge", selector: select(EDGES) },
          {
            type: "grid", name: "", schema: [
              { name: "thickness", label: "Thickness (px)", selector: { number: { mode: "box", min: 1, max: 24, step: 1 } } },
              { name: "starts_at", label: "Starts at (%)", selector: { number: { mode: "box", min: 0, max: 100, step: 1 } } },
              { name: "ends_at", label: "Ends at (%)", selector: { number: { mode: "box", min: 0, max: 100, step: 1 } } },
            ],
          },
          { name: "direction", label: "Direction", selector: select(DIRECTIONS) },
          {
            name: "color", label: "Color",
            helper: "Follows the state: the laser's working color, amber when paused, green when finished. Thresholds: green above 60%, amber above 20%, red below. Or type any color.",
            selector: select([["state", "Follows the state"], ["thresholds", "Thresholds"]], { custom_value: true }),
          },
          { name: "show_percentage", label: "Show the percentage", selector: { boolean: {} } },
          {
            name: "show_while", label: "Show while",
            helper: "For a laser that does not report progress, the edge sweeps back and forth instead of filling.",
            selector: { select: { multiple: true, mode: "list", options: SHOW_WHILE.map(([value, text]) => ({ value, label: text })) } },
          },
        ],
      },
      ...overlayStylesField(this._hass, c.entity, c.overlay_styles),
    ];
  }

  private _data(c: Config): Config {
    return {
      features_options: featuresOptions(c),
      // The status light is the card's own option, shown with the badges
      badges: { ...toForm(badgeOptions(c, this._hass), cardGroups().badges), status_light: c.status_light !== false },
      progress_edge: progressOptions(c),
      collapsible: c.collapsible !== false,
      expanded_at_load: c.expanded_at_load === true,
      collapse_when_powered_off: c.collapse_when_powered_off !== false,
      expand_when_powered_on: c.expand_when_powered_on !== false,
      // Style shows Integration until one of its own is chosen
      overlay_styles: Object.fromEntries(overlayLooks(this._hass, c.entity).map((look) => [look.name,
        { ...(LOOK_OPTIONS[look.kind].includes("style") ? { style: INTEGRATION } : {}), ...lookOf(c.overlay_styles, look.name) }])),
    };
  }

  private _styleChanged = (ev: CustomEvent): void => {
    ev.stopPropagation();
    this._update({ style: { ...groupOf(this._config, "style"), ...ev.detail.value } });
  };

  private _randomize = (): void => {
    this._update({ style: { ...groupOf(this._config, "style"), reflections: 1 + Math.floor(Math.random() * 99999) } });
  };

  private _changed = (ev: CustomEvent): void => {
    ev.stopPropagation();
    const v = ev.detail.value;
    const { status_light, ...badges } = v.badges ?? {};
    this._update({
      features_options: v.features_options,
      badges: fromForm({ ...badges, status: badges.status ?? [] }, cardGroups().badges),
      status_light: status_light !== false,
      progress_edge: { ...PROGRESS_DEFAULTS, ...(v.progress_edge ?? {}) },
      collapsible: v.collapsible !== false,
      expanded_at_load: v.expanded_at_load === true,
      collapse_when_powered_off: v.collapse_when_powered_off !== false,
      expand_when_powered_on: v.expand_when_powered_on !== false,
      overlay_styles: ownStyles(v.overlay_styles),
    });
  };

  private _update(changes: Config): void {
    const next: Config = { ...this._config, ...changes };
    for (const [key, value] of Object.entries(changes)) if (value === undefined) delete next[key];
    this._config = minimal(next, this._hass);
    this._refresh();
    if ("entity" in changes) {
      this._setTileEditorHass();
      this._setTileEditorConfig();
    }
    this._fire();
  }

  private _fire(): void {
    fire(this, "config-changed", { config: this._config });
  }
}
