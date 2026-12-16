# Art direction brief — Apo/Kalypse

## Game frame

- **Player fantasy:** Post-apocalyptic / sunlit-ruins action RPG & base-sanctuary survivor rebuilding and defending a vibrant overgrown courtyard against encroaching threats.
- **Core verbs:** Explore, fight (melee & arcane), collect shards/relics, forge/upgrade gear, manage sanctuary.
- **Engine and renderer:** Three.js `^0.187.0` (WebGL2 / WebGL) inside React `19.0.1` + Vite `8.3.0`, with procedural canvas textures (`THREE.CanvasTexture`) and smooth vertex-colored `BufferGeometry`.
- **Target platforms:** Web (Desktop & Mobile) and Android (via `@capacitor/android`).
- **Camera/view/facing:** Isometric diorama perspective (`camera` around `(-48, y, +48)` relative to focus), with 3D world-space characters/props and 2D UI inventory/relic cards.
- **Native viewport and common display scale:** Responsive 16:9 desktop (1280×720 / 1920×1080) and mobile portrait/landscape; `shadowFrustumHalf: 30`.
- **Typical asset size on screen:** 3D props/buildings span 1–8 world units; 2D UI item/relic icons display at 64×64 to 160×160 CSS px.

## Visual system

- **Shape language:** Softly beveled, grounded architectural forms and organic silhouettes; avoids harsh flat-shaded low-poly facets in favor of smooth indexed normals and tactile proportions.
- **Silhouette priorities:** Clear, readable silhouettes at isometric distance—distinct roof pitches, courtyard flagstones, weapon profiles, and glowing crystal/arcane accents.
- **Value structure:** Sunlit upper crowns (`+0.025` to `+0.11` HSL luminance lift) contrasted against soft cool-blue/violet ambient shadow fill (`hemiGroundColor: #5C6E58`).
- **Palette roles and exact swatches:**
  - **Sunlit Daylight & Sky:** Warm golden-hour sun `#FFF3D6` (intensity `2.38`), cool-teal sky fill `#B8E2F8` (intensity `0.92`), ground bounce `#5C6E58`, outdoor golden-hour PMREM environment sheen.
  - **Meadow & Foliage:** Warm-white grass base `#e7f2d6`, watercolor mottling (`#d7eab9`, `#f3f9e3`, `#c8e0a4`, `#cde5ad`), blade highlights `#f8fce9` and shadows `#9fc274` with subsurface wrap lighting and backlit crown translucency.
  - **Stone, Travertine & Mortar:** Travertine grout `#9e8d75`, warm cream-sand mortar `#dec09f`, weathered terracotta flagstones with kiln-fired satin vs matte mortar roughness contrast (`0.72–0.94`).
  - **Accents & Relics:** Arcane cyan/violet crystal glow, luminous fountain water jets & portal vortices, burnished bronze/steel melee metal, parchment/slate rune tablets.
- **Materials and surface cues:** Matte-to-satin painterly PBR (`roughness: 0.56–0.92`, `metalness: 0.0–0.05` for stone, plaster, grass, wood, cloth; `roughness: 0.38–0.48`, `metalness: 0.48` for metals and solar/crystal surfaces) with subtle stylized bevel/edge highlights.
- **Edge/line treatment:** No harsh black ink outlines in 3D; soft edge definition via smooth vertex normals, subtle hue-shifted crown/base gradients, and Three.js r187 `PCFShadowMap` soft shadows scaled by `QualityTier` (`high`: 2048×2048 / ±30 frustum, `medium`: 1024×1024 / ±24, `low`: 512×512 / ±18; `shadowBias: -0.00035`, `shadowNormalBias: 0.022`, `radius: 2.6`).
- **Lighting direction and contrast:** Top-left to bottom-right relative to isometric camera (`sunOffset: { x: -20, y: 36, z: -32 }`), ACES Filmic tone-mapping exposure `1.04`, subtle diorama tilt-shift depth framing, and selective emissive bloom (`LayerBloomPass`) isolating glowing fountain jets, portals, lanterns, elemental weapons, and hit-sparks.
- **Detail density and focal hierarchy:** Medium-low frequency painterly mottling on ground/walls so characters, interactive props, and UI icons read immediately without visual noise.
- **Motion character:** Smooth, responsive isometric action with animated GLSL fountain water shaders, spiral portal ribbons, foliage wind flutter, and grounded contact shadows.
- **Explicit exclusions:** No flat-shaded faceted triangle jitter, no neon/cyberpunk clutter, no baked-in text/labels on 3D textures or 2D item art, no fake checkerboard transparency.

## Technical contract

- **Asset dimensions/aspect:**
  - Procedural 3D textures: `256×256` (`painterlyTextures.ts`) and `512×512` (`realisticVisuals.ts`), power-of-two, seamless 3×3 wrapped.
  - 2D UI/inventory item art (`src/assets/images/`): square `1:1` aspect ratio.
- **Alpha/background:** 3D surface textures are opaque (`THREE.SRGBColorSpace` for diffuse, `THREE.NoColorSpace` for bump/roughness). 2D UI item cards currently use `.jpg` (opaque framed illustrations); any future cutout sprites/icons must use `.png` with verified alpha.
- **Grid/tile/frame size:** Seamless tiling via `drawWrapped` 3×3 offset stamping; world-proportion UV scaling (`scaleGeometryUVs`).
- **Anchor/pivot/baseline:** 3D props grounded at `y = 0` base; 2D UI icons centered.
- **Filtering/mipmaps/compression:** `THREE.LinearMipmapLinearFilter` (min), `THREE.LinearFilter` (mag), `generateMipmaps: true`, `anisotropy: 4–8`, `THREE.RepeatWrapping`.
- **Color space:** `THREE.SRGBColorSpace` for all color/diffuse maps; `THREE.NoColorSpace` for bump and roughness data maps.
- **Texture/poly/material budgets:** Tracked via `ResourceRegistry` (`trackGeo`, `trackMat`, `trackTex`); software WebGL fallback (`detectSoftwareGlFromContext`) and `QualityTier` (`low` / `medium` / `high`) scaling respected for Android Capacitor performance.
- **Naming and folders:**
  - Procedural rendering & materials: `src/game/materials.ts`, `src/game/painterlyTextures.ts`, `src/game/realisticVisuals.ts`, `src/game/geometryCraft.ts`, `src/game/shaders.ts`.
  - Raster UI/item assets: `src/assets/images/<category>_<name>_<id>.jpg` (or `.png` for alpha cutouts).

## Visual target

- **Approved seed/reference paths:**
  - `src/game/materials.ts` (smooth vertex-gradient diorama shading & foliage subsurface wrap)
  - `src/game/painterlyTextures.ts` (256×256 seamless hand-painted surface set)
  - `src/game/realisticVisuals.ts` (golden-hour `#FFF3D6` / `#B8E2F8` / `#5C6E58` rig + 512×512 procedural PBR maps)
  - `src/assets/images/apo_shard_crystal_1796676837668.jpg` (inventory/item illustration style)
- **Required do/don't examples:**
  - **Do:** Use `drawWrapped` for all tileable canvas textures; pair `SRGBColorSpace` diffuse with `NoColorSpace` roughness/bump; keep vertex gradients smooth.
  - **Don't:** Add random per-triangle color jitter, un-wrapped seams, or `sRGB` on roughness/bump maps.
- **Native-scale gameplay capture:** Pending capture from running Vite/Three.js build.
- **Approval owner/date:** `art-director` / 2026-12-15
