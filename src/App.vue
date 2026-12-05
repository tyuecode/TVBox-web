<template>
  <div class="app-shell">
    <NavBar />
    <ToastContainer />

    <main class="main-content">
      <div v-if="store.configLoading && store.config.sites.length === 0" class="boot-state">
        <div class="spinner"></div>
        <p>正在加载订阅源配置...</p>
      </div>

      <div v-else-if="store.configError && store.config.sites.length === 0" class="card error-box">
        <h3>订阅加载失败</h3>
        <p>{{ store.configError }}</p>
        <div class="error-actions">
          <button class="btn-primary" @click="initConfig(true)">重试加载</button>
          <router-link to="/settings" class="btn-secondary">前往设置</router-link>
        </div>
      </div>

      <router-view v-else />
    </main>
  </div>
</template>

<script setup>
import { onMounted } from 'vue';
import NavBar from './components/NavBar.vue';
import ToastContainer from './components/ToastContainer.vue';
import { store, initConfig } from './stores/appStore';

onMounted(() => {
  initConfig();
});
</script>

<style scoped>
.boot-state {
  min-height: 60vh;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 14px;
  color: var(--text-secondary);
}

.spinner {
  width: 36px;
  height: 36px;
  border: 3px solid var(--border-strong);
  border-top-color: var(--accent-2);
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

.error-box {
  max-width: 480px;
  margin: 60px auto;
  padding: 28px;
  text-align: center;
}

.error-box p {
  color: var(--text-secondary);
  margin: 10px 0 20px;
}

.error-actions {
  display: flex;
  justify-content: center;
  gap: 12px;
}
</style>
