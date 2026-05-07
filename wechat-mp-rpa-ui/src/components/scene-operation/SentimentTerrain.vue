<script setup>
import { computed, ref, watch } from 'vue'
import {
  BoxGeometry,
  CanvasTexture,
  DoubleSide,
  GridHelper,
  Group,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  Raycaster,
  Sprite,
  SpriteMaterial,
  Vector2,
} from 'three'
import { useThreeScene } from '../../composables/useThreeScene.js'

const props = defineProps({
  data: {
    type: Array,
    default: () => [],
  },
  labels: {
    type: Array,
    default: () => ['一', '二', '三', '四', '五', '六', '日'],
  },
})

const containerRef = ref(null)
const safeData = computed(() => props.data.length ? props.data.map(Number) : [2, 4, 3, 7, 5, 6, 4])
const hoveredPoint = ref(null)
const hoveredIndex = ref(-1)
let sceneApi = null

const disposeObject = (object) => {
  object.geometry?.dispose?.()
  object.material?.map?.dispose?.()
  object.material?.dispose?.()
}

const { isFallback } = useThreeScene(containerRef, ({ scene, camera, prefersReducedMotion, renderer }) => {
  const group = new Group()
  scene.add(group)
  const raycaster = new Raycaster()
  const pointer = new Vector2()

  const grid = new GridHelper(8, 16, 0x7fe8c3, 0xd8f7eb)
  grid.material.transparent = true
  grid.material.opacity = 0.52
  group.add(grid)

  const bars = []
  const labels = []
  const clearHover = () => {
    hoveredIndex.value = -1
    hoveredPoint.value = null
  }

  const updateHover = (event) => {
    if (!renderer?.domElement) return
    const rect = renderer.domElement.getBoundingClientRect()
    const width = Math.max(rect.width, 1)
    const height = Math.max(rect.height, 1)
    pointer.x = ((event.clientX - rect.left) / width) * 2 - 1
    pointer.y = -(((event.clientY - rect.top) / height) * 2 - 1)
    raycaster.setFromCamera(pointer, camera)
    const hit = raycaster.intersectObjects(bars, false)[0]?.object
    if (hit?.userData?.point) {
      hoveredIndex.value = hit.userData.index ?? -1
      hoveredPoint.value = hit.userData.point
    } else {
      clearHover()
    }
  }

  renderer.domElement.addEventListener('pointermove', updateHover, { passive: true })
  renderer.domElement.addEventListener('pointerleave', clearHover)
  renderer.domElement.addEventListener('pointerdown', updateHover)

  const rebuildBars = () => {
    clearHover()
    bars.splice(0).forEach((bar) => {
      group.remove(bar)
      disposeObject(bar)
    })
    labels.splice(0).forEach((sprite) => {
      group.remove(sprite)
      disposeObject(sprite)
    })

    const values = safeData.value
    const max = Math.max(1, ...values)
    const start = -((values.length - 1) * 0.86) / 2
    values.forEach((value, index) => {
      const height = 0.32 + (value / max) * 2.25
      const color = value >= max * 0.8 ? 0x0ecb81 : value >= max * 0.55 ? 0x3b82f6 : 0xf59e0b
      const bar = new Mesh(
        new BoxGeometry(0.42, height, 0.64),
        new MeshStandardMaterial({
          color,
          emissive: color,
          emissiveIntensity: 0.08,
          metalness: 0.08,
          roughness: 0.44,
        }),
      )
      bar.position.set(start + index * 0.86, height / 2, 0)
      bar.userData.index = index
      bar.userData.point = {
        label: props.labels[index] || String(index + 1),
        value,
        level: value >= max * 0.8 ? '高热度' : value >= max * 0.55 ? '升温中' : '待观察',
      }
      group.add(bar)
      bars.push(bar)

      const canvas = document.createElement('canvas')
      canvas.width = 128
      canvas.height = 64
      const ctx = canvas.getContext('2d')
      ctx.fillStyle = '#5e6673'
      ctx.font = '700 24px Microsoft YaHei, sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(props.labels[index] || String(index + 1), 64, 30)
      const sprite = new Sprite(new SpriteMaterial({
        map: new CanvasTexture(canvas),
        transparent: true,
      }))
      sprite.position.set(start + index * 0.86, 0.1, 0.78)
      sprite.scale.set(0.42, 0.22, 1)
      group.add(sprite)
      labels.push(sprite)
    })
  }

  const plane = new Mesh(
    new PlaneGeometry(8.4, 4.2, 18, 8),
    new MeshStandardMaterial({
      color: 0xeafff6,
      transparent: true,
      opacity: 0.34,
      roughness: 0.82,
      side: DoubleSide,
      wireframe: true,
    }),
  )
  plane.rotation.x = -Math.PI / 2
  plane.position.y = 0.02
  group.add(plane)

  rebuildBars()
  group.rotation.x = -0.02
  camera.position.set(0, 4.3, 7.4)
  camera.lookAt(0, 0.9, 0)

  sceneApi = { rebuildBars, bars, grid, plane, group }

  return {
    animate(time) {
      if (!prefersReducedMotion) {
        group.rotation.y = Math.sin(time * 0.16) * 0.11
        grid.rotation.y = time * 0.025
        bars.forEach((bar, index) => {
          bar.position.y += Math.sin(time * 1.2 + index * 0.7) * 0.0012
          const isActive = hoveredIndex.value === index
          bar.scale.set(1, isActive ? 1.12 : 1, isActive ? 1.12 : 1)
          bar.material.emissiveIntensity = isActive ? 0.18 : 0.08
        })
      }
    },
    dispose() {
      renderer.domElement.removeEventListener('pointermove', updateHover)
      renderer.domElement.removeEventListener('pointerleave', clearHover)
      renderer.domElement.removeEventListener('pointerdown', updateHover)
      clearHover()
      scene.traverse((object) => {
        object.geometry?.dispose?.()
        object.material?.map?.dispose?.()
        object.material?.dispose?.()
      })
      sceneApi = null
    },
  }
}, { cameraPosition: [0, 4.3, 7.4], fov: 42 })

watch(safeData, () => {
  sceneApi?.rebuildBars?.()
}, { deep: true })
</script>

<template>
  <div class="sentiment-terrain">
    <div ref="containerRef" class="sentiment-terrain__canvas" />
    <div v-if="!isFallback" class="sentiment-terrain__tooltip">
      <span>{{ hoveredPoint?.label || '悬停柱体查看趋势' }}</span>
      <strong>{{ hoveredPoint ? `${hoveredPoint.value} · ${hoveredPoint.level}` : '本周热度地形' }}</strong>
    </div>
    <div v-if="isFallback" class="sentiment-terrain__fallback">
      <span
        v-for="(value, index) in safeData"
        :key="index"
        class="sentiment-terrain__bar"
        :style="{ height: `${Math.max(18, value * 11)}px` }"
      >
        <i>{{ value }}</i>
        <b>{{ labels[index] || index + 1 }}</b>
      </span>
    </div>
  </div>
</template>

<style scoped>
.sentiment-terrain {
  position: relative;
  height: 190px;
  overflow: hidden;
  border: 1px solid rgba(14, 203, 129, 0.12);
  border-radius: 26px;
  background:
    radial-gradient(circle at 30% 10%, rgba(14, 203, 129, 0.13), transparent 36%),
    linear-gradient(180deg, rgba(255, 255, 255, 0.86), rgba(240, 253, 250, 0.58));
}

.sentiment-terrain__canvas {
  position: absolute;
  inset: 0;
}

.sentiment-terrain__canvas :deep(canvas) {
  display: block;
  width: 100% !important;
  height: 100% !important;
}

.sentiment-terrain__tooltip {
  position: absolute;
  left: 16px;
  bottom: 16px;
  z-index: 3;
  min-width: 150px;
  padding: 10px 12px;
  border: 1px solid rgba(14, 203, 129, 0.18);
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.86);
  box-shadow: 0 16px 28px rgba(14, 203, 129, 0.12);
  backdrop-filter: blur(18px);
  pointer-events: none;
}

.sentiment-terrain__tooltip span,
.sentiment-terrain__tooltip strong {
  display: block;
}

.sentiment-terrain__tooltip span {
  color: rgba(94, 102, 115, 0.74);
  font-size: 11px;
  font-weight: 850;
}

.sentiment-terrain__tooltip strong {
  margin-top: 4px;
  color: #111827;
  font-size: 13px;
  font-weight: 950;
}

.sentiment-terrain__fallback {
  display: flex;
  height: 100%;
  align-items: end;
  justify-content: space-between;
  padding: 28px 16px 28px;
}

.sentiment-terrain__bar {
  position: relative;
  display: grid;
  width: 11%;
  min-width: 30px;
  align-items: end;
  justify-items: center;
  border-radius: 16px 16px 8px 8px;
  background: linear-gradient(180deg, rgba(14, 203, 129, 0.86), rgba(10, 184, 116, 0.34));
}

.sentiment-terrain__bar i,
.sentiment-terrain__bar b {
  position: absolute;
  font-size: 12px;
  font-style: normal;
  font-weight: 900;
}

.sentiment-terrain__bar i {
  top: -24px;
  color: #0f766e;
}

.sentiment-terrain__bar b {
  bottom: -22px;
  color: rgba(94, 102, 115, 0.82);
}
</style>
