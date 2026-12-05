<template>
  <div class="live-page">
    <div v-if="store.config.lives.length === 0" class="card empty-box">
      当前订阅未包含直播源
    </div>

    <template v-else>
      <div class="live-layout">
        <!-- 左侧/顶部播放器 -->
        <div class="live-player-col">
          <VideoPlayer
            v-if="currentChannel"
            :src="currentChannel.url"
            :title="currentChannel.name"
            is-live
            @error="onLiveError"
          />
          <div v-else class="card placeholder-player">
            <Tv :size="40" />
            <p>请从频道列表选择一个台标开始观看</p>
          </div>

          <div v-if="currentChannel" class="card epg-box">
            <div class="epg-title">{{ currentChannel.name }}</div>
            <div v-if="epgLoading" class="epg-sub">正在查询节目单 (EPG)...</div>
            <div v-else-if="epgInfo?.current" class="epg-sub">
              <span class="live-dot"></span>
              正在播出：{{ epgInfo.current.title }}
              <span v-if="epgInfo.current.start">({{ epgInfo.current.start }}-{{ epgInfo.current.end }})</span>
              <span v-if="epgInfo.next" class="epg-next"> · 即将播出：{{ epgInfo.next.title }}</span>
            </div>
            <div v-else class="epg-sub">暂无 EPG 节目单信息</div>
          </div>
        </div>

        <!-- 右侧/底部频道列表 -->
        <div class="live-list-col card">
          <div class="live-head">
            <select v-model="selectedLiveIdx" class="live-select" @change="loadChannels">
              <option v-for="(l, idx) in store.config.lives" :key="l.name + idx" :value="idx">
                {{ l.name }}
              </option>
            </select>
            <input v-model="channelQuery" type="text" placeholder="筛选频道..." class="ch-search" />
          </div>

          <div v-if="loading" class="ch-loading">正在解析直播列表...</div>
          <div v-else-if="error" class="ch-error">
            <p>{{ error }}</p>
            <button class="btn-secondary" @click="loadChannels">重试</button>
          </div>
          <div v-else class="groups-scroll">
            <div v-for="g in filteredGroups" :key="g.group" class="ch-group">
              <div class="ch-group-title">{{ g.group }} ({{ g.channels.length }})</div>
              <div class="ch-items">
                <button
                  v-for="ch in g.channels"
                  :key="ch.name + ch.url"
                  class="ch-btn"
                  :class="{ active: currentChannel?.url === ch.url }"
                  @click="selectChannel(ch)"
                >
                  {{ ch.name }}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, watch } from 'vue';
import { Tv } from 'lucide-vue-next';
import VideoPlayer from '../components/VideoPlayer.vue';
import { store, showToast } from '../stores/appStore';
import { fetchLiveChannels, fetchChannelEpg } from '../api/live';

const selectedLiveIdx = ref(0);
const groups = ref([]);
const loading = ref(false);
const error = ref('');
const channelQuery = ref('');
const currentChannel = ref(null);
const epgInfo = ref(null);
const epgLoading = ref(false);

const currentLiveSource = computed(() => store.config.lives[selectedLiveIdx.value] || null);

const filteredGroups = computed(() => {
  const q = channelQuery.value.trim().toLowerCase();
  if (!q) return groups.value;
  return groups.value
    .map((g) => ({
      ...g,
      channels: g.channels.filter((c) => c.name.toLowerCase().includes(q)),
    }))
    .filter((g) => g.channels.length > 0);
});

async function loadChannels() {
  if (!currentLiveSource.value) return;
  loading.value = true;
  error.value = '';
  try {
    groups.value = await fetchLiveChannels(currentLiveSource.value);
    if (!currentChannel.value && groups.value[0]?.channels[0]) {
      selectChannel(groups.value[0].channels[0]);
    }
  } catch (err) {
    error.value = err.message || '直播源加载失败（可能存在跨域限制）';
  } finally {
    loading.value = false;
  }
}

async function selectChannel(ch) {
  currentChannel.value = ch;
  epgInfo.value = null;
  if (currentLiveSource.value?.epg) {
    epgLoading.value = true;
    epgInfo.value = await fetchChannelEpg(currentLiveSource.value.epg, ch.tvgName || ch.name);
    epgLoading.value = false;
  }
}

function onLiveError() {
  showToast('当前直播流无法播放，请尝试切换其他频道或直播源', 'warning');
}

onMounted(() => {
  if (store.config.lives.length) loadChannels();
});

watch(
  () => store.config.lives.length,
  (len) => {
    if (len > 0 && groups.value.length === 0) loadChannels();
  }
);
</script>

<style scoped>
.live-layout {
  display: grid;
  grid-template-columns: 1fr;
  gap: 16px;
}

@media (min-width: 1024px) {
  .live-layout {
    grid-template-columns: 1.7fr 1fr;
    align-items: start;
  }
}

.placeholder-player {
  aspect-ratio: 16 / 9;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  color: var(--text-muted);
}

.epg-box {
  margin-top: 12px;
  padding: 14px 16px;
}

.epg-title {
  font-size: 16px;
  font-weight: 700;
  margin-bottom: 4px;
}

.epg-sub {
  font-size: 13px;
  color: var(--text-secondary);
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.live-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--success);
  display: inline-block;
}

.live-list-col {
  padding: 14px;
  max-height: 75vh;
  display: flex;
  flex-direction: column;
}

.live-head {
  display: flex;
  gap: 8px;
  margin-bottom: 12px;
}

.live-select,
.ch-search {
  padding: 7px 10px;
  border-radius: 9px;
  background: var(--bg-secondary);
  border: 1px solid var(--border-color);
  font-size: 13px;
  outline: none;
}

.ch-search {
  flex: 1;
  min-width: 0;
}

.groups-scroll {
  overflow-y: auto;
  flex: 1;
  padding-right: 4px;
}

.ch-group {
  margin-bottom: 14px;
}

.ch-group-title {
  font-size: 12px;
  font-weight: 700;
  color: var(--text-muted);
  margin-bottom: 8px;
}

.ch-items {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
}

.ch-btn {
  padding: 8px 10px;
  border-radius: 8px;
  background: var(--bg-hover);
  border: 1px solid var(--border-color);
  font-size: 12px;
  text-align: left;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.ch-btn.active {
  background: linear-gradient(135deg, var(--accent), var(--accent-2));
  border-color: transparent;
  color: #fff;
  font-weight: 600;
}

.ch-loading,
.ch-error,
.empty-box {
  padding: 28px;
  text-align: center;
  color: var(--text-secondary);
}
</style>
