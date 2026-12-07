import { onMounted, onUnmounted, ref } from 'vue'

/** True on a laptop/desktop-sized screen (same 60rem break as the sidebar). */
export function useWide() {
  const query = window.matchMedia('(min-width: 60rem)')
  const wide = ref(query.matches)
  const update = () => (wide.value = query.matches)
  onMounted(() => query.addEventListener('change', update))
  onUnmounted(() => query.removeEventListener('change', update))
  return wide
}
