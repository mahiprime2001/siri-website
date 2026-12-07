<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { format } from 'date-fns'
import { AlertCircle, ChevronDown, RefreshCw, Search, X } from 'lucide-vue-next'
import FilterBar from '../components/FilterBar.vue'
import { apiGet } from '../lib/api'
import { fmtWhen, rupees, shopName } from '../lib/format'

interface BillRow {
  id: string
  store_id: string
  store_name: string
  at: string
  total: number
  subtotal: number
  discount: number
  payment: string
  status: string
  cancelled: boolean
  customer: { name: string; phone: string }
  cashier: string
}
interface BillsPage {
  total_count: number
  page: number
  size: number
  summary: { bills: number; cancelled: number; sales: number; discount: number }
  bills: BillRow[]
}
interface BillDetail {
  id: string
  subtotal: number
  discount: number
  discount_pct: number
  total: number
  cashier: string
  items: { name: string; barcode: string; qty: number; price: number; total: number }[]
}

const SIZE = 30
const today = format(new Date(), 'yyyy-MM-dd')
const from = ref(today)
const to = ref(today)
const store = ref('')
const search = ref('')
const query = ref('')

const rows = ref<BillRow[]>([])
const summary = ref<BillsPage['summary'] | null>(null)
const totalCount = ref(0)
const page = ref(1)
const loading = ref(false)
const error = ref<string | null>(null)

const open = ref<Record<string, boolean>>({})
const details = ref<Record<string, BillDetail | 'loading' | 'failed'>>({})

const oneDay = computed(() => from.value === to.value)
const more = computed(() => rows.value.length < totalCount.value)

let asked = 0
async function load(reset = true) {
  const mine = ++asked
  loading.value = true
  error.value = null
  if (reset) page.value = 1
  try {
    const r = await apiGet<BillsPage>('/api/overview/bills', {
      from: from.value,
      to: to.value,
      store: store.value,
      q: query.value,
      page: page.value,
      size: SIZE,
    })
    if (mine !== asked) return
    rows.value = reset ? r.bills : [...rows.value, ...r.bills]
    summary.value = r.summary
    totalCount.value = r.total_count
    if (reset) open.value = {}
  } catch (e) {
    if (mine === asked) error.value = (e as Error).message
  } finally {
    if (mine === asked) loading.value = false
  }
}
function loadMore() {
  page.value += 1
  load(false)
}

watch([from, to, store, query], () => load())
onMounted(() => load())

// search waits until typing stops
let typing: number | undefined
watch(search, (v) => {
  window.clearTimeout(typing)
  typing = window.setTimeout(() => (query.value = v.trim()), 400)
})

async function toggle(b: BillRow) {
  open.value[b.id] = !open.value[b.id]
  const have = details.value[b.id]
  if (!open.value[b.id] || (have && have !== 'failed')) return
  details.value[b.id] = 'loading'
  try {
    details.value[b.id] = await apiGet<BillDetail>(`/api/overview/bills/${encodeURIComponent(b.id)}`)
  } catch {
    details.value[b.id] = 'failed'
  }
}
function detail(id: string): BillDetail | null {
  const d = details.value[id]
  return d && typeof d === 'object' ? d : null
}
function tax(d: BillDetail) {
  return Math.round((d.total - (d.subtotal - d.discount)) * 100) / 100
}
function who(b: BillRow) {
  const n = b.customer.name.trim()
  return n && !/^walk-?in/i.test(n) ? n : 'Walk-in'
}
</script>

<template>
  <div class="page">
    <header class="page__head">
      <h1 class="page-title">Bills</h1>
      <button class="iconbtn" aria-label="Refresh" :disabled="loading" @click="load()">
        <RefreshCw :size="18" :class="{ 'animate-spin': loading }" />
      </button>
    </header>

    <FilterBar v-model:from="from" v-model:to="to" v-model:store="store" />

    <label class="searchbox">
      <Search :size="16" class="shrink-0 text-[var(--color-text-dim)]" />
      <input v-model="search" type="search" placeholder="Bill no, customer name or phone" enterkeyhint="search" />
      <button v-if="search" aria-label="Clear search" @click="search = ''"><X :size="16" /></button>
    </label>

    <!-- totals for the whole range -->
    <section v-if="summary" class="card totals" :class="{ 'opacity-60': loading }">
      <div>
        <p class="totals__v">{{ rupees(summary.sales) }}</p>
        <p class="totals__l">sales</p>
      </div>
      <div>
        <p class="totals__v">{{ summary.bills }}</p>
        <p class="totals__l">bills</p>
      </div>
      <div>
        <p class="totals__v">{{ rupees(summary.discount) }}</p>
        <p class="totals__l">discount</p>
      </div>
      <div v-if="summary.cancelled">
        <p class="totals__v text-[var(--color-danger)]">{{ summary.cancelled }}</p>
        <p class="totals__l">cancelled</p>
      </div>
    </section>

    <div v-if="error" class="card notice">
      <AlertCircle :size="18" class="shrink-0" />
      <p class="flex-1">{{ error }}</p>
      <button class="btn btn-ghost" @click="load()">Try again</button>
    </div>

    <div v-if="!summary && loading" class="space-y-2.5" aria-busy="true">
      <div v-for="n in 5" :key="n" class="card skeleton h-[4.5rem]" />
    </div>

    <ul v-if="rows.length" class="space-y-2">
      <li v-for="b in rows" :key="b.id">
        <button class="card bill" :class="{ 'bill--off': b.cancelled }" :aria-expanded="!!open[b.id]" @click="toggle(b)">
          <div class="bill__top">
            <div class="min-w-0">
              <p class="bill__who">{{ store ? who(b) : shopName(b.store_name) }}</p>
              <p class="bill__meta">
                {{ fmtWhen(b.at, !oneDay) }}
                <template v-if="!store && who(b) !== 'Walk-in'"> · {{ who(b) }}</template>
              </p>
            </div>
            <div class="text-right shrink-0">
              <p class="bill__total tabular">{{ rupees(b.total) }}</p>
              <p class="bill__meta">
                <span v-if="b.cancelled" class="chip chip-danger">Cancelled</span>
                <template v-else>{{ b.payment || '—' }}</template>
              </p>
            </div>
          </div>

          <div v-if="open[b.id]" class="bill__more">
            <p v-if="details[b.id] === 'loading'" class="bill__note">Loading items…</p>
            <p v-else-if="details[b.id] === 'failed'" class="bill__note text-[var(--color-danger)]">Could not load the items. Tap to try again.</p>
            <template v-else-if="detail(b.id)">
              <ul class="items">
                <li v-for="(it, n) in detail(b.id)!.items" :key="n">
                  <div class="min-w-0">
                    <p class="items__name">{{ it.name }}</p>
                    <p class="items__sub">{{ it.qty }} × {{ rupees(it.price) }}</p>
                  </div>
                  <p class="items__total">{{ rupees(it.total) }}</p>
                </li>
                <li v-if="!detail(b.id)!.items.length"><p class="items__sub">No items on this bill.</p></li>
              </ul>
              <dl class="sums">
                <div><dt>Subtotal</dt><dd>{{ rupees(detail(b.id)!.subtotal) }}</dd></div>
                <div v-if="detail(b.id)!.discount">
                  <dt>Discount<template v-if="detail(b.id)!.discount_pct"> ({{ detail(b.id)!.discount_pct }}%)</template></dt>
                  <dd>− {{ rupees(detail(b.id)!.discount) }}</dd>
                </div>
                <div v-if="tax(detail(b.id)!) > 0.009"><dt>Tax (GST)</dt><dd>{{ rupees(tax(detail(b.id)!)) }}</dd></div>
                <div class="sums__total"><dt>Total</dt><dd>{{ rupees(detail(b.id)!.total) }}</dd></div>
              </dl>
              <p class="bill__note">
                {{ b.id }}<template v-if="b.cashier"> · by {{ b.cashier.trim() }}</template>
                <template v-if="b.customer.phone"> · {{ b.customer.phone }}</template>
              </p>
            </template>
          </div>
          <ChevronDown :size="16" class="bill__caret" :class="{ 'rotate-180': open[b.id] }" />
        </button>
      </li>
    </ul>

    <p v-if="summary && !rows.length && !loading" class="card empty">
      {{ query ? 'No bills match that search.' : 'No bills for these dates.' }}
    </p>

    <button v-if="more" class="btn btn-ghost w-full mt-3 h-11" :disabled="loading" @click="loadMore">
      {{ loading ? 'Loading…' : `Show more (${totalCount - rows.length} left)` }}
    </button>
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
.searchbox {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  height: 2.75rem;
  padding: 0 0.75rem;
  border: 1px solid var(--color-border);
  border-radius: 0.75rem;
  background: var(--color-surface);
}
.searchbox input {
  flex: 1;
  min-width: 0;
  border: 0;
  outline: none;
  background: transparent;
  font: inherit;
  font-size: 0.9375rem;
  color: var(--color-text);
}
.searchbox input::-webkit-search-cancel-button {
  display: none;
}
.searchbox button {
  border: 0;
  background: none;
  color: var(--color-text-dim);
  cursor: pointer;
  display: flex;
}
.totals {
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: 1fr;
  gap: 0.5rem;
  padding: 0.75rem 0.875rem;
  transition: opacity 200ms;
}
.totals__v {
  font-family: var(--font-display);
  font-weight: 600;
  font-size: 1.0625rem;
  line-height: 1.25;
  white-space: nowrap;
}
.totals__l {
  font-size: 0.6875rem;
  color: var(--color-text-dim);
}
.bill {
  position: relative;
  display: block;
  width: 100%;
  text-align: left;
  padding: 0.75rem 2.25rem 0.75rem 0.875rem;
  color: inherit;
  font: inherit;
  cursor: pointer;
}
.bill:active {
  background: var(--color-surface-2);
}
.bill--off .bill__total {
  text-decoration: line-through;
  color: var(--color-text-dim);
}
.bill__top {
  display: flex;
  justify-content: space-between;
  gap: 0.75rem;
}
.bill__who {
  font-weight: 600;
  font-size: 0.9375rem;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.bill__meta {
  font-size: 0.75rem;
  color: var(--color-text-dim);
  margin-top: 0.125rem;
}
.bill__total {
  font-family: var(--font-display);
  font-weight: 600;
  font-size: 1.0625rem;
}
.bill__caret {
  position: absolute;
  right: 0.75rem;
  top: 1.125rem;
  color: var(--color-text-dim);
  transition: transform 200ms;
}
.bill__more {
  margin-top: 0.75rem;
  padding-top: 0.625rem;
  border-top: 1px solid var(--color-border-soft);
}
.bill__note {
  font-size: 0.75rem;
  color: var(--color-text-dim);
  margin-top: 0.5rem;
  word-break: break-all;
}
.items li {
  display: flex;
  justify-content: space-between;
  gap: 0.75rem;
  padding: 0.3125rem 0;
}
.items__name {
  font-size: 0.875rem;
  font-weight: 500;
}
.items__sub {
  font-size: 0.75rem;
  color: var(--color-text-dim);
}
.items__total {
  font-size: 0.875rem;
  font-weight: 500;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.sums {
  margin-top: 0.375rem;
  padding-top: 0.375rem;
  border-top: 1px dashed var(--color-border);
  font-size: 0.8125rem;
}
.sums div {
  display: flex;
  justify-content: space-between;
  padding: 0.125rem 0;
  color: var(--color-text-muted);
  font-variant-numeric: tabular-nums;
}
.sums__total {
  font-weight: 600;
  color: var(--color-text) !important;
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
