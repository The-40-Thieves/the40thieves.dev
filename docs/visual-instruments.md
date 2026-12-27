# Project instruments and playgrounds

Use the [design handoff](hub-design-system.md) for theme, sizing, interaction and performance checks. Keep projects alphabetical. Use the existing project glyph when no individual treatment is defined.

| Project            | Instrument      | What it represents          |
| ------------------ | --------------- | --------------------------- |
| Aetheris           | Meter           | Disk writes above idle      |
| Agent Graph        | Branch junction | File history across agents  |
| Alexandria         | Book            | Source selection            |
| Audio Forge        | Signal bars     | Gain and limiting           |
| Caravanserai       | Cards           | Task handoffs               |
| CodeCalc           | Register        | The sixteen bits of a value |
| DeepMind Math DS   | Connected steps | Ordering constraints        |
| Community policies | Shield          | Reporting paths             |
| Homebrew           | Package layers  | Install a formula           |
| Own the House      | Host stack      | Gateway setup               |
| Reliquary          | Vault dial      | Search rank and position    |
| Scoop              | Package layers  | Windows installation        |
| SoundBoost         | Meter           | Audio analysis              |
| Website            | Globe           | Publishing from GitHub      |

The Blender plates are static studies. Inspect in 3D uses the current control value on the Audio Forge and CodeCalc pages. Render on input, visibility and theme changes. The normal controls stay available with reduced motion, low memory or WebGL disabled. The directory keeps native navigation without transition support.

Run `scripts/render-instruments.py` in a working directory with Python 3.11, Blender bpy 4.5.18 and Pillow 13. The script creates six editable scenes with an orthographic camera and three studio lights. Keep the scenes in HeyGen Computer and copy the twelve 320 and 640 pixel WebP exports to `apps/hub/public/brand/objects/`. The source uses primitives and procedural materials.

The two silent walkthroughs show the sample vault and a local Agent Graph selection. Hyperframes renders three consecutive four-second sections using the site font. Refresh the captures with synthetic inputs when controls change. Include both poster variants and a text equivalent. No video should load before the visitor chooses playback.

## Isolated labs

Open the playground from the relevant project. The production hub embeds the separate sandbox only on demand. A preview offers the standalone link. Only ready and theme messages cross origins, using the same contract as CodeCalc. Closing the disclosure removes the frame. The compact dial on the project page remains a local, same-origin search example.

The sandbox vault uses the same upstream browser module and notices as the dial. Refresh the standalone copy and its sample data together whenever the dial engine changes. The sample corpus is the JavaScript equivalent of `dial-notes.ts`.

Audio Forge uses the [locked browser build and notices](https://github.com/The-40-Thieves/audio-forge/tree/39006e0850fae718ef8562a8dfe313b9c5e5128f/browser). Build the WASM target with the upstream browser profile, run the upstream notices example, and include LICENSE, NOTICE and THIRD-PARTY.txt alongside forge_browser.wasm. The dedicated worker receives planar PCM and runs the CPU limiter with a ceiling of −1 dBTP. It transfers the processed samples back for local PCM16 WAV export. No file is sent to the hub. The host does not supply a stem separation model.

Test production origin matching with `pnpm --filter hub e2e visual-workbench.spec.ts`. Deploy the sandbox and verify the new routes before switching the hub.

The share control uses the canonical route only. It adds the source `project`, medium `share` and campaign `project_directory`. It never copies private query parameters or fragments. The tool panel lists the page declarations. Availability depends on browser support and the registration gate.

## Verification notes

The orthographic camera sits at (2, −3.5, 9) with scale 4.36. Three area lights give a warm key, cool edge and amber fill. Square WebP exports use the following sizes in bytes.

| Study       | Day 320 | Day 640 | Night 320 | Night 640 |
| ----------- | ------: | ------: | --------: | --------: |
| Agent Graph |   15688 |   34562 |     17206 |     38286 |
| Audio Forge |   19152 |   43384 |     20282 |     46898 |
| CodeCalc    |   19138 |   42364 |     19792 |     43560 |

### Interaction feedback

| Trigger                                       | Start                                                            | End                                                                                          |
| --------------------------------------------- | ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Scroll from the hero toward Commit Atlas      | The assembled instrument opens into contours                     | The ridge and its project pins are visible. Reverse scrolling restores the instrument.       |
| Select an Atlas pin                           | The pin label dims as the selection changes                      | The label returns to full opacity with the new project selected.                             |
| Choose a route step or sample query           | The pressed control dims                                         | The control returns to full opacity. The explanation or results follow the latest selection. |
| Apply a preset, add, remove or clear entries  | The Stack Builder title dims                                     | The title returns to full opacity above the updated stack. Setup links navigate directly.    |
| Change theme with an isolated playground open | The parent page changes palette and sends the theme to the frame | Both surfaces use the chosen palette. The first click goes directly to the playground.       |

After a keyboard removal, focus stays at the same position in the list or moves to the preceding row when the last row disappears. The client selector receives focus after a preset, Clear or removal of the only remaining server. Pointer edits and directory actions do not redirect focus. The status text and focus outline work without animation.

The [scroll timeline](../apps/hub/src/lib/atlas-motion.ts) follows scroll position. The [selection cues](../apps/hub/src/scripts/feedback.ts) run from 64% to full opacity using `--motion-arrival` and `--ease-glass`. A later selection cancels the previous cue. With reduced motion or an unavailable animation module the controls still work. Check rapid keyboard reversals, a switch to reduced motion mid-cue and Back and Forward navigation before release.

The Audio Forge worker verifies the WASM digest on download and reuse. When replacing the upstream build, update its SHA-256 in master.mjs. The only recoverable job is the generated test tone. After an interruption, restore its target for an explicit retry within an hour. User audio and filenames stay out of storage. WAV downloads require both the frame permission and the matching Audio Forge document policy.

Community replies are disabled by default. HUB_APPROVED_REPLIES=1 is a build-time opt-in for reviewed comments. Verify SANITY_MODERATION_DATASET is private and separate from the public editorial dataset before activation. Use a dedicated SANITY_MODERATION_READ_TOKEN. Publish only approved comments with the exact canonical project URL as the source. Never place private submissions or editor notes in a publicly readable dataset. The hub renders plain text only and omits submitter details. A rebuild is necessary to withdraw a published reply.
