# Apo//kalypse — Enemy Behavior, Swarms, Waves & Difficulty Scaling

This design document defines how zombie monster archetypes behave across **3rd-person overworld exploration** and **1st-person FPS brawl encounters**, how swarm formations and multi-wave director pacing operate, and how enemy stats, stagger thresholds, and threat levels scale relative to the **7 Hero Classes** (**Saber, Archer, Lancer, Rider, Caster, Assassin, Berserker**).

---

## 1. Enemy AI State Machine & Combat Behavior

Enemies operate across two distinct simulation modes depending on whether the player is roaming the overworld or locked into a 1st-person combat encounter.

### 1.1 Overworld vs. 1st-Person Brawl States
* **3rd-Person Overworld States:**
  * `DORMANT / FEEDING`: Low-radius awareness (`6m`); vulnerable to a player **Ambush Opener** (triggers bonus stagger and immediate `Prime` status on wave start).
  * `PATROL / SHAMBLE`: Slow wandering along navmesh splines (`1.6m/s–2.4m/s`); emits proximity audio cues.
  * `ALERT / AGGRO_TRANSITION`: Triggered when spotting a hero (`14m–20m`) or hearing nearby combat. Triggers camera lock-in and transitions the encounter into **1st-person FPS brawl mode**.
* **1st-Person Brawl States:**
  * `APPROACH / LANE_ASSIGNMENT`: The Swarm Director assigns enemies to radial attack slots around the player so packs surround rather than stack on a single point.
  * `STRAFE / FLANK`: **Feral Stalkers** and **Runt** variants weave laterally at `35°–55°` angles to evade linear projectiles (`Archer` arrows, `Caster` bolts, `Lancer` thrusts).
  * `TELEGRAPH_WINDUP`: Plays an unmistakable audio + visual cue (`280ms–780ms`) before active hitboxes spawn, giving players time to **Dash**, **Aegis Parry** (`Saber`), or interrupt via stagger.
  * `ACTIVE_STRIKE / RECOVERY`: Executes hitbox check (`arc`, `thrust`, `aoe`, or `projectile`), followed by a vulnerable recovery window (`340ms–820ms`).
  * `STAGGERED (BROKEN)`: Triggered when `stagger >= maxStagger`. Locks enemy out of attacks for `2.4s`, strips knockback resistance (`knockbackResistance -> 0`), and increases incoming damage by **`+25%`** (prime window for heavy finishers and `Detonate` payoffs).

### 1.2 Archetype Tactical Roles & AI Priorities

| Archetype | Role | Preferred Range | AI Behavior & Targeting Priority | Primary Hero Counters |
| :--- | :--- | :--- | :--- | :--- |
| **Shambler** | Swarm Grunt | `1.8m` (Melee) | Advances in dense packs; attempts to body-block heroes and pin them in corners. Low stagger bar; easily displaced. | **Saber**, **Berserker**, **Caster** |
| **Feral Stalker** | Skirmisher / Flanker | `2.4m` (Lunge) | Sprints in zigzag lanes; waits for the hero to commit to a slow `heavy` recovery before executing a high-speed pounce (`10.5m/s`). | **Lancer**, **Assassin**, **Rider** |
| **Pustule Bloat** | Artillery / Hazard | `8.5m` (Mid-Long) | Keeps distance behind frontliners; lobs corrosive bile pools that apply `Prime` and deny floor space. Ruptures on death/detonation, damaging nearby zombies. | **Archer**, **Caster** |
| **Ironclad Husk** | Heavy Bruiser / Tank | `2.6m` (Melee) | Walks steadily forward with `unflinchable` hyper-armor during windups; uses shoulder rams to break hero positioning and ground slams to punish greedy melee. | **Berserker**, **Saber**, **Lancer** |
| **Wraith Shrieker** | Controller / Buffer | `6.5m` (Backline) | Floats at mid-backline; channels *Necrotic Wail* (`5.5m` radius) to grant `+25%` move/attack speed to nearby undead and fire 3-shard bone volleys. | **Assassin**, **Rider**, **Archer** |

---

## 2. Swarm Formations & Pack Director Rules

To keep 1st-person melee and ranged combat readable without off-screen cheap shots, the **Swarm Director** enforces strict spatial and aggression budgets.

### 2.1 Radial Slot & Token System
* **Engagement Ring (`1.8m – 3.5m`):** Maximum of **4 melee attackers** (`Shamblers`, `Stalkers`, `Husks`) may occupy the inner melee ring simultaneously. Excess enemies hold in the **Outer Orbit Ring (`4.5m – 7.5m`)**, circling and menacing until an inner slot opens.
* **Attack Token Budget:**
  * At any instant, only **2 enemies** may hold a **Melee Attack Token** (active windup/strike), and **1 enemy** may hold a **Ranged/Controller Token** (`Bloat` or `Shrieker`).
  * **Anti-Offscreen Rule:** Enemies outside the player's `105°` camera FOV cone cannot initiate a melee strike; they must first step into peripheral vision or emit a directional audio snarl before claiming an Attack Token.

### 2.2 Named Swarm Archetype Packs
1. **The Meat-Shield Phalanx (Frontline + Artillery):**
   * *Composition:* `4x Shamblers` + `1x Pustule Bloat`
   * *Tactic:* Shamblers absorb single-target hits while the Bloat lobs bile pools behind the player to cut off backward dashes.
2. **Pack-Hunter Ambush (Pincer Rush):**
   * *Composition:* `3x Feral Stalkers` + `2x Runt Shamblers`
   * *Tactic:* Runts rush straight down the center crosshair to draw aggro while Stalkers flank left and right for staggered pounces.
3. **Iron Vanguard (Bruiser + Buffer):**
   * *Composition:* `1x Ironclad Husk` + `1x Wraith Shrieker` + `2x Shamblers`
   * *Tactic:* The Shrieker buffs the Ironclad Husk's charge speed. Players must either dive the backline Shrieker (`Assassin` Shadow Step / `Rider` Slipstream Tether) or stagger-break the Husk (`Berserker` / `Saber`).
4. **Elemental Chain Cluster (Prime/Detonate Playground):**
   * *Composition:* `2x Cinder Shamblers` + `2x Volt Stalkers` + `1x Blight Bloat`
   * *Tactic:* Clustered elemental strains allow `Caster` (*Astral Convergence*), `Saber` (*Sovereign Blade Wave*), or `Archer` (*Canopy Starfall*) to trigger cascading `Prime -> Detonate` chain explosions.

---

## 3. Wave Escalation & Encounter Structure

Encounters scale across **5 Wave Tiers**, transitioning from basic crowd-control warmups to multi-threat elite boss waves.

| Wave | Encounter Theme | Typical Enemy Budget | Spawn Composition | Tactical Objective |
| :--- | :--- | :--- | :--- | :--- |
| **Wave 1** | **Scouting Horde** | 5–6 Enemies (`Threat: 1.0x`) | `4x Shambler`, `1x Runt Stalker` | Build initial energy, test 4-string combos, and prime first targets. |
| **Wave 2** | **Flankers & Hazard** | 6–8 Enemies (`Threat: 1.35x`) | `3x Shambler`, `2x Feral Stalker`, `1x Pustule Bloat` | Manage spacing, dodge pounces, and detonate the Bloat inside the pack. |
| **Wave 3** | **Armored Breach** | 6–7 Enemies (`Threat: 1.75x`) | `1x Ironclad Husk`, `3x Shambler`, `2x Stalker` | Break the Husk's hyper-armor stagger bar (`125 Stagger`) using heavy finishers. |
| **Wave 4** | **Necrotic Rally** | 7–9 Enemies (`Threat: 2.15x`) | `1x Wraith Shrieker`, `1x Pustule Bloat`, `2x Elemental Stalkers`, `4x Shamblers` | Prioritize backline Shrieker before rallied swarms overwhelm stamina/dash cooldowns. |
| **Wave 5** | **Alpha Cataclysm** | 5–7 Enemies (`Threat: 2.75x`) | `1x Elite Alpha Ironclad Husk`, `1x Wraith Shrieker`, `1x Alpha Bloat`, `3x Strain Shamblers` | Full Ultimate (`Skill 2`) rotation, elemental detonation chains, and high-stagger execution. |

### Wave Pacing & Reinforcement Triggers
* **Reinforcement Threshold:** Sub-waves trigger when active wave HP drops below **`35%`** or **`<= 2` enemies** remain alive, preventing downtime while avoiding overwhelming spawn-floods.
* **Breather Window:** Between full waves, a **`2.5s` pacing pause** allows stamina recovery, target re-acquisition, and weapon/skill cooldown resets.

---

## 4. Difficulty Scaling & Hero Benchmark Comparison

To ensure fair, skill-rewarding combat across all seven classes, enemy stats are calibrated against a **Level-Matched Baseline Hero**.

### 4.1 Baseline Hero Reference Stats (Level $L$)
* **Hero Base HP:** $HP_{\text{hero}}(L) = 500 + (L - 1) \times 65$
* **Hero Base ATK:** $ATK_{\text{hero}}(L) = 50 + (L - 1) \times 7$
* **Hero Combo DPS Benchmark:**
  * *Light 4-String Average:* $\approx 105\% - 125\%\text{ ATK/sec}$
  * *Heavy Finisher / Charge Burst:* $185\% - 275\%\text{ ATK}$
  * *Ultimate Skill (`Skill 2`):* $245\% - 410\%\text{ ATK}$

### 4.2 Enemy Stat Scaling Formulas
Enemies scale per level $L$ using a controlled linear curve (`+14%` per level) multiplied by **Size Tier** and **Elite** modifiers:

$$\text{Stat}(L) = \text{BaseStat} \times M_{\text{size}} \times \big(1 + 0.14 \times (L - 1)\big) \times M_{\text{elite}}$$

| Modifier Tier | Scale | HP Mult | ATK Mult | Stagger Mult | Speed Mult | Design Intent |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Runt** | `0.78x` | `0.70x` | `0.85x` | `0.65x` | `1.25x` | Fast swarm filler; dies in 1–2 Light hits or 1 AoE cleave. |
| **Standard** | `1.00x` | `1.00x` | `1.00x` | `1.00x` | `1.00x` | Baseline combat unit matched to hero combo strings. |
| **Alpha** | `1.42x` | `1.85x` | `1.35x` | `1.75x` | `0.90x` | Mini-bruiser silhouette; requires full combo + Heavy/Skill to break. |
| **Elite (Boss)** | `1.12x` | `2.20x` | `1.40x` | `1.50x` | `1.00x` | Wave anchor; demands stagger breaks, parries, and Ultimate bursts. |

### 4.3 Time-to-Kill (TTK) & Hits-to-Break vs. Heroes (at Equal Level)

| Enemy Type (Standard) | HP vs. Hero HP | Hits to Kill (Hero Light Chain) | Hits to Kill (Heavy / Skill Burst) | Hits to Stagger Break | Enemy Hits to Down Hero |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Shambler** | `18%` of Hero HP | `2–3 Hits` (~`1.0s`) | `1 Heavy` (`0.5s`) | `2 Light` or `1 Heavy` | `35–36 Hits` (Swarm threat only) |
| **Feral Stalker** | `15%` of Hero HP | `2 Hits` (~`0.7s`) | `1 Heavy / Skill 1` | `1–2 Hits` (Very fragile poise) | `25–29 Hits` (High burst via pounce) |
| **Pustule Bloat** | `29%` of Hero HP | `3–4 Hits` (~`1.6s`) | `1 Heavy + 1 Skill` | `2 Heavy Hits` | `16–25 Hits` (Zone denial + burst) |
| **Wraith Shrieker** | `21%` of Hero HP | `2–3 Hits` (~`1.1s`) | `1 Gap-Close Skill` | `2 Hits` once closed on | `28–31 Hits` (Multiplies pack DPS) |
| **Ironclad Husk** | `52%` of Hero HP | `6–8 Hits` (~`3.2s`) | `2 Heavy + Ultimate` | `3–4 Heavy Hits` (`125 Stagger`) | `11–19 Hits` (Punishes missed dodges) |
| **Elite Alpha Husk** | `212%` of Hero HP | `22+ Hits` (Inefficient) | `Full Combo + Detonate + Ult` | `2 Full Stagger Cycles` | `6–9 Hits` (High-lethality boss check) |

---

## 5. Hero Class Matchup & Difficulty Matrix

Because each of the **7 Hero Classes** excels at different ranges, attack speeds, and stagger profiles, encounter difficulty shifts dynamically based on class matchups:

* **Saber (Balanced Vanguard):**
  * *Strong vs:* **Shamblers**, **Ironclad Husks** (*Aegis Parry & Riposte* turns Husk shoulder rams into instant stagger breaks).
  * *Challenged by:* Backline **Pustule Bloats** and **Wraith Shriekers** when pinned by swarms (countered with *Sovereign Blade Wave* `12m` piercing beam).
* **Archer (Ranged Artillery):**
  * *Strong vs:* **Pustule Bloats**, **Wraith Shriekers**, and **Alpha** targets at range (*Verdant Piercer* & *Canopy Starfall* snipe weak points safely).
  * *Challenged by:* Zigzagging **Feral Stalkers** closing into melee (countered with *Hit 3 Vault Kick* backflip and *Briar Fan Spread* shotgun arrows).
* **Lancer (High-Reach Duelist):**
  * *Strong vs:* **Feral Stalkers** (*Viper Thrust* `3.8m` reach stuffs pounces mid-air) and **Ironclad Husks** (*Crimson Drill Spiral* pierces armor).
  * *Challenged by:* Dense `360°` **Runt Shambler** surrounds (countered with *Crimson Shaft Sweep* `135°` arc and *Heartseeker Meteor* AoE).
* **Rider (High-Mobility Skirmisher):**
  * *Strong vs:* **Wraith Shriekers** & **Pustule Bloats** (*Slipstream Tether* zips `8m` directly onto backline priority targets).
  * *Challenged by:* Unflinchable **Ironclad Husks** in tight spaces (countered with *Trailblazer Low Slide* pass-through cuts and *Zephyr Steed Rush*).
* **Caster (Elemental Zone Controller):**
  * *Strong vs:* Large **Elemental Strain Waves** (*Runic Prime Sigil* + *Astral Convergence* vortex groups and detonates entire rooms).
  * *Challenged by:* Fast **Feral Stalkers** interrupting long charge beams (countered with *Hit 3 Arcane Pulse Repulse* `7.5` knockback peel).
* **Assassin (Burst Executioner):**
  * *Strong vs:* **Wraith Shriekers**, **Feral Stalkers**, and **Staggered Elites** (*Shadow Step* blink + *Heartstop Eviscerate* deletes single targets).
  * *Challenged by:* Multi-bruiser **Ironclad Husk** frontlines with hyper-armor (countered with *Veiled Fan Dirks* back-hop kite and *Phantom Guillotine* multi-dash).
* **Berserker (Hyper-Armor Bruiser):**
  * *Strong vs:* **Ironclad Husks** & **Dense Shambler Swarms** (native `hyperArmor` on attacks lets Berserker trade blows and shatter `maxStagger` bars fastest).
  * *Challenged by:* Kiting **Pustule Bloats** & **Wraith Shriekers** (countered with *Bloodlust Warcry* stagger shockwave and *Cataclysmic Earthshatter* `8m` magma cone).

---

## 6. Difficulty Presets (Director Tuning Multipliers)

Players or mission tiers can select from four global difficulty presets that adjust enemy aggression, Attack Token limits, and stat scaling without bloating basic grunt hit-sponge values:

| Difficulty Mode | Enemy HP | Enemy ATK | Max Simultaneous Attack Tokens | Telegraph Window | Elemental & Stagger Behavior |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Story / Scout** | `0.80x` | `0.75x` | `1 Melee` | `+20%` slower | Enemies take `+25%` stagger damage. |
| **Standard (Normal)** | `1.00x` | `1.00x` | `2 Melee + 1 Ranged` | `1.00x` base | Balanced baseline tuned to Table 4.3. |
| **Veteran / Nightmare** | `1.30x` | `1.35x` | `3 Melee + 2 Ranged` | `-10%` faster | `+25%` chance for enemies to spawn with Elemental Strains. |
| **Apo//kalypse (Endgame)** | `1.65x` | `1.70x` | `4 Melee + 2 Ranged` | `-18%` faster | Guaranteed Alpha/Elite wave anchors; enemies recover from stagger `25%` faster (`1.8s`). |