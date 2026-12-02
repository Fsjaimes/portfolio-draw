export interface AvatarLoaderOptions {
  root: HTMLElement;
  autoDismiss?: boolean;
  onDismiss?: () => void;
}

const DRAW_DURATION_MS = 1700;
const FILL_START_MS = 1950;
const FILL_DURATION_MS = 550;
const FADE_START_MS = 3150;
const FADE_DURATION_MS = 450;
const CYCLE_MS = 3700;

function clamp(v: number, min = 0, max = 1): number {
  return Math.min(max, Math.max(min, v));
}

function easeCosine(v: number): number {
  return 0.5 - 0.5 * Math.cos(Math.PI * clamp(v, 0, 1));
}

interface DrawItem {
  el: SVGGeometryElement;
  length: number;
  delay: number;
}

export function initAvatarLoader(options: AvatarLoaderOptions) {
  const { root, autoDismiss = true, onDismiss } = options;

  const svg = root.querySelector<SVGSVGElement>('[data-loader-svg]');
  const outlineGroup = root.querySelector<SVGGElement>('[data-outline-group]');
  const filledGroup = root.querySelector<SVGGElement>('[data-filled-group]');
  const lockupGroup = root.querySelector<SVGGElement>('[data-lockup-group]');
  const rasterImg = root.querySelector<SVGImageElement>('[data-avatar-raster]');
  const toggleBtn = root.querySelector<HTMLButtonElement>('[data-loader-toggle]');
  const replayBtn = root.querySelector<HTMLButtonElement>('[data-loader-replay]');
  const enterBtn = root.querySelector<HTMLButtonElement>('[data-loader-enter]');

  if (!svg || !outlineGroup || !filledGroup || !lockupGroup) {
    return () => {};
  }

  const drawPaths: DrawItem[] = Array.from(
    outlineGroup.querySelectorAll<SVGGeometryElement>('[data-stroke-path]')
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
    lockupGroup!.style.opacity = '1';
    if (toggleBtn) toggleBtn.disabled = true;
    if (replayBtn) replayBtn.disabled = true;
  }

  function applyFrame(t: number) {
    // 1. DRAW phase (0 -> 2650ms + stagger)
    for (const item of drawPaths) {
      const progress = clamp((t - item.delay) / DRAW_DURATION_MS, 0, 1);
      const eased = easeCosine(progress);
      item.el.style.strokeDashoffset = `${item.length * (1 - eased)}`;
    }

    // 2. FILL crossfade phase (3100ms -> 3800ms)
    const fillProgress = easeCosine((t - FILL_START_MS) / FILL_DURATION_MS);
    if (rasterFailed) {
      // Fallback: keep crisp readable outline lockup instead of blanking out
      outlineGroup!.style.opacity = '1';
      filledGroup!.style.opacity = '0';
    } else {
      outlineGroup!.style.opacity = `${1 - fillProgress}`;
      filledGroup!.style.opacity = `${fillProgress}`;
    }

    // 3. HOLD (3800ms -> 4850ms) & FADE (4850ms -> 5500ms)
    const fadeProgress = easeCosine((t - FADE_START_MS) / FADE_DURATION_MS);
    lockupGroup!.style.opacity = `${1 - fadeProgress}`;

    if (shouldAutoDismiss && t >= FADE_START_MS) {
      root.style.opacity = `${1 - fadeProgress}`;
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

    if (shouldAutoDismiss && elapsedMs >= FADE_START_MS + FADE_DURATION_MS) {
      applyFrame(FADE_START_MS + FADE_DURATION_MS);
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
    // Once user interacts with pause, let them inspect without auto-closing
    shouldAutoDismiss = false;
    setToggleState(userPaused);
    if (userPaused) {
      stopLoop();
    } else {
      startLoop();
    }
  }

  function handleReplayClick() {
    if (reducedMotionQuery.matches) return;
    replay(false);
  }

  function handleEnterClick() {
    dismiss();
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

  // Wait for raster avatar decode before starting animation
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
