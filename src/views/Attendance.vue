<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { differenceInCalendarDays, format, parseISO } from 'date-fns'
import { AlertCircle, ChevronDown, RefreshCw, X } from 'lucide-vue-next'
import FilterBar from '../components/FilterBar.vue'
import { apiGet } from '../lib/api'
import { fmtTime, shopName } from '../lib/format'

interface Rec {
  employee_id: string
  store_id: string
  type: string
  at: string
  photo_url: string | null
}
interface Emp {
  id: string
  name: string
  store_id: string
  photo_url: string | null
  roaming: boolean
}
interface AttendanceData {
  from: string
  to: string
  today: string
  stores: { id: string; name: string }[]
  employees: Emp[]
  records: Rec[]
}
interface Session {
  in?: Rec
  out?: Rec
}
interface DayLine {
  day: string
  sessions: Session[]
  minutes: number
  open: boolean // still in (today, last scan was "in")
}
interface Person {
  emp: Emp
  days: DayLine[]
  minutes: number
  firstIns: number[] // minutes after midnight, for "usually in at"
}

const todayKey = format(new Date(), 'yyyy-MM-dd')
const from = ref(todayKey)
const to = ref(todayKey)
const store = ref('')
const data = ref<AttendanceData | null>(null)
const loading = ref(false)
const error = ref<string | null>(null)
const open = ref<Record<string, boolean>>({})
const photo = ref<{ url: string; label: string } | null>(null)

const oneDay = computed(() => from.value === to.value)
const isToday = computed(() => oneDay.value && from.value === todayKey)
const dayCount = computed(() => differenceInCalendarDays(parseISO(to.value), parseISO(from.value)) + 1)

let asked = 0
async function load() {
  const mine = ++asked
  loading.value = true
  error.value = null
  try {
    const d = await apiGet<AttendanceData>('/api/overview/attendance', { from: from.value, to: to.value, store: store.value })
    if (mine === asked) {
      data.value = d
      open.value = {}
    }
  } catch (e) {
    if (mine === asked) error.value = (e as Error).message
  } finally {
    if (mine === asked) loading.value = false
  }
}
watch([from, to, store], load)

let timer: number | undefined
onMounted(() => {
  load()
  timer = window.setInterval(() => {
    if (isToday.value && document.visibilityState === 'visible' && !loading.value) load()
  }, 60_000)
})
onUnmounted(() => window.clearInterval(timer))

function minutesBetween(a: string, b: string) {
  return Math.max(0, Math.round((parseISO(b).getTime() - parseISO(a).getTime()) / 60000))
}
function nowStamp() {
  return format(new Date(), "yyyy-MM-dd'T'HH:mm:ss")
}

/** One person's scans on one day -> in/out pairs and minutes worked. */
function dayLine(day: string, recs: Rec[]): DayLine {
  const sessions: Session[] = []
  for (const r of recs) {
    const last = sessions[sessions.length - 1]
    if (r.type === 'in') sessions.push({ in: r })
    else if (last && last.in && !last.out) last.out = r
    else sessions.push({ out: r })
  }
  let minutes = 0
  let isOpen = false
  sessions.forEach((s, n) => {
    if (s.in && s.out) minutes += minutesBetween(s.in.at, s.out.at)
    else if (s.in && !s.out && n === sessions.length - 1 && day === todayKey) {
      isOpen = true
      minutes += minutesBetween(s.in.at, nowStamp())
    }
  })
  return { day, sessions, minutes, open: isOpen }
}

/** Shops -> people, each with their days. */
const groups = computed(() => {
  const d = data.value
  if (!d) return []
  const byEmp = new Map<string, Map<string, Rec[]>>()
  for (const r of d.records) {
    const days = byEmp.get(r.employee_id) ?? new Map<string, Rec[]>()
    const day = r.at.slice(0, 10)
    days.set(day, [...(days.get(day) ?? []), r])
    byEmp.set(r.employee_id, days)
  }
  const people: Person[] = d.employees.map((emp) => {
    const days = [...(byEmp.get(emp.id) ?? new Map()).entries()]
      .sort((a, b) => (a[0] < b[0] ? 1 : -1))
      .map(([day, recs]) => dayLine(day, recs))
    const firstIns = days
      .map((l) => l.sessions.find((s) => s.in)?.in?.at)
      .filter((x): x is string => !!x)
      .map((at) => Number(at.slice(11, 13)) * 60 + Number(at.slice(14, 16)))
    return { emp, days, minutes: days.reduce((m, l) => m + l.minutes, 0), firstIns }
  })
  const names = new Map(d.stores.map((s) => [s.id, s.name]))
  const shops = new Map<string, Person[]>()
  for (const p of people) {
    const key = store.value || p.emp.store_id
    shops.set(key, [...(shops.get(key) ?? []), p])
  }
  const rank = (p: Person) => (p.days[0]?.open ? 0 : p.days.length ? 1 : 2)
  return [...shops.entries()]
    .map(([id, list]) => ({
      id,
      name: shopName(names.get(id) ?? 'Other'),
      people: list.sort((a, b) => rank(a) - rank(b) || a.emp.name.localeCompare(b.emp.name)),
      came: list.filter((p) => p.days.length).length,
      inNow: list.filter((p) => p.days[0]?.open).length,
    }))
    .sort((a, b) => a.name.localeCompare(b.name))
})

const totals = computed(() => {
  const all = groups.value.flatMap((g) => g.people)
  return {
    people: all.length,
    came: all.filter((p) => p.days.length).length,
    inNow: all.filter((p) => p.days[0]?.open).length,
    minutes: all.reduce((m, p) => m + p.minutes, 0),
  }
})

function hours(min: number) {
  if (!min) return '—'
  const h = Math.floor(min / 60)
  const m = min % 60
  return h ? `${h}h ${m.toString().padStart(2, '0')}m` : `${m}m`
}
function status(p: Person): { text: string; cls: string } {
  const l = p.days[0]
  if (!l) return { text: 'Absent', cls: 'chip-danger' }
  if (l.open) return { text: 'In now', cls: 'chip-success' }
  const last = l.sessions[l.sessions.length - 1]
  if (last.in && !last.out) return { text: 'No out scan', cls: 'chip-warn' }
  return { text: 'Left', cls: '' }
}
function span(s: Session, day: string) {
  const a = s.in ? fmtTime(s.in.at) : '?'
  const b = s.out ? fmtTime(s.out.at) : day === todayKey ? 'now' : '?'
  return `${a} – ${b}`
}
function usual(p: Person) {
  if (!p.firstIns.length) return ''
  const sorted = [...p.firstIns].sort((a, b) => a - b)
  const mid = sorted[Math.floor(sorted.length / 2)]
  const d = new Date(2000, 0, 1, Math.floor(mid / 60), mid % 60)
  return format(d, 'h:mm a').toLowerCase()
}
function face(p: Person) {
  return p.emp.photo_url || p.days[0]?.sessions[0]?.in?.photo_url || null
}
function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('')
}
function dayName(day: string) {
  return format(parseISO(day), 'EEE d MMM')
}
</script>

<template>
  <div class="page">
    <header class="page__head">
      <h1 class="page-title">Attendance</h1>
      <button class="iconbtn" aria-label="Refresh" :disabled="loading" @click="load">
        <RefreshCw :size="18" :class="{ 'animate-spin': loading }" />
      </button>
    </header>

    <FilterBar v-model:from="from" v-model:to="to" v-model:store="store" :max-days="31" :presets="['today', 'yesterday', '7d', 'month', 'custom']" />

    <section v-if="data" class="card totals" :class="{ 'opacity-60': loading }">
      <template v-if="oneDay">
        <div v-if="isToday">
          <p class="totals__v text-[var(--color-success)]">{{ totals.inNow }}</p>
          <p class="totals__l">in now</p>
        </div>
        <div>
          <p class="totals__v">{{ totals.came }}<span>/{{ totals.people }}</span></p>
          <p class="totals__l">came</p>
        </div>
        <div>
          <p class="totals__v" :class="{ 'text-[var(--color-danger)]': totals.people - totals.came }">{{ totals.people - totals.came }}</p>
          <p class="totals__l">absent</p>
        </div>
      </template>
      <template v-else>
        <div>
          <p class="totals__v">{{ totals.came }}<span>/{{ totals.people }}</span></p>
          <p class="totals__l">people came</p>
        </div>
        <div>
          <p class="totals__v">{{ dayCount }}</p>
          <p class="totals__l">days</p>
        </div>
      </template>
      <div>
        <p class="totals__v">{{ hours(totals.minutes) }}</p>
        <p class="totals__l">hours worked</p>
      </div>
    </section>

    <div v-if="error" class="card notice">
      <AlertCircle :size="18" class="shrink-0" />
      <p class="flex-1">{{ error }}</p>
      <button class="btn btn-ghost" @click="load">Try again</button>
    </div>

    <div v-if="!data && loading" class="space-y-2.5" aria-busy="true">
      <div v-for="n in 4" :key="n" class="card skeleton h-16" />
    </div>

    <div class="shops">
    <section v-for="g in groups" :key="g.id" class="shop">
      <h2 class="shop__title">
        <span>{{ g.name }}</span>
        <span class="shop__count">
          <template v-if="isToday">{{ g.inNow }} in · </template>{{ g.came }}/{{ g.people.length }} came
        </span>
      </h2>
      <ul class="card people">
        <li v-for="p in g.people" :key="p.emp.id">
          <button class="person" :aria-expanded="!!open[p.emp.id]" @click="open[p.emp.id] = !open[p.emp.id]">
            <span class="avatar" :class="{ 'avatar--off': !p.days.length }">
              <img v-if="face(p)" :src="face(p)!" alt="" loading="lazy" />
              <template v-else>{{ initials(p.emp.name) }}</template>
            </span>
            <span class="person__main">
              <span class="person__name">{{ p.emp.name }}</span>
              <span class="person__sub">
                <template v-if="oneDay">
                  <template v-if="p.days[0]">{{ p.days[0].sessions.map((s) => span(s, p.days[0]!.day)).join(', ') }}</template>
                  <template v-else>No scan</template>
                </template>
                <template v-else>
                  {{ p.days.length }} of {{ dayCount }} days<template v-if="usual(p)"> · usually in {{ usual(p) }}</template>
                </template>
              </span>
            </span>
            <span class="person__end">
              <span v-if="oneDay" class="chip" :class="status(p).cls">{{ status(p).text }}</span>
              <span class="person__hours">{{ hours(p.minutes) }}</span>
            </span>
            <ChevronDown :size="16" class="person__caret" :class="{ 'rotate-180': open[p.emp.id] }" />
          </button>

          <div v-if="open[p.emp.id]" class="person__more">
            <p v-if="!p.days.length" class="muted">No scans {{ oneDay ? 'on this day' : 'in these days' }}.</p>
            <div v-for="l in p.days" :key="l.day" class="dayrow">
              <p v-if="!oneDay" class="dayrow__day">{{ dayName(l.day) }} <span>{{ hours(l.minutes) }}</span></p>
              <div class="scans">
                <template v-for="(s, n) in l.sessions" :key="n">
                  <button v-if="s.in" class="scan" @click="s.in.photo_url && (photo = { url: s.in.photo_url, label: `${p.emp.name} · in ${fmtTime(s.in.at)}` })">
                    <img v-if="s.in.photo_url" :src="s.in.photo_url" alt="" loading="lazy" />
                    <span>In {{ fmtTime(s.in.at) }}</span>
                  </button>
                  <button v-if="s.out" class="scan" @click="s.out.photo_url && (photo = { url: s.out.photo_url, label: `${p.emp.name} · out ${fmtTime(s.out.at)}` })">
                    <img v-if="s.out.photo_url" :src="s.out.photo_url" alt="" loading="lazy" />
                    <span>Out {{ fmtTime(s.out.at) }}</span>
                  </button>
                </template>
              </div>
            </div>
            <p v-if="p.emp.roaming" class="muted">Works at more than one shop.</p>
          </div>
        </li>
      </ul>
    </section>
    </div>

    <p v-if="data && !groups.length" class="card empty">No staff set up for attendance here.</p>

    <!-- photo, full screen -->
    <div v-if="photo" class="viewer" role="dialog" aria-modal="true" @click="photo = null">
      <button class="viewer__close" aria-label="Close"><X :size="22" /></button>
      <img :src="photo.url" alt="" />
      <p>{{ photo.label }}</p>
    </div>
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
  font-size: 1.125rem;
  line-height: 1.25;
  white-space: nowrap;
}
.totals__v span {
  font-size: 0.8125rem;
  color: var(--color-text-dim);
}
.totals__l {
  font-size: 0.6875rem;
  color: var(--color-text-dim);
}
.shop {
  margin-top: 0.5rem;
}
.shop__title {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 0.5rem;
  margin: 0 0.25rem 0.375rem;
  font-size: 0.875rem;
  font-weight: 600;
}
.shop__count {
  font-size: 0.75rem;
  font-weight: 500;
  color: var(--color-text-dim);
}
.people li + li {
  border-top: 1px solid var(--color-border-soft);
}
.person {
  display: grid;
  grid-template-columns: auto 1fr auto auto;
  align-items: center;
  gap: 0.625rem;
  width: 100%;
  padding: 0.625rem 0.75rem;
  background: none;
  border: 0;
  text-align: left;
  font: inherit;
  color: inherit;
  cursor: pointer;
}
.person:active {
  background: var(--color-surface-2);
}
.avatar {
  height: 2.5rem;
  width: 2.5rem;
  border-radius: 999px;
  overflow: hidden;
  background: var(--color-surface-2);
  color: var(--color-text-muted);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 0.8125rem;
  font-weight: 600;
}
.avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.avatar--off {
  opacity: 0.45;
}
.person__main {
  min-width: 0;
  display: flex;
  flex-direction: column;
}
.person__name {
  font-weight: 600;
  font-size: 0.9375rem;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.person__sub {
  font-size: 0.75rem;
  color: var(--color-text-dim);
}
.person__end {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 0.1875rem;
}
.person__hours {
  font-size: 0.75rem;
  font-weight: 500;
  color: var(--color-text-muted);
  font-variant-numeric: tabular-nums;
}
.person__caret {
  color: var(--color-text-dim);
  transition: transform 200ms;
}
.person__more {
  padding: 0 0.75rem 0.75rem 3.875rem;
}
.dayrow + .dayrow {
  margin-top: 0.625rem;
}
.dayrow__day {
  font-size: 0.75rem;
  font-weight: 600;
  margin-bottom: 0.25rem;
}
.dayrow__day span {
  font-weight: 500;
  color: var(--color-text-dim);
  margin-left: 0.25rem;
}
.scans {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}
.scan {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.25rem;
  background: none;
  border: 0;
  padding: 0;
  font: inherit;
  font-size: 0.6875rem;
  color: var(--color-text-muted);
  cursor: pointer;
}
.scan img {
  height: 3.5rem;
  width: 3.5rem;
  object-fit: cover;
  border-radius: 0.5rem;
  border: 1px solid var(--color-border);
}
.muted {
  font-size: 0.75rem;
  color: var(--color-text-dim);
  margin-top: 0.375rem;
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
.viewer {
  position: fixed;
  inset: 0;
  z-index: 50;
  background: oklch(10% 0.01 258 / 0.92);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.75rem;
  padding: 1rem;
}
.viewer img {
  max-width: 100%;
  max-height: 75dvh;
  border-radius: 0.75rem;
}
.viewer p {
  color: white;
  font-size: 0.875rem;
}
.viewer__close {
  position: absolute;
  top: 1rem;
  right: 1rem;
  height: 2.75rem;
  width: 2.75rem;
  border-radius: 999px;
  border: 0;
  background: oklch(100% 0 0 / 0.15);
  color: white;
  display: flex;
  align-items: center;
  justify-content: center;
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
.shops {
  display: flex;
  flex-direction: column;
  gap: 0.625rem;
}
/* Desktop: wider page, shops side by side. Kept after the base rules so it wins. */
@media (min-width: 60rem) {
  .page {
    max-width: 80rem;
    gap: 1rem;
  }
  .shops {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(26rem, 1fr));
    gap: 1rem 1.25rem;
    align-items: start;
  }
  .person:hover {
    background: var(--color-surface-2);
  }
}
</style>
