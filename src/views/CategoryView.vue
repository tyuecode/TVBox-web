<template>
  <div class="cat-page">
    <div class="cat-toolbar card">
      <div class="toolbar-row">
        <label class="field">
          <span>数据源</span>
          <select v-model="selectedSiteKey" @change="onSiteChange">
            <option v-for="s in sortedSites" :key="s.key" :value="s.key">
              {{ s.name }} {{ healthBadge(s.key) }}
            </option>
          </select>
        </label>

        <!-- 若源支持 filterable=1，展示年份与地区筛选 -->
        <template v-if="currentSite?.filterable === 1">
          <label class="field">
            <span>年份</span>
            <select v-model="filterYear" @change="resetAndLoad">
              <option value="">全部</option>
              <option v-for="y in years" :key="y" :value="y">{{ y }}</option>
            </select>
          </label>
          <label class="field">
            <span>地区</span>
            <select v-model="filterArea" @change="resetAndLoad">
              <option value="">全部</option>
              <option v-for="a in areas" :key="a" :value="a">{{ a }}</option>
            </select>
          </label>
        </template>
      </div>

      <!-- 分类标签 -->
      <div v-if="classes.length" class="class-tabs">
        <button
          class="tab-pill"
          :class="{ active: selectedTypeId === '' }"
          @click="selectType('')"
        >
          全部
        </button>
        <button
          v-for="c in classes"
          :key="c.type_id"
          class="tab-pill"
          :class="{ active: String(selectedTypeId) === String(c.type_id) }"
          @click="selectType(c.type_id)"
        >
          {{ c.type_name }}
        </button>
      </div>
    </div>

    <!-- 列表网格 -->
    <div v-if="items.length" class="poster-grid">
      <PosterCard v-for="item in items" :key="item.siteKey + '_' + item.vod_id" :item="item" />
    </div>

    <div v-if="loading" class="poster-grid" style="margin-top: 14px">
      <SkeletonCard v-for="n in 12" :key="n" />
    </div>

    <div v-if="!loading && items.length === 0" class="empty-box card">
      <p>{{ errorMsg || '该分类暂无数据，可尝试切换上方数据源' }}</p>
      <button class="btn-secondary" @click="resetAndLoad">重新加载</button>
    </div>

    <!-- 触底加载更多 -->
    <div ref="sentinelRef" class="load-more-wrap">
      <button v-if="hasMore && !loading && items.length" class="btn-secondary" @click="loadMore">
        加载更多 (第 {{ page }} 页)
      </button>
      <span v-else-if="!hasMore && items.length" class="end-text">已加载全部内容</span>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, watch } from 'vue';
import { useRoute } from 'vue-router';
import PosterCard from '../components/PosterCard.vue';
import SkeletonCard from '../components/SkeletonCard.vue';
import { store, getHealthySites, reportSourceHealth } from '../stores/appStore';
import { fetchSiteList } from '../api/cms';
import { useInfiniteScroll } from '../composables/useInfiniteScroll';

const route = useRoute();
const sortedSites = computed(() => getHealthySites());
const selectedSiteKey = ref(store.settings.defaultSiteKey || sortedSites.value[0]?.key || '');
const currentSite = computed(() => store.config.sites.find((s) => s.key === selectedSiteKey.value));

const classes = ref([]);
const selectedTypeId = ref('');
const filterYear = ref('');
const filterArea = ref('');
const items = ref([]);
const page = ref(1);
const hasMore = ref(true);
const loading = ref(false);
const errorMsg = ref('');
const sentinelRef = ref(null);

const years = ['2026', '2025', '2024', '2023', '2022', '2021', '2020', '2019'];
const areas = ['内地', '香港', '台湾', '美国', '韩国', '日本', '英国'];

function healthBadge(key) {
  const h = store.sourceHealth[key];
  if (!h) return '';
  if (h.status === 'healthy') return `(${h.latency}ms)`;
  if (h.status === 'degraded') return '[异常]';
  return '';
}

async function fetchPage(targetPage) {
  if (!currentSite.value || loading.value) return;
  loading.value = true;
  errorMsg.value = '';

  try {
    const res = await fetchSiteList(currentSite.value, {
      pg: targetPage,
      type: selectedTypeId.value,
      year: filterYear.value,
      area: filterArea.value,
    });
    if (res.classes.length && classes.value.length === 0) {
      classes.value = res.classes;
      // 若从首页带 tab 参数跳转过来，自动匹配对应分类
      const tabKw = route.query.tab;
      if (tabKw && targetPage === 1 && selectedTypeId.value === '') {
        const match = res.classes.find((c) => String(c.type_name).includes(String(tabKw).slice(0, 2)));
        if (match) {
          selectedTypeId.value = match.type_id;
          loading.value = false;
          items.value = [];
          await fetchPage(1);
          return;
        }
      }
    }

    if (targetPage === 1) {
      items.value = res.list;
    } else {
      const existingIds = new Set(items.value.map((x) => x.vod_id));
      items.value.push(...res.list.filter((x) => !existingIds.has(x.vod_id)));
    }

    hasMore.value = res.list.length > 0 && targetPage < res.pagecount;
    page.value = targetPage;
    reportSourceHealth(currentSite.value.key, res.list.length ? 'healthy' : 'empty', res.latency);
  } catch (err) {
    errorMsg.value = err.message || '加载失败';
    reportSourceHealth(currentSite.value.key, 'error');
    hasMore.value = false;
  } finally {
    loading.value = false;
  }
}

function resetAndLoad() {
  items.value = [];
  page.value = 1;
  hasMore.value = true;
  fetchPage(1);
}

function onSiteChange() {
  classes.value = [];
  selectedTypeId.value = '';
  filterYear.value = '';
  filterArea.value = '';
  resetAndLoad();
}

function selectType(typeId) {
  selectedTypeId.value = typeId;
  resetAndLoad();
}

function loadMore() {
  if (hasMore.value && !loading.value) {
    fetchPage(page.value + 1);
  }
}

useInfiniteScroll(sentinelRef, loadMore);

onMounted(() => {
  if (!selectedSiteKey.value && sortedSites.value.length) {
    selectedSiteKey.value = sortedSites.value[0].key;
  }
  if (currentSite.value) fetchPage(1);
});

watch(
  () => sortedSites.value.length,
  (len) => {
    if (len > 0 && !selectedSiteKey.value) {
      selectedSiteKey.value = sortedSites.value[0].key;
      fetchPage(1);
    }
  }
);
</script>

<style scoped>
.cat-toolbar {
  padding: 14px;
  margin-bottom: 18px;
}

.toolbar-row {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
}

.field {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  color: var(--text-secondary);
}

.field select {
  padding: 6px 10px;
  border-radius: 9px;
  background: var(--bg-secondary);
  border: 1px solid var(--border-color);
  color: var(--text-primary);
  outline: none;
}

.class-tabs {
  display: flex;
  gap: 8px;
  overflow-x: auto;
  margin-top: 12px;
  padding-bottom: 4px;
  scrollbar-width: none;
}

.class-tabs::-webkit-scrollbar {
  display: none;
}

.tab-pill {
  flex: 0 0 auto;
  padding: 6px 14px;
  border-radius: 999px;
  background: var(--bg-hover);
  border: 1px solid var(--border-color);
  font-size: 13px;
  color: var(--text-secondary);
  transition: all 0.15s ease;
}

.tab-pill.active {
  background: linear-gradient(135deg, var(--accent), var(--accent-2));
  border-color: transparent;
  color: #fff;
  font-weight: 600;
}

.empty-box {
  padding: 40px 20px;
  text-align: center;
  color: var(--text-secondary);
}

.empty-box p {
  margin: 0 0 14px;
}

.load-more-wrap {
  padding: 24px 0 10px;
  text-align: center;
}

.end-text {
  font-size: 12px;
  color: var(--text-muted);
}
</style>
