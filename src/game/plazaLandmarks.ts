import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { Vector3, Matrix } from '@babylonjs/core/Maths/math.vector';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { WorldChunkManager } from './worldChunks';

export function registerKidapawanPlazaLandmarks(
  chunkMgr: WorldChunkManager,
  lobbyColliders: any[],
  palette: any,
  registry: any
): void {
  void registry;
  void palette;

  chunkMgr.addFeature({
    id: 'plaza_fountain_central',
    zone: 'park_lobby',
    minX: -6.0,
    maxX: 6.0,
    minZ: -6.0,
    maxZ: 6.0,
    maxY: 5.5,
    build: (reg: any) => {
      void reg;
      const fountainGroup = new TransformNode('fountainGroup', null as any);
      
      const basin = MeshBuilder.CreateCylinder('fountainBasin', { diameter: 8.2, height: 0.8, tessellation: 16 }, null);
      basin.position.set(0, 0.4, 0);
      basin.parent = fountainGroup;

      const corePillar = MeshBuilder.CreateCylinder('fountainPillar', { diameter: 1.6, height: 3.2, tessellation: 10 }, null);
      corePillar.position.set(0, 2.0, 0);
      corePillar.parent = fountainGroup;

      const merged = Mesh.MergeMeshes([basin as Mesh, corePillar as Mesh], true, true, undefined, false, true);
      if (merged) {
        merged.parent = fountainGroup;
      }

      return {
        root: fountainGroup,
        dynamicObjects: [fountainGroup],
      };
    },
  });

  const gazeboX = -32;
  const gazeboZ = -34;
  lobbyColliders.push({ cx: gazeboX, cz: gazeboZ, halfW: 3.2, halfD: 3.2, yawRad: 0 });

  chunkMgr.addFeature({
    id: 'plaza_gazebo',
    zone: 'park_lobby',
    minX: gazeboX - 5,
    maxX: gazeboX + 5,
    minZ: gazeboZ - 5,
    maxZ: gazeboZ + 5,
    maxY: 7.5,
    build: (reg: any) => {
      void reg;
      const gazeboGroup = new TransformNode('gazeboGroup', null as any);
      const basePlatform = MeshBuilder.CreateCylinder('gazeboBase', { diameter: 6.8, height: 0.5, tessellation: 8 }, null);
      basePlatform.position.set(gazeboX, 0.25, gazeboZ);
      basePlatform.parent = gazeboGroup;

      const roof = MeshBuilder.CreateCylinder('gazeboRoof', { diameterTop: 0.1, diameterBottom: 6.2, height: 2.2, tessellation: 8 }, null);
      roof.position.set(gazeboX, 5.2, gazeboZ);
      roof.parent = gazeboGroup;

      return {
        root: gazeboGroup,
      };
    },
  });

  chunkMgr.setCellBuilder('park_lobby', (cx: number, cz: number, chunkGroup: TransformNode, chunkRegistry: any, dynamicObjects: Set<any>) => {
    void chunkRegistry;
    void dynamicObjects;
    const cellGround = MeshBuilder.CreateBox(`parkCell_${cx}_${cz}`, { width: 24, height: 0.2, depth: 24 }, null);
    cellGround.position.set(cx * 24 + 12, -0.1, cz * 24 + 12);
    cellGround.parent = chunkGroup;
  });
}
