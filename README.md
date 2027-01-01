# xTool card

![xTool](https://raw.githubusercontent.com/GizmoGoody/xtool-card/main/docs/xtool-card.png)

A Home Assistant dashboard card for xTool lasers. It is Home Assistant's own **tile card**, wrapped: the card builds a tile card for the laser's Status sensor and adds to it. Everything a tile card does works the same way, with the same editor: name, icon, state content, interactions, features and layout. The card layers on top:

- **A state picture** of the laser in place of the icon, with a **status badge**, a **connection badge** and a **status light** ring that copies the laser's own light.
- **A progress edge** that fills along the card while a job runs.
- **xTool styles** that paint the card in the colors of the laser's body and window. A new card gets its laser model's style.
- **Views**: Collapsed, Compact with the features you choose, and Expanded, by tapping or as the laser turns on and off.
- **xTool features**, added like any tile feature: Job, Controls, Configuration, Safety, Lights, Camera, Overlays, Position, Focus and SafetyPro IF2 fan.

The card needs the [xTool integration](https://github.com/thecodingdad/ha-xtool), v2.9.0 or later, for the entities it shows and controls (see [The xTool integration](#the-xtool-integration)).

| F2 Ultra UV | P2 |
| --- | --- |
| ![F2 Ultra UV, collapsed](https://raw.githubusercontent.com/GizmoGoody/xtool-card/main/docs/screenshots/f2-ultra-uv-collapsed.png) | ![P2, processing, collapsed](https://raw.githubusercontent.com/GizmoGoody/xtool-card/main/docs/screenshots/p2-collapsed.png) |
| ![F2 Ultra UV, expanded](https://raw.githubusercontent.com/GizmoGoody/xtool-card/main/docs/screenshots/f2-ultra-uv-expanded.png) | ![P2, processing, expanded](https://raw.githubusercontent.com/GizmoGoody/xtool-card/main/docs/screenshots/p2-expanded.png) |

> [!WARNING]
> **Alpha developmental software. Use with caution.** This card can expose controls for xTool machines. Check every control and entity on your machine before relying on it, and keep the manufacturer's safety procedures in place.

> [!IMPORTANT]
> **Pre-release: expect changes.** While the card is a pre-release, its design, its configuration options and its editor can all change from one release to the next. An update may need you to set a card up again.

## Status

This card is in **Alpha** and is being developed alongside the xTool integration. It is not yet a stable, broadly validated release.

Changes are published in Alpha pre-releases, 0.1.0-alpha.N, each with a higher final number than the last. The latest one is on the [Releases](https://github.com/GizmoGoody/xtool-card/releases) page.

- **Developed with:**
  - xTool F2 Ultra UV
  - xTool P2
- **Hardware-tested:**
  - xTool F2 Ultra UV
  - xTool P2
- **Other machines:**
  - The card may work where the integration exposes the expected entities. Please share what you find in [Discussions](https://github.com/GizmoGoody/xtool-card/discussions), and feel free to submit pull requests.

## Install

Home Assistant 2026.11 and later include the Marketplace, which replaces HACS. The card needs a Home Assistant version with the Marketplace, or HACS on an older one.

The card is published only as pre-releases, so turn on pre-releases for it before you install it.

1. Go to **Settings** → **Marketplace**. On the first visit, select **I understand the risks and agree**.
2. In the upper-right corner, select **Add from link**, enter `GizmoGoody/xtool-card` under **GitHub link**, and select **Add**. If asked for the type, choose the dashboard type.
3. Turn on pre-releases for the card:
   1. Go to **Settings** → **Devices & services** → **Marketplace**, and open the **xTool card** device.
   2. The **Pre-release** switch is disabled at first. Under **Controls**, select **+1 entity not shown**, select **Pre-release**, select the gear icon, turn on **Enabled**, and select **Update**.
   3. Wait about 30 seconds for Home Assistant to enable it, then turn the **Pre-release** switch on.
4. Go back to **Settings** → **Marketplace**, open **xTool card**, and select **Install**. Check that the version is the latest pre-release (for example 0.1.0-alpha.15), then select **Install** again in the dialog.
5. Reload the browser page (in the Companion app, pull down to refresh).

The Marketplace adds the card to **Settings** → **Dashboards** → **Resources** for you. To add the card, edit a dashboard, select **Add card**, and search for **xTool**.

Adding a repository from a link needs a connection to GitHub, which the Marketplace asks for the first time. With HACS on an older Home Assistant, use ⋮ → **Custom repositories**, add `GizmoGoody/xtool-card` with the type **Dashboard**, turn on its **Pre-release** switch as in step 3 (under **Devices & services** → **HACS**), then select **Download**.

## Styles

The card's **Style** option (`style.model`) draws the tile in the colors of an xTool machine. The editor has a style for each model, and for each color a model is sold in; a new card starts with its laser's model's style. [xTool Machine Colors](https://gizmogoody.github.io/xtool-card/colorways.html) shows every style's colors beside the xTool photos they come from.

## Configuration

Add the card from the dashboard editor: select **Add card** and search for **xTool**. The editor shows the tile card's own options, then the card's. The YAML below is a small example; the editor saves only the options that differ from their defaults.

```yaml
type: custom:xtool-card
entity: sensor.f2_ultra_uv_status
features:
  - type: custom:xtool-job
  - type: custom:xtool-cameras
    full_width: true
```

### Card options

Every tile card option works as it does on a tile card. The card changes the defaults of these:

| Tile card option | Default on this card |
| --- | --- |
| `name` | The laser's device name (`type: device`) |
| `features_position` | `inline`: the features sit below the title in two columns, and the first can sit beside it (`features_options.title_row`) |
| `state_content` | The state, the engraving lens (on a laser that has one) and the time the job has run |
| `show_entity_picture` | Always on: the state picture is shown in place of the icon |

The card adds these options. A name with a dot is an option in a group (`style:` with `model:` in it):

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `entity` | entity | Required | The laser's Status sensor. In the editor, choose the **Laser** and the card finds it. |
| `style.model` | string | The laser's own model | The xTool style, by its id (see [xTool Machine Colors](https://gizmogoody.github.io/xtool-card/colorways.html)), or `none` to follow your theme. |
| `style.reflections` | number | `4242` | Where the reflections fall on a styled card's window. **Randomize reflections** in the editor picks a new one. |
| `features_options.style` | `match`, `flat`, `console` | `console` | How the features sit on a styled card: on the body, on a plain patch of the body's color, or in a channel pressed into the body. |
| `features_options.enabled_color` | color | `info` | The color of keys that are on, and of sliders. Job keys and safety warnings keep their own colors. The icon and text on a filled key are white, or dark on a yellow, orange or pale color. |
| `features_options.title_row` | boolean | `false` | The first feature sits beside the title when it fits there, also in the collapsed view. Off, every feature sits below the title in two columns. With the features inline, the card takes the section's full width. |
| `features_options.last_full_width` | boolean | `true` | A last feature alone in its row stretches across both columns. |
| `badges.status` | list | `alarm`, `safety_key`, `lid`, `safety_checks` | The badge at the top right of the picture. When several apply, the first in the list shows. Also offered: `firmware`. Only the ones the laser has are used. |
| `badges.connection` | `true`, `disconnected`, `false` | `true` | The badge at the bottom right of the picture: Ethernet, Wi-Fi or USB in blue, or **Not connected** in gray while the laser is off or unavailable. `disconnected` shows it only while it is not connected, and `false` never. |
| `views.card_load` | `collapsed`, `compact`, `expanded` | `collapsed` | The view the first time the card loads in a browser. After that, the browser remembers the view. |
| `views.laser_on` | `none`, `compact`, `expanded` | `compact` | The view when the laser turns on. |
| `views.laser_off` | `none`, `compact`, `collapsed` | `collapsed` | The view when the laser turns off. |
| `status_light` | boolean | `true` | A thin ring around the picture in the color and pattern of the laser's own status light. |
| `progress_edge` | map | See below | The bar that fills along the card while a job runs. |
| `overlay_styles` | map | The integration's | How the card draws each camera overlay, by the overlay's name: `color`, `line`, `style` (`solid`, `dashed`, `dotted`), `icon` and `size` (px), as each overlay allows. |

`progress_edge` options:

| Option | Default | Description |
| --- | --- | --- |
| `enabled` | `true` | Whether there is a progress edge. |
| `path` | `top` | `full` (the whole border), `top`, `right`, `bottom`, `left`, or `custom` (between `start` and `end`). |
| `start_at` | `top` | With `path: full`: the side whose middle the bar starts from. |
| `start`, `end` | `0`, `360` | With `path: custom`: the angles, in degrees clockwise from the top's middle. |
| `starts_at`, `ends_at` | `0`, `100` | Along one side: where the bar starts and ends, in percent of the side. |
| `thickness` | `4` | The bar's thickness in pixels, 0 to 50. |
| `direction` | `clockwise` | `clockwise` or `counterclockwise`. |
| `ends` | `straight` | `straight`, `round`, or `spoke` (pointing at the card's center, with `full` and `custom`). |
| `color` | `state` | `state` follows the laser's state (its working color, amber when paused, green when finished). `thresholds` uses the ranges below. Or any color. |
| `thresholds` | `[{below: 20, color: error}, {below: 60, color: warning}, {color: success}]` | With `color: thresholds`: the color of the range the progress is in, lowest first. |
| `track` | `match` | The unfilled part: `none`, `match` (the bar's color, dimmed) or `custom` (`track_color`, dimmed). |
| `effect` | none | One effect, or a list with at most one of each kind: glow (`halo`), color (`rainbow`), rhythm (`breathe`, `flicker`) and travel (`shimmer`, `comet`, `marquee`, `pinwheel`). |
| `rhythm_speed`, `travel_speed` | `100` | How fast the rhythm and the travel run, in percent of their normal speed. |
| `text.enabled` | `false` | Shows the job's progress beside the bar. |
| `text.style` | `outlined` | `outlined`, `filled` or `plain`. |
| `text.color` | `bar` | `bar` (the bar's color) or any color. |
| `visibility` | While processing or paused | Home Assistant's visibility conditions, as in a card's Visibility tab. `[]` shows the edge always. |

The numbers and colors can also be an entity ID, whose state the edge then follows. For a laser that does not report progress, the whole edge pulses. While the dashboard is edited, the edge always shows, with a sample job when the laser has no job.

### Views

- **Collapsed** shows the title row.
- **Compact** adds the features you turn on under **Show in the compact view**, in the card editor's **Views** section (`views: {compact: true}` in the feature's YAML).
- **Expanded** shows every feature.

A tap shows Compact and a double tap shows Expanded. The same tap again collapses the card. While the laser is unavailable, the card stays collapsed, and its earlier view is back with the laser. To change this, open **Interactions** in the editor. Each interaction can have **Compact view** (`view-compact`), **Expanded view** (`view-expanded`), **Cycle through the views** (`view-cycle`) or a Home Assistant action:

```yaml
double_tap_action:
  action: view-cycle
```

### Features

Add them like any tile feature, under **Features** in the editor. Only the features the laser has entities for are offered.

| Feature | Type | What it shows |
| --- | --- | --- |
| Job | `custom:xtool-job` | Start, pause and cancel the job. |
| Controls | `custom:xtool-controls` | Power, fans, fill lights, red dots, cover lock, wake, buzzer and sleep. |
| Configuration | `custom:xtool-configuration` | The same keys for the laser's configuration entities. |
| Safety | `custom:xtool-safety` | Flame alarm, the stop when opened or moved checks, safety key, lid, baseplate and access control. |
| Lights | `custom:xtool-lights` | The fill lights with their brightness. |
| Cameras | `custom:xtool-cameras` | The camera picture with its controls: camera switch, Crop, perspective, fill lights and more. |
| Overlays | `custom:xtool-overlays` | The camera overlay switches. |
| Position | `custom:xtool-position` | The laser head position, Move laser and Home laser. |
| Focus | `custom:xtool-focus` | Autofocus and the focus height. |
| SafetyPro IF2 fan | `custom:xtool-safetypro-if2-fan` | Off, Auto and the fan speed. |

Every feature has these options, except that Lights has no `show`:

| Option | Default | Description |
| --- | --- | --- |
| `controls` | The ones the laser has | The controls it shows, in this order. The editor lists the ones the laser has. |
| `show` | `icons` | What its keys show: `icons`, `names` or `both`. |
| `views.compact` | `false` | The feature also shows in the compact view. In the editor, this is under **Views** in the card's options, not in the feature's. |

Some have options of their own:

| Feature | Option | Default | Description |
| --- | --- | --- | --- |
| Job | `ask_before_cancelling` | `true` | Asks before the job is cancelled. |
| Controls | `animate_fan` | `true` | A fan's icon turns while the fan runs. |
| Safety | `disabled_color` | `error` | The color of a check that is off, and of a safety key, lid or baseplate that is not safe. |
| Lights, Cameras | `off_at_minimum` | `false` | `true`: moving a light's slider to its minimum turns the light off. |
| Cameras | `camera` | The laser's first camera | The camera shown first. |
| Cameras | `camera_view` | `auto` | How the picture of the laser's cameras is shown: `auto` or `live`. |
| Cameras | `additional_camera` | None | A camera from another integration, shown with the laser's cameras: `entity`, `exposure` (the number Exposure changes while it is shown) and `view` (`auto` or `live`). The card crops its picture. |
| Cameras | `keep_aspect_ratio` | `false` | `true`: a custom crop keeps the camera's shape. `false`: it takes its own shape, from square to 21:9. |
| Cameras | `show_last_updated` | `true` | When the picture was updated, along its bottom. |
| Cameras | `full_width` | `true` | The picture stretches across both columns. |
| SafetyPro IF2 fan | `choices` | All | For the first SafetyPro IF2: the gears shown, in this order. |

A setting or value the card does not know gives an error that names what it can be.

**Crop** lists the camera's crop choices and Custom. Choose Custom to bring back the custom crop, or choose it again to mark a new one: the picture shows uncropped, and two taps at opposite corners apply the crop.

## The xTool integration

Install the [xTool integration](https://github.com/thecodingdad/ha-xtool) from the Marketplace (or HACS), as its README describes. The card needs **v2.9.0** (November 20, 2026) or later, which has every entity the card uses on the F2 Ultra UV and the P2. With an older version, the editor offers only the features the laser has entities for.

## Troubleshooting

### The card shows "Custom element does not exist"

- Check that **Settings** → **Dashboards** → **Resources** lists the card as a JavaScript module. The Marketplace adds it when you install the card.
- Reload the browser page once. A dashboard opened before the card was available can keep showing the error until then.
- If your dashboard resources are defined in YAML (`lovelace:` `resource_mode: yaml`), the Marketplace cannot add the resource. Add this instead:

  ```yaml
  lovelace:
    resources:
      - url: /local/community/xtool-card/xtool-card.js
        type: module
  ```

## Development

The card is written in TypeScript with [Lit](https://lit.dev) and built into one file with Rollup:

- `src/xtool-card.ts` registers the card, its features and its editors, and prints the console badge.
- `src/machine/`: the laser's entities, models, controls and overlays.
- `src/features/`: the tile features.
- `src/card/`: the card that wraps the tile card, and its styles.
- `src/editor/`: the card and feature editors.

```sh
npm install
npm run build        # dist/xtool-card.js
npm run typecheck
npm test             # unit tests (tests/unit)
npm run test:browser # browser tests (tests/browser), on the built card
```

The browser tests load the card in a headless browser, with the shared package's stand-ins for the parts of Home Assistant's frontend it uses, and an F2 Ultra UV and a P2. They need Python and Chrome, Chromium or Edge; set `CHROME` to the browser's path when it is not found. [tests/SPEC.md](tests/SPEC.md) lists the behaviors they check. `tests/ui` has the tests in a real Home Assistant with stand-ins for the lasers, which GitHub Actions runs.

GitHub Actions runs every check on each push. Pushing a tag, `v` and the version in `package.json` (such as `v0.1.0-alpha.15`), publishes an alpha pre-release.

## License

MIT. See [LICENSE](LICENSE).
