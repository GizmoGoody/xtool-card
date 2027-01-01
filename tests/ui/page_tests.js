// The xTool card's page tests, in the real Home Assistant with its own
// frontend: the shared standard tests every card takes (cardUi.standard),
// then the card's own. The lasers are stand-ins in fixed states (see
// devices.json): nothing here reaches a real laser.
(() => {
  const { deep, expect, featuresShown, formOf, gallery, hass, host, realClick, show, sleep, standard, test, tileEditorIn, tileOf, until } = window.cardUi;
  const f2 = "sensor.f2_status", p2 = "sensor.p2_status"; // the P2 processes, at 42%
  const features = [{ type: "custom:xtool-job", views: { compact: true } }, { type: "custom:xtool-controls" }];
  const config = { entity: f2, features };
  const expanded = { views: { card_load: "expanded" } };
  /** Home Assistant's states with every entity of a laser unavailable, and its Status sensor in a state of its own. */
  const unavailable = (laser, status) => Object.fromEntries(Object.entries(hass().states)
    .map(([id, state]) => [id, id.split(".")[1].startsWith(`${laser}_`) ? { ...state, state: id === `sensor.${laser}_status` ? status : "unavailable" } : state]));
  const textOf = (el) => el?.textContent.replace(/\s+/g, " ").trim() ?? "";

  standard({ config });

  test("K-1 tile: the tile card, named for the laser's device, with the state picture", async () => {
    const card = await show(config);
    const name = await until(() => textOf(tileOf(card).shadowRoot.querySelector("ha-tile-info")), "the tile card's name");
    expect(name.includes("F2 Ultra UV"), `the name is not the device's (${name})`);
    await until(() => deep(deep(tileOf(card), "ha-tile-icon")[0], "img")[0]?.src.startsWith("data:image/svg"), "the state picture in place of the icon");
  });

  test("C-1 views: expanded at load shows every feature", async () => {
    localStorage.clear();
    const card = await show({ ...config, ...expanded });
    await until(() => featuresShown(card).length === features.length, "both features");
    localStorage.clear();
  });

  test("C-7, D-2 unavailable: collapsed, Not connected in gray, and no interaction opens it", async () => {
    localStorage.clear();
    const card = await show({ ...config, ...expanded }, { states: unavailable("f2", "unavailable") });
    const badge = await until(() => deep(card, ".icon-badge[data-badge=connection][data-placed]")[0], "the connection badge");
    expect(badge.getAttribute("aria-label") === "Not connected", `the badge says ${badge.getAttribute("aria-label")}`);
    await realClick(tileOf(card).shadowRoot.querySelector("ha-tile-info"));
    await sleep(500);
    expect(!featuresShown(card).length, "it is not collapsed");
    localStorage.clear();
  });

  test("L-7 columns: no line, the theme's gap, and the feature beside the title over the second column, 36 px high", async () => {
    localStorage.clear();
    const names = ["job", "controls", "configuration", "safety"];
    for (const style of ["match", "flat", "console"]) {
      const four = { type: "custom:xtool-card", entity: f2, features: names.map((name) => ({ type: `custom:xtool-${name}` })), features_options: { style, title_row: true, last_full_width: false }, ...expanded };
      const card = await show(four);
      // As in a dashboard's section, where Home Assistant makes the feature beside the title taller
      card.layout = "grid";
      card.setConfig(four);
      const measure = () => {
        const [beside, left, right] = featuresShown(card).map((el) => el.getBoundingClientRect());
        return { gap: right.left - left.right, apart: beside.left - right.left, ends: beside.right - right.right, tall: beside.height };
      };
      const good = ({ gap, apart, ends, tall }) => Math.abs(tall - 36) < 0.6 && [gap - 12, apart, ends].every((off) => Math.abs(off) < 0.6);
      await until(() => featuresShown(card).length === 4 && good(measure()), `12 px, one edge and 36 px in ${style}`).catch((err) => { throw new Error(`${err.message} (${JSON.stringify(measure())})`); });
      const lines = featuresShown(card).filter((el) => parseFloat(getComputedStyle(el).borderInlineStartWidth) > 0).length;
      expect(!lines, `${lines} lines between the columns in ${style}`);
    }
    localStorage.clear();
  });

  test("D-2 connection badge: the Connection sensor's own icon, at the bottom right of the picture", async () => {
    const card = await show({ entity: p2 });
    const badge = await until(() => deep(card, ".icon-badge[data-badge=connection][data-placed]")[0], "the connection badge");
    const middle = (el) => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };
    const at = middle(badge), icon = middle(deep(tileOf(card), "ha-tile-icon")[0]);
    expect(at.x > icon.x + 8 && at.y > icon.y + 8, `the badge is not at the bottom right (${JSON.stringify([at, icon])})`);
    await until(() => badge.querySelector("ha-state-icon")?.getBoundingClientRect().width === 16, "an icon of 16 px");
  });

  test("D-4 progress edge: shown while a job runs, and not while the laser is idle", async () => {
    const running = await show({ entity: p2 });
    await until(() => deep(running, ".over path.pb-fill")[0], "the progress edge");
    const idle = await show({ entity: f2 });
    await until(() => !deep(idle, ".over .pb")[0], "no progress edge while idle");
  });

  test("J-1 job: a laser with no job has its Cancel key disabled", async () => {
    const card = await show({ entity: f2, features: [{ type: "custom:xtool-job" }], ...expanded });
    const cancel = await until(() => deep(card, '.key[data-key="cancel"]')[0], "the Cancel key");
    expect(cancel.disabled, "the Cancel key can be pressed with no job");
  });

  test("J-1 job: Cancel asks first, in Home Assistant's own dialog", async () => {
    const card = await show({ entity: p2, features: [{ type: "custom:xtool-job" }], ...expanded });
    const cancel = await until(() => deep(card, '.key[data-key="cancel"]')[0], "the Cancel key");
    expect(!cancel.disabled, "the Cancel key is disabled while a job runs");
    const before = JSON.stringify(window.cardUi.hass().states["button.p2_cancel"]);
    await realClick(cancel);
    const dialog = await until(() => deep(document, "dialog-box")[0], "Home Assistant's confirmation dialog");
    const buttons = await until(() => {
      const found = deep(dialog, "ha-button");
      return found.length > 1 && found;
    }, "the dialog's buttons");
    const labels = buttons.map(textOf);
    const keep = buttons.find((button) => textOf(button) === "Keep it");
    expect(keep && labels.includes("Cancel the job"), `the dialog does not offer Keep it and Cancel the job (${labels.join(", ")})`);
    keep.click();
    await until(() => !deep(document, "dialog-box").some((el) => deep(el, "ha-button").some((button) => button.getClientRects().length)), "the dialog to close");
    expect(JSON.stringify(window.cardUi.hass().states["button.p2_cancel"]) === before, "the job was cancelled");
  });

  test("K-1 cameras: Home Assistant's own image element", async () => {
    const card = await show({ entity: f2, features: [{ type: "custom:xtool-cameras" }], ...expanded });
    await until(() => deep(card, "xtool-cameras").flatMap((el) => deep(el, "hui-image"))[0]?.shadowRoot, "Home Assistant's image element");
  });

  test("O-1 editor: opening it saves nothing, and the card's options are under the tile card's", async () => {
    const full = { type: "custom:xtool-card", ...config };
    const { editor, saved } = host(await customElements.get("xtool-card").getConfigElement(), full);
    const tile = await tileEditorIn(editor);
    await until(() => deep(editor, "#progress-panel #visibility")[0], "the progress edge's conditions editor");
    await sleep(500);
    expect(!saved.length, `opening the editor saved ${JSON.stringify(saved[0])}`);
    expect("card_tap_action" in formOf(tile).data, "Tap behavior is not in the tile card's form");
  });

  // Each look, with keys that are on, off and in a warning, sliders and read-outs
  const f2Full = { entity: f2, features: ["job", "controls", "configuration", "safety", "lights", "focus"].map((name) => ({ type: `custom:xtool-${name}` })) };
  const p2Full = { entity: p2, features: ["job", "controls", "configuration", "safety", "lights", "position"].map((name) => ({ type: `custom:xtool-${name}` })) };
  const offFeatures = { features: ["job", "controls", "focus", "cameras"].map((name) => ({ type: `custom:xtool-${name}` })), views: { laser_off: "none" } };
  const f2Off = { entity: f2, ...offFeatures }, p2Off = { entity: p2, ...offFeatures };
  // The F2 Ultra UV's window is orange: its light text is below 4.5:1 by the owner's choice (SPEC Y-5)
  const unmeasured = { selector: "ha-tile-info, .field:not(.readout)", reason: "the owner chose light text on the orange window" };
  gallery(() => [
    { name: "theme, F2 Ultra UV", config: { ...f2Full, style: { model: "none" } } },
    { name: "F2 Ultra UV, collapsed", config: { ...f2Full, views: { card_load: "collapsed" } }, unmeasured },
    { name: "F2 Ultra UV", config: f2Full, unmeasured },
    // Icons and names, one feature on each card so that the names have room
    ...[["controls", ["power", "exhaust_fan", "fill_light_front", "red_dot"]], ["safety", ["flame_alarm", "stops_when_moved", "safety_key"]]]
      .map(([name, controls]) => ({ name: `F2 Ultra UV, names, ${name}`, config: { entity: f2, features: [{ type: `custom:xtool-${name}`, show: "both", controls }] }, unmeasured })),
    { name: "theme, P2, processing", config: { ...p2Full, style: { model: "none" } } },
    { name: "P2, processing, collapsed", config: { ...p2Full, views: { card_load: "collapsed" } } },
    { name: "P2, processing", config: p2Full },
    // The first feature beside the title, and every feature of a laser that is off (its text is disabled)
    { name: "F2 Ultra UV, title row", config: { ...f2Full, features_options: { title_row: true } }, unmeasured },
    { name: "P2, title row", config: { ...p2Full, features_options: { title_row: true } } },
    { name: "F2 Ultra UV, off", config: f2Off, states: unavailable("f2", "off"), unmeasured: { ...unmeasured, selector: "ha-tile-info" } },
    { name: "P2, off", config: p2Off, states: unavailable("p2", "off") },
    // The Not connected badge on a light model: on orange plexi, and on a dark window with a light body
    { name: "F2 Ultra UV, unavailable", config: f2Off, states: unavailable("f2", "unavailable"), unmeasured: { ...unmeasured, selector: "ha-tile-info" } },
    { name: "P2 (White), processing, collapsed", config: { ...p2Full, style: { model: "p2_white" }, views: { card_load: "collapsed" } } },
    { name: "P2 (White), off", config: { ...p2Off, style: { model: "p2_white" } }, states: unavailable("p2", "off") },
    { name: "P2, flat", config: { ...p2Full, features_options: { style: "flat" } } },
  ]);
})();
