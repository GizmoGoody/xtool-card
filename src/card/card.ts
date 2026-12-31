// The xTool card: Home Assistant's tile card, wrapped. The tile card still
// draws the name, state, actions and features. The card adds the state
// picture in place of the icon, the status and connection badges, the
// status light, the progress edge, an optional xTool style, and its views:
// Collapsed, Compact and Expanded.
import { html, LitElement, nothing, type TemplateResult } from "lit";
import { CARD_TYPE, cssColor, EDITOR_TYPE, ENABLED, formatDuration, phaseColor } from "../const";
import {
  adopt, amongFeatures, boxIn, cardActionFrom, CardMemory, featurePlaces, featureRadius, featuresIn, findAllDeep, findDeep, groupOf, InnerTile, nextView,
  sameValues, sheetOf, showsConnection, StatesProvider, statesWith, VIEWS, type Config, type HassEntity, type HomeAssistant, type TileCard, type View,
} from "@gizmogoody/card-package";
import { SAFETY_CHECKS } from "../machine/controls";
import { changedFor, deviceOf, statusOf } from "../machine/device";
import { lightOf, phaseOf, type Profile } from "../machine/models";
import type { XtoolFeature } from "../features/base";
import { TARGETS } from "../features/field";
import { checkFeatures, FEATURE_TAGS } from "../features";
import { XtoolControls, XtoolJob } from "../features/keyed";
import { CHANNEL_PAD, FLAT, glassReflections, LOOKS, TONE, WINDOW_MARGIN, type Look } from "./looks";
import {
  BADGE_RING, badgeOptions, BAR_DIRECTION, checkConfig, compactEmpty, DEFAULT_FEATURES_POSITION, featuresOptions, innerTileConfig, INTERACTIONS, minimal, PART_ATTRIBUTES,
  PREVIEW_VIEW, PROGRESS_DEFAULTS, progressOptions, sensorAttributes, styleOf, styleOptions, tileConfig, TRACK, viewChanges, viewOptions, xtoolStatusSensors,
} from "./options";
import { reducedMotion, statePicture } from "./picture";
import { cardStyles, HA_CONTROL_SHEET, LIGHT_SHEET } from "./styles";

interface Job {
  phase: string;
  value?: number;
  working: boolean;
  started?: number;
  taskTime: number;
  profile: Profile;
}

interface Badge { icon?: string; stateObj?: HassEntity; color: string; label: string }

/**
 * Home Assistant's own toggle feature, in Console: a slide with a beveled
 * tab. This styles parts inside Home Assistant's controls; if an update
 * renames them, they keep their usual look.
 */
let haControlSheet: CSSStyleSheet | undefined;
function styleHaControl(control: Element, on: boolean): void {
  const root = control.shadowRoot;
  if (!root) return;
  haControlSheet ??= sheetOf(HA_CONTROL_SHEET);
  adopt(root, haControlSheet);
  control.toggleAttribute("xtool-slide", on);
}

/**
 * The control Home Assistant draws for one of its own features shown inside
 * this card's (the fill light's slider): the feature element inside
 * hui-card-feature, and the control inside that.
 */
function haControlOf(slide: Element): Element {
  let el: Element | null = slide.querySelector("hui-card-feature");
  for (let depth = 0; depth < 2 && el?.shadowRoot; depth++) {
    const next = [...el.shadowRoot.children].find((c) => c.localName !== "style");
    if (!next) break;
    el = next;
  }
  return el ?? slide;
}

// Shown while the dashboard is edited, for a card whose Compact view is empty
const COMPACT_NOTE = "The compact view shows no feature yet. To choose one, open this card's editor, open a feature's settings, turn on Show in the compact view, and select Save.";
let alertLoaded = false;
/** Home Assistant loads its alert with the markdown card. */
function loadAlert(): void {
  if (alertLoaded || customElements.get("ha-alert")) return;
  alertLoaded = true;
  void window.loadCardHelpers?.().then((helpers) => helpers.createCardElement({ type: "markdown", content: "" }));
}

let lightSheet: CSSStyleSheet | undefined;
let plainSheet: CSSStyleSheet | undefined;

export class XtoolCard extends LitElement {
  static override styles = cardStyles;

  private _config?: Config;
  // The style shown: the one chosen, or the laser model's once Home Assistant is known
  private _style = "none";
  private _hass?: HomeAssistant;
  // The tile card inside the card: once it is there, it gets the card's class and hass
  private _innerTile = new InnerTile(() => {
    this._tile!.classList.add("tile");
    if (this._hass) this._setTileHass(this._hass);
    this._refresh();
  });
  private get _tile(): TileCard | undefined {
    return this._innerTile.element;
  }
  private _view: View = "collapsed";
  // The view this browser remembers for the laser's card
  private _memory?: CardMemory;
  private _wasOff?: boolean;
  private _preview?: boolean;
  private _layoutValue?: string;
  private _tapAt?: { x: number; y: number };
  private _job?: Job;
  private _started?: number;
  private _content?: string;
  private _timer?: ReturnType<typeof setInterval>;
  private _statesProvider = new StatesProvider(this);
  private _resize = new ResizeObserver(() => this._layout());
  // The tile card's hass: the card's entity with the state picture and the job's attributes (see _innerHass)
  private _picture?: string;
  private _pictureKey?: string;
  private _lastPicture?: string;
  private _sourceState?: HassEntity;
  private _lastExtra?: Record<string, string>;
  private _innerState?: HassEntity;
  private _innerFor?: HassEntity;
  private _outerHass?: HomeAssistant;
  private _inner?: HomeAssistant;
  private _windowSheet?: CSSStyleSheet;
  private _observed = new WeakSet<Node>();
  private _mutations?: MutationObserver;
  private _areasTimer?: ReturnType<typeof setTimeout>;
  private _areasKey?: string;
  private _placeTimer?: ReturnType<typeof setTimeout>;
  private _placedGroup?: Element;
  private _placedKey?: string;
  private _settling = false;
  private _settleUntil = 0;
  private _badgeRetry = false;

  static getConfigElement(): HTMLElement {
    return document.createElement(EDITOR_TYPE);
  }

  /**
   * A new card: the first xTool laser in Home Assistant, with Job and
   * Controls where the laser has controls for them; every other option at
   * its default.
   */
  static getStubConfig(hass: HomeAssistant): Config {
    const entity = xtoolStatusSensors(hass)[0];
    if (!entity) return { entity: "" };
    const device = deviceOf(hass, entity);
    const features = [XtoolJob, XtoolControls].filter((f) => f.supports(device, hass)).map((f) => ({ type: `custom:${f.type}` }));
    return minimal({ entity, ...(features.length ? { features } : {}) }, hass);
  }

  /** The card's configuration, as given. */
  get config(): Config | undefined {
    return this._config;
  }

  setConfig(config: Config): void {
    checkConfig(config);
    checkFeatures(config.features);
    // Unless one is chosen, the laser model's style, once Home Assistant is known (see set hass)
    this._config = config;
    this._style = styleOf(config, this._hass);
    // The cameras draw the overlays in the card's Overlay styles
    TARGETS.dispatchEvent(new Event("change"));
    this._memory = new CardMemory(CARD_TYPE, config.entity);
    this._view = this._preview ? PREVIEW_VIEW.get(config.entity) ?? "expanded" : this._loadView();
    this._wasOff = undefined;
    this._configureTile();
    this._picture = undefined;
    // Everything is shown anew for the new configuration
    const hass = this._hass;
    this._hass = undefined;
    if (hass) this.hass = hass;
    this._refresh();
  }

  private _configureTile(): void {
    this._innerTile.configure(innerTileConfig(this._config!, this._view, this._hass));
  }

  /** The tile card gets the changed hass, and so does the states context inside the card. */
  private _setTileHass(hass: HomeAssistant): void {
    const inner = this._innerHass(hass);
    this._statesProvider.states = inner.states;
    this._innerTile.hass = inner;
  }

  set hass(hass: HomeAssistant) {
    const before = this._hass;
    this._hass = hass;
    if (!this._config) return;
    // Another theme: its colors are on the page once Home Assistant has set them
    if (before && before.themes !== hass.themes) setTimeout(() => this._fillKeys(), 0);
    // The model's style, when none is chosen, can be known only now
    const style = styleOf(this._config, hass);
    const restyled = style !== this._style;
    this._style = style;
    // Nothing of this laser changed: the tile and its features have nothing new to show
    if (this._tile && !changedFor(before, hass, this._config.entity)) {
      if (restyled) this._refresh();
      return;
    }
    // The default State content follows the laser's entities
    const content = JSON.stringify(tileConfig(this._config, hass).state_content);
    if (content !== this._content) this._configureTile();
    this._content = content;
    this._job = this._jobState(hass);
    this._followPower(this._job.phase === "off");
    if (this._tile) this._setTileHass(hass);
    this._tick();
    this._refresh();
  }

  get hass(): HomeAssistant | undefined {
    return this._hass;
  }

  /** Draw now once on the page: the card shows a new state as soon as it is handed it, as Home Assistant's cards do. */
  private _refresh(): void {
    this.requestUpdate();
    if (this.hasUpdated && this.isConnected) this.performUpdate();
  }

  // Dashboard properties the tile card uses. In the editor's preview and
  // while the dashboard is edited, the card starts expanded and changes only
  // when tapped (see PREVIEW_VIEW); when the edit ends, it returns to how it
  // is shown on the dashboard
  set preview(value: boolean) {
    const was = this._preview;
    this._preview = value;
    this._innerTile.preview = value;
    if (!this._config || !value === !was) return;
    this._setView(value ? PREVIEW_VIEW.get(this._config.entity) ?? "expanded" : this._dashboardView(), false);
  }

  get preview(): boolean | undefined {
    return this._preview;
  }

  set layout(value: string) {
    this._layoutValue = value;
    this._innerTile.layout = value;
  }

  get layout(): string | undefined {
    return this._layoutValue;
  }

  /** The view to load: as this browser remembers it, or as views.card_load has it when no interaction changes the view. */
  private _loadView(): View {
    return this._memory!.load(viewOptions(this._config).card_load, viewChanges(this._config));
  }

  /** The view on the dashboard: the view to load, and no more than views.laser_off while the laser is off. */
  private _dashboardView(): View {
    return this._wasOff ? this._offView(this._loadView()) : this._loadView();
  }

  /** The view of a card that is shown while the laser is off already: views.laser_off can only show less. */
  private _offView(view: View): View {
    const off = viewOptions(this._config).laser_off;
    return off !== "none" && VIEWS.indexOf(off) < VIEWS.indexOf(view) ? off : view;
  }

  getCardSize(): number {
    // A camera picture is about five rows tall; every other feature is one
    const features = featuresIn(this._view, this._config?.features);
    const rows = features.reduce((sum, f) => sum + (f?.type === "custom:xtool-cameras" ? 5 : 1), 0);
    return 1 + rows;
  }

  /**
   * The tile card's columns, and a height that follows the content (rows:
   * auto): a camera's picture grows with the width, the features
   * come and go with the view, and the features take the rows their layout
   * needs. A fixed row count would leave a taller cell than the content,
   * and the tile card would share the spare height out above the title.
   */
  getGridOptions(): Config {
    const options: Config = { ...(this._tile?.getGridOptions?.() ?? { columns: 6 }), rows: "auto" };
    delete options.min_rows;
    return options;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    if (this.isUpdatePending && this._config) this.performUpdate();
    this._layout();
    this._tick();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    clearInterval(this._timer);
    this._timer = undefined;
  }

  protected override render(): TemplateResult | typeof nothing {
    if (!this._config) return nothing;
    const noted = !!this._preview && compactEmpty(this._config);
    this.toggleAttribute("noted", noted);
    if (noted) loadAlert();
    return html`${noted ? html`<ha-alert alert-type="info">${COMPACT_NOTE}</ha-alert>` : nothing}
      <div class="frame" @pointerdown=${this._pointerDown} @ll-custom=${this._interaction}>
        <div class="clip under"><div id="body"></div><div id="window"></div><div id="areas"></div></div>
        ${this._tile ?? nothing}
        <div class="clip over"><div id="edge"><div class="sweep"></div></div><span id="pct"></span></div>
        <span class="badge status" role="img"><ha-state-icon aria-hidden="true"></ha-state-icon></span>
        <span class="badge connection" role="img"><ha-state-icon aria-hidden="true"></ha-state-icon></span>
      </div>`;
  }

  protected override firstUpdated(): void {
    this._resize.observe(this._frame!);
  }

  protected override updated(): void {
    this._frame?.classList.toggle("off", this._job?.phase === "off");
    this._updateBadges();
    this._updateLight();
    this._updateEdge();
    this._layout();
  }

  private get _frame(): HTMLElement | null {
    return this.renderRoot?.querySelector<HTMLElement>(".frame") ?? null;
  }

  private _part<T extends Element = HTMLElement>(selector: string): T {
    return this.renderRoot.querySelector<T>(selector)!;
  }

  // An interaction set to one of the card's actions changes its view (see
  // INTERACTIONS), except one between the features, which reaches the card
  // behind them
  private _pointerDown = (ev: PointerEvent): void => {
    this._tapAt = { x: ev.clientX, y: ev.clientY };
  };

  private _interaction = (ev: Event): void => {
    const action = cardActionFrom(ev, INTERACTIONS);
    if (!action) return;
    ev.stopPropagation();
    const at = this._tapAt;
    this._tapAt = undefined;
    if (this._view !== "collapsed" && at && amongFeatures(this._tile, at)) return;
    const to = nextView(this._view, action);
    if (to) this._setView(to);
  };

  /**
   * The card follows the laser's power, as its views options say: to
   * views.laser_on when the laser turns on, and to views.laser_off when it
   * turns off. A card that loads while the laser is off shows no more than
   * views.laser_off. The browser remembers the view an interaction chose,
   * not these. A job changes nothing.
   */
  private _followPower(off: boolean): void {
    const was = this._wasOff;
    this._wasOff = off;
    if (off === was || this._preview) return;
    const { laser_on, laser_off } = viewOptions(this._config);
    const to = off ? (was === undefined ? this._offView(this._view) : laser_off) : was ? laser_on : "none";
    if (to !== "none" && to !== this._view) this._setView(to, false);
  }

  private _setView(view: View, remember = true): void {
    this._view = view;
    if (this._preview) PREVIEW_VIEW.set(this._config!.entity, view);
    else if (remember) this._memory!.write({ view });
    this._configureTile();
    this._areasKey = undefined;
    this._layout();
  }

  /** The job as the card shows it: phase, progress (0 to 1), start time. */
  private _jobState(hass: HomeAssistant): Job {
    const id = this._config!.entity;
    const status = statusOf(hass, id);
    const statusObj = status ? hass.states[status] : undefined;
    const phase = phaseOf(statusObj?.state);
    const { roles, profile } = deviceOf(hass, id);
    const progressId = roles.progress;
    const raw = progressId ? Number(hass.states[progressId]?.state) : NaN;
    const value = Number.isFinite(raw) ? Math.max(0, Math.min(1, raw / 100)) : undefined;
    const working = phase === "processing" || phase === "paused";
    if (!working) this._started = undefined;
    else if (this._started === undefined) {
      // Counted from when the status last changed: the job's start, unless
      // the card first sees the job while it is paused
      const changed = Date.parse(statusObj?.last_changed ?? "");
      this._started = Number.isFinite(changed) ? changed : Date.now();
    }
    const taskTimeId = roles.task_time;
    const taskTime = taskTimeId ? Number(hass.states[taskTimeId]?.state) : NaN;
    return { phase, value, working, started: this._started, taskTime, profile };
  }

  /** The attributes for the tile card's State content (see JOB_ATTRIBUTES). */
  private _attributes(): Record<string, string> {
    const { phase, value, working, started, taskTime } = this._job!;
    const hass = this._hass!, entity = this._config!.entity;
    const extra = sensorAttributes(hass, entity);
    if (working && value !== undefined) extra.progress = `${Math.round(value * 100)} %`;
    if (working && started !== undefined) extra.elapsed = formatDuration((Date.now() - started) / 1000);
    if (phase === "finished" && Number.isFinite(taskTime)) extra.job_time = formatDuration(taskTime);
    const { roles } = deviceOf(hass, entity);
    for (const [name, role, onText, offText, otherwise] of PART_ATTRIBUTES) {
      const entityId = roles[role] ?? (otherwise ? roles[otherwise] : undefined);
      const state = entityId ? hass.states[entityId]?.state : undefined;
      if (state === "on") extra[name] = onText;
      else if (state === "off") extra[name] = offText;
    }
    return extra;
  }

  /**
   * The Home Assistant object the tile card sees: the same, except that the
   * card's entity has the state picture and the job's attributes. The
   * changed state object is reused until any of them changes.
   */
  private _innerHass(hass: HomeAssistant): HomeAssistant {
    const entity = this._config?.entity;
    const stateObj = entity ? hass.states[entity] : undefined;
    if (!stateObj || !this._job) return hass;
    const { phase, profile, started } = this._job;
    const pictureKey = `${phase}|${profile.laser}|${profile.galvo}|${started}|${this._style}|${reducedMotion()}`;
    if (pictureKey !== this._pictureKey || !this._picture) {
      this._pictureKey = pictureKey;
      this._picture = statePicture(phase, phaseColor(phase, profile.laser) ?? "", {
        galvo: profile.galvo, seed: started ?? 1, backing: this._style !== "none", motion: !reducedMotion(),
      });
    }
    const extra = this._attributes();
    if (this._sourceState !== stateObj || this._lastPicture !== this._picture || !sameValues(this._lastExtra, extra)) {
      this._sourceState = stateObj;
      this._lastPicture = this._picture;
      this._lastExtra = extra;
      this._innerState = { ...stateObj, attributes: { ...stateObj.attributes, ...extra, entity_picture: this._picture } };
    }
    if (this._outerHass === hass && this._innerFor === this._innerState) return this._inner!;
    this._outerHass = hass;
    this._innerFor = this._innerState;
    this._inner = { ...hass, states: statesWith(hass.states, entity!, this._innerState!) };
    return this._inner;
  }

  /** While a job runs and State content shows its time, the time counts up each second. */
  private _tick(): void {
    const shown = ([] as string[]).concat(this._config?.state_content ?? []).includes("elapsed");
    const run = this.isConnected && shown && this._job?.phase === "processing";
    if (run && !this._timer) {
      this._timer = setInterval(() => {
        if (this._tile && this._hass) this._setTileHass(this._hass);
      }, 1000);
    } else if (!run && this._timer) {
      clearInterval(this._timer);
      this._timer = undefined;
    }
  }

  /**
   * What the status badge shows, or undefined: the first of the chosen
   * statuses, in the order chosen, that applies.
   */
  private _statusBadgeNow(): Badge | undefined {
    const hass = this._hass!, id = this._config!.entity;
    const chosen: string[] = badgeOptions(this._config, hass).status;
    const { roles } = deviceOf(hass, id);
    const stateOf = (role?: string) => (role && roles[role] ? hass.states[roles[role]]?.state : undefined);
    const phase = this._job!.phase;
    const error = "var(--error-color, #db4437)", warning = "var(--warning-color, #ffa600)";
    // The first safety check that is off: its own icon tells which
    const checkOff = SAFETY_CHECKS.find((role) => stateOf(role) === "off");
    // Each option: what applies now, as [applies, icon, color, label], most
    // urgent first. The icon is an entity's own (as Home Assistant shows it)
    // or, for a phase of the job, one of Home Assistant's icons
    type Option = [boolean, { icon?: string; entity?: string }, string, string];
    const options: Record<string, Option[]> = {
      alarm: [
        [phase === "fire", { icon: "mdi:fire" }, error, "Fire warning"],
        [phase === "overheat", { icon: "mdi:thermometer-alert" }, error, "Laser overheat"],
        [stateOf("alarm") === "on", { entity: roles.alarm }, error, "Alarm"],
        [phase === "error", { icon: "mdi:alert" }, error, "Alarm"],
      ],
      safety_key: [[stateOf("safety_key") === "off", { entity: roles.safety_key }, warning, "Safety key removed"]],
      lid: [[stateOf("lid") === "on", { entity: roles.lid }, warning, "Lid open"]],
      safety_checks: [[!!checkOff, { entity: checkOff && roles[checkOff] }, warning, "A safety check is off"]],
      firmware: [[stateOf("firmware") === "on", { entity: roles.firmware }, "var(--info-color, #039be5)", "Firmware update available"]],
    };
    for (const option of chosen) {
      const hit = (options[option] ?? []).find(([applies]) => applies);
      if (hit) return { icon: hit[1].icon, stateObj: hit[1].entity ? hass.states[hit[1].entity] : undefined, color: hit[2], label: hit[3] };
    }
    return undefined;
  }

  /**
   * What the connection badge shows, or undefined: Unavailable while the
   * Status entity is, otherwise how Home Assistant reaches the laser (its
   * Connection sensor), in the enabled color.
   */
  private _connectionBadgeNow(): Badge | undefined {
    const option = badgeOptions(this._config).connection;
    if (option === false) return undefined;
    const hass = this._hass!, id = this._config!.entity;
    const status = statusOf(hass, id);
    if (!status || hass.states[status]?.state === "unavailable") return { icon: "mdi:lan-disconnect", color: "#616161", label: "Unavailable" };
    if (!showsConnection(option, true)) return undefined;
    // The Connection sensor's own icon (Ethernet, Wi-Fi, USB), as Home Assistant shows it
    const stateObj = hass.states[deviceOf(hass, id).roles.connection];
    if (!stateObj || ["unknown", "unavailable"].includes(stateObj.state)) return undefined;
    return { stateObj, color: ENABLED, label: `Connection: ${hass.formatEntityState(stateObj)}` };
  }

  private _updateBadges(): void {
    const ready = this._hass && this._job;
    const status = this._showBadge(this._part(".badge.status"), ready ? this._statusBadgeNow() : undefined);
    const connection = this._showBadge(this._part(".badge.connection"), ready ? this._connectionBadgeNow() : undefined);
    if (status || connection) this._placeBadges();
  }

  /** Show a badge (or hide it, for none); whether it shows. */
  private _showBadge(el: HTMLElement, badge?: Badge): boolean {
    el.classList.toggle("on", !!badge);
    if (!badge) {
      el.removeAttribute("aria-label");
      el.title = "";
      return false;
    }
    el.style.background = badge.color;
    // Home Assistant's state icon: the entity's own icon, or the icon given
    const icon = el.querySelector("ha-state-icon") as HTMLElement & Config;
    if (icon.hass !== this._hass) icon.hass = this._hass;
    if (icon.stateObj !== badge.stateObj) icon.stateObj = badge.stateObj;
    if (icon.icon !== badge.icon) icon.icon = badge.icon;
    el.title = badge.label;
    el.setAttribute("aria-label", badge.label);
    return true;
  }

  private get _badgesShown(): boolean {
    return !!this.renderRoot?.querySelector(".badge.on");
  }

  // The badges sit tucked in from the picture's edge, on a circle at
  // BADGE_RING of its radius: the status badge up and to the right, the
  // connection badge down and to the right
  private _placeBadges(): void {
    const icon = this._tile?.shadowRoot?.querySelector("ha-tile-icon");
    if (!icon) {
      if (this._tile && !this._badgeRetry) {
        this._badgeRetry = true;
        Promise.resolve(this._tile.updateComplete).then(() => {
          this._badgeRetry = false;
          if (this._tile?.shadowRoot?.querySelector("ha-tile-icon")) this._placeBadges();
        });
      }
      return;
    }
    const frameEl = this._frame!;
    const frame = frameEl.getBoundingClientRect(), box = icon.getBoundingClientRect();
    if (!box.width) return;
    const scale = frame.width / frameEl.offsetWidth || 1;
    const r = box.width / 2 / scale;
    const cx = (box.left - frame.left) / scale + r, cy = (box.top - frame.top) / scale + r;
    const ring = r * BADGE_RING;
    const status = this._part(".badge.status"), connection = this._part(".badge.connection");
    status.style.left = connection.style.left = `${cx + ring * .7071}px`;
    status.style.top = `${cy - ring * .7071}px`;
    connection.style.top = `${cy + ring * .7071}px`;
  }

  /** The machine's status light, as a ring around the state picture. */
  private _updateLight(): void {
    const tile = this._tile, root = tile?.shadowRoot;
    if (!tile || !root) return;
    lightSheet ??= sheetOf(LIGHT_SHEET);
    if (!adopt(root, lightSheet)) {
      console.warn("xTool card: could not draw the status light");
      return;
    }
    const entity = this._config!.entity;
    const status = this._hass ? statusOf(this._hass, entity) : undefined;
    const light = status && this._config!.status_light !== false
      ? lightOf(deviceOf(this._hass, entity).profile, this._hass!.states[status]?.state) : undefined;
    if (!light) {
      tile.removeAttribute("xtool-light");
      return;
    }
    tile.style.setProperty("--xtool-light", light[0]);
    tile.setAttribute("xtool-light", light[1]);
  }

  /** The progress edge, as configured, for the job's phase. */
  private _updateEdge(): void {
    const edge = this._part("#edge"), pct = this._part("#pct");
    const p = progressOptions(this._config);
    const job = this._job;
    const showWhile: string[] = Array.isArray(p.show_while) ? p.show_while : PROGRESS_DEFAULTS.show_while;
    edge.className = "";
    edge.removeAttribute("style");
    pct.className = "";
    if (!job || p.edge === "none" || !showWhile.includes(job.phase)) return;
    const value = job.phase === "finished" ? 1 : job.value;
    const determinate = value !== undefined;
    const color = this._edgeColor(p.color, job, value);
    const thickness = Math.max(1, Math.min(24, Number(p.thickness) || PROGRESS_DEFAULTS.thickness));
    const clamp = (v: unknown, d: number) => (Number.isFinite(Number(v)) ? Math.max(0, Math.min(100, Number(v))) : d);
    let start = clamp(p.starts_at, 0), end = clamp(p.ends_at, 100);
    if (start > end) [start, end] = [end, start];
    const counter = p.direction === "counterclockwise";
    edge.classList.add("on");
    if (!determinate) edge.classList.add("indeterminate");
    if (p.edge === "around") {
      edge.classList.add("around");
      edge.style.padding = `${thickness}px`;
      if (!determinate) {
        edge.style.background = color;
      } else {
        const deg = Math.round(value! * 36000) / 100;
        edge.style.background = counter
          ? `conic-gradient(from 0deg, ${TRACK} 0deg ${360 - deg}deg, ${color} ${360 - deg}deg 360deg)`
          : `conic-gradient(from 0deg, ${color} 0deg ${deg}deg, ${TRACK} ${deg}deg 360deg)`;
      }
    } else {
      const horizontal = p.edge === "top" || p.edge === "bottom";
      edge.classList.add(horizontal ? "horizontal" : "vertical");
      const place = ({
        top: `top: 0; left: 0; right: 0; height: ${thickness}px;`,
        bottom: `bottom: 0; left: 0; right: 0; height: ${thickness}px;`,
        left: `top: 0; bottom: 0; left: 0; width: ${thickness}px;`,
        right: `top: 0; bottom: 0; right: 0; width: ${thickness}px;`,
      } as Record<string, string>)[p.edge];
      const direction = BAR_DIRECTION[p.edge][counter ? "counterclockwise" : "clockwise"];
      // Rounded: 100 * 0.42 is 42.00000000000001 in floating point
      const stop = Math.round((start + (end - start) * (value ?? 0)) * 100) / 100;
      const background = determinate
        ? `linear-gradient(${direction}, ${TRACK} 0%, ${TRACK} ${start}%, ${color} ${start}%, ${color} ${stop}%, ${TRACK} ${stop}%, ${TRACK} 100%)`
        : TRACK;
      edge.style.cssText = `${place} background: ${background}; transition: background 3s linear;`;
      edge.querySelector<HTMLElement>(".sweep")!.style.background = color;
    }
    if (p.show_percentage && determinate) {
      pct.classList.add("on");
      pct.textContent = `${Math.round(value! * 100)}%`;
      pct.style.color = color;
    }
  }

  private _edgeColor(spec: string | undefined, job: Job, value?: number): string {
    if (spec === "thresholds" && value !== undefined) {
      if (value > 0.6) return "var(--success-color, #43a047)";
      if (value > 0.2) return "var(--warning-color, #ffa600)";
      return "var(--error-color, #db4437)";
    }
    if (!spec || spec === "state" || spec === "thresholds") return phaseColor(job.phase, job.profile.laser) ?? "";
    return cssColor(spec);
  }

  private _layout(): void {
    const frame = this._frame;
    if (!this._config || !frame) return;
    const style = this._style;
    const tone = TONE[style];
    const look: Look | undefined = LOOKS[style];
    frame.classList.toggle("styled", !!look);
    frame.classList.toggle("plain", !!look?.plain);
    // A number field is a pane of the window's glass (see the features' styles)
    for (const [name, value] of [["--xtool-field", look && "var(--xtool-glass)"], ["--xtool-field-opacity", look && "1"],
      ["--xtool-field-text", look?.ink], ["--xtool-field-edge", look && "var(--xtool-edge)"],
      ["--xtool-body", look?.body], ["--xtool-glass", look?.glass], ["--xtool-edge", look?.edge]] as [string, string | undefined][]) {
      if (value) frame.style.setProperty(name, value);
      else frame.style.removeProperty(name);
    }
    // The Enabled color, for every feature inside
    const enabled = groupOf(this._config, "features_options").enabled_color;
    if (enabled) this.style.setProperty("--xtool-enabled-color", cssColor(enabled));
    else this.style.removeProperty("--xtool-enabled-color");
    if (tone) {
      const { reflections } = styleOptions(this._config);
      this._part("#window").style.setProperty("--xtool-gloss", look.glare ? glassReflections(look.glare, reflections) : "none");
    }
    if (this._tile) {
      this._tile.classList.toggle("dark", tone === "dark");
      this._tile.classList.toggle("light", tone === "light");
      this._tile.classList.toggle("solid", !!tone && this._featuresStyle() !== "match");
      // For the space under the title row (see _styleWindowText)
      this._tile.style.setProperty("--xtool-channel-pad", `${CHANNEL_PAD[this._featuresStyle()]}px`);
      this._tile.style.setProperty("--xtool-window-margin", `${tone ? WINDOW_MARGIN : 0}px`);
      this._styleWindowText(look);
    }
    this._settle();
    this._fillKeys();
  }

  /** The features' filled keys again, for the text color the style or the theme gives them now. */
  private _fillKeys(): void {
    for (const el of findAllDeep(this._tile?.shadowRoot, FEATURE_TAGS.join(", "))) (el as Partial<XtoolFeature>).fillKeys?.();
  }

  /** Lay out what the tile card's own layout decides: run again as it settles (see _drawAreas). */
  private _placeAll(): void {
    this._removeDividers();
    this._placeFeatures();
    this._clampCorners();
    this._drawWindow();
    this._drawAreas();
    if (this._badgesShown) this._placeBadges();
  }

  /**
   * Place the features below the title in the tile card's feature grid
   * (see featurePlaces), as inline grid places on Home Assistant's own
   * feature items. Only when the card's options call for it: otherwise the
   * grid is Home Assistant's as it is. The places are written after the
   * layout pass (they change the card's height), and only when they change.
   */
  private _placeFeatures(): void {
    const group = findAllDeep(this._tile?.shadowRoot, 'hui-card-features[slot="features"]')[0] as HTMLElement | undefined;
    const items = [...(group?.shadowRoot?.querySelectorAll<HTMLElement & { feature?: Config }>("hui-card-feature") ?? [])];
    const inline = (this._config!.features_position ?? DEFAULT_FEATURES_POSITION) === "inline";
    const lastWide = featuresOptions(this._config).last_full_width;
    const isCamera = (item: HTMLElement & { feature?: Config }) => item.feature?.type === "custom:xtool-cameras";
    // With nothing beside the title, Home Assistant lays the features below it in one column: the card places them in two
    const below = inline && innerTileConfig(this._config!, this._view, this._hass).features_position === "bottom";
    const placed = inline && items.length > 0 && (below || !lastWide || items.some(isCamera));
    const gap = placed ? parseFloat(getComputedStyle(group!).rowGap) || 0 : 0;
    // A feature that shows nothing (Focus with the inner lens) takes no place
    const shown = items.filter((item) => item.style.display !== "none");
    const { places, rows } = placed
      ? featurePlaces(shown.map((item) => ({ tall: isCamera(item), full: isCamera(item) && item.feature!.full_width !== false, height: item.offsetHeight })), gap, lastWide)
      : { places: [], rows: [] };
    const key = JSON.stringify([places, rows, items.length - shown.length]);
    if (group === this._placedGroup && key === this._placedKey) return;
    clearTimeout(this._placeTimer);
    this._placeTimer = setTimeout(() => {
      this._placedGroup = group;
      this._placedKey = key;
      if (!group) return;
      // Two columns for one feature below the title that takes one
      group.style.gridTemplateColumns = places.some((p) => p.columns === 2) && group.getAttribute("columns") !== "2" ? "repeat(2, minmax(0, 1fr))" : "";
      group.style.gridTemplateRows = rows.includes("1fr") ? rows.join(" ") : "";
      for (const item of items) {
        const place = places[shown.indexOf(item)];
        item.style.gridColumn = place?.column ?? "";
        item.style.gridRow = place?.row ?? "";
        // Each feature as tall as itself, so the rows beside a picture
        // follow the features' own heights
        item.style.alignSelf = place ? "start" : "";
        if (place) item.style.setProperty("--feature-columns", `${place.columns}`);
        else item.style.removeProperty("--feature-columns");
      }
    }, 0);
  }

  /**
   * The title's text on the window, in the style's own colors, and the
   * space below the title row. This styles the tile card's title from
   * inside it; if Home Assistant renames that part, the title keeps the
   * body's text color.
   */
  private _styleWindowText(look?: Look): void {
    const root = this._tile?.shadowRoot;
    if (!root) return;
    this._windowSheet ??= new CSSStyleSheet();
    this._windowSheet.replaceSync(`
        /* Space between the title row and the features below it (none
           while collapsed, when no features show below): from the window's
           edge to the first patch or channel, the same as between two rows
           of them (the feature gap, less a pad on each side) */
        hui-card-features[slot="features"] {
          margin-top: calc(var(--ha-card-feature-gap, 12px) - var(--xtool-window-margin, 0px) - var(--xtool-channel-pad, 0px));
        }
        ${look ? `ha-tile-info { ${look.text}; }` : ""}`);
    if (!adopt(root, this._windowSheet)) console.warn("xTool card: could not style the title on the window");
  }

  /**
   * The tile card's title row: its height when nothing stretches it (its
   * minimum, one row), and the middle of its icon, in the card's own pixels.
   */
  private _titleRow(): { height: number; middle: number } | null {
    const root = this._tile?.shadowRoot;
    const content = root && findDeep(root, "ha-tile-container")?.shadowRoot?.querySelector(".content");
    const icon = root && findDeep(root, "ha-tile-icon");
    const box = icon && boxIn(this._frame!, icon);
    const height = content ? parseFloat(getComputedStyle(content).minHeight) : NaN;
    if (!box || !Number.isFinite(height) || !height) return null;
    return { height, middle: box.y + box.h / 2 };
  }

  /**
   * The window covers the title row (and any feature beside it); the body
   * shows below, behind the features. It is one row tall whatever the
   * card's height, 4 px inside the row's edges. Read from the tile card's
   * rendered layout; if it ever changes, the window covers the whole card.
   */
  private _drawWindow(): void {
    if (!TONE[this._style]) return;
    const frame = this._frame!;
    const W = frame.offsetWidth, H = frame.offsetHeight;
    if (!W || !H) return;
    const margin = WINDOW_MARGIN;
    let top = margin, bottom = H - margin;
    const row = this._titleRow();
    if (row) {
      top = Math.max(margin, row.middle - row.height / 2 + margin);
      bottom = Math.min(H - margin, row.middle + row.height / 2 - margin);
    }
    Object.assign(this._part("#window").style, {
      left: `${margin}px`, top: `${top}px`, width: `${W - 2 * margin}px`, height: `${Math.max(0, bottom - top)}px`,
    });
  }

  /**
   * The card's corners: the theme's, but never rounder than half the title
   * row (one row of the tile card), so the card keeps the corners it shows
   * collapsed, however tall it is.
   */
  private _clampCorners(): void {
    const frame = this._frame!;
    const row = this._titleRow();
    frame.style.removeProperty("--ha-card-border-radius");
    if (!row) return;
    const themed = parseFloat(getComputedStyle(frame).borderTopLeftRadius);
    const half = row.height / 2;
    if (Number.isFinite(themed) && themed > half) frame.style.setProperty("--ha-card-border-radius", `${half}px`);
  }

  /**
   * The areas the feature controls take, in the card's own pixels: each
   * control, except that each button of this card's features counts on its
   * own, so the body shows between them.
   */
  private _featureAreas(): { x: number; y: number; w: number; h: number; radius: number }[] {
    const root = this._tile?.shadowRoot;
    if (!root) return [];
    const areas = [];
    for (const wrap of findAllDeep(root, "hui-card-feature")) {
      // The feature this card's fill light shows is measured with it
      if (FEATURE_TAGS.includes(((wrap.getRootNode() as ShadowRoot)?.host as Element | undefined)?.localName ?? "")) continue;
      this._watchAdded(wrap.shadowRoot);
      const inner = wrap.shadowRoot ?? wrap;
      const ours = findDeep(inner, FEATURE_TAGS.join(", "));
      this._watchAdded(ours?.shadowRoot);
      const keys = ours ? [...(ours.shadowRoot?.querySelectorAll(".key, .shot, .slide:not([hidden]), .field, ha-tile-icon") ?? [])] : [];
      const element = [...inner.children].find((c) => c.tagName !== "STYLE");
      for (const key of keys.length ? keys : [element]) {
        // A Home Assistant feature inside one of this card's: its own control
        const el = key?.classList?.contains("slide") ? haControlOf(key) : key;
        const b = el && boxIn(this._frame!, el);
        if (!b) continue;
        // A tile icon is round; every other control has the features' corners
        areas.push({ ...b, radius: el.localName === "ha-tile-icon" ? b.h / 2 : featureRadius(el, b.h) });
      }
    }
    this._watchAdded(root);
    return areas;
  }

  /**
   * Home Assistant draws a vertical divider before each feature in a second
   * column. Taken out here, from inside the tile card's feature groups; if
   * Home Assistant renames that part, the dividers simply stay. The feature
   * beside the title also keeps a steady height.
   */
  private _removeDividers(): void {
    const root = this._tile?.shadowRoot;
    if (!root) return;
    plainSheet ??= sheetOf(`
      .divided { border-inline-start: none !important; margin-inline-start: 0 !important; padding-inline-start: 0 !important; }
      /* The feature beside the title keeps the height it has when the card
         is collapsed; the tile card would let it fill a taller row once
         features show below it */
      :host([slot="features-inline"]) { --feature-height: var(--ha-space-9, 36px) !important; }`);
    for (const group of findAllDeep(root, "hui-card-features")) {
      if (group.shadowRoot && !adopt(group.shadowRoot, plainSheet)) console.warn("xTool card: could not remove the feature dividers");
    }
  }

  // Console: this card's buttons become keys, and Home Assistant's toggle a slide
  private _styleControls(keys: boolean): void {
    const root = this._tile?.shadowRoot;
    if (!root) return;
    for (const el of findAllDeep(root, FEATURE_TAGS.join(", "))) el.toggleAttribute("console-keys", keys);
    for (const el of findAllDeep(root, "ha-control-switch")) styleHaControl(el, keys);
  }

  // Draw again when elements are added in the tile card (features render late)
  private _watchAdded(root?: Node | null): void {
    if (!root || this._observed.has(root)) return;
    this._observed.add(root);
    this._mutations ??= new MutationObserver(() => {
      clearTimeout(this._areasTimer);
      this._areasTimer = setTimeout(() => this._layout(), 0);
    });
    this._mutations.observe(root, { childList: true, subtree: true });
  }

  /** The features style drawn: Match without an xTool style. */
  private _featuresStyle(): string {
    return TONE[this._style] ? featuresOptions(this._config).style : "match";
  }

  private _drawAreas(): void {
    const style = this._featuresStyle();
    const box = this._part("#areas");
    this._styleControls(style === "console");
    if (style === "match") {
      box.replaceChildren();
      this._areasKey = undefined;
      return;
    }
    const pad = CHANNEL_PAD[style];
    const areas = this._featureAreas().map((b) => ({
      x: b.x - pad, y: b.y - pad, w: b.w + 2 * pad, h: b.h + 2 * pad,
      radius: Math.min(b.radius + pad, (b.h + 2 * pad) / 2),
    }));
    const key = style + JSON.stringify(areas.map((a) => [a.x, a.y, a.w, a.h, a.radius].map(Math.round)));
    if (key === this._areasKey) return;
    this._areasKey = key;
    box.style.setProperty("--flat", FLAT[this._style] ?? "transparent");
    box.replaceChildren(...areas.map((a) => {
      const el = document.createElement("div");
      el.className = `area ${style}`;
      Object.assign(el.style, { left: `${a.x}px`, top: `${a.y}px`, width: `${a.w}px`, height: `${a.h}px`, borderRadius: `${a.radius}px` });
      return el;
    }));
  }

  /**
   * The tile card can move its features without changing size (fonts
   * loading, the editor preview opening): lay out now, and again for about
   * a second.
   */
  private _settle(): void {
    this._placeAll();
    this._settleUntil = performance.now() + 1200;
    if (this._settling) return;
    this._settling = true;
    const check = () => {
      if (performance.now() > this._settleUntil || !this.isConnected) {
        this._settling = false;
        return;
      }
      this._placeAll();
      setTimeout(check, 100);
    };
    setTimeout(check, 100);
  }
}
