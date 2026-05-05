<script setup>
const particles = Array.from({ length: 24 }, (_, index) => index)
const rings = Array.from({ length: 4 }, (_, index) => index)
</script>

<template>
  <div class="particle-field" aria-hidden="true">
    <span
      v-for="particle in particles"
      :key="particle"
      class="particle-field__dot"
      :style="{
        '--x': `${(particle * 37) % 100}%`,
        '--y': `${(particle * 53) % 100}%`,
        '--delay': `${(particle % 8) * -0.7}s`,
      }"
    />
    <span
      v-for="ring in rings"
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
  .particle-field__dot,
  .particle-field__ring {
    animation: none;
  }
  .particle-field__dot:nth-child(n + 11) {
    display: none;
  }
}
</style>
