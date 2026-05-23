<script setup>
import { computed, ref, watch } from 'vue'
import {
  BoxGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  Raycaster,
  SphereGeometry,
  Vector2,
} from 'three'
import { useThreeScene } from '../../composables/useThreeScene.js'

const props = defineProps({
  segments: {
    type: Array,
    default: () => [],
  },
})

const containerRef = ref(null)
const safeSegments = computed(() => props.segments.length ? props.segments : [
  { label: '客户续费', value: 42, color: 'green' },
  { label: '监测排班', value: 31, color: 'blue' },
  { label: '舆情节点', value: 18, color: 'amber' },
  { label: 'SOP 缺口', value: 9, color: 'rose' },
])

const hoveredSegment = ref(null)
const hoveredIndex = ref(-1)

const colorMap = {
  green: 0x0ecb81,
  blue: 0x3b82f6,
  amber: 0xf59e0b,
  rose: 0xe11d48,
  mint: 0x14b8a6,
}

let sceneApi = null

const disposeObject = (object) => {
  object.traverse?.((child) => {
    child.geometry?.dispose?.()
    child.material?.dispose?.()
  })
  object.geometry?.dispose?.()
  object.material?.dispose?.()
}

const { isFallback } = useThreeScene(containerRef, ({ scene, camera, prefersReducedMotion, renderer }) => {
  const group = new Group()
  scene.add(group)
  const raycaster = new Raycaster()
  const pointer = new Vector2()

  const base = new Mesh(
    new BoxGeometry(5.8, 0.04, 3.8),
    new MeshStandardMaterial({
      color: 0xf6fffb,
      roughness: 0.78,
      transparent: true,
      opacity: 0.74,
    }),
  )
  base.position.y = -0.03
  group.add(base)

  const bars = []
  const clearHover = () => {
    hoveredIndex.value = -1
    hoveredSegment.value = null
  }

  const findSegmentTarget = (object) => {
    let current = object
    while (current) {
      if (current.userData?.segment) return current
      current = current.parent
    }
    return null
  }

  const updateHover = (event) => {
    if (!renderer?.domElement) return
    const rect = renderer.domElement.getBoundingClientRect()
    const width = Math.max(rect.width, 1)
    const height = Math.max(rect.height, 1)
    pointer.x = ((event.clientX - rect.left) / width) * 2 - 1
    pointer.y = -(((event.clientY - rect.top) / height) * 2 - 1)
    raycaster.setFromCamera(pointer, camera)
    const hit = raycaster.intersectObjects(bars, true)[0]?.object
    const target = hit ? findSegmentTarget(hit) : null
    if (target?.userData?.segment) {
      hoveredIndex.value = target.userData.index ?? -1
      hoveredSegment.value = target.userData.segment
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

    const segments = safeSegments.value
    const max = Math.max(1, ...segments.map((item) => Number(item.value) || 0))
    const startX = -((segments.length - 1) * 1.12) / 2
    segments.forEach((item, index) => {
      const value = Number(item.value) || 0
      const height = 0.36 + (value / max) * 2.15
      const color = colorMap[item.color] || 0x0ecb81
      const bar = new Group()
      bar.userData.segment = item
      bar.userData.index = index
      const column = new Mesh(
        new CylinderGeometry(0.28, 0.34, height, 6),
        new MeshStandardMaterial({
          color,
          emissive: color,
          emissiveIntensity: 0.08,
          metalness: 0.12,
          roughness: 0.38,
        }),
      )
      column.userData.segment = item
      column.userData.index = index
      column.position.y = height / 2
      bar.add(column)

      const cap = new Mesh(
        new SphereGeometry(0.32, 24, 12),
        new MeshStandardMaterial({
          color,
          emissive: color,
          emissiveIntensity: 0.12,
          roughness: 0.42,
        }),
      )
      cap.userData.segment = item
      cap.userData.index = index
      cap.position.y = height + 0.06
      cap.scale.y = 0.22
      bar.add(cap)

      bar.position.set(startX + index * 1.12, 0, (index % 2) * 0.34 - 0.17)
      group.add(bar)
      bars.push(bar)
    })
  }

  rebuildBars()
  group.rotation.x = -0.05
  camera.position.set(0, 3.7, 6.4)
  camera.lookAt(0, 0.95, 0)
  sceneApi = { rebuildBars, bars, group }

  return {
    animate(time) {
      if (!prefersReducedMotion) {
        group.rotation.y = Math.sin(time * 0.22) * 0.12
        bars.forEach((bar, index) => {
          const isActive = hoveredIndex.value === index
          bar.rotation.y = time * 0.16 + index * 0.18
          bar.scale.setScalar(isActive ? 1.12 : 1)
          bar.children.forEach((child) => {
            if (child.material) child.material.emissiveIntensity = isActive ? 0.22 : 0.08
          })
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
        object.material?.dispose?.()
      })
      sceneApi = null
    },
  }
}, { cameraPosition: [0, 3.7, 6.4], fov: 40 })

watch(safeSegments, () => {
  sceneApi?.rebuildBars?.()
}, { deep: true })
</script>

<template>
  <div class="ops-bar-field">
    <div ref="containerRef" class="ops-bar-field__canvas" />
    <div v-if="!isFallback" class="ops-bar-field__tooltip">
      <span>{{ hoveredSegment?.label || '悬停柱阵查看分布' }}</span>
      <strong>{{ hoveredSegment ? `${hoveredSegment.value}%` : '风险事项占比' }}</strong>
    </div>
    <div v-if="isFallback" class="ops-bar-field__fallback">
      <div v-for="item in safeSegments" :key="item.label" class="ops-bar-field__row">
        <span>{{ item.label }}</span>
        <div class="ops-bar-field__meter">
          <i :class="`ops-bar-field__fill--${item.color}`" :style="{ width: `${item.value}%` }" />
        </div>
        <strong>{{ item.value }}%</strong>
      </div>
    </div>
  </div>
</template>

<style scoped>
.ops-bar-field {
  position: relative;
  height: 190px;
  overflow: hidden;
  border: 1px solid rgba(14, 203, 129, 0.1);
  border-radius: 26px;
  background:
    radial-gradient(circle at 70% 12%, rgba(59, 130, 246, 0.12), transparent 34%),
    linear-gradient(180deg, rgba(255, 255, 255, 0.92), rgba(245, 253, 250, 0.66));
}

.ops-bar-field__canvas {
  position: absolute;
  inset: 0;
}

.ops-bar-field__canvas :deep(canvas) {
  display: block;
  width: 100% !important;
  height: 100% !important;
}

.ops-bar-field__tooltip {
  position: absolute;
  right: 16px;
  bottom: 16px;
  z-index: 3;
  min-width: 140px;
  padding: 10px 12px;
  border: 1px solid rgba(14, 203, 129, 0.18);
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.86);
  box-shadow: 0 16px 28px rgba(14, 203, 129, 0.12);
  backdrop-filter: blur(18px);
  pointer-events: none;
}

.ops-bar-field__tooltip span,
.ops-bar-field__tooltip strong {
  display: block;
}

.ops-bar-field__tooltip span {
  color: rgba(94, 102, 115, 0.74);
  font-size: 11px;
  font-weight: 850;
}

.ops-bar-field__tooltip strong {
  margin-top: 4px;
  color: #111827;
  font-size: 15px;
  font-weight: 950;
}

.ops-bar-field__fallback {
  display: flex;
  height: 100%;
  flex-direction: column;
  justify-content: center;
  gap: 12px;
  padding: 18px;
}

.ops-bar-field__row {
  display: grid;
  grid-template-columns: 84px 1fr 44px;
  align-items: center;
  gap: 10px;
  color: var(--text-secondary);
  font-size: 12px;
  font-weight: 850;
}

.ops-bar-field__row strong {
  color: var(--text-primary);
  text-align: right;
}

.ops-bar-field__meter {
  overflow: hidden;
  height: 10px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.06);
}

.ops-bar-field__meter i {
  display: block;
  height: 100%;
  border-radius: inherit;
}

.ops-bar-field__fill--green { background: linear-gradient(90deg, #10b981, #0ecb81); }
.ops-bar-field__fill--blue { background: linear-gradient(90deg, #60a5fa, #2563eb); }
.ops-bar-field__fill--amber { background: linear-gradient(90deg, #f59e0b, #f97316); }
.ops-bar-field__fill--rose { background: linear-gradient(90deg, #fb7185, #e11d48); }
</style>
