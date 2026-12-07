<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { addDays, differenceInCalendarDays, format, parseISO } from 'date-fns'
import { AlertCircle, RefreshCw, TrendingDown, TrendingUp } from 'lucide-vue-next'
import FilterBar from '../components/FilterBar.vue'
import BarChart from '../components/BarChart.vue'
import BarList from '../components/BarList.vue'
import { apiGet } from '../lib/api'
import { rupees, shopName } from '../lib/format'
import { useWide } from '../lib/wide'

interface Sales {
  from: string
  to: string
  totals: { sales: number; bills: number; avg_bill: number; discount: number; prev_sales: number; prev_bills: number }
  by_day: { date: string; sales: number; bills: number }[]
  by_store: { id: string; name: string; sales: number; bills: number; by_day: number[] }[]
  by_hour: { hour: number; sales: number; bills: number }[]
  by_weekday: { day: number; sales: number; bills: number }[]
  pay: { cash: number; upi: number; card: number; other: number }
  top_products: { id: string; name: string; qty: number; sales: number }[]
}

const iso = (d: Date) => format(d, 'yyyy-MM-dd')
const from = ref(iso(addDays(new Date(), -29)))
const to = ref(iso(new Date()))
const store = ref('')
const wide = useWide()
const data = ref<Sales | null>(null)
const loading = ref(false)
const error = ref<string | null>(null)

let asked = 0
async function load() {
  const mine = ++asked
  loading.value = true
  error.value = null
  try {
    const d = await apiGet<Sales>('/api/overview/sales', { from: from.value, to: to.value, store: store.value })
    if (mine === asked) data.value = d
  } catch (e) {
    if (mine === asked) error.value = (e as Error).message
  } finally {
    if (mine === asked) loading.value = false
  }
}
watch([from, to, store], load)
onMounted(load)

const span = computed(() => differenceInCalendarDays(parseISO(to.value), parseISO(from.value)) + 1)
const change = computed(() => {
  const t = data.value?.totals
  if (!t || !t.prev_sales) return null
  return ((t.sales - t.prev_sales) / t.prev_sales) * 100
})
const short = (n: number) =>
  n >= 100000 ? `₹${(n / 100000).toFixed(n >= 1000000 ? 1 : 2)}L` : n >= 1000 ? `₹${(n / 1000).toFixed(1)}k` : rupees(n)

const days = computed(() =>
  (data.value?.by_day ?? []).map((d) => {
    const when = parseISO(d.date)
    return {
      key: d.date,
      label: span.value <= 14 ? format(when, 'EEE d') : format(when, 'd MMM'),
      value: d.sales,
      detail: `${d.bills} bill${d.bills === 1 ? '' : 's'}`,
    }
  })
)
const dayLabelEvery = computed(() => (span.value <= 7 ? 1 : span.value <= 14 ? 2 : Math.ceil(span.value / 6)))

const shops = computed(() =>
  (data.value?.by_store ?? []).map((s) => ({
    key: s.id,
    label: shopName(s.name) || 'No shop set',
    value: s.sales,
    detail: `${s.bills} bills · avg ${rupees(s.bills ? Math.round(s.sales / s.bills) : 0)}`,
  }))
)

const hours = computed(() => {
  const h = data.value?.by_hour ?? []
  const used = h.filter((x) => x.bills)
  if (!used.length) return []
  const lo = Math.min(...used.map((x) => x.hour))
  const hi = Math.max(...used.map((x) => x.hour))
  return h.slice(lo, hi + 1).map((x) => ({
    key: String(x.hour),
    label: format(new Date(2000, 0, 1, x.hour), 'ha').toLowerCase(),
    value: x.sales,
    detail: `${x.bills} bills`,
  }))
})

const weekdays = computed(() => {
  const names = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
  return (data.value?.by_weekday ?? []).map((w) => ({ key: String(w.day), label: names[w.day]!, value: w.sales, detail: `${w.bills} bills` }))
})

const pays = computed(() => {
  const p = data.value?.pay
  if (!p) return []
  const total = p.cash + p.upi + p.card + p.other || 1
  return (
    [
      ['cash', 'Cash'],
      ['upi', 'UPI'],
      ['card', 'Card'],
      ['other', 'Other'],
    ] as const
  )
    .map(([k, label]) => ({ key: k, label, value: p[k], detail: `${Math.round((p[k] / total) * 100)}% of sales` }))
    .filter((x) => x.value > 0)
})

const products = computed(() =>
  (data.value?.top_products ?? []).map((p) => ({ key: p.id, label: p.name, value: p.sales, detail: `${p.qty} sold` }))
)
</script>

<template>
  <div class="page">
    <header class="page__head">
      <h1 class="page-title">Analytics</h1>
      <button class="iconbtn" aria-label="Refresh" :disabled="loading" @click="load">
        <RefreshCw :size="18" :class="{ 'animate-spin': loading }" />
      </button>
    </header>

    <FilterBar v-model:from="from" v-model:to="to" v-model:store="store" :presets="['7d', '30d', 'month', 'lastmonth', 'custom']" />

    <div v-if="error" class="card notice">
      <AlertCircle :size="18" class="shrink-0" />
      <p class="flex-1">{{ error }}</p>
      <button class="btn btn-ghost" @click="load">Try again</button>
    </div>

    <div v-if="!data && loading" class="space-y-2.5" aria-busy="true">
      <div class="card skeleton h-32" />
      <div class="card skeleton h-52" />
      <div class="card skeleton h-40" />
    </div>

    <template v-if="data">
      <!-- headline numbers -->
      <section class="card hero" :class="{ 'opacity-60': loading }">
        <p class="hero__label">Sales</p>
        <p class="hero__value">{{ rupees(Math.round(data.totals.sales)) }}</p>
        <p v-if="change !== null" class="hero__change" :class="change >= 0 ? 'up' : 'down'">
          <component :is="change >= 0 ? TrendingUp : TrendingDown" :size="14" />
          {{ change >= 0 ? '+' : '' }}{{ change.toFixed(1) }}% vs the {{ span }} days before ({{ short(data.totals.prev_sales) }})
        </p>
        <div class="hero__row">
          <div>
            <p class="hero__k">{{ data.totals.bills.toLocaleString('en-IN') }}</p>
            <p class="hero__l">bills</p>
          </div>
          <div>
            <p class="hero__k">{{ rupees(Math.round(data.totals.avg_bill)) }}</p>
            <p class="hero__l">avg bill</p>
          </div>
          <div>
            <p class="hero__k">{{ short(data.totals.discount) }}</p>
            <p class="hero__l">discount</p>
          </div>
        </div>
      </section>

      <div class="blocks">
      <section v-if="span > 1" class="card block block--full">
        <h2 class="block__title">Sales by day</h2>
        <BarChart :items="days" :format="(n) => rupees(Math.round(n))" :label-every="dayLabelEvery" start="last" :height="wide ? 220 : 140" />
      </section>

      <div class="col">
      <section v-if="!store && shops.length > 1" class="card block">
        <h2 class="block__title">By shop</h2>
        <BarList :items="shops" :format="(n) => rupees(Math.round(n))" />
      </section>

      <section v-if="products.length" class="card block block--last">
        <h2 class="block__title">Top products</h2>
        <BarList :items="products" :format="(n) => rupees(Math.round(n))" />
      </section>
      </div>
      <div class="col">
      <section v-if="hours.length" class="card block">
        <h2 class="block__title">Busy hours</h2>
        <BarChart :items="hours" :format="(n) => rupees(Math.round(n))" :height="wide ? 160 : 110" :label-every="2" />
      </section>

      <section v-if="span >= 7" class="card block">
        <h2 class="block__title">By day of the week</h2>
        <BarChart :items="weekdays" :format="(n) => rupees(Math.round(n))" :height="wide ? 160 : 110" />
      </section>

      <section v-if="pays.length" class="card block">
        <h2 class="block__title">How customers paid</h2>
        <BarList :items="pays" :format="(n) => rupees(Math.round(n))" />
      </section>

      </div>
      </div>

      <p v-if="!data.totals.bills" class="card empty">No bills for these dates.</p>
    </template>
  </div>
</template>

<style scoped>
.page {
  max-width: 40rem;
  margin: 0 auto;
  padding: 0.75rem 0.875rem 1.5rem;
  display: flex;
  flex-direction: column;
  gap: 0.625rem;
}
@media (min-width: 60rem) {
  .page {
    padding: 2rem 1.5rem;
  }
}
.page__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.iconbtn {
  height: 2.5rem;
  width: 2.5rem;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 0.75rem;
  border: 1px solid var(--color-border);
  background: var(--color-surface);
  color: var(--color-text-muted);
  cursor: pointer;
}
.hero {
  padding: 1rem;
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
  font-size: 2.125rem;
  font-weight: 600;
  letter-spacing: -0.03em;
  line-height: 1.15;
}
.hero__change {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  font-size: 0.75rem;
  margin-top: 0.25rem;
}
.hero__change.up {
  color: oklch(42% 0.12 155);
}
.hero__change.down {
  color: var(--color-danger);
}
.hero__row {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 0.5rem;
  margin-top: 0.875rem;
  padding-top: 0.75rem;
  border-top: 1px solid var(--color-border-soft);
}
.hero__k {
  font-family: var(--font-display);
  font-size: 1.125rem;
  font-weight: 600;
  white-space: nowrap;
}
.hero__l {
  font-size: 0.6875rem;
  color: var(--color-text-dim);
}
.block {
  padding: 0.875rem 0.9375rem 0.75rem;
}
.block__title {
  font-size: 0.75rem;
  font-weight: 600;
  color: var(--color-text-muted);
  text-transform: uppercase;
  letter-spacing: 0.06em;
  margin-bottom: 0.5rem;
}
.notice {
  display: flex;
  align-items: center;
  gap: 0.625rem;
  padding: 0.75rem 0.875rem;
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
</style>
<style scoped>
.blocks {
  display: flex;
  flex-direction: column;
  gap: 0.625rem;
}
/* Phone: the two desktop columns melt into one list; top products stays last. */
.col {
  display: contents;
}
.block--last {
  order: 1;
}
/* Desktop: hero as one strip, sales-by-day across the top, the rest two to a row. After the base rules so it wins. */
@media (min-width: 60rem) {
  .page {
    max-width: 80rem;
    gap: 1rem;
  }
  .hero {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1.4fr);
    column-gap: 1.5rem;
    align-items: center;
    padding: 1.25rem 1.5rem;
  }
  .hero__value {
    font-size: 2.5rem;
  }
  .hero__row {
    grid-column: 2;
    grid-row: 1 / span 3;
    margin: 0;
    padding: 0.25rem 0 0.25rem 1.5rem;
    border-top: 0;
    border-left: 1px solid var(--color-border-soft);
  }
  .hero__k {
    font-size: 1.5rem;
  }
  .hero__l {
    font-size: 0.75rem;
  }
  .blocks {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 1rem;
    align-items: start;
  }
  .col {
    display: flex;
    flex-direction: column;
    gap: 1rem;
    min-width: 0;
  }
  .block {
    padding: 1.125rem 1.25rem 1rem;
  }
  .block--full {
    grid-column: 1 / -1;
  }
}
</style>
