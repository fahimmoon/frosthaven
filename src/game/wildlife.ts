import * as THREE from 'three';
import { getTerrainHeight } from './environment';

export interface WildAnimal {
  id: number;
  mesh: THREE.Group;
  legs: THREE.Mesh[];
  neckGroup: THREE.Group;
  x: number;
  z: number;
  targetX: number;
  targetZ: number;
  rotY: number;
  state: 'wandering' | 'grazing' | 'fleeing' | 'respawning';
  timer: number;
  walkPhase: number;
  speed: number;
  claimedByHunterId: number | null;
}

/**
 * Animated 3D Arctic Caribou / Snow Reindeer herd roaming the outer snowy
 * crater forest (r = 32..43) so assigned Hunters can track, stalk, and hunt live game!
 */
export class WildlifeManager {
  readonly group = new THREE.Group();
  readonly animals: WildAnimal[] = [];

  private readonly coatMat = new THREE.MeshStandardMaterial({
    color: 0x8e7c6a,
    roughness: 0.92
  });
  private readonly bellyMat = new THREE.MeshStandardMaterial({
    color: 0xd9d1c3,
    roughness: 0.95
  });
  private readonly antlerMat = new THREE.MeshStandardMaterial({
    color: 0x5c4b3b,
    roughness: 0.88
  });
  private readonly hoofMat = new THREE.MeshStandardMaterial({
    color: 0x262220,
    roughness: 0.9
  });

  constructor(count = 10) {
    for (let i = 0; i < count; i++) {
      this.spawnCaribou(i + 1, (i / count) * Math.PI * 2 + Math.random() * 0.35);
    }
  }

  private spawnCaribou(id: number, angle: number): void {
    const radius = 33.5 + Math.random() * 7.5;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;

    const root = new THREE.Group();

    // Sculpted Arctic Caribou torso + pale winter mane
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.52, 1.18), this.coatMat);
    torso.position.set(0, 0.86, 0);
    torso.castShadow = true;
    root.add(torso);

    const winterMane = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.44, 0.44), this.bellyMat);
    winterMane.position.set(0, 0.88, 0.38);
    root.add(winterMane);

    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, 0.16), this.bellyMat);
    tail.position.set(0, 0.96, -0.62);
    root.add(tail);

    // 4 Animated Legs
    const legs: THREE.Mesh[] = [];
    const legOffsets: Array<[number, number]> = [
      [-0.2, 0.42],
      [0.2, 0.42],
      [-0.2, -0.42],
      [0.2, -0.42]
    ];
    for (const [lx, lz] of legOffsets) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.66, 6), this.hoofMat);
      leg.position.set(lx, 0.33, lz);
      leg.castShadow = true;
      root.add(leg);
      legs.push(leg);
    }

    // Articulated Neck, Head & Branching Antlers (lowers cleanly when grazing!)
    const neckGroup = new THREE.Group();
    neckGroup.position.set(0, 1.02, 0.54);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 0.52, 7), this.bellyMat);
    neck.rotation.x = 0.42;
    neck.position.set(0, 0.2, 0.14);
    neckGroup.add(neck);

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.44), this.coatMat);
    head.position.set(0, 0.44, 0.36);
    head.castShadow = true;
    neckGroup.add(head);

    // Branching Arctic Caribou Antlers
    for (const side of [-1, 1]) {
      const mainBeam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.022, 0.03, 0.56, 5),
        this.antlerMat
      );
      mainBeam.position.set(side * 0.16, 0.72, 0.22);
      mainBeam.rotation.z = -side * 0.45;
      mainBeam.rotation.x = -0.3;
      neckGroup.add(mainBeam);

      const tine = new THREE.Mesh(
        new THREE.CylinderGeometry(0.016, 0.022, 0.28, 5),
        this.antlerMat
      );
      tine.position.set(side * 0.26, 0.82, 0.34);
      tine.rotation.x = 0.55;
      neckGroup.add(tine);
    }

    root.add(neckGroup);

    root.position.set(x, getTerrainHeight(x, z), z);
    root.traverse((ch) => {
      ch.userData = { pickType: 'animal', animalId: id };
    });
    this.group.add(root);

    const animal: WildAnimal = {
      id,
      mesh: root,
      legs,
      neckGroup,
      x,
      z,
      targetX: x,
      targetZ: z,
      rotY: Math.random() * Math.PI * 2,
      state: 'grazing',
      timer: 2 + Math.random() * 4,
      walkPhase: Math.random() * Math.PI * 2,
      speed: 1.45 + Math.random() * 0.45,
      claimedByHunterId: null
    };
    this.pickWanderPoint(animal);
    this.animals.push(animal);
  }

  private pickWanderPoint(a: WildAnimal): void {
    const curAngle = Math.atan2(a.z, a.x);
    const nextAngle = curAngle + (Math.random() - 0.5) * 0.65;
    const nextR = 33.2 + Math.random() * 8.2;
    a.targetX = Math.cos(nextAngle) * nextR;
    a.targetZ = Math.sin(nextAngle) * nextR;
  }

  claimNearestAnimal(fromX: number, fromZ: number, hunterId: number): WildAnimal | null {
    // Check if this hunter already claimed a live animal
    const existing = this.animals.find(
      (a) => a.claimedByHunterId === hunterId && a.state !== 'respawning'
    );
    if (existing) return existing;

    let best: WildAnimal | null = null;
    let bestDist = Infinity;
    for (const a of this.animals) {
      if (a.state === 'respawning' || a.claimedByHunterId !== null) continue;
      const d = Math.hypot(a.x - fromX, a.z - fromZ);
      if (d < bestDist) {
        bestDist = d;
        best = a;
      }
    }
    if (best) {
      best.claimedByHunterId = hunterId;
    }
    return best;
  }

  releaseClaim(hunterId: number): void {
    for (const a of this.animals) {
      if (a.claimedByHunterId === hunterId) {
        a.claimedByHunterId = null;
      }
    }
  }

  harvestAnimal(animalId: number): void {
    const a = this.animals.find((x) => x.id === animalId);
    if (!a) return;
    a.state = 'respawning';
    a.claimedByHunterId = null;
    a.mesh.visible = false;
    a.timer = 7 + Math.random() * 6; // New wild caribou wanders in from the outer forest
  }

  update(dt: number, elapsed: number): void {
    for (const a of this.animals) {
      if (a.state === 'respawning') {
        a.timer -= dt;
        if (a.timer <= 0) {
          const spawnAngle = Math.random() * Math.PI * 2;
          const spawnR = 35.5 + Math.random() * 6.5;
          a.x = Math.cos(spawnAngle) * spawnR;
          a.z = Math.sin(spawnAngle) * spawnR;
          a.mesh.position.set(a.x, getTerrainHeight(a.x, a.z), a.z);
          a.mesh.visible = true;
          a.state = 'wandering';
          this.pickWanderPoint(a);
        }
        continue;
      }

      if (a.state === 'grazing') {
        a.timer -= dt;
        // Gently lower neck to graze snowy moss
        a.neckGroup.rotation.x = THREE.MathUtils.lerp(
          a.neckGroup.rotation.x,
          0.62 + Math.sin(elapsed * 2.5 + a.id) * 0.08,
          Math.min(1, dt * 4)
        );
        for (const leg of a.legs) leg.rotation.x = 0;
        if (a.timer <= 0) {
          a.state = 'wandering';
          this.pickWanderPoint(a);
        }
        continue;
      }

      // Wandering smoothly along the snowy pine perimeter
      a.neckGroup.rotation.x = THREE.MathUtils.lerp(a.neckGroup.rotation.x, 0, Math.min(1, dt * 5));
      const dx = a.targetX - a.x;
      const dz = a.targetZ - a.z;
      const dist = Math.hypot(dx, dz);

      if (dist < 0.75) {
        a.state = 'grazing';
        a.timer = 3.5 + Math.random() * 4.5;
        continue;
      }

      const step = Math.min(dist, a.speed * dt);
      a.x += (dx / dist) * step;
      a.z += (dz / dist) * step;
      a.walkPhase += dt * a.speed * 4.2;

      const stride = Math.sin(a.walkPhase) * 0.42;
      a.legs[0].rotation.x = stride;
      a.legs[3].rotation.x = stride;
      a.legs[1].rotation.x = -stride;
      a.legs[2].rotation.x = -stride;

      const y = getTerrainHeight(a.x, a.z);
      a.mesh.position.set(a.x, y, a.z);
      const targetRot = Math.atan2(dx, dz);
      let deltaRot = targetRot - a.rotY;
      while (deltaRot > Math.PI) deltaRot -= Math.PI * 2;
      while (deltaRot < -Math.PI) deltaRot += Math.PI * 2;
      a.rotY += deltaRot * (1 - Math.exp(-6.5 * dt));
      a.mesh.rotation.y = a.rotY;
    }
  }
}
