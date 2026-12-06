import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

let pluginRegistered = false;
let activeContext: gsap.Context | null = null;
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
  if (activeContext) {
    activeContext.revert();
    activeContext = null;
  }
  if (pluginRegistered) {
    ScrollTrigger.getAll().forEach((trigger) => trigger.kill());
  }
}

/**
 * Restrained institutional GSAP + ScrollTrigger choreography for public editorial pages.
 * - Strictly disabled when `prefers-reduced-motion: reduce` is active.
 * - Preserves instant LCP rendering for hero and eager images.
 * - Automatically cleans up & re-initializes across Astro View Transitions.
 */
export function initEditorialMotion(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  destroyEditorialMotion();

  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (prefersReducedMotion) {
    return;
  }

  ensurePluginRegistered();

  const viewportHeight = window.innerHeight || 800;

  activeContext = gsap.context(() => {
    // 1. Subtle hero heading settle (never hides above-the-fold container)
    const heroTitles = document.querySelectorAll<HTMLElement>('[data-hero-title]');
    heroTitles.forEach((title) => {
      gsap.from(title, {
        y: 12,
        opacity: 0.01,
        duration: 0.55,
        ease: 'power2.out',
        clearProps: 'transform,opacity',
      });
    });

    // 2. Scroll-triggered section reveals (below the initial fold only)
    const revealSections = document.querySelectorAll<HTMLElement>('[data-reveal]');
    revealSections.forEach((section) => {
      const rect = section.getBoundingClientRect();
      const isAboveFold = rect.top < viewportHeight * 0.72;
      if (!shouldApplyScrollReveal({ prefersReducedMotion, isAboveFold })) {
        return;
      }

      gsap.from(section, {
        y: 18,
        opacity: 0,
        duration: 0.62,
        ease: 'power2.out',
        clearProps: 'transform,opacity',
        scrollTrigger: {
          trigger: section,
          start: 'top 90%',
          once: true,
        },
      });
    });

    // 3. Staggered editorial card grids
    const staggerContainers = document.querySelectorAll<HTMLElement>('[data-stagger]');
    staggerContainers.forEach((container) => {
      const children = Array.from(container.children).filter(
        (node): node is HTMLElement => node instanceof HTMLElement,
      );
      if (children.length === 0) return;

      const rect = container.getBoundingClientRect();
      const isAboveFold = rect.top < viewportHeight * 0.72;
      if (!shouldApplyScrollReveal({ prefersReducedMotion, isAboveFold })) {
        return;
      }

      gsap.from(children, {
        y: 14,
        opacity: 0,
        duration: 0.5,
        stagger: 0.07,
        ease: 'power2.out',
        clearProps: 'transform,opacity',
        scrollTrigger: {
          trigger: container,
          start: 'top 88%',
          once: true,
        },
      });
    });

    // 4. Restrained scale settle for below-the-fold editorial imagery (never touches eager LCP images)
    const imageWrappers = document.querySelectorAll<HTMLElement>('[data-image-reveal]');
    imageWrappers.forEach((wrapper) => {
      const img = wrapper.querySelector<HTMLImageElement>('img');
      if (!img) return;
      const isEagerLcpImage = img.getAttribute('loading') === 'eager' || img.getAttribute('fetchpriority') === 'high';
      const rect = wrapper.getBoundingClientRect();
      const isAboveFold = rect.top < viewportHeight * 0.72;

      if (!shouldApplyScrollReveal({ prefersReducedMotion, isAboveFold, isEagerLcpImage })) {
        return;
      }

      gsap.from(img, {
        scale: 1.03,
        duration: 0.7,
        ease: 'power2.out',
        clearProps: 'transform',
        scrollTrigger: {
          trigger: wrapper,
          start: 'top 90%',
          once: true,
        },
      });
    });
  });

  if (!lifecycleBound) {
    lifecycleBound = true;
    document.addEventListener('astro:before-swap', () => {
      destroyEditorialMotion();
    });
  }
}
