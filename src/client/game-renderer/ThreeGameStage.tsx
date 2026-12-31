import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import type { GameSnapshot, Language } from '../../shared/types.js';

function createCheckeredTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#111827';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = 'rgba(34,211,238,0.16)';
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
  ctx.fillStyle = '#0d4a8a';
  ctx.fillRect(0, 0, 512, 1024);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 14;
  ctx.strokeRect(7, 7, 498, 1010);
  // Center service line
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(256, 0);
  ctx.lineTo(256, 1024);
  ctx.stroke();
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
    const height = Math.max(420, Math.round((width * 9) / 16));

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#060916');
    scene.fog = new THREE.FogExp2('#060916', 0.025);

    const camera = new THREE.PerspectiveCamera(50, width / height, 0.1, 220);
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
    renderer.domElement.style.border = '1px solid rgba(99,102,241,0.38)';

    // Lighting
    const hemi = new THREE.HemisphereLight('#bae6fd', '#0f172a', 0.9);
    scene.add(hemi);
    const dirLight = new THREE.DirectionalLight('#ffffff', 1.4);
    dirLight.position.set(6, 12, 8);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.set(1024, 1024);
    scene.add(dirLight);

    const gameId = snapshotRef.current.gameId;
    const dynamicGroup = new THREE.Group();
    scene.add(dynamicGroup);

    // Build static arena per 3D game
    let ballMesh: THREE.Mesh | null = null;
    let ballShadowMesh: THREE.Mesh | null = null;
    const paddleMeshes = new Map<string, THREE.Group>();
    const carMeshes = new Map<string, THREE.Group>();
    const itemMeshes: THREE.Mesh[] = [];
    const shipMeshes = new Map<string, THREE.Group>();
    const asteroidMeshes = new Map<number, THREE.Mesh>();
    const laserMeshes: THREE.Mesh[] = [];

    if (gameId === 'mini-tennis') {
      camera.position.set(0, 1.55, -2.95);
      camera.lookAt(0, 0.12, 0.15);

      const floor = new THREE.Mesh(
        new THREE.PlaneGeometry(18, 18),
        new THREE.MeshStandardMaterial({ map: createCheckeredTexture(), roughness: 0.85 })
      );
      floor.rotation.x = -Math.PI / 2;
      floor.position.y = -0.76;
      floor.receiveShadow = true;
      scene.add(floor);

      const tableTop = new THREE.Mesh(
        new THREE.BoxGeometry(1.525, 0.05, 2.74),
        new THREE.MeshStandardMaterial({ map: createPingPongTableTexture(), roughness: 0.32, metalness: 0.08 })
      );
      tableTop.position.y = -0.025;
      tableTop.receiveShadow = true;
      tableTop.castShadow = true;
      scene.add(tableTop);

      // Table legs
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

      // Net & posts
      const net = new THREE.Mesh(
        new THREE.BoxGeometry(1.64, 0.1525, 0.015),
        new THREE.MeshStandardMaterial({ color: '#e2e8f0', transparent: true, opacity: 0.55 })
      );
      net.position.set(0, 0.076, 0);
      scene.add(net);

      ballMesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.032, 20, 20),
        new THREE.MeshStandardMaterial({ color: '#fbbf24', emissive: '#f59e0b', emissiveIntensity: 0.35 })
      );
      ballMesh.castShadow = true;
      scene.add(ballMesh);

      ballShadowMesh = new THREE.Mesh(
        new THREE.CircleGeometry(0.038, 16),
        new THREE.MeshBasicMaterial({ color: '#020617', transparent: true, opacity: 0.55 })
      );
      ballShadowMesh.rotation.x = -Math.PI / 2;
      ballShadowMesh.position.y = 0.003;
      scene.add(ballShadowMesh);
    } else if (gameId === 'party-racing' || gameId === 'kart-chaos' || gameId === 'neon-drift') {
      camera.position.set(0, 14.5, 11.5);
      camera.lookAt(0, 0, 0);

      const ground = new THREE.Mesh(
        new THREE.PlaneGeometry(34, 24),
        new THREE.MeshStandardMaterial({ map: createCheckeredTexture(), roughness: 0.88 })
      );
      ground.rotation.x = -Math.PI / 2;
      ground.receiveShadow = true;
      scene.add(ground);

      // Track outer barrier & inner island
      const outerWall = new THREE.Mesh(
        new THREE.BoxGeometry(21, 0.55, 13.5),
        new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.9 })
      );
      outerWall.position.y = -0.25;
      scene.add(outerWall);

      const island = new THREE.Mesh(
        new THREE.CylinderGeometry(4.4, 4.6, 0.65, 32),
        new THREE.MeshStandardMaterial({
          color: gameId === 'neon-drift' ? '#581c87' : '#1e293b',
          emissive: gameId === 'neon-drift' ? '#ec4899' : '#0ea5e9',
          emissiveIntensity: 0.28,
        })
      );
      island.scale.set(1.25, 1, 0.62);
      island.position.y = 0.3;
      island.castShadow = true;
      scene.add(island);

      const boostPads = (snapshotRef.current.state.boostPads as Array<{ x: number; y: number }>) ?? [];
      for (const pad of boostPads) {
        const mesh = new THREE.Mesh(
          new THREE.BoxGeometry(1.1, 0.06, 0.8),
          new THREE.MeshStandardMaterial({ color: '#22d3ee', emissive: '#22d3ee', emissiveIntensity: 0.9 })
        );
        mesh.position.set((pad.x - 500) / 45, 0.04, (pad.y - 300) / 45);
        scene.add(mesh);
      }
    } else if (gameId === 'space-clash') {
      camera.position.set(0, 14, 9);
      camera.lookAt(0, 0, 0);

      // Starfield particles
      const starsGeo = new THREE.BufferGeometry();
      const pos: number[] = [];
      for (let i = 0; i < 400; i += 1) {
        pos.push((Math.random() - 0.5) * 45, (Math.random() - 0.5) * 20 - 4, (Math.random() - 0.5) * 35);
      }
      starsGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      scene.add(new THREE.Points(starsGeo, new THREE.PointsMaterial({ color: '#bae6fd', size: 0.14 })));
    } else if (gameId === 'tower-builders') {
      camera.position.set(5.5, 4.5, 9.5);
      camera.lookAt(0, 1.5, 0);

      const baseFloor = new THREE.Mesh(
        new THREE.PlaneGeometry(26, 18),
        new THREE.MeshStandardMaterial({ map: createCheckeredTexture(), roughness: 0.8 })
      );
      baseFloor.rotation.x = -Math.PI / 2;
      baseFloor.receiveShadow = true;
      scene.add(baseFloor);
    }

    const createPaddleGroup = (colorHex: string) => {
      const grp = new THREE.Group();
      const blade = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.11, 0.018, 24),
        new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.4 })
      );
      blade.rotation.x = Math.PI / 2;
      blade.castShadow = true;
      const handle = new THREE.Mesh(
        new THREE.BoxGeometry(0.032, 0.12, 0.024),
        new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.7 })
      );
      handle.position.y = -0.15;
      grp.add(blade, handle);
      return grp;
    };

    const createCarGroup = (colorHex: string) => {
      const grp = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(0.75, 0.28, 0.45),
        new THREE.MeshStandardMaterial({ color: colorHex, metalness: 0.35, roughness: 0.35 })
      );
      body.position.y = 0.22;
      body.castShadow = true;
      const cabin = new THREE.Mesh(
        new THREE.BoxGeometry(0.36, 0.2, 0.34),
        new THREE.MeshStandardMaterial({ color: '#0f172a', metalness: 0.7, roughness: 0.2 })
      );
      cabin.position.set(-0.04, 0.42, 0);
      const wing = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 0.08, 0.5),
        new THREE.MeshStandardMaterial({ color: '#22d3ee', emissive: '#22d3ee', emissiveIntensity: 0.4 })
      );
      wing.position.set(-0.34, 0.44, 0);
      grp.add(body, cabin, wing);
      return grp;
    };

    const createShipGroup = (colorHex: string) => {
      const grp = new THREE.Group();
      const hull = new THREE.Mesh(
        new THREE.ConeGeometry(0.35, 1.1, 4),
        new THREE.MeshStandardMaterial({ color: colorHex, metalness: 0.55, roughness: 0.25 })
      );
      hull.rotation.z = -Math.PI / 2;
      const wings = new THREE.Mesh(
        new THREE.BoxGeometry(0.3, 0.06, 1.1),
        new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.5 })
      );
      grp.add(hull, wings);
      return grp;
    };

    let rafId = 0;
    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const s = snapshotRef.current.state;
      const nowSec = performance.now() / 1000;

      if (gameId === 'mini-tennis') {
        const b = s.ball as { x: number; y: number; z: number } | undefined;
        if (b && ballMesh && ballShadowMesh) {
          ballMesh.position.set(b.x, Math.max(0.032, b.y), b.z);
          ballShadowMesh.position.set(b.x, 0.004, b.z);
          ballShadowMesh.visible = Math.abs(b.x) <= 0.78 && Math.abs(b.z) <= 1.38;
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
          const swingTilt = pad.swingWindowTimer > 0 ? 0.55 : 0;
          grp.rotation.set(pad.pitch + swingTilt, 0, -pad.roll);
        }
      } else if (gameId === 'party-racing' || gameId === 'kart-chaos' || gameId === 'neon-drift') {
        const cars = (s.cars as Array<{ id: string; color: string; x: number; y: number; angle: number }>) ?? [];
        for (const car of cars) {
          let grp = carMeshes.get(car.id);
          if (!grp) {
            grp = createCarGroup(car.color);
            carMeshes.set(car.id, grp);
            scene.add(grp);
          }
          grp.position.set((car.x - 500) / 45, 0.02, (car.y - 300) / 45);
          grp.rotation.y = -car.angle;
        }
        // Item boxes
        const boxes = (s.itemBoxes as Array<{ x: number; y: number }>) ?? [];
        while (itemMeshes.length < boxes.length) {
          const box = new THREE.Mesh(
            new THREE.BoxGeometry(0.5, 0.5, 0.5),
            new THREE.MeshStandardMaterial({ color: '#f59e0b', emissive: '#f59e0b', emissiveIntensity: 0.45 })
          );
          itemMeshes.push(box);
          scene.add(box);
        }
        itemMeshes.forEach((m, i) => {
          const b = boxes[i];
          m.visible = Boolean(b);
          if (b) {
            m.position.set((b.x - 500) / 45, 0.45 + Math.sin(nowSec * 3 + i) * 0.1, (b.y - 300) / 45);
            m.rotation.y = nowSec * 2 + i;
          }
        });
      } else if (gameId === 'space-clash') {
        const ships = (s.ships as Array<{ id: string; color: string; x: number; y: number; angle: number }>) ?? [];
        for (const sh of ships) {
          let grp = shipMeshes.get(sh.id);
          if (!grp) {
            grp = createShipGroup(sh.color);
            shipMeshes.set(sh.id, grp);
            scene.add(grp);
          }
          grp.position.set((sh.x - 500) / 45, 0, (sh.y - 300) / 45);
          grp.rotation.y = -sh.angle;
        }
        const asteroids = (s.asteroids as Array<{ id: number; x: number; y: number; r: number; gold: boolean }>) ?? [];
        const activeAstIds = new Set(asteroids.map((a) => a.id));
        for (const [id, mesh] of asteroidMeshes.entries()) {
          if (!activeAstIds.has(id)) {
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
                emissiveIntensity: a.gold ? 0.5 : 0,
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
            new THREE.SphereGeometry(0.14, 8, 8),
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
              new THREE.MeshStandardMaterial({ color: t.color, metalness: 0.35, roughness: 0.4 })
            );
            slab.position.set(tx + (b.x - 0.5) * 2.2, 0.18 + bIdx * 0.38, 0);
            slab.castShadow = true;
            slab.receiveShadow = true;
            dynamicGroup.add(slab);
          });

          if (t.active) {
            const moving = new THREE.Mesh(
              new THREE.BoxGeometry(t.movingWidth * 3.8, 0.36, 1.4),
              new THREE.MeshStandardMaterial({ color: '#22d3ee', emissive: '#22d3ee', emissiveIntensity: 0.35 })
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
      const h = Math.max(420, Math.round((w * 9) / 16));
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
            padding: '8px 20px',
            borderRadius: 999,
            background: 'rgba(7,9,19,0.82)',
            border: '1px solid rgba(34,211,238,0.45)',
            fontWeight: 800,
          }}
        >
          <span style={{ color: '#22d3ee', fontSize: '1.25rem' }}>{String(s.scoreL ?? 0)}</span>
          <span style={{ fontSize: '0.78rem', color: '#94a3b8' }}>
            {lang === 'es' ? `RALLY ${s.rallyCount ?? 0}` : `RALLY ${s.rallyCount ?? 0}`}
          </span>
          <span style={{ color: '#a855f7', fontSize: '1.25rem' }}>{String(s.scoreR ?? 0)}</span>
        </div>
      )}
    </div>
  );
}
