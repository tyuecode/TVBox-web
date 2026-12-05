<template>
  <div class="library-page">
    <div class="lib-header">
      <div class="tab-switch">
        <button class="tab-btn" :class="{ active: tab === 'history' }" @click="tab = 'history'">
          观看历史 ({{ store.history.length }})
        </button>
        <button class="tab-btn" :class="{ active: tab === 'favorites' }" @click="tab = 'favorites'">
          我的收藏 ({{ store.favorites.length }})
        </button>
      </div>
      <button v-if="tab === 'history' && store.history.length" class="btn-secondary" @click="clearHistory">
        清空历史
      </button>
      <button v-if="tab === 'favorites' && store.favorites.length" class="btn-secondary" @click="clearFavorites">
        清空收藏
      </button>
    </div>

    <!-- 观看历史 -->
    <div v-if="tab === 'history'">
      <div v-if="store.history.length" class="poster-grid">
        <div v-for="item in store.history" :key="item.siteKey + '_' + item.vod_id" class="lib-item">
          <PosterCard :item="item" show-source />
          <div class="progress-caption line-clamp-1">
            {{ item.episodeTitle }} · {{ formatTime(item.currentTime) }}
          </div>
        </div>
      </div>
      <div v-else class="card empty-box">暂无观看记录</div>
    </div>

    <!-- 我的收藏 -->
    <div v-if="tab === 'favorites'">
      <div v-if="store.favorites.length" class="poster-grid">
        <PosterCard
          v-for="item in store.favorites"
          :key="item.siteKey + '_' + item.vod_id"
          :item="item"
          show-source
        />
      </div>
      <div v-else class="card empty-box">暂无收藏影片，去详情页点击“收藏”吧</div>
    </div>
  </div>
</template>

<script setup>
import { ref } from 'vue';
import PosterCard from '../components/PosterCard.vue';
import { store, showToast } from '../stores/appStore';

const tab = ref('history');

function formatTime(sec = 0) {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function clearHistory() {
  store.history = [];
  store.progressMap = {};
  showToast('已清空观看历史与进度', 'success');
}

function clearFavorites() {
  store.favorites = [];
  showToast('已清空收藏', 'success');
}
</script>

<style scoped>
.lib-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  margin-bottom: 18px;
  flex-wrap: wrap;
}

.tab-switch {
  display: flex;
  gap: 8px;
}

.tab-btn {
  padding: 8px 16px;
  border-radius: 10px;
  background: var(--bg-card);
  border: 1px solid var(--border-color);
  font-weight: 600;
  color: var(--text-secondary);
}

.tab-btn.active {
  background: linear-gradient(135deg, var(--accent), var(--accent-2));
  border-color: transparent;
  color: #fff;
}

.progress-caption {
  font-size: 11px;
  color: var(--accent-2);
  margin-top: 3px;
}

.empty-box {
  padding: 48px 20px;
  text-align: center;
  color: var(--text-muted);
}
</style>
