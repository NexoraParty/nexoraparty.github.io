import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import type { GameSnapshot, Language, LocalizedText } from '../../shared/types.js';

function createAsphaltTrackTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#141926';
  ctx.fillRect(0, 0, 512, 512);
  // Subtle asphalt grain
  for (let i = 0; i < 2400; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 2;
  ctx.strokeRect(16, 16, 480, 480);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 3);
  return tex;
}

function createCheckeredTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#0b1020';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = 'rgba(34,211,238,0.18)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 256; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 256);
    ctx.moveTo(0, i);
    ctx.lineTo(256, i);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  return tex;
}

function createPingPongTableTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 1024;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#0c4a8c';
  ctx.fillRect(0, 0, 512, 1024);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 14;
  ctx.strokeRect(7, 7, 498, 1010);
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(256, 0);
  ctx.lineTo(256, 1024);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.font = 'bold 42px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('NEXORA 3D', 256, 260);
  ctx.fillText('PRO TABLE', 256, 780);
  return new THREE.CanvasTexture(c);
}

export function ThreeGameStage({
  snapshot,
  lang,
}: {
  snapshot: GameSnapshot;
  lang: Language;
}) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const snapshotRef = useRef<GameSnapshot>(snapshot);
  snapshotRef.current = snapshot;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 960;
    const height = Math.max(430, Math.round((width * 9) / 16));

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#050814');
    scene.fog = new THREE.FogExp2('#050814', 0.02);

    const camera = new THREE.PerspectiveCamera(50, width / height, 0.1, 240);
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = 'auto';
    renderer.domElement.style.borderRadius = '18px';
    renderer.domElement.style.border = '1px solid rgba(99,102,241,0.42)';

    const hemi = new THREE.HemisphereLight('#bae6fd', '#0f172a', 1.0);
    scene.add(hemi);
    const dirLight = new THREE.DirectionalLight('#ffffff', 1.55);
    dirLight.position.set(7, 14, 9);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.set(1024, 1024);
    scene.add(dirLight);

    const accentLight = new THREE.PointLight('#22d3ee', 1.4, 28);
    accentLight.position.set(-5, 4, -4);
    scene.add(accentLight);

    const gameId = snapshotRef.current.gameId;
    const dynamicGroup = new THREE.Group();
    scene.add(dynamicGroup);

    // Pooled 3D particle system
    interface Particle3D {
      mesh: THREE.Mesh;
      vx: number;
      vy: number;
      vz: number;
      life: number;
      maxLife: number;
    }
    const particles3D: Particle3D[] = [];
    const spawnParticle3D = (
      x: number,
      y: number,
      z: number,
      color: string,
      vx: number,
      vy: number,
      vz: number,
      size = 0.1,
      life = 0.45
    ) => {
      if (particles3D.length > 140) {
        const old = particles3D.shift()!;
        scene.remove(old.mesh);
      }
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(size, size, size),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9 })
      );
      mesh.position.set(x, y, z);
      scene.add(mesh);
      particles3D.push({ mesh, vx, vy, vz, life, maxLife: life });
    };

    let ballMesh: THREE.Mesh | null = null;
    let ballShadowMesh: THREE.Mesh | null = null;
    const ballTrailMeshes: THREE.Mesh[] = [];
    const ballTrailPos: THREE.Vector3[] = [];
    const paddleMeshes = new Map<string, THREE.Group>();
    const carMeshes = new Map<string, THREE.Group>();
    const itemMeshes: THREE.Mesh[] = [];
    const empMeshes = new Map<number, THREE.Mesh>();
    const shipMeshes = new Map<string, THREE.Group>();
    const asteroidMeshes = new Map<number, THREE.Mesh>();
    const laserMeshes: THREE.Mesh[] = [];

    if (gameId === 'mini-tennis') {
      camera.position.set(0, 1.52, -2.92);
      camera.lookAt(0, 0.12, 0.18);

      const floor = new THREE.Mesh(
        new THREE.PlaneGeometry(20, 20),
        new THREE.MeshStandardMaterial({ map: createCheckeredTexture(), roughness: 0.85 })
      );
      floor.rotation.x = -Math.PI / 2;
      floor.position.y = -0.76;
      floor.receiveShadow = true;
      scene.add(floor);

      // Glowing stadium ring
      const stadiumRing = new THREE.Mesh(
        new THREE.RingGeometry(2.6, 2.72, 48),
        new THREE.MeshBasicMaterial({ color: '#22d3ee', side: THREE.DoubleSide, transparent: true, opacity: 0.45 })
      );
      stadiumRing.rotation.x = -Math.PI / 2;
      stadiumRing.position.y = -0.75;
      scene.add(stadiumRing);

      const tableTop = new THREE.Mesh(
        new THREE.BoxGeometry(1.525, 0.05, 2.74),
        new THREE.MeshStandardMaterial({ map: createPingPongTableTexture(), roughness: 0.3, metalness: 0.1 })
      );
      tableTop.position.y = -0.025;
      tableTop.receiveShadow = true;
      tableTop.castShadow = true;
      scene.add(tableTop);

      // Neon underglow frame
      const trim = new THREE.Mesh(
        new THREE.BoxGeometry(1.57, 0.025, 2.79),
        new THREE.MeshBasicMaterial({ color: '#22d3ee' })
      );
      trim.position.y = -0.045;
      scene.add(trim);

      const legMat = new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.6, roughness: 0.4 });
      [
        [-0.65, -0.4, -1.1],
        [0.65, -0.4, -1.1],
        [-0.65, -0.4, 1.1],
        [0.65, -0.4, 1.1],
      ].forEach(([lx, ly, lz]) => {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.72, 0.07), legMat);
        leg.position.set(lx, ly, lz);
        scene.add(leg);
      });

      const net = new THREE.Mesh(
        new THREE.BoxGeometry(1.64, 0.1525, 0.015),
        new THREE.MeshStandardMaterial({ color: '#f8fafc', transparent: true, opacity: 0.62 })
      );
      net.position.set(0, 0.076, 0);
      scene.add(net);

      ballMesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.035, 20, 20),
        new THREE.MeshStandardMaterial({ color: '#fde047', emissive: '#f59e0b', emissiveIntensity: 0.45 })
      );
      ballMesh.castShadow = true;
      scene.add(ballMesh);

      for (let i = 0; i < 12; i += 1) {
        const tMesh = new THREE.Mesh(
          new THREE.SphereGeometry(0.026 * (1 - i / 13), 10, 10),
          new THREE.MeshBasicMaterial({ color: '#22d3ee', transparent: true, opacity: 0.45 * (1 - i / 13) })
        );
        ballTrailMeshes.push(tMesh);
        scene.add(tMesh);
      }

      ballShadowMesh = new THREE.Mesh(
        new THREE.CircleGeometry(0.042, 16),
        new THREE.MeshBasicMaterial({ color: '#020617', transparent: true, opacity: 0.58 })
      );
      ballShadowMesh.rotation.x = -Math.PI / 2;
      ballShadowMesh.position.y = 0.003;
      scene.add(ballShadowMesh);
    } else if (gameId === 'party-racing' || gameId === 'kart-chaos' || gameId === 'neon-drift') {
      camera.position.set(0, 13.8, 11.2);
      camera.lookAt(0, 0, 0);

      const ground = new THREE.Mesh(
        new THREE.PlaneGeometry(36, 26),
        new THREE.MeshStandardMaterial({ map: createAsphaltTrackTexture(), roughness: 0.85 })
      );
      ground.rotation.x = -Math.PI / 2;
      ground.receiveShadow = true;
      scene.add(ground);

      // Neon perimeter guardrails + curbs
      const railColor = gameId === 'neon-drift' ? '#ec4899' : gameId === 'kart-chaos' ? '#f59e0b' : '#22d3ee';
      const railMat = new THREE.MeshStandardMaterial({ color: railColor, emissive: railColor, emissiveIntensity: 0.55 });
      const topRail = new THREE.Mesh(new THREE.BoxGeometry(20.6, 0.35, 0.25), railMat);
      topRail.position.set(0, 0.18, -6.1);
      const botRail = new THREE.Mesh(new THREE.BoxGeometry(20.6, 0.35, 0.25), railMat);
      botRail.position.set(0, 0.18, 6.1);
      const leftRail = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.35, 12.2), railMat);
      leftRail.position.set(-10.3, 0.18, 0);
      const rightRail = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.35, 12.2), railMat);
      rightRail.position.set(10.3, 0.18, 0);
      scene.add(topRail, botRail, leftRail, rightRail);

      // Start/finish gantry arch
      const pillarMat = new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.6 });
      const pL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.9, 0.22), pillarMat);
      pL.position.set(0, 0.95, -5.7);
      const pR = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.9, 0.22), pillarMat);
      pR.position.set(0, 0.95, -2.1);
      const banner = new THREE.Mesh(
        new THREE.BoxGeometry(0.25, 0.45, 3.8),
        new THREE.MeshStandardMaterial({ color: '#22d3ee', emissive: '#6366f1', emissiveIntensity: 0.55 })
      );
      banner.position.set(0, 1.75, -3.9);
      scene.add(pL, pR, banner);

      // Inner track island with glowing rim
      const island = new THREE.Mesh(
        new THREE.CylinderGeometry(4.45, 4.65, 0.7, 36),
        new THREE.MeshStandardMaterial({
          color: '#0f172a',
          emissive: railColor,
          emissiveIntensity: 0.22,
        })
      );
      island.scale.set(1.22, 1, 0.58);
      island.position.y = 0.34;
      island.castShadow = true;
      scene.add(island);

      // Stadium floodlight towers in corners
      [
        [-11.5, -7.2],
        [11.5, -7.2],
        [-11.5, 7.2],
        [11.5, 7.2],
      ].forEach(([tx, tz]) => {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.2, 4.5, 8), pillarMat);
        pole.position.set(tx, 2.25, tz);
        const lamp = new THREE.Mesh(
          new THREE.BoxGeometry(0.8, 0.35, 0.4),
          new THREE.MeshBasicMaterial({ color: '#e0f2fe' })
        );
        lamp.position.set(tx, 4.5, tz);
        scene.add(pole, lamp);
      });

      const boostPads = (snapshotRef.current.state.boostPads as Array<{ x: number; y: number }>) ?? [];
      for (const pad of boostPads) {
        const mesh = new THREE.Mesh(
          new THREE.BoxGeometry(1.15, 0.06, 0.85),
          new THREE.MeshStandardMaterial({ color: '#22d3ee', emissive: '#22d3ee', emissiveIntensity: 1.0 })
        );
        mesh.position.set((pad.x - 500) / 45, 0.04, (pad.y - 300) / 45);
        scene.add(mesh);
      }

      const hazards = (snapshotRef.current.state.hazards as Array<{ x: number; y: number }>) ?? [];
      for (const hz of hazards) {
        const cone = new THREE.Mesh(
          new THREE.ConeGeometry(0.32, 0.65, 12),
          new THREE.MeshStandardMaterial({ color: '#f43f5e', emissive: '#f43f5e', emissiveIntensity: 0.45 })
        );
        cone.position.set((hz.x - 500) / 45, 0.33, (hz.y - 300) / 45);
        scene.add(cone);
      }
    } else if (gameId === 'space-clash') {
      camera.position.set(0, 14, 9);
      camera.lookAt(0, 0, 0);

      const starsGeo = new THREE.BufferGeometry();
      const pos: number[] = [];
      for (let i = 0; i < 650; i += 1) {
        pos.push((Math.random() - 0.5) * 52, (Math.random() - 0.5) * 22 - 4, (Math.random() - 0.5) * 40);
      }
      starsGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      scene.add(new THREE.Points(starsGeo, new THREE.PointsMaterial({ color: '#bae6fd', size: 0.16 })));

      // Distant glowing ringed planet
      const planet = new THREE.Mesh(
        new THREE.SphereGeometry(2.6, 28, 28),
        new THREE.MeshStandardMaterial({ color: '#4f46e5', emissive: '#312e81', roughness: 0.65 })
      );
      planet.position.set(-10, -4, -9);
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(3.3, 4.4, 36),
        new THREE.MeshBasicMaterial({ color: '#38bdf8', side: THREE.DoubleSide, transparent: true, opacity: 0.42 })
      );
      ring.position.copy(planet.position);
      ring.rotation.x = 1.25;
      ring.rotation.y = 0.3;
      scene.add(planet, ring);
    } else if (gameId === 'tower-builders') {
      camera.position.set(5.5, 4.5, 9.5);
      camera.lookAt(0, 1.5, 0);

      const baseFloor = new THREE.Mesh(
        new THREE.PlaneGeometry(32, 22),
        new THREE.MeshStandardMaterial({ map: createCheckeredTexture(), roughness: 0.8 })
      );
      baseFloor.rotation.x = -Math.PI / 2;
      baseFloor.receiveShadow = true;
      scene.add(baseFloor);
    }

    const createPaddleGroup = (colorHex: string) => {
      const grp = new THREE.Group();
      const blade = new THREE.Mesh(
        new THREE.CylinderGeometry(0.115, 0.115, 0.018, 24),
        new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.35 })
      );
      blade.rotation.x = Math.PI / 2;
      blade.castShadow = true;
      const rim = new THREE.Mesh(
        new THREE.TorusGeometry(0.115, 0.008, 8, 24),
        new THREE.MeshBasicMaterial({ color: '#ffffff' })
      );
      const handle = new THREE.Mesh(
        new THREE.BoxGeometry(0.032, 0.12, 0.024),
        new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.7 })
      );
      handle.position.y = -0.15;
      grp.add(blade, rim, handle);
      return grp;
    };

    const createCarGroup = (colorHex: string) => {
      const grp = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(0.82, 0.26, 0.48),
        new THREE.MeshStandardMaterial({ color: colorHex, metalness: 0.45, roughness: 0.3 })
      );
      body.position.y = 0.22;
      body.castShadow = true;
      const cabin = new THREE.Mesh(
        new THREE.BoxGeometry(0.38, 0.19, 0.34),
        new THREE.MeshStandardMaterial({ color: '#0f172a', metalness: 0.8, roughness: 0.15 })
      );
      cabin.position.set(-0.04, 0.41, 0);
      const wing = new THREE.Mesh(
        new THREE.BoxGeometry(0.15, 0.08, 0.52),
        new THREE.MeshStandardMaterial({ color: '#22d3ee', emissive: '#22d3ee', emissiveIntensity: 0.55 })
      );
      wing.position.set(-0.36, 0.44, 0);
      // 4 wheels
      const wheelMat = new THREE.MeshStandardMaterial({ color: '#090d16', roughness: 0.9 });
      [
        [0.24, 0.12, 0.25],
        [0.24, 0.12, -0.25],
        [-0.24, 0.12, 0.25],
        [-0.24, 0.12, -0.25],
      ].forEach(([wx, wy, wz]) => {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 12), wheelMat);
        w.rotation.x = Math.PI / 2;
        w.position.set(wx, wy, wz);
        grp.add(w);
      });
      grp.add(body, cabin, wing);
      return grp;
    };

    const createShipGroup = (colorHex: string) => {
      const grp = new THREE.Group();
      const hull = new THREE.Mesh(
        new THREE.ConeGeometry(0.36, 1.15, 4),
        new THREE.MeshStandardMaterial({ color: colorHex, metalness: 0.6, roughness: 0.25 })
      );
      hull.rotation.z = -Math.PI / 2;
      const wings = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.06, 1.2),
        new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.5 })
      );
      const cockpit = new THREE.Mesh(
        new THREE.SphereGeometry(0.16, 12, 12),
        new THREE.MeshBasicMaterial({ color: '#22d3ee' })
      );
      cockpit.position.set(0.12, 0.14, 0);
      grp.add(hull, wings, cockpit);
      return grp;
    };

    let lastTime = performance.now();
    let rafId = 0;

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const now = performance.now();
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const nowSec = now / 1000;
      const s = snapshotRef.current.state;

      // Update 3D particles
      for (let i = particles3D.length - 1; i >= 0; i -= 1) {
        const p = particles3D[i];
        p.life -= dt;
        if (p.life <= 0) {
          scene.remove(p.mesh);
          particles3D.splice(i, 1);
          continue;
        }
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.y += p.vy * dt;
        p.mesh.position.z += p.vz * dt;
        (p.mesh.material as THREE.MeshBasicMaterial).opacity = p.life / p.maxLife;
      }

      if (gameId === 'mini-tennis') {
        const b = s.ball as { x: number; y: number; z: number } | undefined;
        if (b && ballMesh && ballShadowMesh) {
          const pos = new THREE.Vector3(b.x, Math.max(0.035, b.y), b.z);
          ballMesh.position.copy(pos);
          ballShadowMesh.position.set(b.x, 0.004, b.z);
          ballShadowMesh.visible = Math.abs(b.x) <= 0.78 && Math.abs(b.z) <= 1.38;

          ballTrailPos.unshift(pos.clone());
          if (ballTrailPos.length > ballTrailMeshes.length) ballTrailPos.pop();
          ballTrailMeshes.forEach((m, idx) => {
            const p = ballTrailPos[idx];
            if (p) {
              m.visible = true;
              m.position.copy(p);
            } else {
              m.visible = false;
            }
          });
        }
        const paddles = [
          ...((s.paddles as Array<{ id: string; color: string; x: number; y: number; z: number; pitch: number; roll: number; swingWindowTimer: number }>) ?? []),
          ...(s.aiPaddle ? [s.aiPaddle as { id: string; color: string; x: number; y: number; z: number; pitch: number; roll: number; swingWindowTimer: number }] : []),
        ];
        for (const pad of paddles) {
          let grp = paddleMeshes.get(pad.id);
          if (!grp) {
            grp = createPaddleGroup(pad.color);
            paddleMeshes.set(pad.id, grp);
            scene.add(grp);
          }
          grp.position.set(pad.x, pad.y, pad.z);
          const swingTilt = pad.swingWindowTimer > 0 ? 0.58 : 0;
          grp.rotation.set(pad.pitch + swingTilt, 0, -pad.roll);
        }
      } else if (gameId === 'party-racing' || gameId === 'kart-chaos' || gameId === 'neon-drift') {
        const cars = (s.cars as Array<{ id: string; color: string; x: number; y: number; angle: number; speed: number; boostTimer: number; driftHeld: boolean }>) ?? [];
        for (const car of cars) {
          let grp = carMeshes.get(car.id);
          if (!grp) {
            grp = createCarGroup(car.color);
            carMeshes.set(car.id, grp);
            scene.add(grp);
          }
          const wx = (car.x - 500) / 45;
          const wz = (car.y - 300) / 45;
          grp.position.set(wx, 0.02, wz);
          grp.rotation.y = -car.angle;

          // Emit boost flames or drift sparks
          if (car.boostTimer > 0 && Math.random() < 0.7) {
            spawnParticle3D(
              wx - Math.cos(car.angle) * 0.45,
              0.22,
              wz - Math.sin(car.angle) * 0.45,
              '#22d3ee',
              (Math.random() - 0.5) * 0.8,
              0.4,
              (Math.random() - 0.5) * 0.8,
              0.14,
              0.28
            );
          } else if (car.driftHeld && Math.abs(car.speed) > 100 && Math.random() < 0.6) {
            spawnParticle3D(
              wx - Math.cos(car.angle) * 0.35,
              0.1,
              wz - Math.sin(car.angle) * 0.35,
              '#f59e0b',
              (Math.random() - 0.5) * 1.4,
              0.9,
              (Math.random() - 0.5) * 1.4,
              0.09,
              0.32
            );
          }
        }

        // EMP shockwave spheres
        const empWaves = (s.empWaves as Array<{ id: number; x: number; y: number; color: string; age: number }>) ?? [];
        const activeWaveIds = new Set(empWaves.map((w) => w.id));
        for (const [id, mesh] of empMeshes.entries()) {
          if (!activeWaveIds.has(id)) {
            scene.remove(mesh);
            empMeshes.delete(id);
          }
        }
        for (const w of empWaves) {
          let mesh = empMeshes.get(w.id);
          if (!mesh) {
            mesh = new THREE.Mesh(
              new THREE.SphereGeometry(1, 20, 20),
              new THREE.MeshBasicMaterial({ color: '#38bdf8', wireframe: true, transparent: true, opacity: 0.7 })
            );
            empMeshes.set(w.id, mesh);
            scene.add(mesh);
          }
          mesh.position.set((w.x - 500) / 45, 0.4, (w.y - 300) / 45);
          const sc = 0.6 + w.age * 7.2;
          mesh.scale.set(sc, sc, sc);
          (mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.85 - w.age * 1.1);
        }

        const boxes = (s.itemBoxes as Array<{ x: number; y: number }>) ?? [];
        while (itemMeshes.length < boxes.length) {
          const box = new THREE.Mesh(
            new THREE.BoxGeometry(0.55, 0.55, 0.55),
            new THREE.MeshStandardMaterial({ color: '#fbbf24', emissive: '#f59e0b', emissiveIntensity: 0.6 })
          );
          itemMeshes.push(box);
          scene.add(box);
        }
        itemMeshes.forEach((m, i) => {
          const b = boxes[i];
          m.visible = Boolean(b);
          if (b) {
            m.position.set((b.x - 500) / 45, 0.48 + Math.sin(nowSec * 3.5 + i) * 0.12, (b.y - 300) / 45);
            m.rotation.y = nowSec * 2.2 + i;
            m.rotation.x = nowSec * 1.1;
          }
        });
      } else if (gameId === 'space-clash') {
        const ships = (s.ships as Array<{ id: string; color: string; x: number; y: number; angle: number; thrust?: boolean }>) ?? [];
        for (const sh of ships) {
          let grp = shipMeshes.get(sh.id);
          if (!grp) {
            grp = createShipGroup(sh.color);
            shipMeshes.set(sh.id, grp);
            scene.add(grp);
          }
          const wx = (sh.x - 500) / 45;
          const wz = (sh.y - 300) / 45;
          grp.position.set(wx, 0, wz);
          grp.rotation.y = -sh.angle;
          if (Math.random() < (sh.thrust ? 0.8 : 0.25)) {
            spawnParticle3D(
              wx - Math.cos(sh.angle) * 0.6,
              0,
              wz - Math.sin(sh.angle) * 0.6,
              sh.thrust ? '#38bdf8' : sh.color,
              (Math.random() - 0.5) * 0.6,
              (Math.random() - 0.5) * 0.3,
              (Math.random() - 0.5) * 0.6,
              0.12,
              0.25
            );
          }
        }
        const asteroids = (s.asteroids as Array<{ id: number; x: number; y: number; r: number; gold: boolean }>) ?? [];
        const activeAstIds = new Set(asteroids.map((a) => a.id));
        for (const [id, mesh] of asteroidMeshes.entries()) {
          if (!activeAstIds.has(id)) {
            for (let k = 0; k < 8; k += 1) {
              spawnParticle3D(
                mesh.position.x,
                0,
                mesh.position.z,
                '#fbbf24',
                (Math.random() - 0.5) * 4,
                (Math.random() - 0.5) * 3,
                (Math.random() - 0.5) * 4,
                0.15,
                0.5
              );
            }
            scene.remove(mesh);
            asteroidMeshes.delete(id);
          }
        }
        for (const a of asteroids) {
          let mesh = asteroidMeshes.get(a.id);
          if (!mesh) {
            mesh = new THREE.Mesh(
              new THREE.DodecahedronGeometry(a.r / 42, 0),
              new THREE.MeshStandardMaterial({
                color: a.gold ? '#fbbf24' : '#64748b',
                emissive: a.gold ? '#f59e0b' : '#000000',
                emissiveIntensity: a.gold ? 0.55 : 0,
                roughness: 0.7,
              })
            );
            asteroidMeshes.set(a.id, mesh);
            scene.add(mesh);
          }
          mesh.position.set((a.x - 500) / 45, 0, (a.y - 300) / 45);
          mesh.rotation.x = nowSec * 0.9 + a.id;
          mesh.rotation.y = nowSec * 1.1;
        }
        const lasers = (s.lasers as Array<{ x: number; y: number; color: string }>) ?? [];
        while (laserMeshes.length < lasers.length) {
          const lm = new THREE.Mesh(
            new THREE.SphereGeometry(0.16, 10, 10),
            new THREE.MeshBasicMaterial({ color: '#22d3ee' })
          );
          laserMeshes.push(lm);
          scene.add(lm);
        }
        laserMeshes.forEach((lm, idx) => {
          const l = lasers[idx];
          lm.visible = Boolean(l);
          if (l) {
            lm.position.set((l.x - 500) / 45, 0, (l.y - 300) / 45);
            (lm.material as THREE.MeshBasicMaterial).color.set(l.color);
          }
        });
      } else if (gameId === 'tower-builders') {
        while (dynamicGroup.children.length > 0) {
          dynamicGroup.remove(dynamicGroup.children[0]);
        }
        const towers = (s.towers as Array<{ id: string; color: string; blocks: Array<{ x: number; width: number }>; movingX: number; movingWidth: number; active: boolean }>) ?? [];
        const spacing = 3.2;
        const startX = -((towers.length - 1) * spacing) / 2;
        let maxHeight = 0;

        towers.forEach((t, tIdx) => {
          const tx = startX + tIdx * spacing;
          const baseBlocks = t.blocks.slice(-14);
          maxHeight = Math.max(maxHeight, baseBlocks.length);

          baseBlocks.forEach((b, bIdx) => {
            const slab = new THREE.Mesh(
              new THREE.BoxGeometry(b.width * 3.8, 0.36, 1.4),
              new THREE.MeshStandardMaterial({
                color: t.color,
                metalness: 0.45,
                roughness: 0.32,
                emissive: bIdx === baseBlocks.length - 1 ? t.color : '#000000',
                emissiveIntensity: 0.2,
              })
            );
            slab.position.set(tx + (b.x - 0.5) * 2.2, 0.18 + bIdx * 0.38, 0);
            slab.castShadow = true;
            slab.receiveShadow = true;
            dynamicGroup.add(slab);
          });

          if (t.active) {
            const moving = new THREE.Mesh(
              new THREE.BoxGeometry(t.movingWidth * 3.8, 0.36, 1.4),
              new THREE.MeshStandardMaterial({ color: '#22d3ee', emissive: '#22d3ee', emissiveIntensity: 0.55 })
            );
            moving.position.set(tx + (t.movingX - 0.5) * 2.2, 0.36 + baseBlocks.length * 0.38, 0);
            dynamicGroup.add(moving);
          }
        });

        camera.position.y = Math.max(4.5, 3 + maxHeight * 0.32);
        camera.lookAt(0, Math.max(1.5, maxHeight * 0.28), 0);
      }

      renderer.render(scene, camera);
    };

    animate();

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || 960;
      const h = Math.max(430, Math.round((w * 9) / 16));
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
      renderer.dispose();
    };
  }, [snapshot.gameId]);

  const s = snapshot.state;
  const cars = (s.cars as Array<{ id: string; name: string; color: string; lap: number; rank: number; nitro: number }>) ?? [];
  const eventBanner = s.eventBanner as LocalizedText | null | undefined;

  return (
    <div style={{ position: 'relative' }}>
      <div ref={mountRef} style={{ width: '100%' }} />

      {snapshot.gameId === 'mini-tennis' && (
        <div
          style={{
            position: 'absolute',
            top: 14,
            left: '50%',
            transform: 'translateX(-50%)',
            display: 'flex',
            alignItems: 'center',
            gap: 16,
            padding: '8px 22px',
            borderRadius: 999,
            background: 'rgba(7,9,19,0.86)',
            border: '1px solid rgba(34,211,238,0.5)',
            fontWeight: 800,
          }}
        >
          <span style={{ color: '#22d3ee', fontSize: '1.35rem' }}>{String(s.scoreL ?? 0)}</span>
          <span style={{ fontSize: '0.78rem', color: '#94a3b8' }}>RALLY {String(s.rallyCount ?? 0)}</span>
          <span style={{ color: '#a855f7', fontSize: '1.35rem' }}>{String(s.scoreR ?? 0)}</span>
        </div>
      )}

      {(snapshot.gameId === 'party-racing' || snapshot.gameId === 'kart-chaos' || snapshot.gameId === 'neon-drift') && (
        <>
          <div style={{ position: 'absolute', top: 12, left: 12, display: 'flex', flexDirection: 'column', gap: 6 }}>
            {[...cars]
              .sort((a, b) => a.rank - b.rank)
              .map((c) => (
                <div
                  key={c.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    padding: '5px 10px',
                    borderRadius: 10,
                    background: 'rgba(7,9,19,0.82)',
                    border: `1px solid ${c.color}`,
                    fontSize: '0.78rem',
                    fontWeight: 700,
                  }}
                >
                  <span style={{ color: '#fbbf24' }}>{c.rank}°</span>
                  <span>{c.name}</span>
                  <span style={{ color: '#94a3b8' }}>L{Math.min(3, c.lap)}/3</span>
                </div>
              ))}
          </div>
          {eventBanner && (
            <div
              style={{
                position: 'absolute',
                top: 14,
                left: '50%',
                transform: 'translateX(-50%)',
                padding: '7px 18px',
                borderRadius: 999,
                background: 'rgba(34,211,238,0.2)',
                border: '1px solid #22d3ee',
                fontWeight: 800,
                color: '#e0f2fe',
              }}
            >
              {eventBanner[lang]}
            </div>
          )}
        </>
      )}
    </div>
  );
}
