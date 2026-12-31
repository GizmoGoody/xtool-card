// Where this card needs more than the shared package's helpers do.
import { isOn as switchedOn, performAction as perform, type Config, type HassEntity } from "@gizmogoody/card-package";

/** Whether a switch, light or fan is on, or a lock is locked. */
export const isOn = (stateObj?: HassEntity): boolean => switchedOn(stateObj) || stateObj?.state === "locked";

/** Perform an action through Home Assistant's own action handling. Its confirmation's way out is "Keep it", unless it names its own. */
export const performAction = (host: EventTarget, service: string, entityId: string, confirmation?: Config, data?: Config): void =>
  perform(host, service, entityId, confirmation && { dismiss_text: "Keep it", ...confirmation }, data);
