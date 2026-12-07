<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { addDays, differenceInCalendarDays, format, parseISO, startOfMonth, subMonths, endOfMonth } from 'date-fns'
import { Store as StoreIcon } from 'lucide-vue-next'
import { useShops } from '../lib/shops'
import { shopName } from '../lib/format'

export type Preset = 'today' | 'yesterday' | '7d' | '30d' | 'month' | 'lastmonth' | 'custom'

/** Date range + shop picker shared by Bills, Attendance and Analytics. Dates are yyyy-MM-dd. */
const props = withDefaults(
  defineProps<{
    from: string
    to: string
    store: string
    maxDays?: number
    presets?: Preset[]
  }>(),
  { maxDays: 100, presets: () => ['today', 'yesterday', '7d', 'month', 'custom'] as Preset[] }
)
const emit = defineEmits<{
  (e: 'update:from', v: string): void
  (e: 'update:to', v: string): void
  (e: 'update:store', v: string): void
}>()

const shops = useShops()
const iso = (d: Date) => format(d, 'yyyy-MM-dd')
const today = () => iso(new Date())

function rangeOf(p: Preset): [string, string] | null {
  const now = new Date()
  switch (p) {
    case 'today':
      return [today(), today()]
    case 'yesterday':
      return [iso(addDays(now, -1)), iso(addDays(now, -1))]
    case '7d':
      return [iso(addDays(now, -6)), today()]
    case '30d':
      return [iso(addDays(now, -29)), today()]
    case 'month':
      return [iso(startOfMonth(now)), today()]
    case 'lastmonth': {
      const last = subMonths(now, 1)
      return [iso(startOfMonth(last)), iso(endOfMonth(last))]
    }
    default:
      return null
  }
}
const labels: Record<Preset, string> = {
  today: 'Today',
  yesterday: 'Yesterday',
  '7d': '7 days',
  '30d': '30 days',
  month: 'This month',
  lastmonth: 'Last month',
  custom: 'Pick dates',
}

const active = computed<Preset>(() => {
  for (const p of props.presets) {
    const r = rangeOf(p)
    if (r && r[0] === props.from && r[1] === props.to) return p
  }
  return 'custom'
})
const showCustom = ref(false)
watch(active, (p) => {
  if (p === 'custom') showCustom.value = true
})

function choose(p: Preset) {
  if (p === 'custom') {
    showCustom.value = !showCustom.value || active.value !== 'custom'
    return
  }
  showCustom.value = false
  const r = rangeOf(p)!
  emit('update:from', r[0])
  emit('update:to', r[1])
}

const tooLong = computed(
  () => differenceInCalendarDays(parseISO(props.to), parseISO(props.from)) + 1 > props.maxDays
)
function setFrom(v: string) {
  if (!v) return
  emit('update:from', v)
  if (v > props.to) emit('update:to', v)
}
function setTo(v: string) {
  if (!v) return
  emit('update:to', v)
  if (v < props.from) emit('update:from', v)
}
</script>

<template>
  <div class="fbar">
    <div class="fbar__chips" role="group" aria-label="Dates">
      <button
        v-for="p in presets"
        :key="p"
        class="pill"
        :class="{ 'pill--on': p === 'custom' ? active === 'custom' || showCustom : active === p }"
        @click="choose(p)"
      >
        {{ labels[p] }}
      </button>
    </div>

    <div v-if="showCustom" class="fbar__custom">
      <label>
        <span>From</span>
        <input type="date" class="input date-input" :value="from" :max="today()" @change="setFrom(($event.target as HTMLInputElement).value)" />
      </label>
      <label>
        <span>To</span>
        <input type="date" class="input date-input" :value="to" :max="today()" @change="setTo(($event.target as HTMLInputElement).value)" />
      </label>
      <p v-if="tooLong" class="fbar__warn">Pick at most {{ maxDays }} days.</p>
    </div>

    <label class="fbar__shop">
      <StoreIcon :size="16" class="shrink-0 text-[var(--color-text-dim)]" />
      <select :value="store" @change="emit('update:store', ($event.target as HTMLSelectElement).value)" aria-label="Shop">
        <option value="">All shops</option>
        <option v-for="s in shops" :key="s.id" :value="s.id">{{ shopName(s.name, s.code) }}</option>
      </select>
    </label>
  </div>
</template>

<style scoped>
.fbar {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}
.fbar__chips {
  display: flex;
  gap: 0.375rem;
  overflow-x: auto;
  scrollbar-width: none;
  margin: 0 -0.875rem;
  padding: 0 0.875rem;
}
.fbar__chips::-webkit-scrollbar {
  display: none;
}
.pill {
  flex-shrink: 0;
  height: 2.25rem;
  padding: 0 0.875rem;
  border-radius: 999px;
  border: 1px solid var(--color-border);
  background: var(--color-surface);
  color: var(--color-text-muted);
  font-size: 0.8125rem;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
}
.pill--on {
  background: var(--color-text);
  border-color: var(--color-text);
  color: var(--color-surface);
}
.fbar__custom {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.5rem;
}
.fbar__custom label span {
  display: block;
  font-size: 0.6875rem;
  color: var(--color-text-dim);
  margin: 0 0 0.125rem 0.125rem;
}
.fbar__custom input {
  width: 100%;
}
.fbar__warn {
  grid-column: 1 / -1;
  font-size: 0.75rem;
  color: var(--color-danger);
}
.fbar__shop {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  height: 2.75rem;
  padding: 0 0.75rem;
  border: 1px solid var(--color-border);
  border-radius: 0.75rem;
  background: var(--color-surface);
}
.fbar__shop select {
  flex: 1;
  min-width: 0;
  height: 100%;
  border: 0;
  background: transparent;
  font: inherit;
  font-size: 0.9375rem;
  color: var(--color-text);
  outline: none;
}
</style>
<style scoped>
@media (min-width: 60rem) {
  .fbar {
    flex-direction: row;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
  }
  .fbar__chips {
    margin: 0;
    padding: 0;
    overflow: visible;
  }
  .pill:hover:not(.pill--on) {
    background: var(--color-surface-2);
  }
  .fbar__shop {
    order: 3;
    width: 15rem;
    height: 2.25rem;
  }
  .fbar__custom {
    order: 4;
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }
  .fbar__custom label {
    display: flex;
    align-items: center;
    gap: 0.375rem;
  }
  .fbar__custom label span {
    margin: 0;
  }
  .fbar__custom input {
    width: auto;
    height: 2.25rem;
  }
}
</style>
