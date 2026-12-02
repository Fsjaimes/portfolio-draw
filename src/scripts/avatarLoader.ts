export interface AvatarLoaderOptions {
  root: HTMLElement;
  autoDismiss?: boolean;
  onDismiss?: () => void;
}

const DRAW_DURATION_MS = 1550;
const NAME_START_MS = 180;
const NAME_DURATION_MS = 1200;
const SUB_START_MS = 1150;
const SUB_DURATION_MS = 480;
const FILL_START_MS = 1850;
const FILL_DURATION_MS = 520;
const BAND_START_MS = 2780;
const BAND_DURATION_MS = 260;
const OPEN_START_MS = 2920;
const OPEN_DURATION_MS = 1080;
const OPEN_END_MS = OPEN_START_MS + OPEN_DURATION_MS;
const CYCLE_MS = OPEN_END_MS + 650;

function clamp(v: number, min = 0, max = 1): number {
  return Math.min(max, Math.max(min, v));
}

function easeCosine(v: number): number {
  return 0.5 - 0.5 * Math.cos(Math.PI * clamp(v, 0, 1));
}

// Smooth physical hardcover opening curve: gentle lift, decisive swing open
function easeBookOpen(v: number): number {
  const t = clamp(v, 0, 1);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

interface DrawItem {
  el: SVGGeometryElement;
  length: number;
  delay: number;
}

export function initAvatarLoader(options: AvatarLoaderOptions) {
  const { root, autoDismiss = true, onDismiss } = options;

  const outlineGroup = root.querySelector<SVGGElement>('[data-outline-group]');
  const filledGroup = root.querySelector<SVGGElement>('[data-filled-group]');
  const lockupGroup = root.querySelector<HTMLElement>('[data-lockup-group]');
  const nameEl = root.querySelector<HTMLElement>('[data-cover-name]');
  const subEl = root.querySelector<HTMLElement>('[data-cover-sub]');
  const rasterImg = root.querySelector<SVGImageElement>('[data-avatar-raster]');
  const toggleBtn = root.querySelector<HTMLButtonElement>('[data-loader-toggle]');
  const replayBtn = root.querySelector<HTMLButtonElement>('[data-loader-replay]');
  const enterBtn = root.querySelector<HTMLButtonElement>('[data-loader-enter]');

  if (!outlineGroup || !filledGroup || !lockupGroup) {
    return () => {};
  }

  // Track both portrait contour strokes AND the handwritten underline strokes
  const drawPaths: DrawItem[] = Array.from(
    root.querySelectorAll<SVGGeometryElement>('[data-stroke-path]')
  ).map((el) => {
    const length = Math.max(1, el.getTotalLength());
    const delay = Number(el.dataset.delay ?? '0');
    el.style.strokeDasharray = `${length}`;
    el.style.strokeDashoffset = `${length}`;
    return { el, length, delay };
  });

  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

  let rafId: number | null = null;
  let lastFrameTs: number | null = null;
  let elapsedMs = 0;
  let userPaused = false;
  let dismissed = false;
  let rasterFailed = false;
  let started = false;
  let shouldAutoDismiss = autoDismiss;
  let reducedMotionTimer: number | null = null;

  function setToggleState(paused: boolean) {
    if (!toggleBtn) return;
    toggleBtn.setAttribute('aria-pressed', String(paused));
    toggleBtn.textContent = paused ? 'Reanudar' : 'Pausar';
  }

  function applyStaticReducedMotion() {
    for (const item of drawPaths) {
      item.el.style.strokeDashoffset = '0';
    }
    if (rasterFailed) {
      outlineGroup!.style.opacity = '1';
      filledGroup!.style.opacity = '0';
    } else {
      outlineGroup!.style.opacity = '0';
      filledGroup!.style.opacity = '1';
    }
    if (nameEl) nameEl.style.clipPath = 'inset(0 0% 0 0)';
    if (subEl) subEl.style.opacity = '1';
    root.style.setProperty('--band-p', '0');
    root.style.setProperty('--open-p', '0');
    root.style.opacity = '1';
    if (toggleBtn) toggleBtn.disabled = true;
    if (replayBtn) replayBtn.disabled = true;
  }

  function applyFrame(t: number) {
    // 1. DRAW phase: portrait contours + double underline on the paper scrap
    for (const item of drawPaths) {
      const progress = clamp((t - item.delay) / DRAW_DURATION_MS, 0, 1);
      const eased = easeCosine(progress);
      item.el.style.strokeDashoffset = `${item.length * (1 - eased)}`;
    }

    // 2. Write-on reveal of "Frank Jaimes" in Caveat + subtitle
    if (nameEl) {
      const nameP = easeCosine((t - NAME_START_MS) / NAME_DURATION_MS);
      nameEl.style.clipPath = `inset(0 ${((1 - nameP) * 100).toFixed(2)}% 0 0)`;
    }
    if (subEl) {
      const subP = easeCosine((t - SUB_START_MS) / SUB_DURATION_MS);
      subEl.style.opacity = subP.toFixed(4);
    }

    // 3. FILL crossfade phase for the portrait
    const fillProgress = easeCosine((t - FILL_START_MS) / FILL_DURATION_MS);
    if (rasterFailed) {
      outlineGroup!.style.opacity = '1';
      filledGroup!.style.opacity = '0';
    } else {
      outlineGroup!.style.opacity = `${1 - fillProgress}`;
      filledGroup!.style.opacity = `${fillProgress}`;
    }

    // 4. Slip elastic band off the right edge just before opening
    const bandProgress = easeCosine((t - BAND_START_MS) / BAND_DURATION_MS);
    root.style.setProperty('--band-p', bandProgress.toFixed(4));

    // 5. Open the hardcover notebook around its left spine revealing the live portfolio underneath
    const openProgress = easeBookOpen((t - OPEN_START_MS) / OPEN_DURATION_MS);
    root.style.setProperty('--open-p', openProgress.toFixed(4));

    if (shouldAutoDismiss && openProgress > 0.85) {
      const tailFade = clamp((openProgress - 0.85) / 0.15, 0, 1);
      root.style.opacity = `${1 - tailFade}`;
    } else {
      root.style.opacity = '1';
    }
  }

  function stopLoop() {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    lastFrameTs = null;
  }

  function dismiss() {
    if (dismissed) return;
    dismissed = true;
    stopLoop();
    if (reducedMotionTimer !== null) {
      window.clearTimeout(reducedMotionTimer);
      reducedMotionTimer = null;
    }
    root.classList.add('is-hidden');
    root.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('loader-active');
    onDismiss?.();
  }

  function tick(ts: number) {
    if (dismissed || userPaused || document.hidden || reducedMotionQuery.matches) {
      lastFrameTs = null;
      rafId = null;
      return;
    }

    if (lastFrameTs === null) {
      lastFrameTs = ts;
    }

    const dt = Math.min(ts - lastFrameTs, 64);
    lastFrameTs = ts;
    elapsedMs += dt;

    if (shouldAutoDismiss && elapsedMs >= OPEN_END_MS) {
      applyFrame(OPEN_END_MS);
      dismiss();
      return;
    }

    if (!shouldAutoDismiss && elapsedMs >= CYCLE_MS) {
      elapsedMs = elapsedMs % CYCLE_MS;
    }

    applyFrame(elapsedMs);
    rafId = requestAnimationFrame(tick);
  }

  function startLoop() {
    if (dismissed || userPaused || document.hidden || reducedMotionQuery.matches) {
      return;
    }
    if (rafId === null) {
      lastFrameTs = null;
      rafId = requestAnimationFrame(tick);
    }
  }

  function replay(keepAutoDismiss = false) {
    dismissed = false;
    shouldAutoDismiss = keepAutoDismiss;
    userPaused = false;
    elapsedMs = 0;
    root.classList.remove('is-hidden');
    root.setAttribute('aria-hidden', 'false');
    root.style.opacity = '1';
    root.style.setProperty('--band-p', '0');
    root.style.setProperty('--open-p', '0');
    document.body.classList.add('loader-active');
    setToggleState(false);

    if (reducedMotionQuery.matches) {
      applyStaticReducedMotion();
      return;
    }

    if (toggleBtn) toggleBtn.disabled = false;
    if (replayBtn) replayBtn.disabled = false;
    applyFrame(0);
    startLoop();
  }

  function handleVisibilityChange() {
    if (document.hidden) {
      stopLoop();
    } else if (started && !dismissed && !userPaused && !reducedMotionQuery.matches) {
      startLoop();
    }
  }

  function handleReducedMotionChange() {
    if (reducedMotionQuery.matches) {
      stopLoop();
      applyStaticReducedMotion();
    } else if (!dismissed) {
      if (toggleBtn) toggleBtn.disabled = false;
      if (replayBtn) replayBtn.disabled = false;
      applyFrame(elapsedMs);
      if (!userPaused) startLoop();
    }
  }

  function handleToggleClick() {
    if (reducedMotionQuery.matches) return;
    userPaused = !userPaused;
    setToggleState(userPaused);
    if (userPaused) {
      stopLoop();
    } else {
      // Al reanudar, permitir que la portada termine de abrirse y cierre la intro limpiamente
      shouldAutoDismiss = true;
      startLoop();
    }
  }

  function handleReplayClick() {
    if (reducedMotionQuery.matches) return;
    replay(true);
  }

  function handleEnterClick() {
    if (reducedMotionQuery.matches || elapsedMs >= BAND_START_MS) {
      dismiss();
      return;
    }
    userPaused = false;
    shouldAutoDismiss = true;
    setToggleState(false);
    elapsedMs = BAND_START_MS;
    applyFrame(elapsedMs);
    startLoop();
  }

  function handleKeyDown(event: KeyboardEvent) {
    if (event.key === 'Escape' && !dismissed) {
      dismiss();
    }
  }

  function handlePageHide() {
    stopLoop();
  }

  function handlePageShow() {
    if (started && !dismissed && !userPaused && !reducedMotionQuery.matches) {
      startLoop();
    }
  }

  function handleExternalReplay() {
    replay(true);
  }

  toggleBtn?.addEventListener('click', handleToggleClick);
  replayBtn?.addEventListener('click', handleReplayClick);
  enterBtn?.addEventListener('click', handleEnterClick);
  document.addEventListener('visibilitychange', handleVisibilityChange);
  document.addEventListener('keydown', handleKeyDown);
  window.addEventListener('pagehide', handlePageHide);
  window.addEventListener('pageshow', handlePageShow);
  window.addEventListener('portfolio:replay-loader', handleExternalReplay);
  reducedMotionQuery.addEventListener('change', handleReducedMotionChange);

  const src = rasterImg?.getAttribute('href') ?? '/images/avatar.jpg';
  const preloader = new Image();
  preloader.src = src;

  const begin = () => {
    started = true;
    if (reducedMotionQuery.matches) {
      applyStaticReducedMotion();
      if (shouldAutoDismiss) {
        reducedMotionTimer = window.setTimeout(() => dismiss(), 900);
      }
      return;
    }
    applyFrame(0);
    startLoop();
  };

  preloader
    .decode()
    .then(() => {
      rasterFailed = false;
      begin();
    })
    .catch(() => {
      rasterFailed = true;
      begin();
    });

  return () => {
    stopLoop();
    if (reducedMotionTimer !== null) {
      window.clearTimeout(reducedMotionTimer);
    }
    toggleBtn?.removeEventListener('click', handleToggleClick);
    replayBtn?.removeEventListener('click', handleReplayClick);
    enterBtn?.removeEventListener('click', handleEnterClick);
    document.removeEventListener('visibilitychange', handleVisibilityChange);
    document.removeEventListener('keydown', handleKeyDown);
    window.removeEventListener('pagehide', handlePageHide);
    window.removeEventListener('pageshow', handlePageShow);
    window.removeEventListener('portfolio:replay-loader', handleExternalReplay);
    reducedMotionQuery.removeEventListener('change', handleReducedMotionChange);
  };
}
