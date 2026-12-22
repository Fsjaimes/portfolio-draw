import * as THREE from 'three';
import type { TrailTipState } from './pinkTrail';

export interface Pen3DController {
  setTarget: (target: TrailTipState) => void;
  destroy: () => void;
}

const COMPACT_MAX_WIDTH = 768;
const PEN_SCALE = 0.82;
const PEN_SCALE_COMPACT = 0.6;

function smoothstep(edge0: number, edge1: number, v: number): number {
  const t = Math.min(1, Math.max(0, (v - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export function initPen3D(canvas: HTMLCanvasElement): Pen3DController {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  if (reducedMotion.matches) {
    canvas.style.display = 'none';
    return {
      setTarget: () => {},
      destroy: () => {},
    };
  }

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      powerPreference: 'high-performance',
    });
  } catch {
    canvas.style.display = 'none';
    return {
      setTarget: () => {},
      destroy: () => {},
    };
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(0, 1, 1, 0, -500, 500);
  camera.position.z = 260;

  const ambient = new THREE.AmbientLight(0xd1e6fb, 1.75);
  scene.add(ambient);

  const keyLight = new THREE.DirectionalLight(0xfefefe, 2.2);
  keyLight.position.set(-140, 220, 320);
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0x4185e1, 1.05);
  rimLight.position.set(180, -80, 140);
  scene.add(rimLight);

  // Materiales estrictamente alineados a la paleta del avatar:
  // Negro mate (#000000), Azul hoodie (#4185e1), Blanco (#fefefe) y Celeste (#d1e6fb)
  const inkBlackMat = new THREE.MeshStandardMaterial({
    color: 0x111111,
    roughness: 0.36,
    metalness: 0.14,
  });

  const cobaltGripMat = new THREE.MeshStandardMaterial({
    color: 0x4185e1,
    roughness: 0.42,
    metalness: 0.12,
  });

  const cobaltAccentMat = new THREE.MeshStandardMaterial({
    color: 0x4185e1,
    roughness: 0.24,
    metalness: 0.18,
  });

  const whiteTrimMat = new THREE.MeshStandardMaterial({
    color: 0xfefefe,
    roughness: 0.24,
    metalness: 0.15,
  });

  const skySteelMat = new THREE.MeshStandardMaterial({
    color: 0xd1e6fb,
    roughness: 0.22,
    metalness: 0.52,
  });

  // Pivote en (0, 0, 0) = punta exacta del bolígrafo tocando el trazo azul cobalto
  const penPivot = new THREE.Group();
  const penBody = new THREE.Group();

  // 1. Bolita con tinta azul cobalto en el extremo exacto (0, 0, 0)
  const tipBallGeo = new THREE.SphereGeometry(2.2, 12, 12);
  const tipBall = new THREE.Mesh(tipBallGeo, cobaltAccentMat);
  tipBall.position.y = 1.6;
  penBody.add(tipBall);

  // 2. Cono metálico claro (blanco-celeste)
  const coneGeo = new THREE.CylinderGeometry(6.0, 1.9, 22, 24);
  const cone = new THREE.Mesh(coneGeo, skySteelMat);
  cone.position.y = 13;
  penBody.add(cone);

  // 3. Anillo de acento Negro tinta
  const ringGeo = new THREE.CylinderGeometry(6.5, 6.2, 5.5, 24);
  const ring = new THREE.Mesh(ringGeo, inkBlackMat);
  ring.position.y = 26.5;
  penBody.add(ring);

  // 4. Empuñadura Azul cobalto (hoodie)
  const gripGeo = new THREE.CylinderGeometry(6.7, 6.4, 32, 14);
  const grip = new THREE.Mesh(gripGeo, cobaltGripMat);
  grip.position.y = 45;
  penBody.add(grip);

  // 5. Aro blanco limpio
  const collarGeo = new THREE.CylinderGeometry(6.8, 6.8, 3.2, 24);
  const collar = new THREE.Mesh(collarGeo, whiteTrimMat);
  collar.position.y = 62.5;
  penBody.add(collar);

  // 6. Cuerpo hexagonal Negro tinta
  const barrelGeo = new THREE.CylinderGeometry(6.6, 6.7, 88, 6);
  const barrel = new THREE.Mesh(barrelGeo, inkBlackMat);
  barrel.position.y = 108;
  penBody.add(barrel);

  // 7. Remate blanco + pulsador Azul cobalto
  const topFerruleGeo = new THREE.CylinderGeometry(6.1, 6.5, 6, 20);
  const topFerrule = new THREE.Mesh(topFerruleGeo, whiteTrimMat);
  topFerrule.position.y = 155;
  penBody.add(topFerrule);

  const clickerGeo = new THREE.CylinderGeometry(4.4, 5.0, 9, 20);
  const clicker = new THREE.Mesh(clickerGeo, cobaltAccentMat);
  clicker.position.y = 162;
  penBody.add(clicker);

  // 8. Clip lateral Azul cobalto
  const clipGeo = new THREE.BoxGeometry(2.4, 44, 3.2);
  const clip = new THREE.Mesh(clipGeo, cobaltAccentMat);
  clip.position.set(0, 130, 8.0);
  penBody.add(clip);

  const clipBridgeGeo = new THREE.BoxGeometry(2.4, 4, 4.5);
  const clipBridge = new THREE.Mesh(clipBridgeGeo, whiteTrimMat);
  clipBridge.position.set(0, 150, 6.6);
  penBody.add(clipBridge);

  // Inclinación natural de ilustración
  penBody.rotation.z = -0.58;
  penBody.rotation.x = 0.26;
  penBody.rotation.y = 0.22;

  penPivot.add(penBody);
  scene.add(penPivot);

  // Sombra nítida negra sobre el cuaderno bajo la punta
  const shadowGeo = new THREE.CircleGeometry(1, 24);
  const shadowMat = new THREE.MeshBasicMaterial({
    color: 0x000000,
    transparent: true,
    opacity: 0.16,
    depthWrite: false,
  });
  const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
  shadowMesh.scale.set(22, 6, 1);
  shadowMesh.rotation.z = -0.35;
  scene.add(shadowMesh);

  let width = 0;
  let height = 0;
  let compact = false;
  let penScale = PEN_SCALE;

  function resize() {
    canvas.style.display = reducedMotion.matches ? 'none' : 'block';
    if (reducedMotion.matches) return;

    // Se mide el canvas (100vh) y no innerHeight: en móvil innerHeight cambia al ocultarse la barra
    // del navegador y la punta se despegaría del trazo.
    const nextW = canvas.clientWidth;
    const nextH = canvas.clientHeight;
    if (nextW === width && nextH === height) return;
    width = nextW;
    height = nextH;

    compact = width < COMPACT_MAX_WIDTH;
    penScale = compact ? PEN_SCALE_COMPACT : PEN_SCALE;
    penBody.scale.setScalar(penScale);

    renderer.setSize(width, height, false);
    camera.left = 0;
    camera.right = width;
    camera.top = height;
    camera.bottom = 0;
    camera.updateProjectionMatrix();
  }

  resize();

  const current = {
    x: width * 0.78,
    y: height * 0.24,
    lift: 0.6,
    velocity: 0,
    tiltOffset: 0,
  };

  const target: TrailTipState = {
    x: width * 0.78,
    y: height * 0.24,
    writing: false,
    velocity: 0,
    angle: 0,
  };

  let initialized = false;
  let rafId: number | null = null;
  let destroyed = false;

  function animate(now: number) {
    if (destroyed) return;
    rafId = requestAnimationFrame(animate);

    if (document.hidden || reducedMotion.matches) {
      return;
    }

    const t = now * 0.001;

    const follow = target.writing ? 0.68 : 0.24;
    current.x += (target.x - current.x) * follow;
    current.y += (target.y - current.y) * follow;
    current.velocity += (target.velocity - current.velocity) * 0.16;

    const dirCos = Math.cos(target.angle);
    const desiredTilt = dirCos * 0.14;
    current.tiltOffset += (desiredTilt - current.tiltOffset) * 0.12;

    const desiredLift = target.writing ? 0 : 0.55;
    current.lift += (desiredLift - current.lift) * 0.12;

    const writingFactor = 1 - current.lift;
    const floatY = current.lift * (6 + Math.sin(t * 2.2) * 2.2);
    const floatX = current.lift * 4;

    const screenX = current.x + floatX;
    const screenY = height - current.y + floatY;

    penPivot.position.set(screenX, screenY, current.lift * 18);

    // En pantallas angostas el trazo roza el borde derecho: ahí el bolígrafo se inclina hacia la izquierda
    const edgeLean = compact ? smoothstep(width - 110, width - 40, current.x) : 0;

    penPivot.rotation.z =
      edgeLean * 0.98 +
      current.tiltOffset -
      current.velocity * 0.04 +
      writingFactor * Math.sin(t * 18) * 0.016 +
      current.lift * 0.05;
    penPivot.rotation.x = 0.04 * Math.sin(target.angle);

    const shadowScale = penScale / PEN_SCALE;
    shadowMesh.position.set(
      current.x + (14 + current.lift * 6) * shadowScale * (1 - 2 * edgeLean),
      height - current.y - 3 - current.lift * 3,
      -10
    );
    shadowMat.opacity = 0.16 - current.lift * 0.05;
    const s = (1 + current.lift * 0.18) * shadowScale;
    shadowMesh.scale.set(22 * s, 5.8 * s, 1);

    renderer.render(scene, camera);
  }

  window.addEventListener('resize', resize, { passive: true });
  reducedMotion.addEventListener('change', resize);

  rafId = requestAnimationFrame(animate);

  return {
    setTarget(next: TrailTipState) {
      target.x = next.x;
      target.y = next.y;
      target.writing = next.writing;
      target.velocity = next.velocity;
      target.angle = next.angle;
      if (!initialized) {
        current.x = next.x;
        current.y = next.y;
        initialized = true;
      }
    },
    destroy() {
      destroyed = true;
      if (rafId !== null) cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      reducedMotion.removeEventListener('change', resize);

      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            obj.material.dispose();
          }
        }
      });
      renderer.dispose();
    },
  };
}
