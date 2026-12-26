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
