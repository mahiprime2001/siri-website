<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { addDays, format, parseISO } from 'date-fns'
import { ChevronLeft, ChevronRight, ChevronDown, RefreshCw, Users, Monitor, AlertCircle } from 'lucide-vue-next'
import { apiGet } from '../lib/api'
import { fmtMoney, shopName } from '../lib/format'
import { useWide } from '../lib/wide'

interface StoreDay {
  id: string
  name: string
  code: string
  sales: number
  bills: number
  cancelled: number
  pay: { cash: number; upi: number; card: number; other: number }
  first_bill: string | null
  last_bill: string | null
  staff: { total: number; came: number; in_now: number }
  pc: { total: number; online: number }
}
interface DayOverview {
  date: string
  today: boolean
  generated_at: string
  stores: StoreDay[]
  totals: {
    sales: number
    bills: number
    cancelled: number
    staff_in_now: number
    staff_came: number
    staff_total: number
    pcs_online: number
    stores_open: number
  }
}

const todayKey = () => format(new Date(), 'yyyy-MM-dd')
const day = ref(todayKey())
const data = ref<DayOverview | null>(null)
const loading = ref(false)
const error = ref<string | null>(null)
const open = ref<Record<string, boolean>>({})
const picker = ref<HTMLInputElement | null>(null)
const wide = useWide()

const isToday = computed(() => day.value === todayKey())
const dayLabel = computed(() => {
  if (isToday.value) return 'Today'
  if (day.value === format(addDays(new Date(), -1), 'yyyy-MM-dd')) return 'Yesterday'
  return format(parseISO(day.value), 'EEE, d MMM')
})
const dayFull = computed(() => format(parseISO(day.value), 'EEEE, d MMMM yyyy'))

const busy = computed(() => (data.value?.stores ?? []).filter((s) => s.bills || s.cancelled || s.staff.came || s.pc.online))
const quiet = computed(() => (data.value?.stores ?? []).filter((s) => !busy.value.includes(s)))
const topSales = computed(() => Math.max(1, ...busy.value.map((s) => s.sales)))

async function load() {
  loading.value = true
  error.value = null
  const asked = day.value
  try {
    const d = await apiGet<DayOverview>('/api/overview/day', { date: asked })
    if (asked === day.value) data.value = d
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    loading.value = false
  }
}

function shift(days: number) {
  const next = format(addDays(parseISO(day.value), days), 'yyyy-MM-dd')
  if (next > todayKey()) return
  day.value = next
}
function pick(e: Event) {
  const v = (e.target as HTMLInputElement).value
  if (v && v <= todayKey()) day.value = v
}
function openPicker() {
  const el = picker.value
  if (!el) return
  if (typeof el.showPicker === 'function') el.showPicker()
  else el.click()
}

watch(day, () => {
  open.value = {}
  load()
})

// Today's numbers keep themselves fresh while the page is on screen.
let timer: number | undefined
function onVisible() {
  if (document.visibilityState === 'visible' && isToday.value) load()
}
onMounted(() => {
  load()
  timer = window.setInterval(() => {
    if (isToday.value && document.visibilityState === 'visible' && !loading.value) load()
  }, 60_000)
  document.addEventListener('visibilitychange', onVisible)
})
onUnmounted(() => {
  window.clearInterval(timer)
  document.removeEventListener('visibilitychange', onVisible)
})

function shortName(s: StoreDay) {
  return shopName(s.name, s.code)
}
function time(at: string | null) {
  if (!at) return ''
  try {
    return format(parseISO(at), 'h:mm a').toLowerCase()
  } catch {
    return ''
  }
}
function rupees(n: number) {
  return fmtMoney(n).replace(/\.00$/, '')
}
function share(s: StoreDay, part: number) {
  return s.sales > 0 ? `${(part / s.sales) * 100}%` : '0%'
}
const updated = computed(() => (data.value ? time(data.value.generated_at.slice(0, 19)) : ''))
</script>

<template>
  <div class="today">
    <!-- day switcher -->
    <header class="dayline">
      <button class="iconbtn" aria-label="Previous day" @click="shift(-1)">
        <ChevronLeft :size="20" />
      </button>
      <button class="daylabel" @click="openPicker" :aria-label="`Pick a day, now ${dayFull}`">
        <span class="daylabel__main">{{ dayLabel }}</span>
        <span class="daylabel__sub">{{ dayFull }}</span>
        <input ref="picker" type="date" class="sr-only" :max="todayKey()" :value="day" @change="pick" tabindex="-1" />
      </button>
      <button class="iconbtn" aria-label="Next day" :disabled="isToday" @click="shift(1)">
        <ChevronRight :size="20" />
      </button>
    </header>

    <!-- error -->
    <div v-if="error" class="card notice">
      <AlertCircle :size="18" class="shrink-0" />
      <p class="flex-1">{{ error }}</p>
      <button class="btn btn-ghost" @click="load">Try again</button>
    </div>

    <!-- first load -->
    <div v-if="!data && loading" class="space-y-3" aria-busy="true">
      <div class="card skeleton h-36" />
      <div class="card skeleton h-24" />
      <div class="card skeleton h-24" />
    </div>

    <template v-if="data">
      <!-- the whole day -->
      <section class="card hero" :class="{ 'opacity-60': loading }">
        <div class="flex items-start justify-between gap-3">
          <div class="min-w-0">
            <p class="hero__label">Sales{{ isToday ? ' so far' : '' }}</p>
            <p class="hero__value tabular">{{ rupees(data.totals.sales) }}</p>
            <p class="hero__sub">
              {{ data.totals.bills }} bill{{ data.totals.bills === 1 ? '' : 's' }}
              <span v-if="data.totals.cancelled"> · {{ data.totals.cancelled }} cancelled</span>
            </p>
          </div>
          <button class="iconbtn" aria-label="Refresh" :disabled="loading" @click="load">
            <RefreshCw :size="18" :class="{ 'animate-spin': loading }" />
          </button>
        </div>
        <div class="hero__row">
          <div>
            <p class="hero__k">{{ data.totals.stores_open }}<span>/{{ data.stores.length }}</span></p>
            <p class="hero__l">shops open</p>
          </div>
          <div>
            <p class="hero__k">{{ isToday ? data.totals.staff_in_now : data.totals.staff_came }}<span>/{{ data.totals.staff_total }}</span></p>
            <p class="hero__l">{{ isToday ? 'staff in now' : 'staff came' }}</p>
          </div>
          <div v-if="isToday">
            <p class="hero__k">{{ data.totals.pcs_online }}</p>
            <p class="hero__l">shop PCs on</p>
          </div>
        </div>
        <p v-if="isToday" class="hero__foot">Updated {{ updated }} · refreshes every minute</p>
      </section>

      <!-- one card per shop -->
      <h2 class="section">Shops</h2>
      <ul class="shops">
        <li v-for="s in busy" :key="s.id">
          <button class="card shop" :aria-expanded="wide || !!open[s.id]" @click="open[s.id] = !open[s.id]">
            <div class="shop__top">
              <div class="min-w-0">
                <p class="shop__name">{{ shortName(s) }}</p>
                <p class="shop__meta">
                  {{ s.bills }} bill{{ s.bills === 1 ? '' : 's' }}
                  <template v-if="s.last_bill"> · last {{ time(s.last_bill) }}</template>
                </p>
              </div>
              <p class="shop__sales tabular">{{ rupees(s.sales) }}</p>
            </div>

            <div class="shop__bar" aria-hidden="true">
              <span class="shop__barfill" :style="{ width: `${(s.sales / topSales) * 100}%` }" />
            </div>

            <div class="shop__chips">
              <span v-if="s.staff.total || s.staff.came" class="chip" :class="s.staff.in_now ? 'chip-success' : ''">
                <Users :size="12" />
                <template v-if="isToday">{{ s.staff.in_now }} in · {{ s.staff.came }} came</template>
                <template v-else>{{ s.staff.came }} came</template>
              </span>
              <span v-if="isToday && s.pc.total" class="chip" :class="s.pc.online ? 'chip-success' : ''">
                <Monitor :size="12" />
                PC {{ s.pc.online ? 'on' : 'off' }}
              </span>
              <span v-if="s.cancelled" class="chip chip-warn">{{ s.cancelled }} cancelled</span>
              <ChevronDown v-if="!wide" :size="16" class="shop__caret" :class="{ 'rotate-180': open[s.id] }" />
            </div>

            <div v-if="wide || open[s.id]" class="shop__more">
              <div v-if="s.sales" class="paybar" aria-hidden="true">
                <span class="pay-cash" :style="{ width: share(s, s.pay.cash) }" />
                <span class="pay-upi" :style="{ width: share(s, s.pay.upi) }" />
                <span class="pay-card" :style="{ width: share(s, s.pay.card) }" />
                <span class="pay-other" :style="{ width: share(s, s.pay.other) }" />
              </div>
              <dl class="facts">
                <div><dt><i class="dot pay-cash" />Cash</dt><dd>{{ rupees(s.pay.cash) }}</dd></div>
                <div><dt><i class="dot pay-upi" />UPI</dt><dd>{{ rupees(s.pay.upi) }}</dd></div>
                <div><dt><i class="dot pay-card" />Card</dt><dd>{{ rupees(s.pay.card) }}</dd></div>
                <div v-if="s.pay.other"><dt><i class="dot pay-other" />Other</dt><dd>{{ rupees(s.pay.other) }}</dd></div>
                <div><dt>First bill</dt><dd>{{ time(s.first_bill) || '—' }}</dd></div>
                <div><dt>Last bill</dt><dd>{{ time(s.last_bill) || '—' }}</dd></div>
                <div v-if="s.staff.total || s.staff.came"><dt>Staff</dt><dd>{{ s.staff.came }} of {{ s.staff.total }} came</dd></div>
              </dl>
            </div>
          </button>
        </li>
      </ul>

      <p v-if="!busy.length" class="card empty">No bills{{ isToday ? ' yet today' : ' on this day' }}.</p>

      <div v-if="quiet.length" class="quiet">
        <p class="quiet__label">No bills</p>
        <p class="quiet__names">{{ quiet.map(shortName).join(' · ') }}</p>
      </div>
    </template>
  </div>
</template>

<style scoped>
.today {
  max-width: 40rem;
  margin: 0 auto;
  padding: 0.75rem 0.875rem 1.5rem;
}
.shops > li + li {
  margin-top: 0.625rem;
}
@media (min-width: 60rem) {
  .shops > li + li {
    margin-top: 0;
  }
}

/* day switcher */
.dayline {
  display: grid;
  grid-template-columns: auto 1fr auto;
  align-items: center;
  gap: 0.5rem;
  margin-bottom: 0.75rem;
}
.iconbtn {
  height: 2.75rem;
  width: 2.75rem;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 0.75rem;
  border: 1px solid var(--color-border);
  background: var(--color-surface);
  color: var(--color-text-muted);
  cursor: pointer;
}
.iconbtn:disabled {
  opacity: 0.35;
  cursor: default;
}
.iconbtn:not(:disabled):active {
  background: var(--color-surface-2);
}
.daylabel {
  position: relative;
  text-align: center;
  background: none;
  border: 0;
  padding: 0.25rem;
  cursor: pointer;
  color: inherit;
}
.daylabel__main {
  display: block;
  font-family: var(--font-display);
  font-size: 1.375rem;
  font-weight: 600;
  letter-spacing: -0.02em;
  line-height: 1.2;
}
.daylabel__sub {
  display: block;
  font-size: 0.75rem;
  color: var(--color-text-dim);
}

/* whole day */
.hero {
  padding: 1rem 1rem 0.875rem;
  transition: opacity 200ms;
}
.hero__label {
  font-size: 0.75rem;
  font-weight: 500;
  color: var(--color-text-muted);
  text-transform: uppercase;
  letter-spacing: 0.06em;
}
.hero__value {
  font-family: var(--font-display);
  font-size: 2.25rem;
  font-weight: 600;
  letter-spacing: -0.03em;
  line-height: 1.15;
  margin-top: 0.125rem;
}
.hero__sub {
  font-size: 0.8125rem;
  color: var(--color-text-muted);
  margin-top: 0.125rem;
}
.hero__row {
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: 1fr;
  gap: 0.5rem;
  margin-top: 0.875rem;
  padding-top: 0.75rem;
  border-top: 1px solid var(--color-border-soft);
}
.hero__k {
  font-family: var(--font-display);
  font-size: 1.25rem;
  font-weight: 600;
  line-height: 1.2;
}
.hero__k span {
  font-size: 0.8125rem;
  color: var(--color-text-dim);
  font-weight: 500;
}
.hero__l {
  font-size: 0.6875rem;
  color: var(--color-text-dim);
}
.hero__foot {
  font-size: 0.6875rem;
  color: var(--color-text-dim);
  margin-top: 0.625rem;
}

.section {
  font-size: 0.75rem;
  font-weight: 600;
  color: var(--color-text-muted);
  text-transform: uppercase;
  letter-spacing: 0.06em;
  margin: 1.25rem 0.25rem 0.5rem;
}

/* shop card */
.shop {
  display: block;
  width: 100%;
  text-align: left;
  padding: 0.875rem 0.9375rem;
  cursor: pointer;
  color: inherit;
  font: inherit;
}
.shop:active {
  background: var(--color-surface-2);
}
.shop__top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 0.75rem;
}
.shop__name {
  font-weight: 600;
  font-size: 1rem;
  line-height: 1.3;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.shop__meta {
  font-size: 0.75rem;
  color: var(--color-text-dim);
  margin-top: 0.125rem;
}
.shop__sales {
  font-family: var(--font-display);
  font-size: 1.25rem;
  font-weight: 600;
  white-space: nowrap;
}
.shop__bar {
  height: 0.25rem;
  border-radius: 999px;
  background: var(--color-surface-2);
  margin: 0.625rem 0;
  overflow: hidden;
}
.shop__barfill {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: var(--color-accent);
}
.shop__chips {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  flex-wrap: wrap;
}
.shop__caret {
  margin-left: auto;
  color: var(--color-text-dim);
  transition: transform 200ms;
}
.shop__more {
  margin-top: 0.75rem;
  padding-top: 0.75rem;
  border-top: 1px solid var(--color-border-soft);
}
.paybar {
  display: flex;
  height: 0.5rem;
  border-radius: 999px;
  overflow: hidden;
  background: var(--color-surface-2);
  margin-bottom: 0.625rem;
}
.facts {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.375rem 1rem;
  font-size: 0.8125rem;
}
.facts div {
  display: flex;
  justify-content: space-between;
  gap: 0.5rem;
}
.facts dt {
  color: var(--color-text-muted);
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
}
.facts dd {
  font-variant-numeric: tabular-nums;
  font-weight: 500;
}
.dot {
  display: inline-block;
  width: 0.5rem;
  height: 0.5rem;
  border-radius: 999px;
}
.pay-cash {
  background: var(--color-success);
}
.pay-upi {
  background: var(--color-accent);
}
.pay-card {
  background: var(--color-warn);
}
.pay-other {
  background: var(--color-text-dim);
}

.quiet {
  margin: 1rem 0.25rem 0;
}
.quiet__label {
  font-size: 0.6875rem;
  font-weight: 600;
  color: var(--color-text-dim);
  text-transform: uppercase;
  letter-spacing: 0.06em;
}
.quiet__names {
  font-size: 0.8125rem;
  color: var(--color-text-muted);
  margin-top: 0.125rem;
}

.notice {
  display: flex;
  align-items: center;
  gap: 0.625rem;
  padding: 0.75rem 0.875rem;
  margin-bottom: 0.75rem;
  color: var(--color-danger);
  font-size: 0.875rem;
}
.empty {
  padding: 1.25rem;
  text-align: center;
  color: var(--color-text-muted);
  font-size: 0.875rem;
}
.skeleton {
  background: linear-gradient(90deg, var(--color-surface) 0%, var(--color-surface-2) 50%, var(--color-surface) 100%);
  background-size: 200% 100%;
  animation: shimmer 1.2s linear infinite;
}
@keyframes shimmer {
  from {
    background-position: 200% 0;
  }
  to {
    background-position: -200% 0;
  }
}
@media (prefers-reduced-motion: reduce) {
  .skeleton {
    animation: none;
  }
}
@media (min-width: 60rem) {
  .today {
    max-width: 76rem;
    padding: 1.75rem 2rem 2.5rem;
  }
  .dayline {
    display: flex;
    gap: 0.5rem;
    margin-bottom: 1rem;
  }
  .daylabel {
    margin-right: 0.75rem;
  }
  .dayline > .iconbtn:first-child {
    order: 2;
  }
  .dayline > .iconbtn:last-child {
    order: 3;
  }
  .daylabel {
    order: 1;
    text-align: left;
    padding: 0;
  }
  .daylabel__main {
    font-size: 1.75rem;
  }
  .hero {
    display: grid;
    grid-template-columns: minmax(16rem, auto) 1fr;
    align-items: center;
    column-gap: 2.5rem;
    padding: 1.25rem 1.5rem;
  }
  .hero > .flex {
    grid-row: 1 / span 2;
  }
  .hero__row {
    margin-top: 0;
    padding-top: 0;
    padding-left: 2.5rem;
    border-top: 0;
    border-left: 1px solid var(--color-border-soft);
  }
  .hero__k {
    font-size: 1.625rem;
  }
  .hero__l {
    font-size: 0.75rem;
  }
  .hero__foot {
    grid-column: 2;
    padding-left: 2.5rem;
  }
  .shops {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(20rem, 1fr));
    gap: 0.875rem;
    align-items: start;
  }
  .shop {
    cursor: default;
  }
  .shop:active {
    background: var(--color-surface);
  }
}
</style>
