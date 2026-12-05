<template>
  <div class="search-page">
    <!-- 搜索框 -->
    <form class="search-bar card" @submit.prevent="triggerSearch(keyword)">
      <Search :size="18" class="s-icon" />
      <input
        v-model="keyword"
        type="text"
        placeholder="输入片名、演员或关键词，并发检索全部可用源..."
        autofocus
      />
      <button v-if="keyword" type="button" class="clear-btn" @click="keyword = ''">
        <X :size="16" />
      </button>
      <button type="submit" class="btn-primary" :disabled="searching">
        {{ searching ? '搜索中...' : '聚合搜索' }}
      </button>
    </form>

    <!-- 搜索历史 & 热门词 -->
    <div v-if="!hasSearched" class="discover-box">
      <div v-if="store.searchHistory.length" class="tag-section">
        <div class="tag-head">
          <span>搜索历史</span>
          <button class="text-btn" @click="store.searchHistory = []">清空</button>
        </div>
        <div class="tag-list">
          <button v-for="h in store.searchHistory" :key="h" class="chip" @click="triggerSearch(h)">
            {{ h }}
          </button>
        </div>
      </div>

      <div class="tag-section">
        <div class="tag-head">
          <span>热门搜索</span>
        </div>
        <div class="tag-list">
          <button v-for="hot in hotKeywords" :key="hot" class="chip hot" @click="triggerSearch(hot)">
            {{ hot }}
          </button>
        </div>
      </div>
    </div>

    <!-- 搜索状态与视图切换 -->
    <div v-if="hasSearched" class="status-bar">
      <div class="status-info">
        <span>共检索 <strong>{{ totalSearchable }}</strong> 个可搜索源</span>
        <span>· 已完成 {{ completedCount }} / {{ totalSearchable }}</span>
        <span>· 命中 <strong>{{ totalHits }}</strong> 条</span>
      </div>
      <div class="mode-switch">
        <button class="mode-btn" :class="{ active: viewMode === 'merged' }" @click="viewMode = 'merged'">
          合并去重
        </button>
        <button class="mode-btn" :class="{ active: viewMode === 'grouped' }" @click="viewMode = 'grouped'">
          按源分组
        </button>
      </div>
    </div>

    <!-- 合并去重视图 -->
    <div v-if="hasSearched && viewMode === 'merged'">
      <div v-if="mergedResults.length" class="poster-grid">
        <PosterCard
          v-for="item in mergedResults"
          :key="item.siteKey + '_' + item.vod_id"
          :item="item"
          show-source
        />
      </div>
      <div v-else-if="searching" class="poster-grid">
        <SkeletonCard v-for="n in 12" :key="n" />
      </div>
    </div>

    <!-- 按源分组视图 -->
    <div v-if="hasSearched && viewMode === 'grouped'" class="grouped-list">
      <div v-for="group in groupedResults" :key="group.siteKey" class="group-card card">
        <div class="group-head">
          <span class="group-title">{{ group.siteName }}</span>
          <span class="group-meta">{{ group.list.length }} 条 · {{ group.latency }}ms</span>
        </div>
        <div class="h-scroll">
          <PosterCard v-for="item in group.list" :key="item.vod_id" :item="item" />
        </div>
      </div>
    </div>

    <!-- 无结果提示 -->
    <div v-if="hasSearched && !searching && totalHits === 0" class="empty-box card">
      <p>未在任何可用源中找到 “{{ lastKeyword }}” 的相关结果</p>
      <span class="hint">提示：部分源可能不支持关键词模糊匹配，可尝试缩短关键词</span>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, watch } from 'vue';
import { useRoute } from 'vue-router';
import { Search, X } from 'lucide-vue-next';
import PosterCard from '../components/PosterCard.vue';
import SkeletonCard from '../components/SkeletonCard.vue';
import { store, getHealthySites, reportSourceHealth, addSearchKeyword, showToast } from '../stores/appStore';
import { searchSite } from '../api/cms';
import { runWithConcurrency } from '../api/request';

const route = useRoute();
const keyword = ref('');
const lastKeyword = ref('');
const searching = ref(false);
const hasSearched = ref(false);
const viewMode = ref('merged');

const totalSearchable = ref(0);
const completedCount = ref(0);
const groupedResults = ref([]);

const hotKeywords = ['庆余年', '沙丘', '凡人修仙传', '周处除三害', '繁花', '斗破苍穹', '奥本海默', '海贼王'];

let lastSearchTime = 0;

const totalHits = computed(() => groupedResults.value.reduce((acc, g) => acc + g.list.length, 0));

const mergedResults = computed(() => {
  const seen = new Map();
  for (const g of groupedResults.value) {
    for (const item of g.list) {
      const normName = item.vod_name.trim().toLowerCase();
      if (!seen.has(normName)) {
        seen.set(normName, item);
      }
    }
  }
  return Array.from(seen.values());
});

async function triggerSearch(rawKw) {
  const kw = String(rawKw || '').trim();
  if (!kw) return;

  // 节流保护：1.2s 内禁止重复触发相同请求，保护 Cloudflare 每日额度
  const now = Date.now();
  if (searching.value || (kw === lastKeyword.value && now - lastSearchTime < 1500)) {
    showToast('搜索过于频繁，请稍候', 'warning');
    return;
  }

  keyword.value = kw;
  lastKeyword.value = kw;
  lastSearchTime = now;
  addSearchKeyword(kw);

  const searchableSites = getHealthySites().filter((s) => Number(s.searchable) !== 0);
  totalSearchable.value = searchableSites.length;
  completedCount.value = 0;
  groupedResults.value = [];
  hasSearched.value = true;
  searching.value = true;

  const tasks = searchableSites.map((site) => async () => {
    try {
      const res = await searchSite(site, kw);
      reportSourceHealth(site.key, res.list.length > 0 ? 'healthy' : 'empty', res.latency);
      return res;
    } catch (err) {
      reportSourceHealth(site.key, err.code === 'TIMEOUT' ? 'timeout' : 'error');
      throw err;
    }
  });

  await runWithConcurrency(tasks, store.settings.searchConcurrency, (_, outcome) => {
    completedCount.value++;
    if (outcome.status === 'fulfilled' && outcome.value.list.length > 0) {
      groupedResults.value.push(outcome.value);
    }
  });

  searching.value = false;
}

onMounted(() => {
  if (route.query.q) {
    triggerSearch(route.query.q);
  }
});

watch(
  () => route.query.q,
  (q) => {
    if (q && q !== lastKeyword.value) {
      triggerSearch(q);
    }
  }
);
</script>

<style scoped>
.search-bar {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px 8px 14px;
  margin-bottom: 18px;
}

.s-icon {
  color: var(--text-muted);
  flex-shrink: 0;
}

.search-bar input {
  flex: 1;
  min-width: 0;
  background: transparent;
  border: none;
  outline: none;
  font-size: 14px;
}

.clear-btn {
  color: var(--text-muted);
  padding: 4px;
}

.discover-box {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.tag-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 10px;
  font-weight: 600;
  color: var(--text-secondary);
}

.text-btn {
  font-size: 12px;
  color: var(--text-muted);
}

.tag-list {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.chip {
  padding: 6px 14px;
  border-radius: 999px;
  background: var(--bg-card);
  border: 1px solid var(--border-color);
  font-size: 13px;
  color: var(--text-primary);
}

.chip.hot {
  border-color: rgba(99, 102, 241, 0.35);
}

.status-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 16px;
}

.status-info {
  font-size: 13px;
  color: var(--text-secondary);
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.mode-switch {
  display: flex;
  background: var(--bg-card);
  border: 1px solid var(--border-color);
  border-radius: 10px;
  padding: 3px;
}

.mode-btn {
  padding: 5px 12px;
  border-radius: 8px;
  font-size: 12px;
  color: var(--text-secondary);
}

.mode-btn.active {
  background: var(--accent);
  color: #fff;
  font-weight: 600;
}

.grouped-list {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.group-card {
  padding: 14px;
}

.group-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 10px;
}

.group-title {
  font-weight: 700;
  font-size: 15px;
}

.group-meta {
  font-size: 12px;
  color: var(--text-muted);
}

.empty-box {
  padding: 40px 20px;
  text-align: center;
}

.hint {
  font-size: 12px;
  color: var(--text-muted);
}
</style>
