<template>
  <div class="detail-page">
    <div v-if="loading" class="card loading-box">
      <div class="skeleton" style="height: 220px; width: 100%"></div>
    </div>

    <div v-else-if="error" class="card error-box">
      <p>{{ error }}</p>
      <button class="btn-primary" @click="loadDetail">重新加载</button>
    </div>

    <template v-else-if="vod">
      <!-- 播放器区域 -->
      <div class="player-section">
        <VideoPlayer
          v-if="resolvedPlay.url"
          :src="resolvedPlay.url"
          :mode="resolvedPlay.mode"
          :title="`${vod.vod_name} - ${currentEpisode?.title || ''}`"
          :start-time="resumeStartTime"
          :has-prev="currentEpIdx > 0"
          :has-next="currentEpIdx < currentEpisodes.length - 1"
          :auto-play-next="store.settings.autoPlayNext"
          @progress="onPlayerProgress"
          @prev="selectEpisode(currentEpIdx - 1)"
          @next="selectEpisode(currentEpIdx + 1)"
          @error="handlePlayError"
        />
        <div v-else class="card no-play-box">
          <p>{{ resolving ? '正在解析播放地址...' : '暂无可播放线路' }}</p>
        </div>
      </div>

      <!-- 影片信息卡片 -->
      <div class="info-card card">
        <img
          v-if="vod.vod_pic"
          :src="vod.vod_pic"
          :alt="vod.vod_name"
          class="info-poster"
          referrerpolicy="no-referrer"
        />
        <div class="info-body">
          <div class="info-top">
            <div>
              <h1 class="vod-title">{{ vod.vod_name }}</h1>
              <div class="meta-tags">
                <span class="tag accent">{{ vod.siteName }}</span>
                <span v-if="vod.type_name" class="tag">{{ vod.type_name }}</span>
                <span v-if="vod.vod_remarks" class="tag">{{ vod.vod_remarks }}</span>
                <span v-if="vod.vod_year" class="tag">{{ vod.vod_year }}</span>
                <span v-if="vod.vod_area" class="tag">{{ vod.vod_area }}</span>
              </div>
            </div>
            <button class="btn-secondary" @click="onToggleFav">
              <Heart :size="16" :fill="favState ? 'currentColor' : 'none'" />
              {{ favState ? '已收藏' : '收藏' }}
            </button>
          </div>

          <p v-if="vod.vod_director" class="meta-line"><strong>导演：</strong>{{ vod.vod_director }}</p>
          <p v-if="vod.vod_actor" class="meta-line"><strong>主演：</strong>{{ vod.vod_actor }}</p>
          <p v-if="vod.vod_content" class="vod-desc">{{ vod.vod_content }}</p>
        </div>
      </div>

      <!-- 线路切换 + 选集网格 -->
      <div v-if="vod.routes.length" class="routes-card card">
        <div class="routes-header">
          <h3>播放线路</h3>
          <div class="route-tabs">
            <button
              v-for="(r, idx) in vod.routes"
              :key="r.name + idx"
              class="route-btn"
              :class="{ active: idx === currentRouteIdx }"
              @click="selectRoute(idx)"
            >
              {{ r.name }} ({{ r.episodes.length }})
            </button>
          </div>
        </div>

        <div class="ep-grid">
          <button
            v-for="(ep, idx) in currentEpisodes"
            :key="ep.title + idx"
            class="ep-btn"
            :class="{ active: idx === currentEpIdx }"
            @click="selectEpisode(idx)"
          >
            {{ ep.title }}
          </button>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, watch } from 'vue';
import { Heart } from 'lucide-vue-next';
import VideoPlayer from '../components/VideoPlayer.vue';
import {
  store,
  toggleFavorite,
  isFavorite,
  saveWatchProgress,
  getWatchProgress,
  showToast,
  reportSourceHealth,
} from '../stores/appStore';
import { fetchVodDetail, resolvePlayUrl } from '../api/cms';

const props = defineProps({
  siteKey: { type: String, required: true },
  vodId: { type: String, required: true },
});

const loading = ref(true);
const error = ref('');
const vod = ref(null);
const currentRouteIdx = ref(0);
const currentEpIdx = ref(0);
const resolving = ref(false);
const resolvedPlay = ref({ mode: 'direct', url: '' });
const resumeStartTime = ref(0);
const favState = ref(false);
const triedRoutes = new Set();

const currentEpisodes = computed(() => vod.value?.routes[currentRouteIdx.value]?.episodes || []);
const currentEpisode = computed(() => currentEpisodes.value[currentEpIdx.value] || null);

async function loadDetail() {
  loading.value = true;
  error.value = '';
  triedRoutes.clear();

  const site = store.config.sites.find((s) => s.key === props.siteKey);
  if (!site) {
    error.value = '未找到对应数据源配置';
    loading.value = false;
    return;
  }

  try {
    const detail = await fetchVodDetail(site, props.vodId);
    vod.value = detail;
    favState.value = isFavorite(site.key, detail.vod_id);
    reportSourceHealth(site.key, 'healthy', detail.latency);

    // 恢复上次播放进度或匹配偏好线路
    const saved = getWatchProgress(site.key, detail.vod_id);
    let initRoute = 0;
    let initEp = 0;

    if (saved) {
      const foundRoute = detail.routes.findIndex((r) => r.name === saved.routeName);
      if (foundRoute !== -1) initRoute = foundRoute;
      initEp = Math.min(saved.episodeIndex || 0, (detail.routes[initRoute]?.episodes.length || 1) - 1);
      resumeStartTime.value = saved.currentTime || 0;
      if (resumeStartTime.value > 5) {
        showToast(`已定位至上次观看：${saved.episodeTitle}`, 'info');
      }
    } else if (store.settings.preferredRouteKeyword) {
      const kw = store.settings.preferredRouteKeyword.toLowerCase();
      const prefIdx = detail.routes.findIndex((r) => r.name.toLowerCase().includes(kw));
      if (prefIdx !== -1) initRoute = prefIdx;
    }

    currentRouteIdx.value = initRoute;
    currentEpIdx.value = initEp;
    if (detail.routes.length > 0) {
      await playCurrentEpisode();
    }
  } catch (err) {
    error.value = err.message || '详情加载失败';
    reportSourceHealth(props.siteKey, 'error');
  } finally {
    loading.value = false;
  }
}

async function playCurrentEpisode() {
  const ep = currentEpisode.value;
  if (!ep) return;
  resolving.value = true;
  resolvedPlay.value = { mode: 'direct', url: '' };
  try {
    resolvedPlay.value = await resolvePlayUrl(ep.url, store.config.parses);
  } catch (err) {
    showToast(err.message || '地址解析失败', 'error');
  } finally {
    resolving.value = false;
  }
}

function selectRoute(idx) {
  currentRouteIdx.value = idx;
  currentEpIdx.value = Math.min(currentEpIdx.value, currentEpisodes.value.length - 1);
  resumeStartTime.value = 0;
  playCurrentEpisode();
}

function selectEpisode(idx) {
  if (idx < 0 || idx >= currentEpisodes.value.length) return;
  currentEpIdx.value = idx;
  resumeStartTime.value = 0;
  playCurrentEpisode();
}

function handlePlayError(reason) {
  triedRoutes.add(currentRouteIdx.value);
  const nextRouteIdx = vod.value?.routes.findIndex((_, i) => !triedRoutes.has(i));
  if (nextRouteIdx !== undefined && nextRouteIdx !== -1) {
    showToast(`当前线路异常 (${reason})，已自动切换下一线路`, 'warning');
    selectRoute(nextRouteIdx);
  } else {
    showToast(`播放失败：${reason}，请尝试搜索其他片源`, 'error', 4000);
  }
}

function onPlayerProgress({ currentTime, duration }) {
  if (!vod.value || !currentEpisode.value) return;
  saveWatchProgress({
    siteKey: vod.value.siteKey,
    siteName: vod.value.siteName,
    vod_id: vod.value.vod_id,
    vod_name: vod.value.vod_name,
    vod_pic: vod.value.vod_pic,
    routeName: vod.value.routes[currentRouteIdx.value]?.name || '',
    episodeIndex: currentEpIdx.value,
    episodeTitle: currentEpisode.value.title,
    currentTime,
    duration,
  });
}

function onToggleFav() {
  if (!vod.value) return;
  favState.value = toggleFavorite(vod.value);
}

onMounted(loadDetail);
watch(() => [props.siteKey, props.vodId], loadDetail);
</script>

<style scoped>
.detail-page {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.loading-box,
.error-box,
.no-play-box {
  padding: 28px;
  text-align: center;
}

.info-card {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 16px;
}

@media (min-width: 768px) {
  .info-card {
    flex-direction: row;
    padding: 20px;
  }
}

.info-poster {
  width: 130px;
  aspect-ratio: 2 / 3;
  object-fit: cover;
  border-radius: 10px;
  flex-shrink: 0;
  align-self: center;
}

@media (min-width: 768px) {
  .info-poster {
    width: 165px;
    align-self: flex-start;
  }
}

.info-body {
  flex: 1;
  min-width: 0;
}

.info-top {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
  flex-wrap: wrap;
}

.vod-title {
  margin: 0 0 8px;
  font-size: 20px;
  font-weight: 800;
}

.meta-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 10px;
}

.tag {
  padding: 3px 9px;
  border-radius: 6px;
  font-size: 12px;
  background: var(--bg-hover);
  border: 1px solid var(--border-color);
  color: var(--text-secondary);
}

.tag.accent {
  background: linear-gradient(135deg, var(--accent), var(--accent-2));
  border-color: transparent;
  color: #fff;
  font-weight: 600;
}

.meta-line {
  margin: 4px 0;
  font-size: 13px;
  color: var(--text-secondary);
}

.vod-desc {
  margin: 10px 0 0;
  font-size: 13px;
  color: var(--text-secondary);
  line-height: 1.65;
}

.routes-card {
  padding: 16px;
}

.routes-header {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-bottom: 14px;
}

.routes-header h3 {
  margin: 0;
  font-size: 16px;
}

.route-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.route-btn {
  padding: 6px 12px;
  border-radius: 8px;
  background: var(--bg-hover);
  border: 1px solid var(--border-color);
  font-size: 12px;
  color: var(--text-secondary);
}

.route-btn.active {
  background: var(--accent);
  border-color: transparent;
  color: #fff;
  font-weight: 600;
}

.ep-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}

@media (min-width: 640px) {
  .ep-grid {
    grid-template-columns: repeat(5, minmax(0, 1fr));
  }
}

@media (min-width: 1024px) {
  .ep-grid {
    grid-template-columns: repeat(8, minmax(0, 1fr));
  }
}

.ep-btn {
  padding: 8px 6px;
  border-radius: 8px;
  background: var(--bg-hover);
  border: 1px solid var(--border-color);
  font-size: 12px;
  color: var(--text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.ep-btn.active {
  background: linear-gradient(135deg, var(--accent), var(--accent-2));
  border-color: transparent;
  color: #fff;
  font-weight: 600;
}
</style>
