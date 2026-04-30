/**
 * vRipple — Material Design 3 风格点击涟漪效果
 *
 * 用法：<button v-ripple>点击</button>
 *
 * 元素需要 position: relative 和 overflow: hidden（指令自动添加）
 * 配合 style.css 中的 .ripple-effect 和 @keyframes ripple-expand 使用
 */
function createRipple(event) {
  const el = event.currentTarget
  const rect = el.getBoundingClientRect()
  const size = Math.max(rect.width, rect.height) * 2
  const x = event.clientX - rect.left - size / 2
  const y = event.clientY - rect.top - size / 2

  const ripple = document.createElement('span')
  ripple.className = 'ripple-effect'
  ripple.style.cssText = `width:${size}px;height:${size}px;left:${x}px;top:${y}px;`

  el.appendChild(ripple)
  ripple.addEventListener('animationend', () => ripple.remove())
}

export const vRipple = {
  mounted(el) {
    el.style.position = 'relative'
    el.style.overflow = 'hidden'
    el.addEventListener('click', createRipple)
  },
  unmounted(el) {
    el.removeEventListener('click', createRipple)
  },
}
