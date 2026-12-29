# Kubometr

**Browse, inspect and edit Minecraft Java Edition schematics offline.** Find a build by its thumbnail, walk through it one layer at a time, then crop it, replace blocks or save a copy in another format.

[Download for Windows x64](https://github.com/Nevarielle/Kubometr/releases/latest/download/Kubometr.exe) · [Download the standalone HTML](https://github.com/Nevarielle/Kubometr/releases/latest/download/Kubometr.html) · [All releases](https://github.com/Nevarielle/Kubometr/releases)

![Kubometr displaying Pond House, six schematic previews, layer controls and a material list](docs/images/viewer.png)

## Start in under a minute

1. **Windows** — Run `Kubometr.exe`. The app needs .NET Framework 4.8, [WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/) and WebGL 2. The executable is unsigned.
2. **Browser** — Alternatively, save `Kubometr.html` and open it locally in a current version of Chrome or Edge with WebGL 2 enabled. No server or installer is needed.
3. **Try a build** — Explore the included Pond House, drag in a file, or click the folder above the search field. Use the **RU** and **EN** flags at the top left to change languages. Kubometr remembers your choice.

The public builds include original procedural textures. Windows also looks for a compatible Java Edition client under the standard Minecraft and CurseForge installation folders. If found, it reads block resources locally without running the JAR. In either build, click **Textures** at the bottom to select a local resource pack ZIP or client JAR. The public downloads contain no Minecraft game files.

## Browse and plan a build

- **Find a file by appearance.** Search filenames and nested folders. Hover over a thumbnail to see a larger preview. The picture button switches to a compact list. On Windows the folder is remembered between sessions. In the browser, choose it again when reopening the page.
- **See inside.** Use **Single** for one floor, **Up to** to remove the roof, or **Range** to isolate several layers. Layer zero is the bottom of the schematic. Select **Top** to read a floor plan.
- **Plan your materials.** Click a block to inspect its coordinates. Hide materials with the eye button or export the visible counts as CSV. Counts represent blocks in the build, so the number of inventory items required can differ.

| Inspect one layer | Crop to a smaller build | Convert a copy |
| --- | --- | --- |
| [![A single horizontal slice seen from above](docs/images/layers.png)](docs/images/layers.png) | [![Selection box around the house](docs/images/crop.png)](docs/images/crop.png) | [![Save a copy as a Sponge v3 schematic](docs/images/export.png)](docs/images/export.png) |

## Edit and convert

- **Replace** a selected block, all matching blocks on visible layers, or every match in the file. Keep compatible properties such as facing, or enter a full state like `minecraft:oak_log[axis=x]`. Replacing a container with a different block type discards its inventory.
- **Crop** by picking two corners or entering inclusive coordinates. **Use layers** copies the current Y range into the crop box. **Trim empty space** tightens the bounds around the build. Apply the crop before saving.
- **Save a copy** with a new filename and format. You can also update the internal schematic name. Viewing a slice or hiding materials alone leaves the saved build unchanged. Windows refuses to overwrite existing files. Browser downloads follow your browser settings.

| Input | Save in original format | Convert to |
| --- | --- | --- |
| Litematica `.litematic` | Yes | WorldEdit `.schem`, Sponge v3 |
| Sponge `.schem` v1–v3 | Yes | `.litematic` |
| Legacy MCEdit `.schematic` | Yes, including numeric block IDs | — |

Conversion keeps the recorded Minecraft data version when present. It does not upgrade blocks between game versions. Kubometr carries block states, container data, entities and paste offsets across formats where supported.

**Before pasting a converted build**, check the warnings in the save dialog. Overlapping Litematica regions use the last non-air block in the preview. The exported Sponge file merges regions into one box and fills gaps with air. Pasting with air enabled can clear blocks in those gaps. Scheduled block and fluid ticks are omitted in Sponge exports. Litematica exports omit biomes. Custom metadata and embedded screenshots may be lost.

## Shortcuts

| Action | Shortcut |
| --- | --- |
| Orbit / pan / zoom | Left drag / right drag / mouse wheel |
| Select a block / clear selection | Click / Esc |
| Step through layers | ↑ and ↓ or Shift + wheel |
| Isometric / top / front / right / back / left | 0 through 5 |
| Fit / toggle projection / toggle grid | F / P / G |
| Toggle the file browser | Ctrl+B |
| Open / save a copy | Ctrl+O / Ctrl+S or F2 |
| Undo / redo | Ctrl+Z / Ctrl+Y |

## Limits and local data

Kubometr processes files locally. The Windows app keeps its WebView2 profile, thumbnail cache and last selected folder under `%LOCALAPPDATA%\Kubometr`. Thumbnails show the saved file using the startup textures. The browser keeps previews in memory for the current folder.

The viewer simplifies large builds and some special models. Entities are stored but not displayed. Editing does not simulate lighting, redstone, block updates or placement rules. Older Sponge writers use different conventions for entity coordinates. Check entity placement when converting older files.

The decoder allows up to 67,108,864 cells including air. The renderer simplifies models above 400,000 non-air blocks and limits geometry to 2.3 million visible faces. Available RAM and GPU limits can reduce these limits further.

## Build from source

Use Node.js 24 and npm. On Windows, use PowerShell 7 with the .NET Framework 4.8 compiler. The default build works without Minecraft installed.

```powershell
npm ci
npm run build
npm test
```

This produces `dist/Kubometr.html`. To build the Windows executable and HTML together, run `.\build.ps1` after `npm ci`. The script downloads the pinned WebView2 SDK from NuGet on the first run and checks its SHA-256 digest. Both public artifacts are placed in `dist`.

A separate `.\build.ps1 -Personal` build reads resources from your own local installation. Set `MC_JAR` and optionally `MC_RU` to choose specific files. Keep `dist/personal` private. See the [Minecraft EULA](https://www.minecraft.net/en-us/eula) and [Minecraft Usage Guidelines](https://www.minecraft.net/en-us/usage-guidelines).

### Tests

The core tests cover NBT, signed regions, entities, container data, biome cropping, both conversion directions and legacy IDs. Generate synthetic fixtures for the additional checks. Browser tests use Chrome, with an optional executable path in `CHROME`.

```powershell
npm run fixtures
npm run test:samples
npm run test:ui
npm run test:previews
npm run test:languages
```

To verify Windows saves in an isolated WebView2 profile, build the EXE and run the following commands. The independent check requires Python with `nbtlib` and `numpy`. Keep the generated fixtures from the previous step.

```powershell
node tests/native.cjs warehouse.litematic --convert --save
node tests/native.cjs town.schem --convert --save
python tests/validate.py
```

`node tests/showcase.mjs --screenshots` recreates the README screenshots using original demo builds. `npm run test:textures` is an optional local test for a personal build and requires the matching installed client.

## License and attribution

Copyright © 2026 Nevarielle. Kubometr is licensed under the [GNU Affero General Public License v3.0 only](LICENSE), with the attribution term in [NOTICE](NOTICE) under section 7(b). Preserve this credit in the covered material or its appropriate legal notices.

> Kubometr by Nevarielle — https://github.com/Nevarielle/Kubometr

Commercial use, modification and redistribution are allowed under the license. If you distribute a covered derivative, keep it under the AGPL and provide the corresponding source to recipients as the license requires. If people use your modified version remotely over a network, prominently offer them its corresponding source at no charge. Private changes alone do not require a public repository. See the [full license](LICENSE) for the controlling terms.

Third-party components retain their own [licenses and notices](THIRD-PARTY.txt). Format references include [Sponge v2](https://github.com/SpongePowered/Schematic-Specification/blob/master/versions/schematic-2.md), [Sponge v3](https://github.com/SpongePowered/Schematic-Specification/blob/master/versions/schematic-3.md), [WorldEdit](https://github.com/EngineHub/WorldEdit/tree/master/worldedit-core/src/main/java/com/sk89q/worldedit/extent/clipboard/io/sponge) and [Litemapy](https://github.com/SmylerMC/litemapy).

Kubometr is an unofficial tool for Minecraft Java Edition. It is not approved by or associated with Mojang or Microsoft.
