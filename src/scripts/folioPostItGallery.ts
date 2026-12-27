import * as THREE from 'three';

export interface FolioProject {
  slug: string;
  title: string;
  summary: string;
  cover: string;
  stack: string[];
  year: string;
  url: string;
  live?: boolean;
  host?: string;
}

const PAGE_W = 4.492;
const PAGE_H = PAGE_W / 1.6;
const TEX_W = 1600;
const TEX_H = 1000; // Exact 1.6:1 aspect ratio at high resolution for crisp readability

const CARD_VERTEX_SHADER = /* glsl */ `
  uniform float uSpeed;
  varying vec2 vUv;

  void main() {
    vUv = uv;
    vec3 pos = position;
    float flex = -sin(uv.y * 2.0) * 0.4 * clamp(uSpeed * 2.0, -2.0, 2.0) * 2.25;
    pos.z += flex;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

const CARD_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uMap;
  varying vec2 vUv;

  void main() {
    // Track orientation exposes the back of the plane, so flip U once for readable text
    vec2 flippedUv = vec2(1.0 - vUv.x, vUv.y);
    vec4 tex = texture2D(uMap, flippedUv);
    if (tex.a < 0.02) discard;

    gl_FragColor = tex;
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function wrapRelative(val: number, n: number): number {
  const half = n / 2;
  return ((((val + half) % n) + n) % n) - half;
}

function mod(n: number, m: number): number {
  return ((n % m) + m) % m;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawPostItShape(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  fold: number
) {
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + w, y);
  ctx.lineTo(x + w, y + h - fold);
  ctx.lineTo(x + w - fold, y + h);
  ctx.lineTo(x, y + h);
  ctx.closePath();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }

  if (current && lines.length < maxLines) {
    lines.push(current);
  }

  // If there were leftover words beyond maxLines, append remaining clipped cleanly with ellipsis
  const usedWordCount = lines.join(' ').split(/\s+/).filter(Boolean).length;
  if (usedWordCount < words.length && lines.length > 0) {
    let last = lines[lines.length - 1];
    while (last.length > 6 && ctx.measureText(`${last}…`).width > maxWidth) {
      last = last.slice(0, -1).trimEnd();
    }
    lines[lines.length - 1] = `${last}…`;
  }

  return lines;
}

function renderPostItTexture(
  ctx: CanvasRenderingContext2D,
  project: FolioProject,
  index: number,
  img: HTMLImageElement | null
) {
  ctx.clearRect(0, 0, TEX_W, TEX_H);

  // Compact padding around the sticky note so the Post-it fills the 3D plane maximally
  const padX = 36;
  const padTop = 38;
  const padBottom = 32;
  const noteX = padX;
  const noteY = padTop;
  const noteW = TEX_W - padX * 2;
  const noteH = TEX_H - padTop - padBottom;
  const fold = 74;

  // Alternate between light celeste and crisp white post-it paper (strictly logo palette)
  const isCelestePaper = index % 2 === 0;
  const paperFill = isCelestePaper ? '#d1e6fb' : '#fefefe';
  const glueBandFill = isCelestePaper ? '#bfdcf9' : '#d1e6fb';
  const foldFill = isCelestePaper ? '#fefefe' : '#d1e6fb';

  // 1. Soft + crisp ink offset shadow behind the sticky note
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.22)';
  ctx.shadowBlur = 22;
  ctx.shadowOffsetX = 12;
  ctx.shadowOffsetY = 16;
  ctx.fillStyle = paperFill;
  drawPostItShape(ctx, noteX, noteY, noteW, noteH, fold);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.fillStyle = '#000000';
  drawPostItShape(ctx, noteX + 11, noteY + 12, noteW, noteH, fold);
  ctx.fill();
  ctx.restore();

  // 2. Main Post-it body
  ctx.save();
  drawPostItShape(ctx, noteX, noteY, noteW, noteH, fold);
  ctx.fillStyle = paperFill;
  ctx.fill();
  ctx.clip();

  // Top adhesive glue-band strip
  const headerH = 92;
  ctx.fillStyle = glueBandFill;
  ctx.fillRect(noteX, noteY, noteW, headerH);

  // Subtle notebook grid inside the post-it
  ctx.strokeStyle = 'rgba(65, 133, 225, 0.09)';
  ctx.lineWidth = 2;
  for (let gx = noteX + 48; gx < noteX + noteW; gx += 48) {
    ctx.beginPath();
    ctx.moveTo(gx, noteY + headerH);
    ctx.lineTo(gx, noteY + noteH);
    ctx.stroke();
  }
  for (let gy = noteY + headerH + 48; gy < noteY + noteH; gy += 48) {
    ctx.beginPath();
    ctx.moveTo(noteX, gy);
    ctx.lineTo(noteX + noteW, gy);
    ctx.stroke();
  }

  // Divider below adhesive band
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.24)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(noteX, noteY + headerH);
  ctx.lineTo(noteX + noteW, noteY + headerH);
  ctx.stroke();

  // Header text: big bold project title + year pill
  ctx.fillStyle = '#000000';
  ctx.font = '700 58px "Caveat", cursive, system-ui';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(project.title, noteX + 38, noteY + headerH / 2 + 2);

  const yearLabel = project.year;
  ctx.font = '700 28px "Kalam", cursive, system-ui';
  const yearW = 108;
  const yearH = 44;
  const yearX = noteX + noteW - yearW - 34;
  const yearY = noteY + (headerH - yearH) / 2;
  ctx.fillStyle = '#fefefe';
  drawRoundedRectPath(ctx, yearX, yearY, yearW, yearH, 22);
  ctx.fill();
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = '#000000';
  ctx.textAlign = 'center';
  ctx.fillText(yearLabel, yearX + yearW / 2, yearY + yearH / 2 + 2);

  // 3. Large framed project cover preview inside the Post-it
  const frameX = noteX + 36;
  const frameY = noteY + headerH + 26;
  const frameW = noteW - 72;
  const frameH = 576;

  ctx.save();
  drawRoundedRectPath(ctx, frameX, frameY, frameW, frameH, 18);
  ctx.fillStyle = '#fefefe';
  ctx.fill();
  ctx.clip();

  if (img && img.naturalWidth > 0) {
    const imgRatio = img.naturalWidth / img.naturalHeight;
    const boxRatio = frameW / frameH;
    let drawW = frameW;
    let drawH = frameH;
    let offsetX = frameX;
    let offsetY = frameY;

    if (project.live) {
      if (imgRatio > boxRatio) {
        drawH = frameH;
        drawW = frameH * imgRatio;
        offsetX = frameX - (drawW - frameW) / 2;
      } else {
        drawW = frameW;
        drawH = frameW / imgRatio;
        offsetY = frameY - (drawH - frameH) / 2;
      }
      ctx.drawImage(img, offsetX, offsetY, drawW, drawH);

      // Clean blue badge over top-left matching logo palette
      ctx.fillStyle = '#000000';
      drawRoundedRectPath(ctx, frameX + 28, frameY + 26, 286, 52, 26);
      ctx.fill();
      ctx.fillStyle = '#4185e1';
      drawRoundedRectPath(ctx, frameX + 22, frameY + 20, 286, 52, 26);
      ctx.fill();
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.fillStyle = '#fefefe';
      ctx.font = '700 24px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`En vivo · ${project.host ?? 'Cloudflare'}`, frameX + 165, frameY + 46);
    } else {
      ctx.fillStyle = '#d1e6fb';
      ctx.fillRect(frameX, frameY, frameW, frameH);
      drawW = frameW;
      drawH = frameW / imgRatio;
      offsetX = frameX;
      offsetY = frameY + (frameH - drawH) * 0.14;
      ctx.drawImage(img, offsetX, offsetY, drawW, drawH);
    }
  } else {
    ctx.fillStyle = '#d1e6fb';
    ctx.fillRect(frameX, frameY, frameW, frameH);
  }
  ctx.restore();

  // Crisp black ink frame around preview
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 4;
  drawRoundedRectPath(ctx, frameX, frameY, frameW, frameH, 18);
  ctx.stroke();

  // 4. Bottom readable stack pills + 2-line summary
  const footY = frameY + frameH + 26;
  let pillX = noteX + 38;
  ctx.font = '700 26px "Kalam", cursive, system-ui';
  ctx.textBaseline = 'middle';

  for (const tag of project.stack.slice(0, 5)) {
    const textW = ctx.measureText(tag).width;
    const pw = textW + 38;
    if (pillX + pw > noteX + noteW - fold - 38) break;
    ctx.fillStyle = '#fefefe';
    drawRoundedRectPath(ctx, pillX, footY, pw, 42, 21);
    ctx.fill();
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = '#000000';
    ctx.textAlign = 'center';
    ctx.fillText(tag, pillX + pw / 2, footY + 23);
    pillX += pw + 14;
  }

  // Two-line clear summary below pills
  ctx.fillStyle = '#000000';
  ctx.font = '400 32px "Kalam", cursive, system-ui';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  const maxSummaryW = noteW - fold - 84;
  const lines = wrapTextLines(ctx, project.summary, maxSummaryW, 2);
  lines.forEach((line, li) => {
    ctx.fillText(line, noteX + 40, footY + 60 + li * 42);
  });

  ctx.restore();

  // 5. Outer black ink border around Post-it
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  drawPostItShape(ctx, noteX, noteY, noteW, noteH, fold);
  ctx.stroke();

  // 6. Classic bottom-right peeled dog-ear corner
  const cornerX = noteX + noteW - fold;
  const cornerY = noteY + noteH - fold;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cornerX, noteY + noteH);
  ctx.lineTo(cornerX + 6, cornerY + 6);
  ctx.lineTo(noteX + noteW, cornerY);
  ctx.closePath();
  ctx.fillStyle = foldFill;
  ctx.fill();
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 4.5;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.restore();

  // 7. Translucent blue adhesive tape strip holding top-center of the Post-it
  ctx.save();
  ctx.translate(noteX + noteW / 2, noteY + 4);
  ctx.rotate((index % 2 === 0 ? -1 : 1) * 0.036);
  const tapeW = 264;
  const tapeH = 54;
  ctx.fillStyle = 'rgba(65, 133, 225, 0.88)';
  drawRoundedRectPath(ctx, -tapeW / 2, -tapeH / 2, tapeW, tapeH, 8);
  ctx.fill();
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(254, 254, 254, 0.45)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-tapeW / 2 + 22, -8);
  ctx.lineTo(tapeW / 2 - 22, -8);
  ctx.stroke();
  ctx.restore();
}

export function initFolioPostItGallery(
  root: HTMLElement,
  projects: FolioProject[]
): () => void {
  const canvas = root.querySelector<HTMLCanvasElement>('[data-folio-canvas]');
  const fallback = root.querySelector<HTMLElement>('[data-folio-fallback]');
  const statusEl = root.querySelector<HTMLElement>('[data-folio-status]');

  if (!canvas || projects.length === 0) return () => {};

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      powerPreference: 'high-performance',
    });
  } catch {
    canvas.hidden = true;
    if (fallback) fallback.hidden = false;
    return () => {};
  }

  const isGalleryPreview = new URLSearchParams(window.location.search).has('gallery');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const maxAnisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();

  // Orthographic camera at (20, 12.1, 16.6) aimed squarely at the selected card
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -100, 200);
  camera.position.set(20, 12.1, 16.6);
  camera.lookAt(-7, -1.55, 1.3);

  // Track group at (4.3, 2.1, 5.1) with XYZ Euler rotation (-0.0215, 2.2884, 0.2884)
  const trackGroup = new THREE.Group();
  trackGroup.position.set(4.3, 2.1, 5.1);
  trackGroup.rotation.order = 'XYZ';
  trackGroup.rotation.set(-0.0215, 2.2884, 0.2884);
  scene.add(trackGroup);

  const planeGeo = new THREE.PlaneGeometry(PAGE_W, PAGE_H, 12, 32);

  interface CardEntry {
    index: number;
    project: FolioProject;
    mesh: THREE.Mesh;
    material: THREE.ShaderMaterial;
    texture: THREE.CanvasTexture;
    canvas: HTMLCanvasElement;
    ctx: CanvasRenderingContext2D | null;
    loadedImg: HTMLImageElement | null;
  }

  const cards: CardEntry[] = [];
  let destroyed = false;
  let isVisible = false;
  let parentActive = true;

  for (let i = 0; i < projects.length; i++) {
    const project = projects[i];
    const texCanvas = document.createElement('canvas');
    texCanvas.width = TEX_W;
    texCanvas.height = TEX_H;
    const ctx = texCanvas.getContext('2d');
    if (ctx) {
      renderPostItTexture(ctx, project, i, null);
    }

    const texture = new THREE.CanvasTexture(texCanvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.anisotropy = maxAnisotropy;
    texture.generateMipmaps = false;

    const material = new THREE.ShaderMaterial({
      vertexShader: CARD_VERTEX_SHADER,
      fragmentShader: CARD_FRAGMENT_SHADER,
      uniforms: {
        uMap: { value: texture },
        uSpeed: { value: 0 },
      },
      side: THREE.DoubleSide,
      transparent: true,
      depthTest: true,
      depthWrite: true,
    });

    const mesh = new THREE.Mesh(planeGeo, material);
    mesh.matrixAutoUpdate = false;
    mesh.userData.projectIndex = i;
    trackGroup.add(mesh);

    const entry: CardEntry = {
      index: i,
      project,
      mesh,
      material,
      texture,
      canvas: texCanvas,
      ctx,
      loadedImg: null,
    };
    cards.push(entry);

    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      if (destroyed) return;
      entry.loadedImg = img;
      if (entry.ctx) {
        renderPostItTexture(entry.ctx, project, i, img);
        entry.texture.needsUpdate = true;
        if (isVisible) renderFrame();
      }
    };
    img.src = project.cover;
  }

  // Re-render canvas post-it typography once handwritten fonts finish loading
  document.fonts?.ready.then(() => {
    if (destroyed) return;
    for (const entry of cards) {
      if (entry.ctx) {
        renderPostItTexture(entry.ctx, entry.project, entry.index, entry.loadedImg);
        entry.texture.needsUpdate = true;
      }
    }
    if (isVisible) renderFrame();
  });

  // Reusable scratch matrices preserving exact matrix order
  const mBaseT = new THREE.Matrix4();
  const mPivotPos = new THREE.Matrix4().makeTranslation(PAGE_W / 2, 0, 0);
  const mPivotNeg = new THREE.Matrix4().makeTranslation(-PAGE_W / 2, 0, 0);
  const mBaseRotY = new THREE.Matrix4().makeRotationY(Math.PI / 2);
  const mRx = new THREE.Matrix4();
  const mRy = new THREE.Matrix4();
  const mRz = new THREE.Matrix4();
  const mCombined = new THREE.Matrix4();

  const raycaster = new THREE.Raycaster();
  const ndcPointer = new THREE.Vector2();

  let viewW = 1;
  let viewH = 1;

  function resize() {
    const isPhone = window.innerWidth < 768;
    const containerW = root.clientWidth || root.parentElement?.clientWidth || window.innerWidth;
    viewW = Math.max(280, Math.round(containerW));
    viewH = Math.round(
      clamp(window.innerHeight * (isPhone ? 0.66 : 0.74), isPhone ? 440 : 540, isPhone ? 620 : 720)
    );
    canvas!.style.height = `${viewH}px`;

    const dprCap = isGalleryPreview ? 0.75 : 2;
    const dpr = Math.min(window.devicePixelRatio || 1, dprCap);
    renderer.setPixelRatio(dpr);
    renderer.setSize(viewW, viewH, false);

    const aspect = viewW / viewH;
    // Closer orthographic frustum sized to the section width so the selected Post-it is large and never clips
    const baseFrustumH = isPhone ? 7.2 : 5.3;
    const minFrustumForWidth = (PAGE_W * 1.22) / Math.max(0.5, aspect);
    const frustumH = Math.max(baseFrustumH, minFrustumForWidth);
    const frustumW = frustumH * aspect;

    camera.left = -frustumW / 2;
    camera.right = frustumW / 2;
    camera.top = frustumH / 2;
    camera.bottom = -frustumH / 2;
    camera.position.set(20, 12.1, 16.6);
    camera.lookAt(-7, -1.55, 1.3);
    camera.updateProjectionMatrix();
  }

  resize();

  const N = projects.length;
  let targetPhase = 0;
  let phase = 0;
  let smoothedSpeed = 0;

  let isDragging = false;
  let activePointerId: number | null = null;
  let pointerStartX = 0;
  let pointerStartY = 0;
  let pointerLastY = 0;
  let pointerMoved = 0;
  let snapTimer: number | null = null;
  let rafId: number | null = null;
  let lastFrameTs = performance.now();

  function activeIndex(): number {
    return mod(Math.round(targetPhase), N);
  }

  function announceActive() {
    if (!statusEl) return;
    const proj = projects[activeIndex()];
    if (proj) {
      statusEl.textContent = `${proj.title} — haz clic o presiona Enter para abrir`;
    }
  }

  function scheduleSnap() {
    if (snapTimer !== null) window.clearTimeout(snapTimer);
    snapTimer = window.setTimeout(() => {
      if (!isDragging && !isGalleryPreview) {
        targetPhase = Math.round(targetPhase);
        if (reducedMotion.matches) {
          phase = targetPhase;
          smoothedSpeed = 0;
          renderFrame();
        }
        announceActive();
      }
    }, 160);
  }

  function updateCardTransforms(speedValue: number) {
    const flexSpeed = reducedMotion.matches ? 0 : speedValue;

    for (const card of cards) {
      const relative = wrapRelative(phase - card.index, N);
      const d = Math.abs(relative);

      if (d > 3.25) {
        card.mesh.visible = false;
        continue;
      }
      card.mesh.visible = true;

      const sgn = relative === 0 ? 0 : relative > 0 ? 1 : -1;
      const shift = relative + sgn * 4.8 * smoothstep(0.1, 0.9, d);
      const weight = smoothstep(0, 1, 1 - smoothstep(0, 0.8, d));

      // Preserve exact matrix order:
      // T(shift, 0, -W/2 - 1) * T(W/2, 0, 0) * Rx * Ry * Rz * T(-W/2, 0, 0) * Ry(+PI/2)
      mBaseT.makeTranslation(shift, 0, -PAGE_W / 2 - 1);
      mRx.makeRotationX(-0.06681 * weight);
      mRy.makeRotationY(0.36331 * weight);
      mRz.makeRotationZ(-0.51318 * weight);

      mCombined
        .copy(mBaseT)
        .multiply(mPivotPos)
        .multiply(mRx)
        .multiply(mRy)
        .multiply(mRz)
        .multiply(mPivotNeg)
        .multiply(mBaseRotY);

      card.mesh.matrix.copy(mCombined);
      card.mesh.matrixWorldNeedsUpdate = true;
      card.material.uniforms.uSpeed.value = flexSpeed;
    }
  }

  function renderFrame() {
    updateCardTransforms(smoothedSpeed);
    renderer.render(scene, camera);
  }

  function pickCardAtClient(clientX: number, clientY: number): FolioProject | null {
    const rect = canvas!.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;

    ndcPointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    ndcPointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    raycaster.setFromCamera(ndcPointer, camera);
    const visibleMeshes = cards.filter((c) => c.mesh.visible).map((c) => c.mesh);
    const hits = raycaster.intersectObjects(visibleMeshes, false);
    if (hits.length === 0) return null;

    const hitIdx = hits[0].object.userData.projectIndex as number | undefined;
    if (typeof hitIdx !== 'number') return null;
    return projects[hitIdx] ?? null;
  }

  function onPointerDown(e: PointerEvent) {
    if (isGalleryPreview || e.button !== 0) return;
    isDragging = true;
    activePointerId = e.pointerId;
    pointerStartX = e.clientX;
    pointerStartY = e.clientY;
    pointerLastY = e.clientY;
    pointerMoved = 0;

    if (snapTimer !== null) window.clearTimeout(snapTimer);

    try {
      canvas!.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic capture failures
    }
    canvas!.classList.add('is-dragging');
  }

  function onPointerMove(e: PointerEvent) {
    if (isGalleryPreview) return;

    if (!isDragging || e.pointerId !== activePointerId) {
      const hit = pickCardAtClient(e.clientX, e.clientY);
      canvas!.style.cursor = hit ? 'pointer' : 'grab';
      return;
    }

    const dy = e.clientY - pointerLastY;
    pointerLastY = e.clientY;
    pointerMoved = Math.max(
      pointerMoved,
      Math.hypot(e.clientX - pointerStartX, e.clientY - pointerStartY)
    );

    const impulse = clamp(-dy / Math.max(220, viewH * 0.42), -0.45, 0.45);
    targetPhase += impulse;

    if (reducedMotion.matches) {
      phase = targetPhase;
      smoothedSpeed = 0;
      renderFrame();
    }
  }

  function finishDrag(e: PointerEvent, allowClick: boolean) {
    if (!isDragging || e.pointerId !== activePointerId) return;
    isDragging = false;
    try {
      if (canvas!.hasPointerCapture(e.pointerId)) {
        canvas!.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }
    activePointerId = null;
    canvas!.classList.remove('is-dragging');

    if (allowClick && pointerMoved < 7) {
      const clickedProject = pickCardAtClient(e.clientX, e.clientY);
      if (clickedProject) {
        window.open(clickedProject.url, '_blank', 'noopener,noreferrer');
      }
      return;
    }

    scheduleSnap();
  }

  function onPointerUp(e: PointerEvent) {
    finishDrag(e, true);
  }

  function onPointerCancel(e: PointerEvent) {
    finishDrag(e, false);
  }

  function onWheel(e: WheelEvent) {
    if (isGalleryPreview) return;

    let delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
    if (e.deltaMode === 1) delta *= 32;
    else if (e.deltaMode === 2) delta *= viewH * 0.8;

    // Scroll dedicado exclusivamente al contenedor de proyectos (ciclo infinito sobre los post-it)
    e.preventDefault();
    e.stopPropagation();

    const impulse = clamp(delta * 0.0024, -0.32, 0.32);
    targetPhase += impulse;

    if (reducedMotion.matches) {
      phase = targetPhase;
      smoothedSpeed = 0;
      renderFrame();
      scheduleSnap();
    } else {
      scheduleSnap();
    }
  }

  function onKeyDown(e: KeyboardEvent) {
    if (isGalleryPreview) return;

    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
      e.preventDefault();
      targetPhase = Math.round(targetPhase) + 1;
      if (reducedMotion.matches) {
        phase = targetPhase;
        smoothedSpeed = 0;
        renderFrame();
      }
      announceActive();
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
      e.preventDefault();
      targetPhase = Math.round(targetPhase) - 1;
      if (reducedMotion.matches) {
        phase = targetPhase;
        smoothedSpeed = 0;
        renderFrame();
      }
      announceActive();
    } else if (e.key === 'Home') {
      e.preventDefault();
      targetPhase = 0;
      if (reducedMotion.matches) {
        phase = 0;
        smoothedSpeed = 0;
        renderFrame();
      }
      announceActive();
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      const proj = projects[activeIndex()];
      if (proj) {
        window.open(proj.url, '_blank', 'noopener,noreferrer');
      }
    }
  }

  function step(ts: number) {
    if (destroyed) return;
    if (!isVisible || document.hidden || !parentActive) {
      rafId = null;
      return;
    }

    const dt = Math.min(0.05, Math.max(0.001, (ts - lastFrameTs) / 1000));
    lastFrameTs = ts;

    if (isGalleryPreview && !reducedMotion.matches) {
      targetPhase += dt * 0.22;
    }

    const prevPhase = phase;
    if (reducedMotion.matches) {
      phase = targetPhase;
      smoothedSpeed = 0;
    } else {
      const alpha = 1 - Math.pow(1 - 0.047, dt * 60);
      phase += (targetPhase - phase) * alpha;

      const rawSpeed = ((phase - prevPhase) / Math.max(dt, 0.004)) * 0.065;
      const settled = Math.abs(targetPhase - phase) < 0.0008 && Math.abs(rawSpeed) < 0.002;
      if (settled) {
        phase = targetPhase;
        smoothedSpeed = 0;
      } else {
        smoothedSpeed += (rawSpeed - smoothedSpeed) * Math.min(1, dt * 18);
        if (Math.abs(smoothedSpeed) < 0.0005) smoothedSpeed = 0;
      }
    }

    renderFrame();

    if (reducedMotion.matches) {
      rafId = null;
      return;
    }

    rafId = requestAnimationFrame(step);
  }

  function ensureRunning() {
    if (destroyed || !isVisible || document.hidden || !parentActive) return;
    if (reducedMotion.matches) {
      renderFrame();
      return;
    }
    if (rafId === null) {
      lastFrameTs = performance.now();
      rafId = requestAnimationFrame(step);
    }
  }

  function stopLoop() {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  const intersectionObserver = new IntersectionObserver(
    (entries) => {
      const entry = entries[0];
      isVisible = Boolean(entry?.isIntersecting);
      if (isVisible) ensureRunning();
      else stopLoop();
    },
    { threshold: 0.04 }
  );
  intersectionObserver.observe(root);

  const resizeObserver = new ResizeObserver(() => {
    resize();
    if (isVisible) renderFrame();
  });
  resizeObserver.observe(root);

  function onVisibilityChange() {
    if (document.hidden) stopLoop();
    else ensureRunning();
  }

  function onMessage(e: MessageEvent) {
    if (e.origin !== window.location.origin) return;
    if (window.parent !== window && e.source !== window.parent) return;

    const data = e.data;
    if (!data || typeof data !== 'object') return;

    if ('type' in data && (data as { type?: unknown }).type === 'still-active') {
      const active = 'active' in data ? Boolean((data as { active?: unknown }).active) : true;
      parentActive = active;
      if (parentActive) ensureRunning();
      else stopLoop();
      return;
    }

    if ('active' in data) {
      parentActive = Boolean((data as { active?: unknown }).active);
      if (parentActive) ensureRunning();
      else stopLoop();
    }
  }

  function onReducedMotionChange() {
    if (reducedMotion.matches) {
      phase = Math.round(targetPhase);
      targetPhase = phase;
      smoothedSpeed = 0;
      stopLoop();
      renderFrame();
    } else {
      ensureRunning();
    }
  }

  if (!isGalleryPreview) {
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerCancel);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    canvas.addEventListener('keydown', onKeyDown);
  }
  document.addEventListener('visibilitychange', onVisibilityChange);
  window.addEventListener('message', onMessage);
  reducedMotion.addEventListener('change', onReducedMotionChange);

  if (window.parent !== window) {
    try {
      window.parent.postMessage({ type: 'website-ready' }, window.location.origin);
    } catch {
      // Ignore cross-origin parent embedding restrictions
    }
  }

  announceActive();
  renderFrame();

  return () => {
    destroyed = true;
    stopLoop();
    if (snapTimer !== null) window.clearTimeout(snapTimer);
    intersectionObserver.disconnect();
    resizeObserver.disconnect();

    if (!isGalleryPreview) {
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerCancel);
      canvas.removeEventListener('wheel', onWheel);
      canvas.removeEventListener('keydown', onKeyDown);
    }
    document.removeEventListener('visibilitychange', onVisibilityChange);
    window.removeEventListener('message', onMessage);
    reducedMotion.removeEventListener('change', onReducedMotionChange);

    for (const card of cards) {
      card.material.dispose();
      card.texture.dispose();
    }
    planeGeo.dispose();
    renderer.dispose();
  };
}
