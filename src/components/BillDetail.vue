<script setup lang="ts">
import { rupees } from '../lib/format'

export interface BillDetailData {
  id: string
  subtotal: number
  discount: number
  discount_pct: number
  total: number
  cashier: string
  items: { name: string; barcode: string; qty: number; price: number; total: number }[]
}

/** A bill's items and sums. Used inside a phone card and in the desktop side panel. */
defineProps<{
  detail: BillDetailData | 'loading' | 'failed' | undefined
  billId: string
  phone?: string
}>()
defineEmits<{ (e: 'retry'): void }>()

function tax(d: BillDetailData) {
  return Math.round((d.total - (d.subtotal - d.discount)) * 100) / 100
}
</script>

<template>
  <div class="bd">
    <p v-if="!detail || detail === 'loading'" class="bd__note">Loading items…</p>
    <p v-else-if="detail === 'failed'" class="bd__note bd__bad">
      Could not load the items. <button class="bd__retry" @click.stop="$emit('retry')">Try again</button>
    </p>
    <template v-else>
      <ul class="items">
        <li v-for="(it, n) in detail.items" :key="n">
          <div class="min-w-0">
            <p class="items__name">{{ it.name }}</p>
            <p class="items__sub">{{ it.qty }} × {{ rupees(it.price) }}</p>
          </div>
          <p class="items__total">{{ rupees(it.total) }}</p>
        </li>
        <li v-if="!detail.items.length"><p class="items__sub">No items on this bill.</p></li>
      </ul>
      <dl class="sums">
        <div><dt>Subtotal</dt><dd>{{ rupees(detail.subtotal) }}</dd></div>
        <div v-if="detail.discount">
          <dt>Discount<template v-if="detail.discount_pct"> ({{ detail.discount_pct }}%)</template></dt>
          <dd>− {{ rupees(detail.discount) }}</dd>
        </div>
        <div v-if="tax(detail) > 0.009"><dt>Tax (GST)</dt><dd>{{ rupees(tax(detail)) }}</dd></div>
        <div class="sums__total"><dt>Total</dt><dd>{{ rupees(detail.total) }}</dd></div>
      </dl>
      <p class="bd__note">
        {{ billId }}<template v-if="detail.cashier"> · by {{ detail.cashier.trim() }}</template>
        <template v-if="phone"> · {{ phone }}</template>
      </p>
    </template>
  </div>
</template>

<style scoped>
.bd__note {
  font-size: 0.75rem;
  color: var(--color-text-dim);
  margin-top: 0.5rem;
  word-break: break-all;
}
.bd__bad {
  color: var(--color-danger);
}
.bd__retry {
  border: 0;
  background: none;
  color: var(--color-accent);
  font: inherit;
  text-decoration: underline;
  cursor: pointer;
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
</style>
