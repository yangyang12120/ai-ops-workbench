import { onBeforeUnmount, onMounted, ref } from 'vue'
import {
  AmbientLight,
  DirectionalLight,
  PerspectiveCamera,
  Scene,
  SRGBColorSpace,
  WebGLRenderer,
} from 'three'

export function useThreeScene(containerRef, setupScene, options = {}) {
  const isReady = ref(false)
  const isFallback = ref(false)
  const error = ref('')

  let frameId = 0
  let resizeObserver = null
  let cleanupScene = null
  let renderer = null
  let camera = null
  let scene = null
  let lastTime = 0

  const renderFrame = (time = 0) => {
    if (!renderer || !scene || !camera) return
    const delta = lastTime ? Math.min(48, time - lastTime) : 16
    lastTime = time
    cleanupScene?.animate?.(time * 0.001, delta * 0.001)
    renderer.render(scene, camera)
    if (!options.staticFrame && !options.prefersReducedMotion) {
      frameId = window.requestAnimationFrame(renderFrame)
    }
  }

  const resize = () => {
    const el = containerRef.value
    if (!el || !renderer || !camera) return
    const rect = el.getBoundingClientRect()
    const width = Math.max(1, Math.floor(rect.width))
    const height = Math.max(1, Math.floor(rect.height))
    renderer.setSize(width, height, false)
    camera.aspect = width / height
    camera.updateProjectionMatrix()
    cleanupScene?.resize?.({ width, height })
    renderer.render(scene, camera)
  }

  onMounted(async () => {
    const el = containerRef.value
    if (!el || typeof window === 'undefined') return

    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    options.prefersReducedMotion = reduced

    try {
      const rect = el.getBoundingClientRect()
      const width = Math.max(1, Math.floor(rect.width))
      const height = Math.max(1, Math.floor(rect.height || 260))

      renderer = new WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      })
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75))
      renderer.setSize(width, height, false)
      renderer.outputColorSpace = SRGBColorSpace
      el.appendChild(renderer.domElement)

      scene = new Scene()
      camera = new PerspectiveCamera(options.fov || 42, width / height, 0.1, 100)
      camera.position.set(...(options.cameraPosition || [0, 5.5, 9]))
      camera.lookAt(0, 0, 0)

      const ambient = new AmbientLight(0xffffff, options.ambient ?? 1.2)
      scene.add(ambient)
      const key = new DirectionalLight(0xffffff, options.keyLight ?? 1.1)
      key.position.set(5, 8, 6)
      scene.add(key)

      cleanupScene = await setupScene({
        scene,
        camera,
        renderer,
        size: { width, height },
        prefersReducedMotion: reduced,
      })

      resizeObserver = new ResizeObserver(resize)
      resizeObserver.observe(el)
      isReady.value = true
      renderFrame()
    } catch (err) {
      isFallback.value = true
      error.value = err?.message || 'WebGL unavailable'
      cleanup()
    }
  })

  function cleanup() {
    if (frameId) window.cancelAnimationFrame(frameId)
    frameId = 0
    resizeObserver?.disconnect()
    resizeObserver = null
    cleanupScene?.dispose?.()
    cleanupScene = null
    if (renderer) {
      renderer.domElement?.remove()
      renderer.dispose()
    }
    renderer = null
    camera = null
    scene = null
  }

  onBeforeUnmount(cleanup)

  return {
    isReady,
    isFallback,
    error,
  }
}
