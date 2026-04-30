/**
 * useFlipAnimation
 * FLIP (First, Last, Invert, Play) animation composable
 *
 * Records element positions before a DOM change, then animates
 * them smoothly to their new positions using CSS transforms.
 *
 * Usage:
 *   const { recordPositions, animateToNewPositions } = useFlipAnimation()
 *   recordPositions('.sidebar-item')   // capture "First" positions
 *   /* ... trigger DOM update ... *​/
 *   animateToNewPositions('.sidebar-item')  // compute "Last", invert & play
 */
import { ref, nextTick } from 'vue'

/**
 * Animate a child list with FLIP technique.
 * @param {string} selector - CSS selector for the elements to track
 * @param {object} options
 * @param {number} options.duration - animation duration in ms (default 300)
 * @param {string} options.easing - CSS easing function (default MD3 emphasis)
 * @param {number} options.stagger - stagger delay per item in ms (default 30)
 * @param {string} options.container - optional container selector to scope queries
 */
export function useFlipAnimation(options = {}) {
  const {
    duration = 300,
    easing = 'cubic-bezier(0.2, 0, 0, 1)',
    stagger = 30,
  } = options

  // Maps element identity (data-flip-id or key) → bounding rect
  let firstPositions = new Map()

  /**
   * Capture current positions of matched elements.
   * Elements need a unique identity: data-flip-id, or falls back to textContent hash.
   */
  function recordPositions(containerEl, selector) {
    firstPositions = new Map()
    if (!containerEl) return
    const els = containerEl.querySelectorAll(selector)
    els.forEach(el => {
      const id = el.dataset.flipId || el.textContent.trim()
      const rect = el.getBoundingClientRect()
      firstPositions.set(id, { x: rect.left, y: rect.top, w: rect.width, h: rect.height })
    })
  }

  /**
   * After a DOM update, animate elements from their old positions to new ones.
   * Elements that moved get a smooth translate; new elements fade in; removed ones are gone.
   */
  async function animateToNewPositions(containerEl, selector) {
    if (!containerEl || firstPositions.size === 0) return

    await nextTick()

    const els = containerEl.querySelectorAll(selector)
    const animations = []

    els.forEach((el, i) => {
      const id = el.dataset.flipId || el.textContent.trim()
      const last = el.getBoundingClientRect()
      const first = firstPositions.get(id)

      if (!first) {
        // New element — fade in
        el.animate([
          { opacity: 0, transform: 'translateY(8px) scale(0.96)' },
          { opacity: 1, transform: 'translateY(0) scale(1)' },
        ], {
          duration,
          easing,
          delay: i * stagger,
          fill: 'forwards',
        })
        return
      }

      const dx = first.x - last.left
      const dy = first.y - last.top

      // Only animate if position actually changed
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return

      const anim = el.animate([
        { transform: `translate(${dx}px, ${dy}px)` },
        { transform: 'translate(0, 0)' },
      ], {
        duration,
        easing,
        delay: i * stagger,
        fill: 'forwards',
      })
      animations.push(anim)
    })

    // Clear stored positions after animation kicks off
    firstPositions = new Map()

    return animations
  }

  /**
   * Convenience: record → trigger change → animate.
   * @param {Function} changeFn - the function that triggers the DOM change (e.g. array sort, filter)
   */
  async function flip(containerEl, selector, changeFn) {
    recordPositions(containerEl, selector)
    changeFn()
    await animateToNewPositions(containerEl, selector)
  }

  return { recordPositions, animateToNewPositions, flip }
}
