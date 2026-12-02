import * as THREE from 'three';

export interface CarouselProject {
  slug: string;
  title: string;
  cover: string;
  url: string;
}

const CARD_ASPECT = 1.509;
const PADDING_RATIO = 0.44;
const COPIES = 3;
const MAX_RT_SIDE = 3200;

const CARD_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const CARD_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uMap;
  uniform vec2 uSize;
  uniform float uRadius;
  uniform float uOpacity;
  varying vec2 vUv;

  void main() {
    vec2 halfSize = uSize * 0.5;
    vec2 p = (vUv - 0.5) * uSize;
    vec2 q = abs(p) - (halfSize - vec2(uRadius));
    float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - uRadius;
    float mask = 1.0 - smoothstep(-0.75, 0.75, d);
    if (mask <= 0.001) discard;

    vec4 tex = texture2D(uMap, vUv);
    gl_FragColor = vec4(tex.rgb, tex.a * mask * uOpacity);
  }
`;

const LENS_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const LENS_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uScene;
  uniform vec2 uViewport;
  uniform vec2 uPadding;
  uniform float uAspect;
  uniform float uLensStrength;
  varying vec2 vUv;

  void main() {
    vec2 centered = vUv - 0.5;
    vec2 aspectPos = vec2(centered.x * uAspect, centered.y);

    // Rotate lens coordinates clockwise by 65 degrees
    float rad = 65.0 * 3.14159265359 / 180.0;
    float c = cos(rad);
    float s = sin(rad);
    vec2 rotPos = vec2(
      aspectPos.x * c + aspectPos.y * s,
      -aspectPos.x * s + aspectPos.y * c
    );

    float wideScale = max(1.0, uAspect / (1440.0 / 1028.0));
    vec2 halfSize = vec2(0.565, 1.0) * wideScale;
    float dist = length(rotPos / halfSize);

    // Smooth boundary fade from 0.93 to 1.0; middle stays undistorted
    float boundaryFade = 1.0 - smoothstep(0.93, 1.0, dist);
    float rim = smoothstep(0.578, 1.0, min(dist, 1.0)) * boundaryFade * uLensStrength;

    float azimuth = atan(aspectPos.y, aspectPos.x);
    vec2 radialDir = length(aspectPos) > 1e-4 ? normalize(aspectPos) : vec2(1.0, 0.0);
    vec2 tangentDir = vec2(-radialDir.y, radialDir.x);

    float angularWeight = 0.55 * sin(2.0 * azimuth) + 0.25 * sin(azimuth);
    float cappedDist = min(dist, 0.7825);
    vec2 dispAspect = tangentDir * (angularWeight * rim * 0.6 * cappedDist);
    vec2 baseOffset = vec2(dispAspect.x / uAspect, dispAspect.y);

    // 12 spectral taps with Gaussian RGB weights centered at 0, 0.5, 1 (width 0.38)
    float spectralAmt = (11.0 * 0.004) * smoothstep(0.55, 1.0, min(dist, 1.0)) * boundaryFade * uLensStrength;
    vec2 totalSize = uViewport + 2.0 * uPadding;

    vec3 rgbNum = vec3(0.0);
    vec3 rgbDen = vec3(0.0);
    float aNum = 0.0;
    float aDen = 0.0;

    for (int i = 0; i < 12; i++) {
      float t = float(i) / 11.0;
      vec2 tapUv = vUv + baseOffset + baseOffset * ((t - 0.5) * 14.0 * spectralAmt);
      vec2 sampleUv = (tapUv * uViewport + uPadding) / totalSize;
      vec4 tex = texture2D(uScene, clamp(sampleUv, vec2(0.001), vec2(0.999)));

      float wR = exp(-pow((t - 0.0) / 0.38, 2.0));
      float wG = exp(-pow((t - 0.5) / 0.38, 2.0));
      float wB = exp(-pow((t - 1.0) / 0.38, 2.0));

      rgbNum.r += tex.r * tex.a * wR;
      rgbNum.g += tex.g * tex.a * wG;
      rgbNum.b += tex.b * tex.a * wB;
      rgbDen += vec3(wR, wG, wB) * tex.a;

      float wAvg = (wR + wG + wB) / 3.0;
      aNum += tex.a * wAvg;
      aDen += wAvg;
    }

    float outA = aDen > 1e-5 ? aNum / aDen : 0.0;
    vec3 outRgb = vec3(
      rgbDen.r > 1e-5 ? rgbNum.r / rgbDen.r : 0.0,
      rgbDen.g > 1e-5 ? rgbNum.g / rgbDen.g : 0.0,
      rgbDen.b > 1e-5 ? rgbNum.b / rgbDen.b : 0.0
    );

    gl_FragColor = vec4(outRgb, outA);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function easeOutCubic(v: number): number {
  const c = clamp(v, 0, 1);
  return 1 - Math.pow(1 - c, 3);
}

function mod(n: number, m: number): number {
  return ((n % m) + m) % m;
}

export function initLiquidCarousel(
  root: HTMLElement,
  projects: CarouselProject[]
): () => void {
  const canvas = root.querySelector<HTMLCanvasElement>('[data-carousel-canvas]');
  const fallback = root.querySelector<HTMLElement>('[data-carousel-fallback]');
  const statusEl = root.querySelector<HTMLElement>('[data-carousel-status]');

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

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.setClearColor(0x000000, 0);

  // Pass 1: flat horizontal card strip rendered into a 0.44-padded render target
  const stripScene = new THREE.Scene();
  const stripCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, -10, 10);
  stripCamera.position.z = 5;

  // Pass 2: fullscreen postprocessing quad applying the elliptical liquid-glass lens
  const postScene = new THREE.Scene();
  const postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  let renderTarget = new THREE.WebGLRenderTarget(1, 1, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
    type: THREE.UnsignedByteType,
    depthBuffer: false,
    stencilBuffer: false,
  });

  const lensUniforms = {
    uScene: { value: renderTarget.texture },
    uViewport: { value: new THREE.Vector2(1, 1) },
    uPadding: { value: new THREE.Vector2(0, 0) },
    uAspect: { value: 1 },
    uLensStrength: { value: reducedMotion.matches ? 1 : 0 },
  };

  const postQuadGeo = new THREE.PlaneGeometry(2, 2);
  const postQuadMat = new THREE.ShaderMaterial({
    vertexShader: LENS_VERTEX_SHADER,
    fragmentShader: LENS_FRAGMENT_SHADER,
    uniforms: lensUniforms,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  const postQuad = new THREE.Mesh(postQuadGeo, postQuadMat);
  postScene.add(postQuad);

  // Load project textures cleanly into crisp 940x623 canvases (supports SVG + PNG uniformly)
  const TEX_W = 940;
  const TEX_H = 623;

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

  const textures: THREE.Texture[] = projects.map((proj) => {
    const offscreen = document.createElement('canvas');
    offscreen.width = TEX_W;
    offscreen.height = TEX_H;
    const ctx = offscreen.getContext('2d');

    if (ctx) {
      // Immediate placeholder in avatar palette while image decodes
      ctx.fillStyle = '#d1e6fb';
      ctx.fillRect(0, 0, TEX_W, TEX_H);
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 10;
      drawRoundedRectPath(ctx, 6, 6, TEX_W - 12, TEX_H - 12, 22);
      ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(offscreen);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;

    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      if (!ctx || destroyed) return;
      ctx.clearRect(0, 0, TEX_W, TEX_H);
      ctx.drawImage(img, 0, 0, TEX_W, TEX_H);

      // For Hálito real map screenshot: restyle top-left badge to cobalt + black ink frame
      if (proj.slug === 'halito') {
        // Hard shadow + cobalt pill matching the other 6 avatar cards
        ctx.fillStyle = '#000000';
        drawRoundedRectPath(ctx, 44, 42, 260, 48, 24);
        ctx.fill();

        ctx.fillStyle = '#4185e1';
        drawRoundedRectPath(ctx, 38, 36, 260, 48, 24);
        ctx.fill();
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 5;
        ctx.stroke();

        ctx.fillStyle = '#fefefe';
        ctx.font = '800 20px system-ui, -apple-system, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('En vivo · Cloudflare', 168, 61);

        // Bold outer black ink border matching all avatar cards
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 10;
        drawRoundedRectPath(ctx, 6, 6, TEX_W - 12, TEX_H - 12, 22);
        ctx.stroke();
      }

      tex.needsUpdate = true;
      if (isVisible) renderSingleFrame();
    };
    img.src = proj.cover;

    return tex;
  });

  interface CardInstance {
    mesh: THREE.Mesh;
    material: THREE.ShaderMaterial;
    projectIndex: number;
    slotIndex: number;
  }

  const cardGeo = new THREE.PlaneGeometry(1, 1);
  const cards: CardInstance[] = [];
  const totalSlots = projects.length * COPIES;

  for (let slot = 0; slot < totalSlots; slot++) {
    const projectIndex = slot % projects.length;
    const mat = new THREE.ShaderMaterial({
      vertexShader: CARD_VERTEX_SHADER,
      fragmentShader: CARD_FRAGMENT_SHADER,
      uniforms: {
        uMap: { value: textures[projectIndex] },
        uSize: { value: new THREE.Vector2(300, 200) },
        uRadius: { value: 6 },
        uOpacity: { value: 1 },
      },
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(cardGeo, mat);
    stripScene.add(mesh);
    cards.push({ mesh, material: mat, projectIndex, slotIndex: slot });
  }

  // Responsive metrics
  let viewW = 1;
  let viewH = 1;
  let cardW = 360;
  let cardH = 360 / CARD_ASPECT;
  let gap = 14;
  let stride = cardW + gap;

  function resize() {
    const docW = document.documentElement.clientWidth;
    const parentLeft = root.parentElement?.getBoundingClientRect().left ?? 0;
    root.style.width = `${docW}px`;
    root.style.marginLeft = `${-parentLeft}px`;

    viewW = Math.max(300, Math.round(docW));
    const isPhone = window.innerWidth < 768;
    cardW = isPhone ? viewW * 0.64 : Math.min(viewW * 0.205, 470);
    cardH = cardW / CARD_ASPECT;
    gap = isPhone ? 10 : 14;
    stride = cardW + gap;

    viewH = Math.max(Math.round(cardH * 1.56), isPhone ? 300 : 380);
    canvas!.style.height = `${viewH}px`;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(viewW, viewH, false);

    const padX = viewW * PADDING_RATIO;
    const padY = viewH * PADDING_RATIO;
    const totalW = viewW + 2 * padX;
    const totalH = viewH + 2 * padY;

    // Cap render target dimensions to avoid excess GPU memory
    const rtScale = Math.min(dpr, MAX_RT_SIDE / Math.max(totalW, totalH));
    const rtW = Math.max(64, Math.round(totalW * rtScale));
    const rtH = Math.max(64, Math.round(totalH * rtScale));

    renderTarget.setSize(rtW, rtH);

    stripCamera.left = -totalW / 2;
    stripCamera.right = totalW / 2;
    stripCamera.top = totalH / 2;
    stripCamera.bottom = -totalH / 2;
    stripCamera.updateProjectionMatrix();

    lensUniforms.uViewport.value.set(viewW, viewH);
    lensUniforms.uPadding.value.set(padX, padY);
    lensUniforms.uAspect.value = viewW / viewH;

    for (const card of cards) {
      card.material.uniforms.uSize.value.set(cardW, cardH);
      card.material.uniforms.uRadius.value = isPhone ? 9 : 13;
    }
  }

  resize();

  // Carousel physics state
  let targetPos = 0; // Index 0 (Hálito) centered on load
  let currentPos = 0;
  let velocity = 0;
  let speedShrink = 0;
  let isDragging = false;
  let isHovered = false;
  let isFocused = false;
  let activePointerId: number | null = null;
  let pointerStartX = 0;
  let pointerStartY = 0;
  let pointerLastX = 0;
  let pointerMoved = 0;
  let lastDragTime = 0;
  let lastInteractionTime = performance.now();
  let snapTimeout: number | null = null;

  // Entrance & lifecycle state
  let isVisible = false;
  let parentActive = true;
  let hasEntered = reducedMotion.matches;
  let entranceElapsed = reducedMotion.matches ? 2 : 0;
  let rafId: number | null = null;
  let lastFrameTs = performance.now();
  let destroyed = false;

  function activeProjectIndex(): number {
    const idx = Math.round(targetPos / stride);
    return mod(idx, projects.length);
  }

  function announceActive() {
    if (!statusEl) return;
    const proj = projects[activeProjectIndex()];
    if (proj) {
      statusEl.textContent = `${proj.title} — haz clic o presiona Enter para abrir`;
    }
  }

  function snapToNearest() {
    if (isDragging) return;
    targetPos = Math.round(targetPos / stride) * stride;
    if (reducedMotion.matches) {
      currentPos = targetPos;
      renderSingleFrame();
    }
    announceActive();
  }

  function scheduleSnap() {
    if (snapTimeout !== null) window.clearTimeout(snapTimeout);
    snapTimeout = window.setTimeout(() => {
      if (!isDragging && Math.abs(velocity) < 1.2) {
        snapToNearest();
      }
    }, 120);
  }

  function findCardAtClientPoint(clientX: number, clientY: number): CarouselProject | null {
    const rect = canvas!.getBoundingClientRect();
    const localX = clientX - rect.left - viewW / 2;
    const localY = -(clientY - rect.top - viewH / 2);

    if (Math.abs(localY) > cardH * 0.56) return null;

    let closest: { proj: CarouselProject; dist: number } | null = null;
    const totalSpan = stride * totalSlots;

    for (const card of cards) {
      const rawX = card.slotIndex * stride - currentPos;
      const wrappedX = mod(rawX + totalSpan / 2, totalSpan) - totalSpan / 2;
      const dx = Math.abs(localX - wrappedX);
      if (dx <= cardW * 0.52 && (!closest || dx < closest.dist)) {
        closest = { proj: projects[card.projectIndex], dist: dx };
      }
    }
    return closest?.proj ?? null;
  }

  function onPointerDown(e: PointerEvent) {
    if (e.button !== 0) return;
    isDragging = true;
    activePointerId = e.pointerId;
    pointerStartX = e.clientX;
    pointerStartY = e.clientY;
    pointerLastX = e.clientX;
    pointerMoved = 0;
    velocity = 0;
    lastDragTime = performance.now();
    lastInteractionTime = lastDragTime;
    if (snapTimeout !== null) window.clearTimeout(snapTimeout);

    try {
      canvas!.setPointerCapture(e.pointerId);
    } catch {
      // Ignore capture errors on synthetic events
    }
    canvas!.classList.add('is-dragging');
  }

  function onPointerMove(e: PointerEvent) {
    if (!isDragging || e.pointerId !== activePointerId) {
      const hit = findCardAtClientPoint(e.clientX, e.clientY);
      canvas!.style.cursor = hit ? 'pointer' : 'grab';
      return;
    }

    const now = performance.now();
    const dx = e.clientX - pointerLastX;
    const dy = e.clientY - pointerStartY;
    pointerLastX = e.clientX;
    pointerMoved = Math.max(pointerMoved, Math.hypot(e.clientX - pointerStartX, dy));

    const dt = Math.max(8, now - lastDragTime);
    lastDragTime = now;
    lastInteractionTime = now;

    // Move strip with drag (negative dx advances forward right-to-left)
    targetPos -= dx;
    if (reducedMotion.matches) {
      currentPos = targetPos;
      renderSingleFrame();
    } else {
      velocity = (-dx / dt) * 16.666;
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
    lastInteractionTime = performance.now();

    if (allowClick && pointerMoved < 7) {
      velocity = 0;
      const clickedProject = findCardAtClientPoint(e.clientX, e.clientY);
      if (clickedProject) {
        window.open(clickedProject.url, '_blank', 'noopener,noreferrer');
      }
      return;
    }

    if (reducedMotion.matches) {
      velocity = 0;
      snapToNearest();
    } else {
      scheduleSnap();
    }
  }

  function onPointerUp(e: PointerEvent) {
    finishDrag(e, true);
  }

  function onPointerCancel(e: PointerEvent) {
    finishDrag(e, false);
  }

  function onWheel(e: WheelEvent) {
    const absX = Math.abs(e.deltaX);
    const absY = Math.abs(e.deltaY);
    lastInteractionTime = performance.now();

    // Horizontal swipe or Shift+Wheel directly controls carousel without scrolling page
    if (absX > absY || e.shiftKey) {
      e.preventDefault();
      e.stopPropagation();
      const delta = absX > absY ? e.deltaX : e.deltaY;
      targetPos += delta * 1.1;
      if (reducedMotion.matches) {
        currentPos = targetPos;
        renderSingleFrame();
      } else {
        scheduleSnap();
      }
      return;
    }

    // Vertical scroll gently glides the carousel as parallax while letting page scroll normally
    targetPos += e.deltaY * 0.28;
    if (reducedMotion.matches) {
      currentPos = targetPos;
      renderSingleFrame();
    } else {
      scheduleSnap();
    }
  }

  function onKeyDown(e: KeyboardEvent) {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      lastInteractionTime = performance.now();
      velocity = 0;
      targetPos = Math.round(targetPos / stride) * stride + stride;
      if (reducedMotion.matches) {
        currentPos = targetPos;
        renderSingleFrame();
      }
      announceActive();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      lastInteractionTime = performance.now();
      velocity = 0;
      targetPos = Math.round(targetPos / stride) * stride - stride;
      if (reducedMotion.matches) {
        currentPos = targetPos;
        renderSingleFrame();
      }
      announceActive();
    } else if (e.key === 'Home') {
      e.preventDefault();
      lastInteractionTime = performance.now();
      velocity = 0;
      targetPos = 0;
      if (reducedMotion.matches) {
        currentPos = 0;
        renderSingleFrame();
      }
      announceActive();
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      const proj = projects[activeProjectIndex()];
      if (proj) {
        window.open(proj.url, '_blank', 'noopener,noreferrer');
      }
    }
  }

  function onPointerEnter() {
    isHovered = true;
  }

  function onPointerLeave() {
    isHovered = false;
    lastInteractionTime = performance.now();
  }

  function onFocus() {
    isFocused = true;
  }

  function onBlur() {
    isFocused = false;
    lastInteractionTime = performance.now();
  }

  function updateCardsAndRender(dt: number) {
    const frames = dt * 60;

    if (!reducedMotion.matches) {
      if (hasEntered && entranceElapsed < 1.35) {
        entranceElapsed = Math.min(1.35, entranceElapsed + dt);
      }

      // Release inertia with 0.865 frame-normalized friction
      if (!isDragging && Math.abs(velocity) > 0.02) {
        targetPos += velocity * frames;
        velocity *= Math.pow(0.865, frames);
        if (Math.abs(velocity) <= 0.18) {
          velocity = 0;
          scheduleSnap();
        }
      }

      // Gentle idle drift after 1.8s (0.48px per 60Hz frame), paused on hover/focus/drag
      const idleMs = performance.now() - lastInteractionTime;
      if (
        hasEntered &&
        entranceElapsed >= 0.9 &&
        !isDragging &&
        !isHovered &&
        !isFocused &&
        Math.abs(velocity) < 0.05 &&
        idleMs > 1800
      ) {
        targetPos += 0.48 * frames;
      }

      // Frame-normalized 0.09 damping
      const prevPos = currentPos;
      const ease = 1 - Math.pow(1 - 0.09, frames);
      currentPos += (targetPos - currentPos) * ease;

      // Speed-based subtle card shrink up to 7% as speed approaches 60px/frame (0.25 attack / 0.06 release)
      const pxPerFrame = Math.abs(currentPos - prevPos) / Math.max(0.2, frames);
      const desiredShrink = clamp(pxPerFrame / 60, 0, 1) * 0.07;
      const rate = desiredShrink > speedShrink ? 0.25 : 0.06;
      const shrinkEase = 1 - Math.pow(1 - rate, frames);
      speedShrink += (desiredShrink - speedShrink) * shrinkEase;

      // Smoothly bring in lens after cards rise
      lensUniforms.uLensStrength.value = easeOutCubic((entranceElapsed - 0.22) / 0.75);
    } else {
      speedShrink = 0;
      lensUniforms.uLensStrength.value = 1;
    }

    const totalSpan = stride * totalSlots;
    const scaleFactor = 1 - speedShrink;

    for (const card of cards) {
      const rawX = card.slotIndex * stride - currentPos;
      const wrappedX = mod(rawX + totalSpan / 2, totalSpan) - totalSpan / 2;

      // Staggered rise from below during entrance
      let riseOffset = 0;
      let heightGrow = 1;
      let opacity = 1;

      if (!reducedMotion.matches && entranceElapsed < 1.35) {
        const stagger = (card.projectIndex % 6) * 0.055;
        const pRise = easeOutCubic((entranceElapsed - stagger) / 0.52);
        const pGrow = easeOutCubic((entranceElapsed - stagger - 0.08) / 0.56);
        riseOffset = -(1 - pRise) * 58;
        heightGrow = 0.74 + 0.26 * pGrow;
        opacity = pRise;
      }

      card.mesh.position.set(wrappedX, riseOffset, 0);
      card.mesh.scale.set(cardW * scaleFactor, cardH * scaleFactor * heightGrow, 1);
      card.material.uniforms.uOpacity.value = opacity;
    }

    // Pass 1: flat card strip -> padded renderTarget
    renderer.setRenderTarget(renderTarget);
    renderer.clear();
    renderer.render(stripScene, stripCamera);

    // Pass 2: liquid-glass lens fullscreen quad -> screen
    renderer.setRenderTarget(null);
    renderer.clear();
    renderer.render(postScene, postCamera);
  }

  function renderSingleFrame() {
    updateCardsAndRender(1 / 60);
  }

  function loop(ts: number) {
    if (destroyed) return;
    if (!isVisible || document.hidden || !parentActive) {
      rafId = null;
      return;
    }

    const dt = Math.min(0.05, Math.max(0.001, (ts - lastFrameTs) / 1000));
    lastFrameTs = ts;

    updateCardsAndRender(dt);

    if (reducedMotion.matches) {
      rafId = null;
      return;
    }

    rafId = requestAnimationFrame(loop);
  }

  function ensureRunning() {
    if (destroyed || !isVisible || document.hidden || !parentActive) return;
    if (reducedMotion.matches) {
      renderSingleFrame();
      return;
    }
    if (rafId === null) {
      lastFrameTs = performance.now();
      rafId = requestAnimationFrame(loop);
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
      if (isVisible) {
        hasEntered = true;
        ensureRunning();
      } else {
        stopLoop();
      }
    },
    { threshold: 0.05 }
  );
  intersectionObserver.observe(root);

  const resizeObserver = new ResizeObserver(() => {
    resize();
    if (isVisible) renderSingleFrame();
  });
  resizeObserver.observe(root);

  function onVisibilityChange() {
    if (document.hidden) {
      stopLoop();
    } else {
      ensureRunning();
    }
  }

  function onMessage(e: MessageEvent) {
    if (e.origin !== window.location.origin) return;
    if (e.data && typeof e.data === 'object' && 'active' in e.data) {
      parentActive = Boolean((e.data as { active: unknown }).active);
      if (parentActive) ensureRunning();
      else stopLoop();
    }
  }

  function onReducedMotionChange() {
    if (reducedMotion.matches) {
      hasEntered = true;
      entranceElapsed = 2;
      velocity = 0;
      currentPos = targetPos;
      stopLoop();
      renderSingleFrame();
    } else {
      ensureRunning();
    }
  }

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerCancel);
  canvas.addEventListener('pointerenter', onPointerEnter);
  canvas.addEventListener('pointerleave', onPointerLeave);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  canvas.addEventListener('keydown', onKeyDown);
  canvas.addEventListener('focus', onFocus);
  canvas.addEventListener('blur', onBlur);
  document.addEventListener('visibilitychange', onVisibilityChange);
  window.addEventListener('message', onMessage);
  reducedMotion.addEventListener('change', onReducedMotionChange);

  announceActive();

  return () => {
    destroyed = true;
    stopLoop();
    if (snapTimeout !== null) window.clearTimeout(snapTimeout);
    intersectionObserver.disconnect();
    resizeObserver.disconnect();

    canvas.removeEventListener('pointerdown', onPointerDown);
    canvas.removeEventListener('pointermove', onPointerMove);
    canvas.removeEventListener('pointerup', onPointerUp);
    canvas.removeEventListener('pointercancel', onPointerCancel);
    canvas.removeEventListener('pointerenter', onPointerEnter);
    canvas.removeEventListener('pointerleave', onPointerLeave);
    canvas.removeEventListener('wheel', onWheel);
    canvas.removeEventListener('keydown', onKeyDown);
    canvas.removeEventListener('focus', onFocus);
    canvas.removeEventListener('blur', onBlur);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    window.removeEventListener('message', onMessage);
    reducedMotion.removeEventListener('change', onReducedMotionChange);

    for (const card of cards) {
      card.material.dispose();
    }
    cardGeo.dispose();
    for (const tex of textures) {
      tex.dispose();
    }
    postQuadGeo.dispose();
    postQuadMat.dispose();
    renderTarget.dispose();
    renderer.dispose();
  };
}
