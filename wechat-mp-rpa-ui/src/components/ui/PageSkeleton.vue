<template>
  <section class="page-skeleton" aria-label="页面加载中">
    <div class="page-skeleton__hero">
      <span class="page-skeleton__bar page-skeleton__bar--kicker" />
      <span class="page-skeleton__bar page-skeleton__bar--title" />
      <span class="page-skeleton__bar page-skeleton__bar--copy" />
    </div>
    <div class="page-skeleton__grid">
      <article v-for="item in 6" :key="item" class="page-skeleton__card">
        <span class="page-skeleton__bar page-skeleton__bar--card-title" />
        <span class="page-skeleton__bar" />
        <span class="page-skeleton__bar page-skeleton__bar--short" />
      </article>
    </div>
  </section>
</template>

<style scoped>
.page-skeleton {
  width: 100%;
  display: grid;
  gap: 16px;
  padding: 4px 0 24px;
}

.page-skeleton__hero,
.page-skeleton__card {
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-2xl, 16px);
  background: var(--bg-panel-glass, rgba(255, 255, 255, 0.72));
  box-shadow: var(--shadow-sm, 0 1px 3px rgba(0, 0, 0, 0.06));
}

.page-skeleton__hero {
  display: grid;
  gap: 12px;
  padding: 22px;
}

.page-skeleton__grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
}

.page-skeleton__card {
  display: grid;
  gap: 10px;
  min-height: 128px;
  padding: 18px;
}

.page-skeleton__bar {
  display: block;
  width: 100%;
  height: 12px;
  overflow: hidden;
  border-radius: var(--radius-full, 999px);
  background: var(--skeleton-bg, rgba(0, 0, 0, 0.06));
  position: relative;
}

.page-skeleton__bar::after {
  content: '';
  position: absolute;
  inset: 0;
  transform: translateX(-100%);
  background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.36), transparent);
  animation: page-skeleton-shimmer 1.4s ease-in-out infinite;
}

.page-skeleton__bar--kicker {
  width: 120px;
  height: 10px;
}

.page-skeleton__bar--title {
  width: min(360px, 70%);
  height: 24px;
}

.page-skeleton__bar--copy {
  width: min(620px, 86%);
}

.page-skeleton__bar--card-title {
  width: 48%;
  height: 16px;
}

.page-skeleton__bar--short {
  width: 64%;
}

body.scene-operation .page-skeleton__hero,
body.scene-operation .page-skeleton__card {
  background: rgba(255, 255, 255, 0.84);
}

body.scene-operation .page-skeleton__bar::after {
  background: linear-gradient(90deg, transparent, rgba(14, 203, 129, 0.16), transparent);
}

@keyframes page-skeleton-shimmer {
  to {
    transform: translateX(100%);
  }
}

@media (max-width: 1023px) {
  .page-skeleton__grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 767px) {
  .page-skeleton {
    gap: 12px;
  }

  .page-skeleton__hero,
  .page-skeleton__card {
    padding: 16px;
  }

  .page-skeleton__grid {
    grid-template-columns: 1fr;
    gap: 12px;
  }
}
</style>
