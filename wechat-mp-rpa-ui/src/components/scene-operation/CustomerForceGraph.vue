<script setup>
import { computed, ref, watch } from 'vue'
import {
  BufferGeometry,
  CanvasTexture,
  CylinderGeometry,
  DoubleSide,
  Group,
  Line,
  LineBasicMaterial,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Raycaster,
  RingGeometry,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  Vector2,
  Vector3,
} from 'three'
import { useThreeScene } from '../../composables/useThreeScene.js'

const props = defineProps({
  nodes: {
    type: Array,
    default: () => [],
  },
  score: {
    type: [Number, String],
    default: 0,
  },
})

const containerRef = ref(null)
const safeNodes = computed(() => props.nodes.length ? props.nodes : [
  { label: '客户', value: '续费跟进', tone: 'green' },
  { label: '舆情', value: '风险追踪', tone: 'amber' },
  { label: '运营', value: '排班待核', tone: 'blue' },
  { label: 'SOP', value: '流程补齐', tone: 'mint' },
])

const hoveredNode = ref(null)
const hoveredIndex = ref(-1)

const toneColor = {
  green: 0x0ecb81,
  amber: 0xf59e0b,
  blue: 0x3b82f6,
  mint: 0x14b8a6,
  rose: 0xe11d48,
}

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

  const base = new Mesh(
    new CylinderGeometry(3.15, 3.15, 0.025, 96),
    new MeshStandardMaterial({
      color: 0xf2fff9,
      metalness: 0.08,
      roughness: 0.72,
      transparent: true,
      opacity: 0.64,
    }),
  )
  base.position.y = -0.12
  group.add(base)

  const rings = [1.25, 2.15, 3.05].map((radius, index) => {
    const ring = new Mesh(
      new RingGeometry(radius - 0.012, radius + 0.012, 96),
      new MeshBasicMaterial({
        color: index === 2 ? 0x8ddfca : 0xb8f3df,
        transparent: true,
        opacity: 0.58 - index * 0.1,
        side: DoubleSide,
      }),
    )
    ring.rotation.x = -Math.PI / 2
    ring.position.y = 0.02 + index * 0.012
    group.add(ring)
    return ring
  })

  const spokes = []
  const endpointMeshes = []
  const labelSprites = []
  const clearHover = () => {
    hoveredIndex.value = -1
    hoveredNode.value = null
  }

  const updateHover = (event) => {
    if (!renderer?.domElement) return
    const rect = renderer.domElement.getBoundingClientRect()
    const width = Math.max(rect.width, 1)
    const height = Math.max(rect.height, 1)
    pointer.x = ((event.clientX - rect.left) / width) * 2 - 1
    pointer.y = -(((event.clientY - rect.top) / height) * 2 - 1)
    raycaster.setFromCamera(pointer, camera)
    const hit = raycaster.intersectObjects(endpointMeshes, false)[0]?.object
    if (hit?.userData?.node) {
      hoveredIndex.value = hit.userData.index ?? -1
      hoveredNode.value = hit.userData.node
    } else {
      clearHover()
    }
  }

  renderer.domElement.addEventListener('pointermove', updateHover, { passive: true })
  renderer.domElement.addEventListener('pointerleave', clearHover)
  renderer.domElement.addEventListener('pointerdown', updateHover)

  const center = new Mesh(
    new SphereGeometry(0.34, 32, 16),
    new MeshStandardMaterial({
      color: 0x0ecb81,
      emissive: 0x0ecb81,
      emissiveIntensity: 0.22,
      roughness: 0.36,
    }),
  )
  center.position.y = 0.28
  group.add(center)

  const makeLabel = (text, color) => {
    const canvas = document.createElement('canvas')
    canvas.width = 256
    canvas.height = 96
    const ctx = canvas.getContext('2d')
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.fillStyle = 'rgba(255,255,255,0.9)'
    ctx.roundRect?.(16, 16, 224, 56, 18)
    ctx.fill()
    ctx.fillStyle = color
    ctx.font = '700 24px Microsoft YaHei, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(text, 128, 44)
    const texture = new CanvasTexture(canvas)
    const material = new SpriteMaterial({ map: texture, transparent: true })
    const sprite = new Sprite(material)
    sprite.scale.set(1.45, 0.54, 1)
    return sprite
  }

  const rebuildNodes = () => {
    clearHover()
    endpointMeshes.splice(0).forEach((mesh) => {
      group.remove(mesh)
      disposeObject(mesh)
    })
    labelSprites.splice(0).forEach((sprite) => {
      group.remove(sprite)
      disposeObject(sprite)
    })
    spokes.splice(0).forEach((spoke) => {
      group.remove(spoke)
      disposeObject(spoke)
    })

    const nodes = safeNodes.value
    nodes.forEach((node, index) => {
      const angle = (Math.PI * 2 * index) / nodes.length - Math.PI / 2
      const radius = 2.6 + (index % 2) * 0.22
      const x = Math.cos(angle) * radius
      const z = Math.sin(angle) * radius
      const color = toneColor[node.tone] || 0x0ecb81

      const endpoint = new Mesh(
        new SphereGeometry(0.18, 28, 14),
        new MeshStandardMaterial({
          color,
          emissive: color,
          emissiveIntensity: 0.18,
          roughness: 0.42,
        }),
      )
      endpoint.position.set(x, 0.38 + (index % 2) * 0.16, z)
      endpoint.userData.node = node
      endpoint.userData.index = index
      group.add(endpoint)
      endpointMeshes.push(endpoint)

      const points = [
        new Vector3(0, 0.28, 0),
        new Vector3(x, endpoint.position.y, z),
      ]
      const line = new Line(
        new BufferGeometry().setFromPoints(points),
        new LineBasicMaterial({ color, transparent: true, opacity: 0.55 }),
      )
      line.userData.index = index
      group.add(line)
      spokes.push(line)

      const sprite = makeLabel(node.label, `#${color.toString(16).padStart(6, '0')}`)
      sprite.position.set(x * 1.08, 0.86, z * 1.08)
      group.add(sprite)
      labelSprites.push(sprite)
    })
  }

  rebuildNodes()
  camera.position.set(0, 5.4, 6.8)
  camera.lookAt(0, 0, 0)

  sceneApi = { rebuildNodes, endpointMeshes, rings, group, center }

  return {
    animate(time) {
      if (!prefersReducedMotion) {
        const activeHover = hoveredIndex.value >= 0
        group.rotation.y = Math.sin(time * 0.18) * 0.12
        center.scale.setScalar(1 + Math.sin(time * 1.8) * 0.035 + (activeHover ? 0.045 : 0))
        rings.forEach((ring, index) => {
          ring.rotation.z = time * (0.06 + index * 0.025)
        })
        endpointMeshes.forEach((mesh, index) => {
          mesh.position.y += Math.sin(time * 1.4 + index) * 0.0016
          const isActive = hoveredIndex.value === index
          mesh.scale.setScalar(isActive ? 1.28 : 1)
          mesh.material.emissiveIntensity = isActive ? 0.36 : 0.18
        })
        spokes.forEach((line, index) => {
          line.material.opacity = hoveredIndex.value === index ? 0.92 : 0.55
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
}, { cameraPosition: [0, 5.4, 6.8], fov: 40 })

watch(safeNodes, () => {
  sceneApi?.rebuildNodes?.()
}, { deep: true })
</script>

<template>
  <div class="three-graph">
    <div ref="containerRef" class="three-graph__canvas" />
    <div v-if="isFallback" class="three-graph__fallback">
      <span
        v-for="node in safeNodes"
        :key="node.label"
        class="three-graph__fallback-node"
        :class="`three-graph__fallback-node--${node.tone}`"
      >
        <b>{{ node.label }}</b>
        <small>{{ node.value }}</small>
      </span>
    </div>
    <div v-else class="three-graph__tooltip">
      <span>{{ hoveredNode?.label || '悬停节点查看详情' }}</span>
      <strong>{{ hoveredNode?.value || '实时态势' }}</strong>
    </div>
    <div class="three-graph__center">
      <strong>{{ score }}</strong>
      <span>综合态势</span>
    </div>
  </div>
</template>

<style scoped>
.three-graph {
  position: relative;
  min-height: 360px;
  overflow: hidden;
  border-radius: 34px;
  background:
    radial-gradient(circle at 50% 45%, rgba(14, 203, 129, 0.18), transparent 32%),
    linear-gradient(135deg, rgba(255, 255, 255, 0.34), rgba(236, 253, 245, 0.18));
}

.three-graph__canvas {
  position: absolute;
  inset: 0;
}

.three-graph__canvas :deep(canvas) {
  display: block;
  width: 100% !important;
  height: 100% !important;
}

.three-graph__center {
  position: absolute;
  left: 50%;
  top: 50%;
  z-index: 2;
  display: grid;
  place-items: center;
  width: 112px;
  height: 112px;
  border: 1px solid rgba(14, 203, 129, 0.24);
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.78);
  box-shadow: 0 20px 50px rgba(14, 203, 129, 0.16);
  transform: translate(-50%, -50%);
  pointer-events: none;
}

.three-graph__center strong {
  color: #0ab874;
  font-size: 32px;
  font-weight: 950;
  line-height: 1;
}

.three-graph__center span {
  color: rgba(30, 35, 41, 0.58);
  font-size: 12px;
  font-weight: 900;
}

.three-graph__tooltip {
  position: absolute;
  right: 18px;
  bottom: 18px;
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

.three-graph__tooltip span,
.three-graph__tooltip strong {
  display: block;
}

.three-graph__tooltip span {
  color: rgba(94, 102, 115, 0.74);
  font-size: 11px;
  font-weight: 850;
}

.three-graph__tooltip strong {
  margin-top: 4px;
  color: #111827;
  font-size: 13px;
  font-weight: 950;
}

.three-graph__fallback {
  position: absolute;
  inset: 30px;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  align-content: center;
}

.three-graph__fallback-node {
  padding: 12px;
  border: 1px solid rgba(14, 203, 129, 0.16);
  border-radius: 18px;
  background: rgba(255, 255, 255, 0.74);
}

.three-graph__fallback-node b,
.three-graph__fallback-node small {
  display: block;
}

.three-graph__fallback-node b {
  color: #111827;
  font-size: 13px;
  font-weight: 950;
}

.three-graph__fallback-node small {
  color: rgba(94, 102, 115, 0.74);
  font-size: 11px;
  font-weight: 800;
}

@media (max-width: 767px) {
  .three-graph {
    min-height: 280px;
  }

  .three-graph__tooltip {
    left: 12px;
    right: 12px;
    bottom: 12px;
    min-width: 0;
  }
}
</style>
