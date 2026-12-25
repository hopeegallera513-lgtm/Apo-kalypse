import { Scene } from '@babylonjs/core/scene';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { OrientedCollider, PlayZone } from './constants';
import { MaterialPalette, ResourceRegistry } from './materials';
import { WorldChunkManager, ChunkStreamingOptions } from './worldChunks';
import { registerKidapawanPlazaLandmarks } from './plazaLandmarks';
import { registerCombatZoneApocalypse } from './combatApocalypse';

export function createPortalSpiralRibbonGeo(
  radius = 2.6,
  turns = 1.65,
  heightSpan = 3.8,
  stripWidth = 0.24,
  segments = 36
): Mesh {
  void radius;
  void turns;
  void heightSpan;
  void stripWidth;
  void segments;
  return MeshBuilder.CreateBox('portalRibbon', { width: 1, height: 1, depth: 1 }, null);
}

export interface WorldBuildResult {
  colliders: OrientedCollider[];
  lobbyColliders: OrientedCollider[];
  combatColliders: OrientedCollider[];
  lods: any[];
  setActiveZone: (zone: PlayZone, focusX?: number, focusZ?: number, aspect?: number) => void;
  updateStreaming: (
    focusX: number,
    focusZ: number,
    aspect: number,
    onSubtreeBuilt?: (root: any) => void,
    options?: ChunkStreamingOptions
  ) => boolean;
  hasPendingStreaming: () => boolean;
  getLoadedChunkCount: () => number;
  setFountainVisualTier: (tier: number) => void;
  triggerFountainPulse: (colorHex?: number) => void;
  setReturnPortalActive: (active: boolean) => void;
  setBeaconPositions: (bountyPos: [number, number] | null, eventPos: [number, number] | null) => void;
  setPixelRatio: (dpr: number) => void;
  updateWorld: (elapsed: number, dt?: number, focusX?: number, focusZ?: number) => void;
  dispose: () => void;
}

export function buildKidapawanWorld(
  scene: Scene,
  palette: MaterialPalette,
  registry: ResourceRegistry,
  options?: { deferInitialZone?: boolean }
): WorldBuildResult {
  const zoneParents: Record<PlayZone, TransformNode> = {
    park_lobby: new TransformNode('zone_park_lobby', scene),
    combat_zone: new TransformNode('zone_combat_zone', scene),
    pvp_arena: new TransformNode('zone_pvp_arena', scene),
  };

  zoneParents.combat_zone.setEnabled(false);
  zoneParents.pvp_arena.setEnabled(false);

  const lods: any[] = [];
  const chunkManager = new WorldChunkManager(zoneParents, lods);

  const lobbyColliders: OrientedCollider[] = [];
  const combatColliders: OrientedCollider[] = [];
  const colliders: OrientedCollider[] = [];

  registerKidapawanPlazaLandmarks(chunkManager, lobbyColliders, palette, registry);
  registerCombatZoneApocalypse({
    chunkMgr: chunkManager,
    palette,
    globalRegistry: registry,
    combatColliders,
  });

  if (!options?.deferInitialZone) {
    chunkManager.setActiveZone('park_lobby', 0, 0, 16 / 9);
  }

  return {
    colliders,
    lobbyColliders,
    combatColliders,
    lods,
    setActiveZone: (zone, focusX = 0, focusZ = 0, aspect = 16 / 9) => {
      chunkManager.setActiveZone(zone, focusX, focusZ, aspect);
    },
    updateStreaming: (focusX, focusZ, aspect, onSubtreeBuilt, opts) => {
      return chunkManager.updateStreaming(focusX, focusZ, aspect, onSubtreeBuilt, opts);
    },
    hasPendingStreaming: () => chunkManager.hasPendingBuilds(),
    getLoadedChunkCount: () => chunkManager.getLoadedChunkCount(),
    setFountainVisualTier: (tier) => {
      void tier;
    },
    triggerFountainPulse: (colorHex) => {
      void colorHex;
    },
    setReturnPortalActive: (active) => {
      void active;
    },
    setBeaconPositions: (bountyPos, eventPos) => {
      void bountyPos;
      void eventPos;
    },
    setPixelRatio: (dpr) => {
      void dpr;
    },
    updateWorld: (elapsed, dt = 0.016, focusX = 0, focusZ = 0) => {
      chunkManager.updateDynamic(elapsed, dt);
      chunkManager.updateStreaming(focusX, focusZ, 16 / 9);
    },
    dispose: () => {
      chunkManager.unloadAllActive();
      Object.values(zoneParents).forEach((p) => p.dispose());
    },
  };
}
