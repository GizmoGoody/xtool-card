// The features' editor: one element; the form is the feature's (its static
// editor). Home Assistant reads the form as soon as it hands the editor its
// configuration, so the form is drawn at once, in the element itself.
import { html, nothing, render } from "lit";
import {
  COMPACT_FIELD, fieldHelper, fieldLabel, fire, inCompact, latestOf, memo, setCompact, type Config, type FeatureContext, type HomeAssistant,
} from "@gizmogoody/card-package";
import { featureOf } from "../features";

export class XtoolFeatureEditor extends HTMLElement {
  private _hass?: HomeAssistant;
  private _context?: FeatureContext;
  private _config?: Config;

  set hass(hass: HomeAssistant) {
    this._hass = hass;
    this._render();
  }

  get hass(): HomeAssistant | undefined {
    return this._hass;
  }

  set context(context: FeatureContext) {
    this._context = context;
    this._render();
  }

  get context(): FeatureContext | undefined {
    return this._context;
  }

  setConfig(config: Config): void {
    // Changed in the card's YAML since Home Assistant took its copy: the
    // latest, told back to Home Assistant so its copy is current too
    const latest = latestOf(config);
    this._config = latest ?? config;
    this._render();
    if (latest) queueMicrotask(() => fire(this, "config-changed", { config: latest }));
  }

  private _form() {
    return this._hass && this._config ? featureOf(this._config)?.editor(this._hass, this._context?.entity_id, this._config) : undefined;
  }

  private _render(): void {
    const form = this._form();
    if (!form) return;
    render(form ? html`<ha-form .hass=${this._hass} .schema=${memo([...form.schema, COMPACT_FIELD])}
      .data=${{ ...form.data(this._config!), compact: inCompact(this._config) }} .computeLabel=${fieldLabel} .computeHelper=${fieldHelper} @value-changed=${this._changed}></ha-form>` : nothing, this);
  }

  /** Only what differs from the feature's defaults is written (see XtoolElement.minimal, which the card's Save uses too). */
  private _changed = (ev: CustomEvent): void => {
    ev.stopPropagation();
    const form = this._form();
    if (!form || !this._hass) return;
    const { compact, ...data }: Config = ev.detail.value;
    // A field that was emptied is not set
    for (const [key, value] of Object.entries(data)) if (value === "") delete data[key];
    const settings = form.save ? form.save(data) : data;
    const next = setCompact({ type: this._config!.type, ...settings }, compact === true);
    this._config = featureOf(this._config)!.minimal(next, this._hass, this._context?.entity_id);
    fire(this, "config-changed", { config: this._config });
    // Some options show only for some choices
    this._render();
  };
}
