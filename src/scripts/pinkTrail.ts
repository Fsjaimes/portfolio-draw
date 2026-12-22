export interface TrailTipState {
  x: number;
  y: number;
  writing: boolean;
  velocity: number;
  angle: number;
}

interface Point {
  x: number;
  y: number;
}

interface ArcSample {
  len: number;
  x: number;
  y: number;
  monoY: number;
}

// Altura de Contacto (0–1) desde la que el recorrido entra en su cierre hacia la firma
const CLOSING_START_RATIO = 0.68;
// Posición más baja de la punta en pantalla durante el cierre, para que nunca salga del viewport
const CLOSING_MAX_SCREEN_Y = 0.86;
// Margen antes del tope del scroll en el que la firma ya queda completa
const CLOSING_END_MARGIN_PX = 8;

function clamp(v: number, min = 0, max = 1): number {
  return Math.min(max, Math.max(min, v));
}

/**
 * Convierte una secuencia de puntos en una curva Catmull-Rom -> Cubic Bezier
 * 100% orgánica (sin tramos rectos).
 */
function pointsToSmoothPath(pts: Point[], tension = 0.46): string {
  if (pts.length < 2) return '';
  let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = Math.min(pts.length - 1, i + 2) < pts.length ? pts[Math.min(pts.length - 1, i + 2)] : p2;

    const cp1x = p1.x + ((p2.x - p0.x) / 6) * tension * 2;
    const cp1y = p1.y + ((p2.y - p0.y) / 6) * tension * 2;
    const cp2x = p2.x - ((p3.x - p1.x) / 6) * tension * 2;
    const cp2y = p2.y - ((p3.y - p1.y) / 6) * tension * 2;

    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return d;
}

/**
 * Línea de la firma: cierra el recorrido dentro de la caja de 136x26 de [data-signature-anchor].
 * Forma parte del mismo trazo para que solo aparezca cuando el bolígrafo la dibuja al final del scroll.
 */
function buildSignatureStroke(left: number, top: number): string {
  const at = (x: number, y: number) => `${(left + x).toFixed(1)} ${(top + y).toFixed(1)}`;
  return ` C ${at(32, 10)}, ${at(62, 22)}, ${at(92, 12)} C ${at(108, 7)}, ${at(122, 14)}, ${at(132, 9)}`;
}

/**
 * Obtiene coordenadas exactas en el documento ignorando transforms temporales de entrada
 * (como translate3d de .scroll-section), para alinear al píxel el punto final de la firma.
 */
function getLayoutRect(selector: string): {
  top: number;
  bottom: number;
  left: number;
  right: number;
  width: number;
  height: number;
} | null {
  const el = document.querySelector<HTMLElement>(selector);
  if (!el) return null;
  let top = 0;
  let left = 0;
  let cur: HTMLElement | null = el;
  while (cur) {
    top += cur.offsetTop;
    left += cur.offsetLeft;
    cur = cur.offsetParent as HTMLElement | null;
  }
  const width = el.offsetWidth;
  const height = el.offsetHeight;
  return {
    top,
    bottom: top + height,
    left,
    right: left + width,
    width,
    height,
  };
}

/**
 * Recorrido continuo del bolígrafo rosa:
 * - Rodea el contenido por los márgenes y espacios de respiro.
 * - Incluye óvalos expresivos alrededor de elementos clave (como Laravel/Vue/Inertia y Claude Code).
 * - Se dibuja en el tercio superior del viewport (arriba de la zona donde el usuario lee),
 *   sobresaliendo cuando el texto ya pasó hacia arriba y manteniendo siempre despejada la lectura.
 */
function buildPortfolioPoints(): { d: string; docW: number; docH: number; closingY: number } {
  const docW = document.documentElement.clientWidth;
  const docH = Math.max(document.documentElement.scrollHeight, window.innerHeight);

  const mainRect = getLayoutRect('main') ?? {
    top: 64,
    bottom: docH - 120,
    left: Math.max(24, docW * 0.1),
    right: Math.min(docW - 24, docW * 0.9),
    width: docW * 0.8,
    height: docH - 184,
  };

  const L = Math.max(20, mainRect.left + 16);
  const R = Math.min(docW - 24, mainRect.right - 16);
  const W = Math.max(260, R - L);
  const outerLeft = Math.max(18, L - Math.min(82, docW * 0.06));
  const outerRight = Math.min(docW - 22, R + Math.min(72, docW * 0.055));

  const hero = getLayoutRect('section[data-section-id="inicio"]');
  const about = getLayoutRect('#about');
  const resume = getLayoutRect('#resume');
  const tools = getLayoutRect('#herramientas');
  const edu = getLayoutRect('#formacion');
  const proj = getLayoutRect('#proyectos');
  const contact = getLayoutRect('#contact');
  const signature = getLayoutRect('[data-signature-anchor]');

  const pts: Point[] = [];
  let signatureStroke = '';

  // 1. HERO — arranca arriba a la derecha despejando "2 años exp.", bordea por fuera y cruza abajo
  if (hero) {
    const hT = hero.top;
    const hH = hero.height;
    pts.push(
      { x: outerRight - 14, y: hT + 22 },
      { x: Math.min(docW - 12, outerRight + 10), y: hT + hH * 0.28 },
      { x: outerRight - 2, y: hT + hH * 0.56 },
      { x: L + W * 0.72, y: hT + hH * 0.8 },
      { x: L + W * 0.3, y: hT + hH * 0.9 },
      { x: outerLeft, y: hT + hH * 0.97 }
    );
  }

  // 2. ABOUT ME — rodea por el margen izquierdo respetando los párrafos y barre al salir hacia Resume
  if (about) {
    const aT = about.top;
    const aH = about.height;
    pts.push(
      { x: outerLeft - 4, y: aT + aH * 0.16 },
      { x: outerLeft + 18, y: aT + aH * 0.5 },
      { x: outerLeft - 4, y: aT + aH * 0.8 },
      { x: L + W * 0.28, y: aT + aH * 0.96 },
      { x: L + W * 0.78, y: aT + aH * 0.99 },
      { x: outerRight, y: aT + aH + 14 }
    );
  }

  // 3. RESUME — mantiene el óvalo suelto alrededor de "Laravel, Vue.js e Inertia" que gustó tanto,
  //             luego baja por el borde y cruza en el espacio hacia Herramientas
  if (resume) {
    const rT = resume.top;
    const rH = resume.height;
    pts.push(
      { x: L + W * 0.76, y: rT + rH * 0.08 },
      // Óvalo dibujado a mano rodeando el primer bloque (Laravel, Vue.js e Inertia)
      { x: L + W * 0.26, y: rT + rH * 0.19 },
      { x: outerLeft + 8, y: rT + rH * 0.26 },
      { x: L + W * 0.22, y: rT + rH * 0.36 },
      { x: L + W * 0.48, y: rT + rH * 0.3 },
      { x: L + W * 0.32, y: rT + rH * 0.2 },
      { x: outerLeft + 6, y: rT + rH * 0.31 },
      // Sale limpio hacia el margen izquierdo rodeando el resto de Resume
      { x: outerLeft - 4, y: rT + rH * 0.58 },
      { x: outerLeft + 10, y: rT + rH * 0.84 },
      { x: L + W * 0.36, y: rT + rH * 0.98 },
      { x: L + W * 0.8, y: rT + rH + 10 },
      { x: outerRight, y: rT + rH + 24 }
    );
  }

  // 4. HERRAMIENTAS — rodea Claude Code con un lazo ligero al entrar y baja por la derecha
  if (tools) {
    const tT = tools.top;
    const tH = tools.height;
    pts.push(
      { x: outerRight - 6, y: tT + tH * 0.12 },
      { x: L + W * 0.56, y: tT + tH * 0.2 },
      // Bucle delicado rodeando la esquina de Claude Code
      { x: L + W * 0.18, y: tT + tH * 0.22 },
      { x: outerLeft + 6, y: tT + tH * 0.32 },
      { x: L + W * 0.36, y: tT + tH * 0.42 },
      { x: outerLeft - 4, y: tT + tH * 0.62 },
      { x: outerLeft + 10, y: tT + tH * 0.86 },
      // Onda suave hacia Formación
      { x: L + W * 0.44, y: tT + tH * 0.99 },
      { x: outerRight, y: tT + tH + 22 }
    );
  }

  // 5. FORMACIÓN (2014 -> 2027) — acompaña por la derecha y hace un óvalo de cierre cerca de Ingeniería 2027
  if (edu) {
    const eT = edu.top;
    const eH = edu.height;
    pts.push(
      { x: outerRight + 2, y: eT + eH * 0.16 },
      { x: L + W * 0.9, y: eT + eH * 0.38 },
      { x: outerRight + 4, y: eT + eH * 0.6 },
      { x: L + W * 0.88, y: eT + eH * 0.82 },
      // Pequeño lazo celebrando el hito final de Ingeniería de Sistemas (2027)
      { x: L + W * 0.62, y: eT + eH * 0.93 },
      { x: L + W * 0.84, y: eT + eH * 0.99 },
      { x: L + W * 0.38, y: eT + eH + 14 },
      { x: outerLeft, y: eT + eH + 26 }
    );
  }

  // 6. PROYECTOS — bordea por el margen izquierdo y hace una onda suave hacia el margen izquierdo de Contacto
  if (proj) {
    const pT = proj.top;
    const pH = proj.height;
    pts.push(
      { x: outerLeft - 4, y: pT + pH * 0.3 },
      { x: outerLeft + 14, y: pT + pH * 0.74 },
      { x: L + W * 0.36, y: pT + pH * 0.97 },
      { x: outerLeft + 6, y: pT + pH + 26 }
    );
  }

  // 7. CONTACT ME — baja por el margen izquierdo, entra suave y termina dibujando la línea de la firma
  if (contact) {
    const cT = contact.top;
    const cH = contact.height;
    if (signature) {
      const sigStartX = signature.left + 4;
      const sigStartY = signature.top + 18;
      pts.push(
        { x: outerLeft - 4, y: cT + cH * 0.28 },
        { x: outerLeft + 10, y: cT + cH * CLOSING_START_RATIO },
        { x: Math.max(L + 24, sigStartX - 180), y: sigStartY + 30 },
        { x: sigStartX - 58, y: sigStartY + 14 },
        { x: sigStartX, y: sigStartY }
      );
      signatureStroke = buildSignatureStroke(signature.left, signature.top);
    } else {
      pts.push(
        { x: outerLeft - 4, y: cT + cH * 0.35 },
        { x: L + W * 0.56, y: cT + cH * 0.88 }
      );
    }
  }

  return {
    d: pointsToSmoothPath(pts, 0.46) + signatureStroke,
    docW,
    docH,
    closingY: contact ? contact.top + contact.height * CLOSING_START_RATIO : docH,
  };
}

export function initPinkTrail(
  svg: SVGSVGElement,
  onTipUpdate?: (tip: TrailTipState) => void,
  contactOverlaySvg?: SVGSVGElement | null
): () => void {
  const pathEl = svg.querySelector<SVGPathElement>('[data-pink-trail-path]');
  const glowEl = svg.querySelector<SVGPathElement>('[data-pink-trail-glow]');
  if (!pathEl || !glowEl) return () => {};

  const topPathEl = contactOverlaySvg?.querySelector<SVGPathElement>('[data-pink-trail-path]') ?? null;
  const topGlowEl = contactOverlaySvg?.querySelector<SVGPathElement>('[data-pink-trail-glow]') ?? null;

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  let totalLength = 1;
  let samples: ArcSample[] = [];
  let minY = 0;
  let maxY = 1;
  let closingLen = 0;
  let closingY = 0;
  let closingScroll = 1;

  let currentLen = 0;
  let targetLen = 0;
  let lastLen = 0;
  let rafId: number | null = null;
  let destroyed = false;
  let resizeTimer: number | null = null;

  function rebuildGeometry() {
    // Evitar que las propias capas SVG inflen scrollHeight al recalcular tras cargar fuentes o redimensionar
    svg.style.height = '0px';
    if (contactOverlaySvg) contactOverlaySvg.style.height = '0px';

    const { d, docW, docH, closingY: closingStartY } = buildPortfolioPoints();
    svg.setAttribute('viewBox', `0 0 ${docW} ${docH}`);
    svg.style.height = `${docH}px`;

    pathEl!.setAttribute('d', d);
    glowEl!.setAttribute('d', d);

    totalLength = Math.max(1, pathEl!.getTotalLength());
    pathEl!.style.strokeDasharray = `${totalLength}`;
    glowEl!.style.strokeDasharray = `${totalLength}`;

    if (contactOverlaySvg && topPathEl && topGlowEl) {
      contactOverlaySvg.setAttribute('viewBox', `0 0 ${docW} ${docH}`);
      contactOverlaySvg.style.height = `${docH}px`;
      topPathEl.setAttribute('d', d);
      topGlowEl.setAttribute('d', d);
      topPathEl.style.strokeDasharray = `${totalLength}`;
      topGlowEl.style.strokeDasharray = `${totalLength}`;

      const contactPanel = getLayoutRect('#contact .sketch-panel-accent') ?? getLayoutRect('#contact');
      if (contactPanel) {
        contactOverlaySvg.style.clipPath = `inset(${Math.max(0, Math.floor(contactPanel.top))}px 0px 0px 0px)`;
      } else {
        contactOverlaySvg.style.clipPath = 'inset(100% 0px 0px 0px)';
      }
    }

    const SAMPLE_COUNT = 900;
    samples = [];
    let runningMaxY = -Infinity;
    for (let i = 0; i <= SAMPLE_COUNT; i++) {
      const len = (i / SAMPLE_COUNT) * totalLength;
      const pt = pathEl!.getPointAtLength(len);
      if (pt.y > runningMaxY) runningMaxY = pt.y;
      samples.push({
        len,
        x: pt.x,
        y: pt.y,
        monoY: runningMaxY,
      });
    }

    minY = samples[0]?.monoY ?? 0;
    maxY = samples[samples.length - 1]?.monoY ?? docH;
    measureClosing(closingStartY);

    if (reducedMotion.matches) {
      pathEl!.style.strokeDashoffset = '0';
      glowEl!.style.strokeDashoffset = '0';
      if (topPathEl && topGlowEl) {
        topPathEl.style.strokeDashoffset = '0';
        topGlowEl.style.strokeDashoffset = '0';
      }
      return;
    }

    targetLen = computeTargetLength();
    currentLen = targetLen;
    applyLength(currentLen, 0);
  }

  /**
   * Calcula cuánto scroll dura el cierre (bajada final + línea de la firma): el máximo posible
   * sin que la punta quede por debajo de CLOSING_MAX_SCREEN_Y en ningún momento.
   */
  function measureClosing(startY: number) {
    const vh = window.innerHeight || 1;
    const endScroll = getEndScroll(vh);
    const first = samples.find((sample) => sample.monoY >= startY) ?? samples[samples.length - 1];
    closingLen = first.len;
    closingY = first.monoY;

    const span = totalLength - closingLen;
    let scroll = vh * 0.6;
    for (const sample of samples) {
      const remaining = span > 0 ? (totalLength - sample.len) / span : 0;
      if (sample.len < closingLen || remaining < 0.02) continue;
      scroll = Math.min(scroll, (vh * CLOSING_MAX_SCREEN_Y - (sample.y - endScroll)) / remaining);
    }
    closingScroll = Math.max(80, scroll);
  }

  function getEndScroll(vh: number): number {
    return Math.max(1, document.documentElement.scrollHeight - vh - CLOSING_END_MARGIN_PX);
  }

  function lengthAtY(focusY: number): number {
    if (focusY <= minY) return 0;
    if (focusY >= maxY) return totalLength;

    let lo = 0;
    let hi = samples.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (samples[mid].monoY < focusY) {
        lo = mid + 1;
      } else {
        hi = mid;
      }
    }

    const prev = samples[Math.max(0, lo - 1)];
    const curr = samples[lo];
    const span = Math.max(0.001, curr.monoY - prev.monoY);
    const frac = clamp((focusY - prev.monoY) / span, 0, 1);
    return prev.len + (curr.len - prev.len) * frac;
  }

  function computeTargetLength(): number {
    if (samples.length < 2) return 0;
    const vh = window.innerHeight || 1;
    const scrollY = window.scrollY;
    const endScroll = getEndScroll(vh);

    if (scrollY >= endScroll) return totalLength;
    if (scrollY / endScroll < 0.008) return lengthAtY(minY + 14);

    // Cierre: la bajada final y la línea de la firma avanzan con los últimos píxeles del scroll,
    // de modo que el trazo se completa justo al llegar al final de la página.
    const closingStart = endScroll - closingScroll;
    if (scrollY >= closingStart) {
      const progress = clamp((scrollY - closingStart) / closingScroll, 0, 1);
      return closingLen + (totalLength - closingLen) * progress;
    }

    // Mantiene el punto activo del bolígrafo en el TERCIO SUPERIOR de la pantalla (21%–32%),
    // dejando siempre libre la zona media/inferior donde el usuario está leyendo.
    const driftStart = Math.max(1, closingStart - vh * 1.1);
    const upperY = vh * (0.21 + clamp(scrollY / driftStart, 0, 1) * 0.11);
    if (scrollY < driftStart) return Math.min(closingLen, lengthAtY(scrollY + upperY));

    // Antes del cierre la punta baja con suavidad hasta la altura en la que este empieza.
    const drift = clamp((scrollY - driftStart) / Math.max(1, closingStart - driftStart), 0, 1);
    const eased = drift * drift * (3 - 2 * drift);
    const closingScreenY = closingY - closingStart;
    return Math.min(closingLen, lengthAtY(scrollY + upperY + (closingScreenY - upperY) * eased));
  }

  function applyLength(len: number, speed: number) {
    const clampedLen = clamp(len, 0, totalLength);
    const offset = `${totalLength - clampedLen}`;
    pathEl!.style.strokeDashoffset = offset;
    glowEl!.style.strokeDashoffset = offset;
    if (topPathEl && topGlowEl) {
      topPathEl.style.strokeDashoffset = offset;
      topGlowEl.style.strokeDashoffset = offset;
    }

    const pt = pathEl!.getPointAtLength(clampedLen);
    const ptPrev = pathEl!.getPointAtLength(Math.max(0, clampedLen - 6));
    const angle = Math.atan2(pt.y - ptPrev.y, pt.x - ptPrev.x);

    onTipUpdate?.({
      x: pt.x - window.scrollX,
      y: pt.y - window.scrollY,
      writing: Math.abs(speed) > 0.45,
      velocity: clamp(speed * 0.06, -3.5, 3.5),
      angle,
    });
  }

  function animate() {
    if (destroyed) return;
    rafId = requestAnimationFrame(animate);

    if (reducedMotion.matches || document.hidden) return;

    targetLen = computeTargetLength();
    const diff = targetLen - currentLen;
    currentLen += diff * 0.28;

    const speed = currentLen - lastLen;
    lastLen = currentLen;

    applyLength(currentLen, speed);
  }

  function handleResize() {
    if (resizeTimer !== null) window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      rebuildGeometry();
    }, 120);
  }

  document.fonts?.ready.then(() => {
    if (!destroyed) rebuildGeometry();
  });

  window.addEventListener('resize', handleResize, { passive: true });
  reducedMotion.addEventListener('change', rebuildGeometry);

  rebuildGeometry();
  rafId = requestAnimationFrame(animate);

  return () => {
    destroyed = true;
    if (rafId !== null) cancelAnimationFrame(rafId);
    if (resizeTimer !== null) window.clearTimeout(resizeTimer);
    window.removeEventListener('resize', handleResize);
    reducedMotion.removeEventListener('change', rebuildGeometry);
  };
}
