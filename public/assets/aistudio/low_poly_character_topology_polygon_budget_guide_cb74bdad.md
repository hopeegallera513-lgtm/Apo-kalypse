# Low-Poly 3D Character Topology & Polygon Budget Guide

When designing stylized low-poly characters (similar to Synty Studios' POLYGON aesthetic), triangles and vertices should **never** be distributed randomly. Instead, geometry must be concentrated in areas that **deform during animation** or **define the character's silhouette**, while flat, rigid surfaces remain as simple as possible.

---

## 1. The Golden Rules of Polygon Distribution

1. **Deformation Dictates Density:** Any area that bends, twists, or stretches (elbows, knees, shoulders, neck, waist) requires higher edge-loop density to prevent texture stretching and mesh collapsing.
2. **Silhouette Over Surface Detail:** Spend triangles on the outer edges of the character (horns, beard shapes, boot cuffs, belt buckles) rather than flat surfaces like the chest or shin.
3. **Uniform Quad-Based Flow:** Even though game engines render triangles, characters should be modeled with clean **quads** arranged in edge loops that follow natural anatomy, then triangulated upon export.
4. **Hard Edges vs. Smooth Shading:** For a faceted low-poly look, vertices are split (or normals are hardened) along flat planes. Keep vertex counts low by avoiding unnecessary subdivisions on flat armor plates or limbs.

---

## 2. Recommended Triangle Budget Breakdown (~2,000 Tris Target)

For a standard game-ready low-poly character (~1,800 to 2,200 triangles), distribute the geometry according to the following percentages:

| Body Region | % of Budget | Target Triangles | Key Topological Priorities |
| :--- | :---: | :---: | :--- |
| **Head, Face & Hair** | **25% – 30%** | 450 – 650 tris | Focus on the jawline, brow ridge, nose, hair/beard clumps, and helmet accessories. |
| **Torso & Pelvis** | **20% – 25%** | 350 – 500 tris | Keep the chest/back low-density; concentrate loops at the **waist/hip** and **shoulder sockets**. |
| **Arms & Hands** | **20% – 25%** | 350 – 500 tris | Place 3 edge loops at the **elbows** and **wrists**. Use simplified "mitten" or 3-block hands unless individual finger animation is required. |
| **Legs & Feet** | **15% – 20%** | 300 – 450 tris | Place 3 edge loops at the **knees** and **ankles**. Keep thighs and calves minimal (6–8 sided cylinders). |
| **Accessories & Gear** | **10% – 15%** | 200 – 350 tris | Belts, buckles, pouches, scabbards, and boot cuffs that break up the silhouette. |

---

## 3. Joint & Deformation Edge-Loop Rules

To ensure the character rigs and animates cleanly without collapsing:

* **Elbows & Knees:** Use a **3-loop joint structure** (one loop directly on the joint center, one slightly above, and one slightly below). Space the inner-bend vertices slightly closer together than the outer-bend vertices.
* **Shoulders & Hips:** Use radiating edge loops around the armpit and groin to allow wide ranges of motion (e.g., swinging a sword or kicking) without pinching.
* **Neck & Waist:** Include at least **2 to 3 horizontal edge loops** between the ribcage and pelvis so the character can twist and lean naturally.
* **Rigid Segments (Forearms, Shins, Thighs):** Only require **1 to 2 vertical divisions** along their length, using a **6-sided or 8-sided cylindrical cross-section**.

---

## 4. Prompting Instructions for AI 3D Generation

If you are instructing an AI model (such as in Google AI Studio) to generate procedural meshes, 3D scripts (e.g., Blender Python), or topology layouts, include these constraints in your system prompt:

```text
TOPOLOGY CONSTRAINTS:
- Target total triangle count: 1,800 to 2,200 triangles.
- Do NOT distribute vertices uniformly or randomly across the mesh.
- Allocate ~30% of geometry to the head, hair, beard, and helmet silhouette.
- Use 6-to-8-sided cylinders for limbs, keeping long bones (thighs, shins, forearms) minimal.
- Concentrate edge loops (minimum 3 loops per joint) at the knees, elbows, shoulders, neck, and waist to support skeletal rigging and deformation.
- Use flat-shaded / hardened normals to emphasize clean, faceted low-poly planes.
```