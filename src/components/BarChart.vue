<script setup lang="ts">
import { computed, ref, watch } from 'vue'

/** Vertical bars, one colour (an amount). Tap or hover a bar to read it; the readout sits above the plot. */
const props = withDefaults(
  defineProps<{
    items: { key: string; label: string; value: number; detail?: string }[]
    format: (n: number) => string
    height?: number
    labelEvery?: number
    start?: 'last' | 'max'
  }>(),
  { height: 140, labelEvery: 1, start: 'max' }
)

const max = computed(() => Math.max(1, ...props.items.map((i) => i.value)))
const pick = ref(-1)
function reset() {
  if (!props.items.length) return (pick.value = -1)
  if (props.start === 'last') pick.value = props.items.length - 1
  else pick.value = props.items.reduce((b, i, n, all) => (i.value > all[b]!.value ? n : b), 0)
}
watch(() => props.items, reset, { immediate: true })
const chosen = computed(() => props.items[pick.value])
</script>

<template>
  <div class="bc">
    <p class="bc__read" aria-live="polite">
      <template v-if="chosen">
        <strong>{{ format(chosen.value) }}</strong>
        <span>{{ chosen.label }}<template v-if="chosen.detail"> · {{ chosen.detail }}</template></span>
      </template>
    </p>
    <div class="bc__plot" :style="{ height: `${height}px` }" role="list">
      <button
        v-for="(it, n) in items"
        :key="it.key"
        class="bc__col"
        role="listitem"
        :aria-label="`${it.label}: ${format(it.value)}`"
        :class="{ 'bc__col--on': n === pick }"
        @click="pick = n"
        @mouseenter="pick = n"
      >
        <span class="bc__bar" :style="{ height: `${(it.value / max) * 100}%` }" />
      </button>
    </div>
    <div class="bc__axis" aria-hidden="true">
      <span v-for="(it, n) in items" :key="it.key">{{ n % labelEvery === 0 ? it.label : '' }}</span>
    </div>
  </div>
</template>

<style scoped>
.bc__read {
  display: flex;
  align-items: baseline;
  gap: 0.5rem;
  min-height: 1.75rem;
  font-size: 0.75rem;
  color: var(--color-text-muted);
}
.bc__read strong {
  font-family: var(--font-display);
  font-size: 1.0625rem;
  color: var(--color-text);
}
.bc__plot {
  display: flex;
  align-items: flex-end;
  gap: 2px;
  border-bottom: 1px solid var(--color-border);
  background-image: linear-gradient(var(--color-border-soft) 1px, transparent 1px);
  background-size: 100% 50%;
}
.bc__col {
  flex: 1;
  min-width: 0;
  height: 100%;
  display: flex;
  align-items: flex-end;
  padding: 0;
  border: 0;
  background: none;
  cursor: pointer;
}
.bc__bar {
  display: block;
  width: 100%;
  min-height: 1px;
  border-radius: 4px 4px 0 0;
  background: var(--color-accent);
  opacity: 0.55;
  transition: opacity 120ms;
}
.bc__col--on .bc__bar {
  opacity: 1;
}
.bc__axis {
  display: flex;
  gap: 2px;
  margin-top: 0.25rem;
}
.bc__axis span {
  flex: 1;
  min-width: 0;
  font-size: 0.625rem;
  color: var(--color-text-dim);
  text-align: center;
  white-space: nowrap;
  overflow: visible;
}
</style>
