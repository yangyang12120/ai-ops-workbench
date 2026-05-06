<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  OrthographicCamera,
  Points,
  PointsMaterial,
  Scene,
  SRGBColorSpace,
  WebGLRenderer,
} from 'three'

const PARTICLE_COUNT = 40
const WORLD_WIDTH = 20
const WORLD_HEIGHT = 12
const REPULSION_RADIUS = 2.8
const REPULSION_STRENGTH = 0.018

const canvasHost = ref(null)
const fallbackDots = Array.from({ length: 14 }, (_, index) => index)
const fallbackRings = Array.from({ length: 4 }, (_, index) => index)
const useFallback = ref(false)

let renderer = null
let scene = null
let camera = null
let points = null
let geometry = null
let material = null
let resizeObserver = null
let frameId = 0
let lastFrame = 0
let reducedMotion = false
let positions = null
let basePositions = null
let velocities = null
const mouse = { x: 999, y: 999, active: false }

function seeded(index, salt) {
  const value = Math.sin(index * 127.1 + salt * 311.7) * 43758.5453123
  return value - Math.floor(value)
}

function initParticleBuffers() {
  positions = new Float32Array(PARTICLE_COUNT * 3)
  basePositions = new Float32Array(PARTICLE_COUNT * 3)
  velocities = new Float32Array(PARTICLE_COUNT * 3)

  for (let index = 0; index < PARTICLE_COUNT; index += 1) {
    const i = index * 3
    const x = (seeded(index, 1) - 0.5) * WORLD_WIDTH
    const y = (seeded(index, 2) - 0.5) * WORLD_HEIGHT
    const z = (seeded(index, 3) - 0.5) * 3
    positions[i] = basePositions[i] = x
    positions[i + 1] = basePositions[i + 1] = y
    positions[i + 2] = basePositions[i + 2] = z
  }
}

function updateMouse(event) {
  const el = canvasHost.value
  if (!el) return
  const rect = el.getBoundingClientRect()
  const nx = (event.clientX - rect.left) / Math.max(rect.width, 1)
  const ny = (event.clientY - rect.top) / Math.max(rect.height, 1)
  mouse.x = (nx - 0.5) * WORLD_WIDTH
  mouse.y = -(ny - 0.5) * WORLD_HEIGHT
  mouse.active = nx >= 0 && nx <= 1 && ny >= 0 && ny <= 1
}

function clearMouse() {
  mouse.active = false
}

function resize() {
  const el = canvasHost.value
  if (!el || !renderer || !camera) return
  const rect = el.getBoundingClientRect()
  const width = Math.max(1, Math.floor(rect.width))
  const height = Math.max(1, Math.floor(rect.height))
  const aspect = width / height
  const halfHeight = WORLD_HEIGHT / 2
  camera.left = -halfHeight * aspect
  camera.right = halfHeight * aspect
  camera.top = halfHeight
  camera.bottom = -halfHeight
  camera.updateProjectionMatrix()
  renderer.setSize(width, height, false)
}

function animate(time = 0) {
  if (!renderer || !scene || !camera || !geometry) return
  const delta = lastFrame ? Math.min(48, time - lastFrame) : 16
  lastFrame = time

  if (!reducedMotion) {
    const positionAttr = geometry.attributes.position
    for (let index = 0; index < PARTICLE_COUNT; index += 1) {
      const i = index * 3
      const drift = time * 0.00035 + index * 0.41
      const returnX = (basePositions[i] - positions[i]) * 0.004
      const returnY = (basePositions[i + 1] - positions[i + 1]) * 0.004
      let pushX = 0
      let pushY = 0

      if (mouse.active) {
        const dx = positions[i] - mouse.x
        const dy = positions[i + 1] - mouse.y
        const dist = Math.max(0.001, Math.hypot(dx, dy))
        if (dist < REPULSION_RADIUS) {
          const force = (1 - dist / REPULSION_RADIUS) * REPULSION_STRENGTH * delta
          pushX = (dx / dist) * force
          pushY = (dy / dist) * force
        }
      }

      velocities[i] = (velocities[i] + returnX + pushX + Math.sin(drift) * 0.0008 * delta) * 0.93
      velocities[i + 1] = (velocities[i + 1] + returnY + pushY + Math.cos(drift * 1.2) * 0.0007 * delta) * 0.93
      positions[i] += velocities[i]
      positions[i + 1] += velocities[i + 1]
      positions[i + 2] = basePositions[i + 2] + Math.sin(drift * 1.7) * 0.18
    }
    positionAttr.needsUpdate = true
    points.rotation.z = Math.sin(time * 0.00012) * 0.018
  }

  renderer.render(scene, camera)
  frameId = window.requestAnimationFrame(animate)
}

function cleanup() {
  if (frameId) window.cancelAnimationFrame(frameId)
  frameId = 0
  window.removeEventListener('mousemove', updateMouse)
  window.removeEventListener('mouseleave', clearMouse)
  resizeObserver?.disconnect()
  resizeObserver = null
  points?.removeFromParent()
  geometry?.dispose()
  material?.dispose()
  renderer?.domElement?.remove()
  renderer?.dispose()
  renderer = null
  scene = null
  camera = null
  points = null
  geometry = null
  material = null
}

onMounted(() => {
  const el = canvasHost.value
  if (!el || typeof window === 'undefined') return

  reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || window.innerWidth < 768
  if (reducedMotion) {
    useFallback.value = true
    return
  }

  try {
    initParticleBuffers()
    scene = new Scene()
    camera = new OrthographicCamera(-10, 10, 6, -6, 0.1, 40)
    camera.position.set(0, 0, 12)
    camera.lookAt(0, 0, 0)

    geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(positions, 3))
    const colors = new Float32Array(PARTICLE_COUNT * 3)
    const green = new Color('#0ecb81')
    const blue = new Color('#60a5fa')
    const white = new Color('#ffffff')
    for (let index = 0; index < PARTICLE_COUNT; index += 1) {
      const i = index * 3
      const color = index % 7 === 0 ? white : index % 3 === 0 ? blue : green
      colors[i] = color.r
      colors[i + 1] = color.g
      colors[i + 2] = color.b
    }
    geometry.setAttribute('color', new BufferAttribute(colors, 3))

    material = new PointsMaterial({
      size: 0.12,
      vertexColors: true,
      transparent: true,
      opacity: 0.76,
      depthWrite: false,
      blending: AdditiveBlending,
    })
    points = new Points(geometry, material)
    scene.add(points)

    renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5))
    renderer.outputColorSpace = SRGBColorSpace
    el.appendChild(renderer.domElement)

    resizeObserver = new ResizeObserver(resize)
    resizeObserver.observe(el)
    window.addEventListener('mousemove', updateMouse, { passive: true })
    window.addEventListener('mouseleave', clearMouse)
    resize()
    animate()
  } catch {
    useFallback.value = true
    cleanup()
  }
})

onBeforeUnmount(cleanup)
</script>

<template>
  <div class="particle-field" aria-hidden="true">
    <div ref="canvasHost" class="particle-field__canvas" />
    <template v-if="useFallback">
      <span
        v-for="particle in fallbackDots"
        :key="particle"
        class="particle-field__dot"
        :style="{
          '--x': `${(particle * 37) % 100}%`,
          '--y': `${(particle * 53) % 100}%`,
          '--delay': `${(particle % 8) * -0.7}s`,
        }"
      />
    </template>
    <span
      v-for="ring in fallbackRings"
      :key="`ring-${ring}`"
      class="particle-field__ring"
      :style="{ '--ring': ring }"
    />
  </div>
</template>

<style scoped>
.particle-field {
  position: absolute;
  inset: 0;
  overflow: hidden;
  border-radius: inherit;
  pointer-events: none;
  transform: translateZ(0);
}

.particle-field__canvas {
  position: absolute;
  inset: 0;
  pointer-events: none;
  opacity: 0.92;
  filter: drop-shadow(0 0 18px rgba(14, 203, 129, 0.18));
}

.particle-field__canvas :deep(canvas) {
  width: 100% !important;
  height: 100% !important;
  display: block;
}

.particle-field__dot {
  position: absolute;
  left: var(--x);
  top: var(--y);
  width: 5px;
  height: 5px;
  border-radius: 999px;
  background: rgba(14, 203, 129, 0.58);
  box-shadow:
    0 0 18px rgba(14, 203, 129, 0.42),
    0 0 34px rgba(59, 130, 246, 0.14);
  opacity: 0.58;
  animation: particle-drift 9s ease-in-out infinite;
  animation-delay: var(--delay);
}

.particle-field__dot:nth-child(3n) {
  width: 3px;
  height: 3px;
  background: rgba(59, 130, 246, 0.5);
}

.particle-field__dot:nth-child(5n) {
  width: 7px;
  height: 7px;
  background: rgba(255, 255, 255, 0.92);
}

.particle-field__ring {
  position: absolute;
  width: calc(180px + var(--ring) * 82px);
  height: calc(180px + var(--ring) * 82px);
  right: calc(-38px + var(--ring) * 24px);
  top: calc(-42px + var(--ring) * 16px);
  border: 1px solid rgba(14, 203, 129, calc(0.2 - var(--ring) * 0.03));
  border-radius: 999px;
  transform: rotateX(68deg) rotateZ(calc(var(--ring) * 18deg));
  animation: orbit-breathe 7s ease-in-out infinite;
  animation-delay: calc(var(--ring) * -0.9s);
}

@keyframes particle-drift {
  0%, 100% {
    transform: translate3d(0, 0, 0) scale(1);
    opacity: 0.28;
  }
  45% {
    transform: translate3d(18px, -24px, 0) scale(1.5);
    opacity: 0.82;
  }
}

@keyframes orbit-breathe {
  0%, 100% {
    opacity: 0.35;
    filter: blur(0);
  }
  50% {
    opacity: 0.75;
    filter: blur(0.4px);
  }
}

@media (max-width: 767px), (prefers-reduced-motion: reduce) {
  .particle-field__canvas {
    display: none;
  }
  .particle-field__dot,
  .particle-field__ring {
    animation: none;
  }
  .particle-field__dot:nth-child(n + 11) {
    display: none;
  }
}
</style>
