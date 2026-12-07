<script setup lang="ts">
import { computed } from 'vue'

/** Ranked horizontal bars with the name and the number written out (no colour key needed). */
const props = defineProps<{
  items: { key: string; label: string; value: number; detail?: string }[]
  format: (n: number) => string
}>()
const max = computed(() => Math.max(1, ...props.items.map((i) => i.value)))
</script>

<template>
  <ul class="bl">
    <li v-for="it in items" :key="it.key">
      <div class="bl__row">
        <span class="bl__name">{{ it.label }}</span>
        <span class="bl__val">{{ format(it.value) }}</span>
      </div>
      <div class="bl__track"><span :style="{ width: `${(it.value / max) * 100}%` }" /></div>
      <p v-if="it.detail" class="bl__detail">{{ it.detail }}</p>
    </li>
  </ul>
</template>

<style scoped>
.bl li + li {
  margin-top: 0.625rem;
}
.bl__row {
  display: flex;
  justify-content: space-between;
  gap: 0.75rem;
  font-size: 0.8125rem;
}
.bl__name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 500;
}
.bl__val {
  font-weight: 600;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.bl__track {
  height: 0.375rem;
  margin-top: 0.25rem;
  border-radius: 999px;
  background: var(--color-surface-2);
  overflow: hidden;
}
.bl__track span {
  display: block;
  height: 100%;
  border-radius: 999px;
  background: var(--color-accent);
}
.bl__detail {
  font-size: 0.6875rem;
  color: var(--color-text-dim);
  margin-top: 0.125rem;
}
</style>
