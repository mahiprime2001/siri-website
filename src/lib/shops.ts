import { ref } from 'vue'
import { apiGet } from './api'

export interface Shop {
  id: string
  name: string
  code: string
}

const shops = ref<Shop[]>([])
let loading: Promise<void> | null = null

/** The active shops, read once per visit and shared by every page. */
export function useShops() {
  if (!loading) {
    loading = apiGet<{ stores: Shop[] }>('/api/overview/stores')
      .then((r) => {
        shops.value = r.stores
      })
      .catch(() => {
        loading = null
      })
  }
  return shops
}
