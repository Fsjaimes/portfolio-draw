interface TrackedPath {
  el: SVGGeometryElement;
  length: number;
  startRatio: number;
  endRatio: number;
}

interface TrackedReveal {
  el: HTMLElement;
  startRatio: number;
  endRatio: number;
}

function clamp(v: number, min = 0, max = 1): number {
  return Math.min(max, Math.max(min, v));
}

function easeOutCubic(v: number): number {
  const c = clamp(v, 0, 1);
  return 1 - Math.pow(1 - c, 3);
}

export function initScrollWriter(): () => void {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  const paths: TrackedPath[] = Array.from(
    document.querySelectorAll<SVGGeometryElement>('[data-draw-path]')
  ).map((el) => {
    const length = Math.max(1, el.getTotalLength());
    el.style.strokeDasharray = `${length}`;
    const startRatio = Number(el.dataset.start ?? '0.92');
    const endRatio = Number(el.dataset.end ?? '0.42');
    return { el, length, startRatio, endRatio };
  });

  const reveals: TrackedReveal[] = [
    ...Array.from(document.querySelectorAll<HTMLElement>('[data-ink-write]')).map((el) => ({
      el,
      startRatio: Number(el.dataset.start ?? '0.96'),
      endRatio: Number(el.dataset.end ?? '0.58'),
    })),
    ...Array.from(document.querySelectorAll<HTMLElement>('[data-ink-block]')).map((el) => ({
      el,
      startRatio: Number(el.dataset.start ?? '0.98'),
      endRatio: Number(el.dataset.end ?? '0.64'),
    })),
  ];

  const scrollSections = Array.from(
    document.querySelectorAll<HTMLElement>('section.scroll-section')
  );

  const navLinks = Array.from(
    document.querySelectorAll<HTMLAnchorElement>('[data-nav-link]')
  );
  const sections = Array.from(
    document.querySelectorAll<HTMLElement>('section[data-section-id]')
  );

  let rafPending = false;

  function revealAllImmediately() {
    for (const item of paths) {
      item.el.style.strokeDashoffset = '0';
    }
    for (const item of reveals) {
      item.el.style.setProperty('--write-p', '1');
    }
    for (const sec of scrollSections) {
      sec.style.setProperty('--section-p', '1');
    }
    document.documentElement.style.setProperty('--scroll-progress', '1');
  }

  function updateActiveNav() {
    const markerY = window.innerHeight * 0.36;
    let activeId = sections[0]?.dataset.sectionId ?? '';
    for (const sec of sections) {
      const rect = sec.getBoundingClientRect();
      if (rect.top <= markerY) {
        activeId = sec.dataset.sectionId ?? activeId;
      }
    }
    for (const link of navLinks) {
      const isActive = link.dataset.navLink === activeId;
      link.setAttribute('aria-current', isActive ? 'true' : 'false');
      link.classList.toggle('is-active', isActive);
    }
  }

  function updateFrame() {
    rafPending = false;
    const vh = window.innerHeight || 1;
    const docHeight = Math.max(1, document.documentElement.scrollHeight - vh);
    const scrollProgress = clamp(window.scrollY / docHeight, 0, 1);

    document.documentElement.style.setProperty('--scroll-progress', scrollProgress.toFixed(4));
    updateActiveNav();

    if (reducedMotion.matches) {
      revealAllImmediately();
      return;
    }

    // 1. Secciones enteras emergiendo suavemente desde abajo
    for (const sec of scrollSections) {
      const rect = sec.getBoundingClientRect();
      const startY = vh * 0.98;
      const endY = vh * 0.56;
      const raw = clamp((startY - rect.top) / Math.max(1, startY - endY), 0, 1);
      sec.style.setProperty('--section-p', easeOutCubic(raw).toFixed(4));
    }

    // 2. Trazos SVG internos de cada sección
    for (const item of paths) {
      const rect = item.el.getBoundingClientRect();
      const pageTop = rect.top + window.scrollY;
      let rawProgress: number;
      if (pageTop < vh * 0.8 && window.scrollY < 40) {
        rawProgress = 1;
      } else {
        const startY = vh * item.startRatio;
        const endY = vh * item.endRatio;
        rawProgress = clamp((startY - rect.top) / Math.max(1, startY - endY), 0, 1);
      }
      const eased = easeOutCubic(rawProgress);
      item.el.style.strokeDashoffset = `${item.length * (1 - eased)}`;
    }

    // 3. Títulos y bloques apareciendo desde abajo progresivamente
    for (const item of reveals) {
      const rect = item.el.getBoundingClientRect();
      const pageTop = rect.top + window.scrollY;
      let rawProgress: number;
      if (pageTop < vh * 0.8 && window.scrollY < 40) {
        rawProgress = 1;
      } else {
        const startY = vh * item.startRatio;
        const endY = vh * item.endRatio;
        rawProgress = clamp((startY - rect.top) / Math.max(1, startY - endY), 0, 1);
      }
      item.el.style.setProperty('--write-p', easeOutCubic(rawProgress).toFixed(4));
    }
  }

  function scheduleUpdate() {
    if (!rafPending) {
      rafPending = true;
      requestAnimationFrame(updateFrame);
    }
  }

  function onReducedMotionChange() {
    if (reducedMotion.matches) {
      revealAllImmediately();
    } else {
      scheduleUpdate();
    }
  }

  window.addEventListener('scroll', scheduleUpdate, { passive: true });
  window.addEventListener('resize', scheduleUpdate, { passive: true });
  reducedMotion.addEventListener('change', onReducedMotionChange);

  updateFrame();

  return () => {
    window.removeEventListener('scroll', scheduleUpdate);
    window.removeEventListener('resize', scheduleUpdate);
    reducedMotion.removeEventListener('change', onReducedMotionChange);
  };
}
