import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

let pluginRegistered = false;
let activeContext: gsap.Context | null = null;
let interactionAbortController: AbortController | null = null;
let lifecycleBound = false;

export interface MotionEligibilityInput {
  readonly prefersReducedMotion: boolean;
  readonly isAboveFold?: boolean;
  readonly isEagerLcpImage?: boolean;
}

/**
 * Pure policy helper ensuring animations respect `prefers-reduced-motion`
 * and never hide or delay above-the-fold LCP content.
 */
export function shouldApplyScrollReveal(input: MotionEligibilityInput): boolean {
  if (input.prefersReducedMotion) return false;
  if (input.isEagerLcpImage) return false;
  if (input.isAboveFold) return false;
  return true;
}

function ensurePluginRegistered(): void {
  if (!pluginRegistered) {
    gsap.registerPlugin(ScrollTrigger);
    pluginRegistered = true;
  }
}

export function destroyEditorialMotion(): void {
  interactionAbortController?.abort();
  interactionAbortController = null;

  if (activeContext) {
    activeContext.revert();
    activeContext = null;
  }
  if (pluginRegistered) {
    ScrollTrigger.getAll().forEach((trigger) => trigger.kill());
  }
}

function initHeaderScrollState(signal: AbortSignal): void {
  const header = document.querySelector<HTMLElement>('[data-site-header]');
  if (!header) return;

  const update = () => {
    header.setAttribute('data-scrolled', window.scrollY > 24 ? 'true' : 'false');
  };

  update();
  window.addEventListener('scroll', update, { passive: true, signal });
}

function initOpticalCursorReticle(signal: AbortSignal): void {
  const finePointer = window.matchMedia('(pointer: fine)').matches;
  const reticle = document.querySelector<HTMLElement>('[data-cursor-follower]');
  if (!finePointer || !reticle) return;

  const xTo = gsap.quickTo(reticle, 'x', { duration: 0.28, ease: 'power3.out' });
  const yTo = gsap.quickTo(reticle, 'y', { duration: 0.28, ease: 'power3.out' });

  const setMode = (target: EventTarget | null) => {
    if (!(target instanceof Element)) {
      reticle.setAttribute('data-cursor-mode', 'default');
      return;
    }
    const mediaTarget = target.closest('[data-cursor-media], [data-image-reveal], [data-clip-reveal], video');
    if (mediaTarget) {
      reticle.setAttribute('data-cursor-mode', 'media');
      return;
    }
    const interactiveTarget = target.closest(
      'a, button, summary, [data-magnetic], [data-spotlight-card], [data-practice-row]',
    );
    reticle.setAttribute('data-cursor-mode', interactiveTarget ? 'interactive' : 'default');
  };

  window.addEventListener(
    'pointermove',
    (event) => {
      reticle.setAttribute('data-visible', 'true');
      xTo(event.clientX);
      yTo(event.clientY);
      setMode(event.target);
    },
    { passive: true, signal },
  );

  document.addEventListener(
    'pointerleave',
    () => {
      reticle.setAttribute('data-visible', 'false');
    },
    { passive: true, signal },
  );
}

function initSpotlightCards(signal: AbortSignal): void {
  const finePointer = window.matchMedia('(pointer: fine)').matches;
  if (!finePointer) return;

  const cards = document.querySelectorAll<HTMLElement>('[data-spotlight-card]');
  cards.forEach((card) => {
    let rafId = 0;

    card.addEventListener(
      'pointermove',
      (event) => {
        if (rafId) return;
        const clientX = event.clientX;
        const clientY = event.clientY;
        rafId = window.requestAnimationFrame(() => {
          rafId = 0;
          const rect = card.getBoundingClientRect();
          const x = clientX - rect.left;
          const y = clientY - rect.top;
          card.style.setProperty('--mx', `${x.toFixed(1)}px`);
          card.style.setProperty('--my', `${y.toFixed(1)}px`);

          if (card.dataset.tilt !== 'off') {
            const normX = (x / rect.width - 0.5) * 2;
            const normY = (y / rect.height - 0.5) * 2;
            const rotateY = normX * 2.2;
            const rotateX = -normY * 2.2;
            card.style.transform = `perspective(1100px) rotateX(${rotateX.toFixed(2)}deg) rotateY(${rotateY.toFixed(2)}deg) translateY(-2px)`;
          }
        });
      },
      { passive: true, signal },
    );

    card.addEventListener(
      'pointerleave',
      () => {
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
        if (card.dataset.tilt !== 'off') {
          card.style.transform = '';
        }
      },
      { passive: true, signal },
    );
  });
}

function initMagneticButtons(signal: AbortSignal): void {
  const finePointer = window.matchMedia('(pointer: fine)').matches;
  if (!finePointer) return;

  const targets = document.querySelectorAll<HTMLElement>('[data-magnetic]');
  targets.forEach((el) => {
    const xTo = gsap.quickTo(el, 'x', { duration: 0.25, ease: 'power3.out' });
    const yTo = gsap.quickTo(el, 'y', { duration: 0.25, ease: 'power3.out' });

    el.addEventListener(
      'pointermove',
      (event) => {
        const rect = el.getBoundingClientRect();
        const relX = (event.clientX - (rect.left + rect.width / 2)) / (rect.width / 2);
        const relY = (event.clientY - (rect.top + rect.height / 2)) / (rect.height / 2);
        xTo(Math.max(-6, Math.min(6, relX * 5.5)));
        yTo(Math.max(-6, Math.min(6, relY * 5.5)));
      },
      { passive: true, signal },
    );

    el.addEventListener(
      'pointerleave',
      () => {
        xTo(0);
        yTo(0);
      },
      { passive: true, signal },
    );
  });
}

/**
 * Splits a Persian/Latin heading or statement safely by whitespace words
 * into accessible spans so GSAP can animate sequential clause illumination
 * without mutating semantic ARIA labeling or screen-reader copy.
 */
function prepareWordMaskChildren(el: HTMLElement): HTMLElement[] {
  if (el.dataset.wordsPrepared === 'true') {
    return Array.from(el.querySelectorAll<HTMLElement>('[data-sweep-word]'));
  }

  const rawText = (el.textContent ?? '').trim();
  if (!rawText) return [];

  el.setAttribute('aria-label', rawText);
  el.dataset.wordsPrepared = 'true';
  const words = rawText.split(/\s+/);
  const fragment = document.createDocumentFragment();

  words.forEach((word, index) => {
    const span = document.createElement('span');
    span.dataset.sweepWord = 'true';
    span.setAttribute('aria-hidden', 'true');
    span.style.display = 'inline-block';
    span.textContent = word;
    fragment.appendChild(span);
    if (index < words.length - 1) {
      fragment.appendChild(document.createTextNode(' '));
    }
  });

  el.replaceChildren(fragment);
  return Array.from(el.querySelectorAll<HTMLElement>('[data-sweep-word]'));
}

/**
 * Advanced Architectural GSAP + ScrollTrigger Choreography:
 * - Strictly respects `prefers-reduced-motion: reduce`.
 * - Preserves instant LCP rendering for above-the-fold titles and eager imagery.
 * - Orchestrates scrubbed parallax, clip-path curtain imagery, sequential quote illumination,
 *   SVG stroke drawing, astrolabe scroll rotation, timeline tracks, 3D spotlights, and optical cursor reticle.
 */
export function initEditorialMotion(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  destroyEditorialMotion();

  const controller = new AbortController();
  interactionAbortController = controller;
  initHeaderScrollState(controller.signal);

  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (prefersReducedMotion) {
    return;
  }

  ensurePluginRegistered();

  const viewportHeight = window.innerHeight || 800;

  activeContext = gsap.context(() => {
    // 1. Top reading/scroll progress hairline
    const progressBar = document.querySelector<HTMLElement>('[data-scroll-progress]');
    if (progressBar) {
      gsap.to(progressBar, {
        scaleX: 1,
        ease: 'none',
        scrollTrigger: {
          trigger: document.documentElement,
          start: 'top top',
          end: 'bottom bottom',
          scrub: 0.25,
        },
      });
    }

    // 2. Hero kinetic typography & subtle GPU entrance (zero LCP blocking)
    const heroTitles = document.querySelectorAll<HTMLElement>('[data-hero-title]');
    heroTitles.forEach((title) => {
      gsap.from(title, {
        y: 16,
        duration: 0.65,
        ease: 'power3.out',
        clearProps: 'transform',
      });
    });

    const heroStaggers = document.querySelectorAll<HTMLElement>('[data-hero-stagger]');
    heroStaggers.forEach((group) => {
      const items = Array.from(group.children).filter(
        (node): node is HTMLElement => node instanceof HTMLElement,
      );
      if (items.length === 0) return;

      gsap.from(items, {
        y: 14,
        opacity: 0,
        duration: 0.58,
        stagger: 0.08,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
      });
    });

    // 3. Scroll-scrubbed word-by-word typographic illumination (Manifesto & Quote bands)
    const sweepQuotes = document.querySelectorAll<HTMLElement>('[data-quote-sweep]');
    sweepQuotes.forEach((quoteEl) => {
      const words = prepareWordMaskChildren(quoteEl);
      if (words.length === 0) return;

      gsap.fromTo(
        words,
        { opacity: 0.3, y: 5 },
        {
          opacity: 1,
          y: 0,
          stagger: 0.04,
          ease: 'power2.out',
          clearProps: 'transform',
          scrollTrigger: {
            trigger: quoteEl,
            start: 'top 86%',
            end: 'center 55%',
            scrub: 0.55,
          },
        },
      );
    });

    // 4. Scrubbed multi-layer architectural parallax
    const parallaxLayers = document.querySelectorAll<HTMLElement>('[data-parallax]');
    parallaxLayers.forEach((layer) => {
      const depth = Number.parseFloat(layer.dataset.parallaxDepth ?? '8');
      gsap.to(layer, {
        yPercent: depth,
        ease: 'none',
        scrollTrigger: {
          trigger: layer.closest('section') ?? layer,
          start: 'top bottom',
          end: 'bottom top',
          scrub: 0.6,
        },
      });
    });

    const floatingPanels = document.querySelectorAll<HTMLElement>('[data-parallax-float]');
    floatingPanels.forEach((panel) => {
      gsap.to(panel, {
        y: -22,
        ease: 'none',
        scrollTrigger: {
          trigger: panel.closest('section') ?? panel,
          start: 'top top',
          end: 'bottom top',
          scrub: 0.7,
        },
      });
    });

    // 5. Below-the-fold section kinetic reveal
    const revealSections = document.querySelectorAll<HTMLElement>('[data-reveal]');
    revealSections.forEach((section) => {
      const rect = section.getBoundingClientRect();
      const isAboveFold = rect.top < viewportHeight * 0.78;
      if (!shouldApplyScrollReveal({ prefersReducedMotion, isAboveFold })) {
        return;
      }

      gsap.from(section, {
        y: 22,
        opacity: 0,
        duration: 0.68,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
        scrollTrigger: {
          trigger: section,
          start: 'top 90%',
          once: true,
        },
      });
    });

    // 6. Staggered Bento & Card Waves
    const staggerContainers = document.querySelectorAll<HTMLElement>('[data-stagger]');
    staggerContainers.forEach((container) => {
      const children = Array.from(container.children).filter(
        (node): node is HTMLElement => node instanceof HTMLElement,
      );
      if (children.length === 0) return;

      const rect = container.getBoundingClientRect();
      const isAboveFold = rect.top < viewportHeight * 0.78;
      if (!shouldApplyScrollReveal({ prefersReducedMotion, isAboveFold })) {
        return;
      }

      gsap.from(children, {
        y: 20,
        scale: 0.985,
        opacity: 0,
        duration: 0.58,
        stagger: 0.08,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
        scrollTrigger: {
          trigger: container,
          start: 'top 88%',
          once: true,
        },
      });
    });

    // 7. Architectural Clip-Path Curtain Imagery Reveals (below-the-fold)
    const clipFrames = document.querySelectorAll<HTMLElement>('[data-clip-reveal]');
    clipFrames.forEach((frame) => {
      const img = frame.querySelector<HTMLImageElement>('img');
      const isEagerLcpImage =
        img?.getAttribute('loading') === 'eager' || img?.getAttribute('fetchpriority') === 'high';
      const rect = frame.getBoundingClientRect();
      const isAboveFold = rect.top < viewportHeight * 0.76;

      if (!shouldApplyScrollReveal({ prefersReducedMotion, isAboveFold, isEagerLcpImage })) {
        return;
      }

      gsap.fromTo(
        frame,
        { clipPath: 'inset(7% 4% 7% 4% round 16px)' },
        {
          clipPath: 'inset(0% 0% 0% 0% round 12px)',
          duration: 0.95,
          ease: 'power3.out',
          clearProps: 'clipPath',
          scrollTrigger: {
            trigger: frame,
            start: 'top 88%',
            once: true,
          },
        },
      );

      if (img) {
        gsap.from(img, {
          scale: 1.09,
          duration: 1.05,
          ease: 'power2.out',
          clearProps: 'transform',
          scrollTrigger: {
            trigger: frame,
            start: 'top 88%',
            once: true,
          },
        });
      }
    });

    // 8. Architectural Imagery Depth Settle
    const imageWrappers = document.querySelectorAll<HTMLElement>('[data-image-reveal]');
    imageWrappers.forEach((wrapper) => {
      if (wrapper.hasAttribute('data-clip-reveal')) return;
      const img = wrapper.querySelector<HTMLImageElement>('img');
      if (!img) return;
      const isEagerLcpImage =
        img.getAttribute('loading') === 'eager' || img.getAttribute('fetchpriority') === 'high';
      const rect = wrapper.getBoundingClientRect();
      const isAboveFold = rect.top < viewportHeight * 0.78;

      if (!shouldApplyScrollReveal({ prefersReducedMotion, isAboveFold, isEagerLcpImage })) {
        return;
      }

      gsap.from(img, {
        scale: 1.07,
        duration: 0.95,
        ease: 'power2.out',
        clearProps: 'transform',
        scrollTrigger: {
          trigger: wrapper,
          start: 'top 92%',
          once: true,
        },
      });
    });

    // 9. Bespoke SVG Vector Stroke Drawing
    const svgDrawGroups = document.querySelectorAll<SVGElement>('[data-svg-draw]');
    svgDrawGroups.forEach((svg) => {
      const shapes = svg.querySelectorAll<SVGGeometryElement>(
        'path, circle, rect, line, polyline, polygon',
      );
      shapes.forEach((shape) => {
        if (typeof shape.getTotalLength !== 'function') return;
        const length = shape.getTotalLength();
        if (!Number.isFinite(length) || length <= 0) return;

        gsap.set(shape, {
          strokeDasharray: length,
          strokeDashoffset: length,
        });

        gsap.to(shape, {
          strokeDashoffset: 0,
          duration: 1.15,
          ease: 'power2.inOut',
          clearProps: 'strokeDasharray,strokeDashoffset',
          scrollTrigger: {
            trigger: svg,
            start: 'top 88%',
            once: true,
          },
        });
      });
    });

    // 10. Scrubbed Astrolabe / Architectural Seal Rotation
    const rotatingSvgs = document.querySelectorAll<HTMLElement | SVGElement>('[data-svg-rotate]');
    rotatingSvgs.forEach((el) => {
      const speed = Number.parseFloat(el.getAttribute('data-svg-rotate') ?? '36');
      gsap.to(el, {
        rotation: speed,
        transformOrigin: '50% 50%',
        ease: 'none',
        scrollTrigger: {
          trigger: el.closest('section') ?? el,
          start: 'top bottom',
          end: 'bottom top',
          scrub: 0.8,
        },
      });
    });

    // 11. Scrubbed Process Timeline Connector Track
    const timelineTracks = document.querySelectorAll<HTMLElement>('[data-timeline-track]');
    timelineTracks.forEach((track) => {
      gsap.fromTo(
        track,
        { scaleX: 0 },
        {
          scaleX: 1,
          ease: 'none',
          scrollTrigger: {
            trigger: track.closest('section') ?? track,
            start: 'top 76%',
            end: 'center 48%',
            scrub: 0.45,
          },
        },
      );
    });
  });

  initOpticalCursorReticle(controller.signal);
  initSpotlightCards(controller.signal);
  initMagneticButtons(controller.signal);

  if (!lifecycleBound) {
    lifecycleBound = true;
    document.addEventListener('astro:before-swap', () => {
      destroyEditorialMotion();
    });
  }
}
