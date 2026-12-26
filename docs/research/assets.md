# Asset pipeline research (checked 2026-12-24)

**Verdict:** build the game from a small, coherent CC0 kit and scripted Blender assembly.

Use image-to-3D only for one-off props; it does not solve rigging, style matching or production cleanup.

For unattended overnight runs, pin asset URLs, licenses, tool versions and deterministic scripts in a manifest.

## Comparison

| Source/tool | Licence and verified scope | Character / content | Automated fit |
|---|---|---|---|
| [Kenney](https://kenney.nl/assets) | Pack-specific license file; Kenney’s official video says CC0 for its featured packs. Verify each downloaded pack’s included license. | Huge consistent low-poly kits. Exact rigged-character/animation inventory varies by pack; inspect before selecting. Cars, props, environments available across separate kits. | Official page download links resolve to ZIPs; no official API verified. Scrape each page’s current ZIP href or pin direct URL, checksum, and manifest. [Evidence](https://github.com/shadow-kernel/Vortex-Engine/issues/74) |
| [Quaternius](https://quaternius.com/faq.html) | Per-pack CC0 or Quaternius Asset License (QAL); license included in download. Do not assume every current release is CC0. | Ultimate Animated Character: 50+ animated characters, FBX/OBJ/Blend, CC0. Downtown City MegaKit: 300+ modular pieces, CC0. Modular Streets: CC0. Weapons, vehicles and nature exist as separate kits; check each kit’s license and contents. | Pack pages provide download buttons; a stable official API/direct URL scheme was not verified. Pin resolved URL and included license. [Character](https://quaternius.com/packs/ultimatedanimatedcharacter), [city](https://quaternius.com/packs/downtowncitymegakit.html), [streets](https://quaternius.com/packs/modularstreets.html) |
| [KayKit](https://kaylousberg.com/game-assets) | Official pages state CC0 / free commercial use for the free packs cited. | Character Animations: 133 clips, Rig_Medium and Rig_Large, FBX/GLTF; aimed at KayKit characters. Separate Forest Nature, City Builder Bits, etc. Packs are stylistically coherent. | Download from official pack page; direct scripted URL/API not verified. [Animations](https://kaylousberg.com/game-assets/character-animations) |
| [Poly Haven](https://polyhaven.com/license) | CC0, commercial use, no attribution required. | High quality scanned props, textures, HDRIs; not low-poly stylized and no character rigs. | Downloads/API available on site; useful as selective source, not a coherent game kit. |
| [TripoSR](https://github.com/VAST-AI-Research/TripoSR) | MIT code; verify model card/weights terms before shipping. | Image-to-mesh, no rigging; fast but commonly needs topology/texture cleanup. Official README says about 6 GB VRAM. | Best local fit at 8 GB for batch prop prototypes. |
| [Stable Fast 3D](https://github.com/Stability-AI/stable-fast-3d) | Stability AI Community License: commercial use allowed for individuals/orgs below $1M annual revenue; above requires enterprise license. | Single-image textured UV mesh; static, no rigging. Good rapid prop reconstruction, inconsistent backside/geometry and baked appearance. Official claim: 7 GB VRAM. | Suitable at 8 GB, but leave headroom and serialize jobs. [License](https://github.com/Stability-AI/stable-fast-3d/blob/main/LICENSE.md) |
| [Hunyuan3D 2.1](https://github.com/tencent-hunyuan/hunyuan3d-2.1) | Tencent Hunyuan community license, not unrestricted CC0; read territorial, distribution and usage terms before commercial release. | Higher-detail shape + PBR texture stages; static mesh, not rigged. Shape needs 10 GB; texture 21 GB; combined 29 GB per official README. | 12 GB shape-only; 16 GB can shape but not official texture stage; 24+ GB for texture with staged execution, 29 GB official combined requirement. |
| [TRELLIS](https://github.com/microsoft/trellis) | Check repository/model terms for the chosen checkpoint before shipping. | Image-to-3D, rich geometry/material representations but conversion/cleanup needed; no rigging. Official repo requires at least 16 GB NVIDIA memory. | 16+ GB only; output is not turnkey game art. |
| [Blender 5.0 CLI](https://docs.blender.org/manual/en/5.0/advanced/command_line/arguments.html) | GPL application; generated assets follow their source licenses. | Python can build primitives, modular buildings, collision proxies, LODs, UVs and repeatable scenes. Decimate modifier and glTF exporter support scripted processing. | `blender -b --python build.py`; set nonzero Python exception exit code for CI. Export GLB with `bpy.ops.export_scene.gltf`; batch each asset and validate output. |
| [glTF Transform CLI 4.5.1](https://www.npmjs.com/package/%40gltf-transform/cli) | MIT. | `optimize`, `simplify`, `meshopt`/Draco, texture resize, WebP/KTX2. Confirm target runtime supports chosen extensions. | Pin CLI in lockfile; run optimize then inspect/round-trip in target engine. |

## Recommendations

**8 GB:** no generative model in the overnight critical path. Use Kenney or one CC0 Quaternius/KayKit family, Blender procedural variants and decimation, then glTF Transform. TripoSR/SF3D are optional serialized prop experiments, not bulk production.

**12 GB:** same CC0-first pipeline; add Hunyuan3D 2.1 shape-only as optional image-guided prop source. Texture in a separate larger-GPU/cloud stage or hand-author it. Keep a deterministic fallback if generation times out.

**16+ GB:** TRELLIS or Hunyuan shape generation can be trialled for hero props; 16 GB does not meet Hunyuan’s documented texture or combined requirement. Prefer asset packs for players, guns, vehicles and repeated map pieces. For Hunyuan texture stages budget 21 GB; combined 29 GB per official docs.

For this multiplayer scope, choose one stylized family (for example KayKit or Quaternius), then standardize scale, palette, pivots, collision and animation naming. Package generated outputs as ordinary GLB and run offline solo/LAN smoke builds from the same asset manifest.

### Procedural and audio

Blender background mode is officially supported; scripts can create modular geometry/material variations, apply Decimate, export GLB, and return failure via `--python-exit-code`. Prefer procedural geometry for fences, crates, buildings, rocks and repeated city/nature dressing; it remains clean, low-poly and deterministic. [CLI manual](https://docs.blender.org/manual/en/5.0/advanced/command_line/arguments.html)

Use CC0 effects from [Freesound](https://freesound.org/docs/api/overview.html) only after filtering each result to CC0 and saving its source/license metadata; the API exposes license metadata, but the library also contains attribution and noncommercial items. [Poly Haven](https://polyhaven.com/license) is CC0 for models/materials/HDRIs, not a sound library. For music, prefer commissioned/agent-generated original loops and retain model/output provenance; a reliable current local music model with verified commercial output terms and consumer-GPU VRAM was **UNVERIFIED** in this research. Do not assume “open weights” means commercial clearance.

## Risks

Generated meshes are weaker than CC0 packs for this game: no dependable humanoid rig, animation clips, weapon grips, consistent scale/pivots, collision, modular snapping or shared palette. Single-view models invent hidden sides, produce irregular topology and can bake lighting into color; every asset needs review and often retopology/UV/material cleanup. They also add nondeterministic runtime, dependency and GPU-memory failures. A pack gives many coordinated assets and animations in one download; generation gives isolated novel props.

Kenney’s site blocks automated research access, so the exact current contents and direct URL contract are **UNVERIFIED**; inspect the pack’s own license file and record its downloaded URL/hash before use. Asset download automation for Quaternius and KayKit was **UNVERIFIED** beyond their official page download links. Model-weight licenses and output rights must be checked against the exact pinned checkpoint, not inferred from source-code license.
