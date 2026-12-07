import { createRouter, createWebHistory } from 'vue-router'
import { useAuth } from '../lib/auth'

const routes = [
  {
    path: '/login',
    name: 'login',
    component: () => import('../views/Login.vue'),
    meta: { public: true },
  },
  {
    path: '/',
    component: () => import('../views/AppLayout.vue'),
    meta: { requiresAuth: true },
    children: [
      { path: '', redirect: { name: 'today' } },
      {
        path: 'today',
        name: 'today',
        component: () => import('../views/Today.vue'),
      },
      {
        path: 'bills',
        name: 'bills',
        component: () => import('../views/Bills.vue'),
      },
      {
        path: 'analytics',
        name: 'analytics',
        component: () => import('../views/Analytics.vue'),
      },
      {
        path: 'attendance',
        name: 'attendance',
        component: () => import('../views/Attendance.vue'),
      },
    ],
  },
  { path: '/:pathMatch(.*)*', redirect: { name: 'today' } },
]

const router = createRouter({
  history: createWebHistory(),
  routes,
})

router.beforeEach((to) => {
  const { isAuthenticated, isAdmin } = useAuth()
  if (to.meta.requiresAuth && (!isAuthenticated.value || !isAdmin.value)) {
    return { name: 'login', query: { redirect: to.fullPath } }
  }
  if (to.name === 'login' && isAuthenticated.value && isAdmin.value) {
    return { name: 'today' }
  }
})

export default router
