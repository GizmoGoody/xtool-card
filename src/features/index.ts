// The features, in the order Home Assistant's feature picker lists them.
import { isGroup, type Config, type HomeAssistant } from "@gizmogoody/card-package";
import type { XtoolElement } from "./base";
import { XtoolCameras } from "./cameras";
import { XtoolConfiguration, XtoolControls, XtoolFocus, XtoolJob, XtoolOverlays, XtoolPosition, XtoolSafety, XtoolSafetyproIf2Fan } from "./keyed";
import { XtoolLights } from "./lights";

export const FEATURES: Record<string, typeof XtoolElement> = Object.fromEntries([
  XtoolJob, XtoolControls, XtoolLights, XtoolSafety, XtoolConfiguration, XtoolCameras, XtoolOverlays, XtoolSafetyproIf2Fan, XtoolFocus, XtoolPosition,
].map((feature) => [feature.type, feature as typeof XtoolElement]));
export const FEATURE_TAGS = Object.keys(FEATURES);

/** The card's feature a configuration is for; undefined for Home Assistant's own, or another card's. */
export const featureOf = (feature: unknown): typeof XtoolElement | undefined => {
  const type = isGroup(feature) ? `${feature.type ?? ""}` : "";
  return type.startsWith("custom:") ? FEATURES[type.slice("custom:".length)] : undefined;
};

/** Whether a feature fits beside the title, in one row: every one but the camera's picture. */
export const fitsBesideTitle = (feature: unknown): boolean => featureOf(feature) !== (XtoolCameras as typeof XtoolElement);

/** Check the settings of each of the card's features; a wrong option or value throws, naming what it can be. */
export function checkFeatures(features: unknown): void {
  if (Array.isArray(features)) features.forEach((feature: Config, i) => featureOf(feature)?.check(feature, `features[${i}]`));
}

/** The features as a Save writes them: none of the card's with a setting at its default for the laser. */
export const minimalFeatures = (features: Config[], hass: HomeAssistant, entityId?: string): Config[] =>
  features.map((feature) => featureOf(feature)?.minimal(feature, hass, entityId) ?? feature);
