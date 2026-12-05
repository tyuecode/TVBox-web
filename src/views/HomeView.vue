<template>
  <div class="home-page">
    <!-- 未配置引导 -->
    <div v-if="!hasSource" class="setup-guide card">
      <div class="guide-icon">📺</div>
      <h3>还没有配置数据源</h3>
      <p>这是一个纯前端影视聚合应用，不内置任何片源。请先在设置页填入你自己的订阅地址以加载数据源，之后即可使用豆瓣热播、搜索与播放功能。</p>
      <router-link to="/settings" class="btn-primary guide-btn">前往设置配置</router-link>
    </div>

    <!-- 继续观看 -->
    <section v-if="continueList.length" class="section-block">
      <div class="section-head">
        <h3>继续观看</h3>
        <router-link to="/library" class="more-link">全部记录</router-link>
      </div>
      <div class="h-scroll">
        <router-link
          v-for="item in continueList"
          :key="item.siteKey + item.vod_id"
          :to="{ name: 'Detail', params: { siteKey: item.siteKey, vodId: item.vod_id } }"
          class="continue-card card"
        >
          <div class="continue-thumb">
            <img :src="item.vod_pic" :alt="item.vod_name" loading="lazy" referrerpolicy="no-referrer" />
            <div class="continue-bar">
              <div
                class="continue-fill"
                :style="{ width: item.duration ? Math.min(100, (item.currentTime / item.duration) * 100) + '%' : '25%' }"
              ></div>
            </div>
          </div>
          <div class="continue-meta">
            <div class="line-clamp-1 c-title">{{ item.vod_name }}</div>
            <div class="line-clamp-1 c-sub">{{ item.episodeTitle }} · {{ formatTime(item.currentTime) }}</div>
          </div>
        </router-link>
      </div>
    </section>

    <!-- 豆瓣热播榜单 -->
    <template v-if="hasSource">
      <section v-for="board in boards" :key="board.key" class="section-block">
        <div class="section-head">
          <h3 class="board-title">
            <span class="title-bar"></span>
            {{ board.label }}
          </h3>
          <span class="board-sub">豆瓣评分 · 点击搜索播放</span>
        </div>

        <div v-if="board.items.length" class="h-scroll">
          <button
            v-for="item in board.items"
            :key="item.id"
            class="douban-card"
            @click="goSearch(item.title)"
          >
            <div class="db-poster">
              <img
                :src="item.cover"
                :alt="item.title"
                loading="lazy"
                referrerpolicy="no-referrer"
                @error="onCoverError($event, item)"
              />
              <span v-if="item.rate" class="db-rate">{{ item.rate }}</span>
              <span v-if="item.isNew" class="db-new">新</span>
            </div>
            <div class="db-title line-clamp-1">{{ item.title }}</div>
          </button>
        </div>
        <div v-else-if="loading" class="h-scroll">
          <SkeletonCard v-for="n in 6" :key="n" />
        </div>
        <div v-else class="empty-row">该榜单暂时不可用，稍后刷新试试</div>
      </section>

      <div v-if="loading" class="loading-tip">正在加载豆瓣热播榜单...</div>
    </template>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, watch } from 'vue';
import { useRouter } from 'vue-router';
import SkeletonCard from '../components/SkeletonCard.vue';
import { store } from '../stores/appStore';
import { DOUBAN_TAGS, fetchDoubanBoards } from '../api/douban';

const router = useRouter();
const loading = ref(false);
const boards = ref(DOUBAN_TAGS.map((b) => ({ ...b, items: [], error: '' })));

const continueList = computed(() => store.history.slice(0, 10));
const hasSource = computed(() => store.config.sites.length > 0);

function formatTime(sec = 0) {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function goSearch(title) {
  const q = String(title || '').trim();
  if (!q) return;
  router.push({ path: '/search', query: { q } });
}

// 封面加载失败时，依次尝试其他豆瓣图片域名
function onCoverError(event, item) {
  const img = event.target;
  const original = String(item.cover || '');
  const m = original.match(/img\d+\.doubanio\.com/);
  if (!m) return;
  const tried = Number(img.dataset.tried || 0);
  const hosts = ['img1', 'img2', 'img9', 'img3'];
  if (tried >= hosts.length - 1) return;
  const next = tried + 1;
  img.dataset.tried = String(next);
  img.src = original.replace(/img\d+\.doubanio\.com/, `${hosts[next]}.doubanio.com`);
}

// 从用户配置的订阅 api 推断中转域名（不内置任何默认域名）
function resolveRelay() {
  const api = store.config?.sites?.[0]?.api || '';
  if (api) {
    try {
      return new URL(api).origin + '/';
    } catch {
      // ignore
    }
  }
  return '';
}

async function loadBoards() {
  if (loading.value) return;
  const relay = resolveRelay();
  if (!relay) return; // 未配置数据源，不请求豆瓣榜单
  loading.value = true;
  try {
    const result = await fetchDoubanBoards(DOUBAN_TAGS, relay);
    boards.value = result;
  } catch (err) {
    // 单个榜单失败已在 fetchDoubanBoards 内降级为空
  } finally {
    loading.value = false;
  }
}

onMounted(loadBoards);

// 用户在设置页配置订阅后，回到首页时自动加载榜单
watch(hasSource, (val) => {
  if (val) loadBoards();
});
</script>

<style scoped>
.setup-guide {
  padding: 36px 24px;
  text-align: center;
  margin-bottom: 24px;
}

.guide-icon {
  font-size: 44px;
  margin-bottom: 10px;
}

.setup-guide h3 {
  margin: 0 0 10px;
  font-size: 18px;
}

.setup-guide p {
  max-width: 560px;
  margin: 0 auto 18px;
  color: var(--text-secondary);
  font-size: 13px;
  line-height: 1.7;
}

.guide-btn {
  display: inline-block;
  text-decoration: none;
}

.section-block {
  margin-bottom: 26px;
}

.section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
}

.board-title {
  display: inline-flex;
  align-items: center;
  gap: 9px;
  margin: 0;
  font-size: 17px;
  font-weight: 700;
}

.title-bar {
  width: 4px;
  height: 17px;
  border-radius: 3px;
  background: linear-gradient(180deg, var(--accent), var(--accent-2));
}

.board-sub {
  font-size: 12px;
  color: var(--text-muted);
}

.douban-card {
  flex: 0 0 116px;
  width: 116px;
  text-align: left;
  background: none;
  border: none;
  padding: 0;
  cursor: pointer;
  color: inherit;
}

.db-poster {
  position: relative;
  width: 116px;
  aspect-ratio: 2 / 3;
  border-radius: 10px;
  overflow: hidden;
  background: var(--skeleton-base);
  border: 1px solid var(--border-color);
  transition: transform 0.18s ease, box-shadow 0.18s ease;
}

.douban-card:hover .db-poster {
  transform: translateY(-3px);
  box-shadow: 0 8px 20px rgba(0, 0, 0, 0.35);
}

.db-poster img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.db-rate {
  position: absolute;
  right: 5px;
  bottom: 5px;
  padding: 2px 6px;
  border-radius: 6px;
  background: rgba(0, 0, 0, 0.72);
  color: #ffca28;
  font-size: 12px;
  font-weight: 700;
  backdrop-filter: blur(4px);
}

.db-new {
  position: absolute;
  left: 5px;
  top: 5px;
  padding: 2px 6px;
  border-radius: 6px;
  background: linear-gradient(135deg, var(--accent), var(--accent-2));
  color: #fff;
  font-size: 10px;
  font-weight: 700;
}

.db-title {
  margin-top: 7px;
  font-size: 12px;
  font-weight: 600;
  color: var(--text-primary);
}

.continue-card {
  flex: 0 0 185px !important;
  overflow: hidden;
  border-radius: 12px;
}

.continue-thumb {
  position: relative;
  aspect-ratio: 16 / 9;
  background: var(--skeleton-base);
}

.continue-thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.continue-bar {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 3px;
  background: rgba(255, 255, 255, 0.25);
}

.continue-fill {
  height: 100%;
  background: linear-gradient(90deg, var(--accent), var(--accent-2));
}

.continue-meta {
  padding: 8px 10px;
}

.c-title {
  font-size: 13px;
  font-weight: 600;
}

.c-sub {
  font-size: 11px;
  color: var(--text-muted);
  margin-top: 2px;
}

.empty-row {
  padding: 18px;
  border-radius: 12px;
  background: var(--bg-card);
  color: var(--text-muted);
  font-size: 13px;
  text-align: center;
}

.loading-tip {
  text-align: center;
  color: var(--text-muted);
  font-size: 13px;
  padding: 10px 0 30px;
}
</style>
