<template>
  <!-- Desktop Top Nav -->
  <header class="desktop-nav glass">
    <div class="nav-inner">
      <router-link to="/" class="brand">
        <span class="brand-dot"></span>
        <span class="gradient-text brand-title">TVBox</span>
        <span class="brand-badge">WEB</span>
      </router-link>

      <nav class="nav-links">
        <router-link v-for="item in navItems" :key="item.to" :to="item.to" class="nav-link" active-class="active">
          <component :is="item.icon" :size="17" />
          <span>{{ item.label }}</span>
        </router-link>
      </nav>

      <div class="nav-actions">
        <form class="quick-search" @submit.prevent="goSearch">
          <Search :size="15" class="qs-icon" />
          <input v-model="kw" type="text" placeholder="全网聚合搜索..." />
        </form>
        <button class="icon-btn" title="切换主题" @click="toggleTheme">
          <Sun v-if="store.settings.theme === 'dark'" :size="18" />
          <Moon v-else :size="18" />
        </button>
      </div>
    </div>
  </header>

  <!-- Mobile Bottom Tab Bar -->
  <nav class="mobile-tab glass">
    <router-link v-for="item in mobileItems" :key="item.to" :to="item.to" class="tab-item" active-class="active">
      <component :is="item.icon" :size="20" />
      <span>{{ item.label }}</span>
    </router-link>
  </nav>
</template>

<script setup>
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import { Home, Search, Bookmark, Settings, Sun, Moon } from 'lucide-vue-next';
import { store } from '../stores/appStore';

const router = useRouter();
const kw = ref('');

const navItems = [
  { to: '/', label: '首页', icon: Home },
  { to: '/search', label: '搜索', icon: Search },
  { to: '/library', label: '片库', icon: Bookmark },
  { to: '/settings', label: '设置', icon: Settings },
];

const mobileItems = [
  { to: '/', label: '首页', icon: Home },
  { to: '/search', label: '搜索', icon: Search },
  { to: '/library', label: '我的', icon: Bookmark },
  { to: '/settings', label: '设置', icon: Settings },
];

function goSearch() {
  const q = kw.value.trim();
  if (!q) {
    router.push('/search');
    return;
  }
  router.push({ path: '/search', query: { q } });
  kw.value = '';
}

function toggleTheme() {
  store.settings.theme = store.settings.theme === 'dark' ? 'light' : 'dark';
}
</script>

<style scoped>
.desktop-nav {
  display: none;
}

@media (min-width: 768px) {
  .desktop-nav {
    display: block;
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    z-index: 60;
    height: 62px;
    border-top: none;
    border-left: none;
    border-right: none;
  }
}

.nav-inner {
  max-width: 1440px;
  height: 100%;
  margin: 0 auto;
  padding: 0 24px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
}

.brand {
  display: flex;
  align-items: center;
  gap: 8px;
  font-weight: 800;
  font-size: 19px;
}

.brand-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: linear-gradient(135deg, var(--accent), var(--accent-2));
  box-shadow: 0 0 12px var(--accent);
}

.brand-badge {
  font-size: 10px;
  padding: 2px 6px;
  border-radius: 6px;
  background: var(--bg-hover);
  border: 1px solid var(--border-color);
  color: var(--text-secondary);
}

.nav-links {
  display: flex;
  align-items: center;
  gap: 6px;
}

.nav-link {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 12px;
  border-radius: 10px;
  color: var(--text-secondary);
  font-weight: 500;
  transition: all 0.15s ease;
}

.nav-link:hover {
  color: var(--text-primary);
  background: var(--bg-hover);
}

.nav-link.active {
  color: #fff;
  background: linear-gradient(135deg, var(--accent), var(--accent-2));
  box-shadow: 0 4px 14px var(--accent-glow);
}

.nav-actions {
  display: flex;
  align-items: center;
  gap: 10px;
}

.quick-search {
  position: relative;
  display: flex;
  align-items: center;
}

.qs-icon {
  position: absolute;
  left: 11px;
  color: var(--text-muted);
  pointer-events: none;
}

.quick-search input {
  width: 200px;
  padding: 7px 12px 7px 32px;
  border-radius: 999px;
  background: var(--bg-hover);
  border: 1px solid var(--border-color);
  outline: none;
  font-size: 13px;
  transition: width 0.2s ease, border-color 0.2s ease;
}

.quick-search input:focus {
  width: 250px;
  border-color: var(--accent);
}

.icon-btn {
  width: 36px;
  height: 36px;
  border-radius: 10px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: var(--bg-hover);
  border: 1px solid var(--border-color);
  color: var(--text-primary);
}

/* Mobile bottom bar */
.mobile-tab {
  position: fixed;
  bottom: 0;
  left: 0;
  right: 0;
  z-index: 60;
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  padding: 6px 4px calc(6px + env(safe-area-inset-bottom));
  border-bottom: none;
  border-left: none;
  border-right: none;
}

@media (min-width: 768px) {
  .mobile-tab {
    display: none;
  }
}

.tab-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
  font-size: 11px;
  color: var(--text-muted);
  padding: 4px 0;
  transition: color 0.15s ease;
}

.tab-item.active {
  color: var(--accent-2);
  font-weight: 600;
}
</style>
