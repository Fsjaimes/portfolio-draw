/**
 * Navegación suave para enlaces internos (#anclas) respetando el scroll nativo
 * del navegador/trackpad sin secuestrar el evento wheel (evita inercia descontrolada).
 */
export function initSmoothScroll(): () => void {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  function maxScrollY(): number {
    return Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
  }

  function clampY(y: number): number {
    return Math.min(maxScrollY(), Math.max(0, y));
  }

  function onAnchorClick(event: MouseEvent) {
    const anchor = (event.target as HTMLElement | null)?.closest<HTMLAnchorElement>('a[href^="#"]');
    if (!anchor) return;
    const hash = anchor.getAttribute('href');
    if (!hash || hash === '#') return;
    const targetEl = document.querySelector<HTMLElement>(hash);
    if (!targetEl) return;

    event.preventDefault();
    const headerOffset = 76;
    const destY = clampY(targetEl.getBoundingClientRect().top + window.scrollY - headerOffset);
    history.pushState(null, '', hash);
    window.scrollTo({
      top: destY,
      behavior: reducedMotion.matches ? 'auto' : 'smooth',
    });
  }

  document.addEventListener('click', onAnchorClick);

  return () => {
    document.removeEventListener('click', onAnchorClick);
  };
}
