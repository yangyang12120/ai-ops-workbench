import { onUnmounted } from 'vue'

function canUseTilt() {
  if (typeof window === 'undefined') return false
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false
  return window.matchMedia('(hover: hover) and (pointer: fine)').matches
}

export function useTiltEffect(targetRef, options = {}) {
  const { max = 7, lift = 10, glare = 0.22 } = options
  let cleanup = null

  function reset(el) {
    el.style.setProperty('--tilt-rx', '0deg')
    el.style.setProperty('--tilt-ry', '0deg')
    el.style.setProperty('--tilt-z', '0px')
    el.style.setProperty('--tilt-glare-x', '50%')
    el.style.setProperty('--tilt-glare-y', '50%')
    el.style.setProperty('--tilt-glare-opacity', '0')
  }

  function mount() {
    if (!canUseTilt()) return
    const el = targetRef.value
    if (!el) return

    const handleMove = (event) => {
      const rect = el.getBoundingClientRect()
      const px = (event.clientX - rect.left) / rect.width
      const py = (event.clientY - rect.top) / rect.height
      const rotateY = (px - 0.5) * max * 2
      const rotateX = (0.5 - py) * max * 2

      el.style.setProperty('--tilt-rx', `${rotateX.toFixed(2)}deg`)
      el.style.setProperty('--tilt-ry', `${rotateY.toFixed(2)}deg`)
      el.style.setProperty('--tilt-z', `${lift}px`)
      el.style.setProperty('--tilt-glare-x', `${(px * 100).toFixed(1)}%`)
      el.style.setProperty('--tilt-glare-y', `${(py * 100).toFixed(1)}%`)
      el.style.setProperty('--tilt-glare-opacity', String(glare))
    }

    const handleLeave = () => reset(el)

    reset(el)
    el.addEventListener('pointermove', handleMove)
    el.addEventListener('pointerleave', handleLeave)
    el.addEventListener('pointercancel', handleLeave)

    cleanup = () => {
      el.removeEventListener('pointermove', handleMove)
      el.removeEventListener('pointerleave', handleLeave)
      el.removeEventListener('pointercancel', handleLeave)
      reset(el)
    }
  }

  onUnmounted(() => {
    if (cleanup) cleanup()
  })

  return { mount }
}
