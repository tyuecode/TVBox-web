<template>
  <div class="settings-page">
    <div class="settings-grid">
      <!-- 订阅配置 -->
      <section class="card panel">
        <h3>订阅与数据源</h3>
        <p class="panel-hint">本应用不内置任何数据源。请填入你自己的订阅地址并点击「加载订阅」，即可使用搜索、播放与豆瓣热播功能。</p>
        <div class="form-group">
          <label>订阅地址 (JSON)</label>
          <input v-model="subUrl" type="url" placeholder="在这里填入你的订阅地址，例如 https://.../sub/lite.json" />
        </div>
        <div class="form-group">
          <label>访问 Token（可选）</label>
          <input v-model="subToken" type="text" placeholder="留空表示无需 Bearer Token" />
        </div>
        <div class="btn-row">
          <button class="btn-primary" :disabled="store.configLoading" @click="applySubscription">
            {{ store.configLoading ? '加载中...' : '加载订阅' }}
          </button>
          <button class="btn-secondary" @click="clearConfig">清空配置</button>
        </div>
      </section>

      <!-- 播放与性能偏好 -->
      <section class="card panel">
        <h3>播放与性能设置</h3>

        <div class="form-group">
          <label>界面主题</label>
          <select v-model="store.settings.theme">
            <option value="dark">深色模式（推荐）</option>
            <option value="light">浅色模式</option>
          </select>
        </div>

        <div class="form-group">
          <label>默认点播源</label>
          <select v-model="store.settings.defaultSiteKey">
            <option v-for="s in store.config.sites" :key="s.key" :value="s.key">{{ s.name }}</option>
          </select>
        </div>

        <div class="form-group">
          <label>聚合搜索并发上限：{{ store.settings.searchConcurrency }}（建议 8~10）</label>
          <input v-model.number="store.settings.searchConcurrency" type="range" min="4" max="12" step="1" />
        </div>

        <div class="form-group">
          <label>优先播放线路关键词</label>
          <input v-model="store.settings.preferredRouteKeyword" type="text" placeholder="例如 m3u8" />
        </div>

        <label class="checkbox-row">
          <input v-model="store.settings.autoPlayNext" type="checkbox" />
          <span>播完自动连播下一集</span>
        </label>

        <div class="quota-box">
          <div>今日已发出 API 请求：<strong>{{ store.dailyRequests }}</strong> / 100,000</div>
          <button class="btn-secondary" @click="clearAllCaches">清理缓存</button>
        </div>
      </section>
    </div>

    <!-- 源健康度面板 -->
    <section class="card panel health-panel">
      <div class="health-head">
        <h3>数据源健康监控（共 {{ store.config.sites.length }} 个）</h3>
        <button class="btn-secondary" @click="resetSourceHealth">重置健康状态</button>
      </div>
      <div class="health-grid">
        <div v-for="s in store.config.sites" :key="s.key" class="health-item">
          <div class="h-name line-clamp-1">{{ s.name }}</div>
          <div class="h-meta">
            <span>{{ Number(s.searchable) === 0 ? '禁搜' : '可搜' }}</span>
            <span>{{ s.filterable === 1 ? '可筛选' : '' }}</span>
            <span class="status-pill" :class="healthOf(s.key).status">
              {{ labelOf(healthOf(s.key)) }}
            </span>
          </div>
        </div>
      </div>
    </section>
  </div>
</template>

<script setup>
import { ref } from 'vue';
import { store, loadSubscriptionConfig, initConfig, clearAllCaches, resetSourceHealth, showToast } from '../stores/appStore';

const subUrl = ref(store.settings.subscriptionUrl || '');
const subToken = ref(store.settings.subscriptionToken || '');

async function applySubscription() {
  const url = subUrl.value.trim();
  if (!url) {
    showToast('请先填写订阅地址', 'error');
    return;
  }
  clearAllCaches();
  await loadSubscriptionConfig(url, subToken.value.trim());
}

async function clearConfig() {
  subUrl.value = '';
  subToken.value = '';
  store.settings.subscriptionUrl = '';
  store.settings.subscriptionToken = '';
  clearAllCaches();
  initConfig(true);
  showToast('已清空数据源配置', 'success');
}

function healthOf(key) {
  return store.sourceHealth[key] || { status: 'unknown', latency: 0 };
}

function labelOf(h) {
  if (h.status === 'healthy') return `正常 ${h.latency}ms`;
  if (h.status === 'empty') return '空结果';
  if (h.status === 'timeout') return '超时';
  if (h.status === 'degraded') return '已降级';
  if (h.status === 'error') return '异常';
  return '未检测';
}
</script>

<style scoped>
.settings-page {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.settings-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 16px;
}

@media (min-width: 900px) {
  .settings-grid {
    grid-template-columns: 1fr 1fr;
  }
}

.panel {
  padding: 18px;
}

.panel h3 {
  margin: 0 0 14px;
  font-size: 16px;
}

.panel-hint {
  margin: -4px 0 14px;
  font-size: 12px;
  line-height: 1.6;
  color: var(--text-muted);
}

.form-group {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-bottom: 14px;
}

.form-group label {
  font-size: 13px;
  color: var(--text-secondary);
}

.form-group input[type='text'],
.form-group input[type='url'],
.form-group select {
  padding: 9px 12px;
  border-radius: 10px;
  background: var(--bg-secondary);
  border: 1px solid var(--border-color);
  outline: none;
}

.btn-row {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
}

.checkbox-row {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  margin-bottom: 14px;
  cursor: pointer;
}

.quota-box {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  padding-top: 12px;
  border-top: 1px solid var(--border-color);
  font-size: 13px;
  color: var(--text-secondary);
}

.health-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 14px;
  flex-wrap: wrap;
  gap: 10px;
}

.health-head h3 {
  margin: 0;
}

.health-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(210px, 1fr));
  gap: 10px;
}

.health-item {
  padding: 10px 12px;
  border-radius: 10px;
  background: var(--bg-hover);
  border: 1px solid var(--border-color);
}

.h-name {
  font-weight: 600;
  font-size: 13px;
  margin-bottom: 4px;
}

.h-meta {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 11px;
  color: var(--text-muted);
}

.status-pill {
  padding: 2px 7px;
  border-radius: 999px;
  background: var(--bg-secondary);
}

.status-pill.healthy {
  color: var(--success);
}

.status-pill.degraded,
.status-pill.error,
.status-pill.timeout {
  color: var(--danger);
}

.status-pill.empty {
  color: var(--warning);
}
</style>
