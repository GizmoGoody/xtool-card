// The card's editor: the laser (a device of the integration), the tile
// card's own editor without the options the card decides, and the card's
// own options under xTool.
import { css, html, LitElement, type TemplateResult } from "lit";
import { DOMAIN, ENABLED_COLOR, STATE_COLORS, TILE_EDITOR_TYPE } from "../const";
import {
  bindEntities, cardLoadField, choiceHelp, connectionBadgeField, createTileEditor, deviceField, editorStyles, featuresStyleField, featureSwitches, fieldHelper, fieldLabel, fire, fromChoose, fromForm,
  groupOf, innerSection, loadConditionsEditor, memo, menuField, noteFeatures, productSection, PROGRESS_BINDABLE, progressFormData, progressFromForm, progressSchema,
  StatesProvider, toChoose, toForm, type Choices, type Config, type EditorCard, type HomeAssistant, type SchemaItem, type TileEditor,
} from "@gizmogoody/card-package";
import { INTEGRATION, LOOK_OPTIONS, lookOf, overlayLooks, overlayStylesField, ownStyles } from "../machine/overlays";
import { LOOKS, STYLES } from "../card/looks";
import {
  badgeOptions, cardGroups, DEFAULT_FEATURES_POSITION, featuresOptions, INTERACTIONS, LASER_OFF, LASER_ON, laserStatus, minimal, OWN_KEYS, PREVIEW_VIEW,
  PROGRESS_DEFAULTS, progressVisibility, statusBadgesOf, styleOf, tileConfig, viewOptions, withJobAttributes,
} from "../card/options";

// The views menus' help
const NO_CHANGE = "Do nothing: the view stays as it is.";
const COMPACT_HELP = "Compact: shows the title row and the features chosen for the compact view.";

// The progress edge's fields (the shared progress bar's), with the card's own defaults and State color
const PROGRESS_EDITOR: EditorCard = {
  defaults: PROGRESS_DEFAULTS as Config,
  color: {
    include_state: true, default_color: "state",
    help: { state: "State: follows the laser's state (its working color while it processes, amber when paused, green when finished)." },
  },
};

export class XtoolCardEditor extends LitElement {
  static override styles = [editorStyles, css`
    #tile { display: block; }
    .row { display: flex; align-items: center; gap: 12px; }
    .visibility .heading { font-weight: 500; }
    .visibility .help { margin: 4px 0 12px; color: var(--secondary-text-color); }
  `];

  private _hass?: HomeAssistant;
  private _config?: Config;
  private _lovelace?: unknown;
  private _tileEditor?: TileEditor;
  private _loading?: Promise<void>;
  private _statesProvider = new StatesProvider(this);

  // Home Assistant's conditions editor, for the progress edge's visibility, once it is loaded
  private _conditionsReady = false;
  // Whether each of the edge's fields shows a value or an entity (see _edgeForm)
  private _edgeChoices: Choices = {};
  private _shownVisibility?: { key: string; conditions: unknown[] };

  constructor() {
    super();
    loadConditionsEditor().then(() => {
      this._conditionsReady = true;
      this.requestUpdate();
    });
    // A new editor: its preview starts expanded
    PREVIEW_VIEW.clear();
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
    const editor = await createTileEditor({ type: TILE_EDITOR_TYPE, entity: this._config?.entity ?? "", interactions: INTERACTIONS });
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
    const edge = c ? this._edgeForm(c) : undefined;
    const data = c ? this._data(c) : {};
    const views = viewOptions(c);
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
        <ha-form id="overlays" .hass=${hass} .schema=${c ? memo(overlayStylesField(hass, c.entity, c.overlay_styles)) : []} .data=${data}
          .computeLabel=${fieldLabel} .computeHelper=${fieldHelper} @value-changed=${this._overlaysChanged}></ha-form>
        <ha-form id="form" .hass=${hass} .schema=${c ? memo(this._schema(c, !!look)) : []} .data=${data}
          .computeLabel=${fieldLabel} .computeHelper=${fieldHelper} @value-changed=${this._changed}></ha-form>
        ${innerSection("Progress edge", html`
          <ha-form id="progress" .hass=${hass} .schema=${edge ? memo(edge.schema) : []} .data=${edge?.data ?? {}}
            .computeLabel=${fieldLabel} .computeHelper=${fieldHelper} @value-changed=${this._progressChanged}></ha-form>
          <div class="visibility">
            <div class="heading">Visibility</div>
            <p class="help">
              The progress edge shows when all conditions below are met. With no conditions, the edge always shows. By default,
              the edge shows while the laser is processing or paused. For a laser that does not report progress, the whole edge
              pulses instead of filling. While the dashboard is edited, and in this preview, the edge always shows, with a sample
              job at 75% when the laser has no job.
            </p>
            ${this._conditionsReady && c ? html`<ha-card-conditions-editor id="visibility" .hass=${hass} .conditions=${this._visibility(c)}
              @value-changed=${this._visibilityChanged}></ha-card-conditions-editor>` : ""}
          </div>`, { id: "progress-panel" })}
        ${innerSection("Views", html`
          <ha-form id="views" .hass=${hass} .schema=${memo(this._viewsSchema(views))} .data=${views}
            .computeLabel=${fieldLabel} .computeHelper=${fieldHelper} @value-changed=${this._viewsChanged}></ha-form>
          ${featureSwitches({ hass, features: c?.features, changed: this._featuresChanged })}`, { id: "views-panel" })}`)}`;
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
        type: "expandable", name: "features_options", title: "Features",
        schema: [
          ...((c.features_position ?? DEFAULT_FEATURES_POSITION) === "inline" ? [{
            name: "title_row", label: "Features in title row",
            helper: "On: the first feature sits beside the title when it fits there, also in the collapsed view. Off: the title row shows only the title, and every feature sits below it in two columns.",
            selector: { boolean: {} },
          }, {
            name: "last_full_width", label: "Last feature full width",
            helper: "The features sit below the title in two columns. When the last one ends up alone in its row, it stretches across both columns instead of leaving the other empty.",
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
            true: "Show: how Home Assistant reaches the laser (Ethernet, Wi-Fi or USB), or Not connected while it is off or unavailable.",
            disconnected: "Show only when not connected: only while the laser is off or unavailable.",
          }),
          {
            name: "status_light", label: "Status light",
            helper: "A thin ring around the card's icon that copies the color and pattern of the laser's own status light.",
            selector: { boolean: {} },
          },
        ],
      },
    ];
  }

  private _viewsSchema(views: Config): Config[] {
    return [
      cardLoadField(views.card_load),
      menuField({
        name: "laser_on", label: "When the laser turns on", choices: LASER_ON, chosen: views.laser_on,
        lead: "The view the card changes to when the laser turns on.",
        help: { none: NO_CHANGE, compact: COMPACT_HELP, expanded: "Expanded: shows every feature." },
      }),
      menuField({
        name: "laser_off", label: "When the laser turns off", choices: LASER_OFF, chosen: views.laser_off,
        lead: "The view the card changes to when the laser turns off.",
        help: { none: NO_CHANGE, compact: COMPACT_HELP, collapsed: "Collapsed: shows only the title row." },
      }),
    ];
  }

  private _data(c: Config): Config {
    return {
      features_options: featuresOptions(c),
      // The status light is the card's own option, shown with the badges
      badges: { ...toForm(badgeOptions(c, this._hass), cardGroups().badges), status_light: c.status_light !== false },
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
    });
  };

  private _overlaysChanged = (ev: CustomEvent): void => {
    ev.stopPropagation();
    this._update({ overlay_styles: ownStyles(ev.detail.value.overlay_styles) });
  };

  private _viewsChanged = (ev: CustomEvent): void => {
    ev.stopPropagation();
    this._update({ views: ev.detail.value });
  };

  /** Show in the compact view turned over for a feature: it is saved in the feature, which the tile card's editor has too. */
  private _featuresChanged = (features: Config[]): void => {
    noteFeatures(this._config?.features, features);
    this._update({ features });
  };

  /**
   * The progress edge's fields and data: each field that takes an entity is
   * a Value or Entity field, showing the choice kept in _edgeChoices.
   */
  private _edgeForm(c: Config): { schema: Config[]; data: Config } {
    const given = groupOf(c, "progress_edge");
    const data = toChoose(progressFormData(given, PROGRESS_EDITOR), PROGRESS_BINDABLE, this._edgeChoices);
    const fields = progressSchema(given, PROGRESS_EDITOR) as unknown as SchemaItem[];
    return { schema: bindEntities(fields, PROGRESS_BINDABLE, this._hass, data) as Config[], data };
  }

  private _progressChanged = (ev: CustomEvent): void => {
    ev.stopPropagation();
    const data = fromChoose(structuredClone(ev.detail.value), PROGRESS_BINDABLE, this._edgeChoices);
    this._update({ progress_edge: progressFromForm(data, groupOf(this._config, "progress_edge")) });
  };

  /**
   * The progress edge's visibility conditions: the same list while they do
   * not change, as a new one makes Home Assistant's conditions editor check
   * every condition again.
   */
  private _visibility(c: Config): unknown[] {
    const conditions = progressVisibility(c, this._hass);
    const key = JSON.stringify(conditions);
    if (this._shownVisibility?.key !== key) this._shownVisibility = { key, conditions };
    return this._shownVisibility.conditions;
  }

  private _visibilityChanged = (ev: CustomEvent): void => {
    ev.stopPropagation();
    this._update({ progress_edge: { ...groupOf(this._config, "progress_edge"), visibility: ev.detail.value } });
  };

  private _update(changes: Config): void {
    const next: Config = { ...this._config, ...changes };
    for (const [key, value] of Object.entries(changes)) if (value === undefined) delete next[key];
    this._config = minimal(next, this._hass);
    this._refresh();
    if ("entity" in changes) this._setTileEditorHass();
    if ("entity" in changes || "features" in changes) this._setTileEditorConfig();
    this._fire();
  }

  private _fire(): void {
    fire(this, "config-changed", { config: this._config });
  }
}
