import { reactive, watch } from 'vue';
import { DEFAULT_SUBSCRIPTION_URL, loadSubscription, getCachedSubscription } from '../api/subscription';
import { clearMemoryCache, getDailyRequestCount } from '../api/request';

const STORAGE_KEYS = {
  SETTINGS: 'tvbox_settings_v1',
  FAVORITES: 'tvbox_favorites_v1',
  HISTORY: 'tvbox_history_v1',
  PROGRESS: 'tvbox_progress_v1',
  SEARCH_HISTORY: 'tvbox_search_history_v1',
  HEALTH: 'tvbox_source_health_v1',
};

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore quota errors
  }
}

const defaultSettings = {
  theme: 'dark',
  subscriptionUrl: DEFAULT_SUBSCRIPTION_URL,
  subscriptionToken: '',
  defaultSiteKey: '',
  searchConcurrency: 8,
  preferredRouteKeyword: 'm3u8',
  autoPlayNext: true,
};

export const store = reactive({
  config: {
    sites: [],
    lives: [],
    parses: [],
    flags: [],
  },
  configLoading: false,
  configError: '',
  configFromCache: false,

  settings: { ...defaultSettings, ...readJson(STORAGE_KEYS.SETTINGS, {}) },
  favorites: readJson(STORAGE_KEYS.FAVORITES, []),
  history: readJson(STORAGE_KEYS.HISTORY, []),
  progressMap: readJson(STORAGE_KEYS.PROGRESS, {}),
  searchHistory: readJson(STORAGE_KEYS.SEARCH_HISTORY, []),
  sourceHealth: readJson(STORAGE_KEYS.HEALTH, {}),
  dailyRequests: getDailyRequestCount(),
  toasts: [],
});

// 主题同步到 DOM
function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute('content', theme === 'dark' ? '#090b10' : '#f4f6fb');
  }
}
applyTheme(store.settings.theme);

watch(
  () => store.settings,
  (val) => {
    writeJson(STORAGE_KEYS.SETTINGS, val);
    applyTheme(val.theme);
  },
  { deep: true }
);

watch(() => store.favorites, (val) => writeJson(STORAGE_KEYS.FAVORITES, val), { deep: true });
watch(() => store.history, (val) => writeJson(STORAGE_KEYS.HISTORY, val), { deep: true });
watch(() => store.progressMap, (val) => writeJson(STORAGE_KEYS.PROGRESS, val), { deep: true });
watch(() => store.searchHistory, (val) => writeJson(STORAGE_KEYS.SEARCH_HISTORY, val), { deep: true });
watch(() => store.sourceHealth, (val) => writeJson(STORAGE_KEYS.HEALTH, val), { deep: true });

export function showToast(message, type = 'info', duration = 2800) {
  const id = Date.now() + Math.random();
  store.toasts.push({ id, message, type });
  setTimeout(() => {
    const idx = store.toasts.findIndex((t) => t.id === id);
    if (idx !== -1) store.toasts.splice(idx, 1);
  }, duration);
}

const EMPTY_CONFIG = () => ({ sites: [], lives: [], parses: [], flags: [] });

/**
 * 首屏初始化：不预置任何内置源、不发网络请求。
 * 仅从本地缓存恢复用户之前在设置页加载过的订阅配置；
 * 若用户尚未配置，则保持空配置，由界面引导其前往设置页填写订阅地址。
 */
export async function initConfig(force = false) {
  if (!force && store.config.sites.length > 0) return;
  const cached = getCachedSubscription();
  if (cached && (cached.sites?.length || cached.lives?.length)) {
    store.config = cached;
    store.configFromCache = true;
    if (!store.settings.defaultSiteKey && cached.sites.length > 0) {
      store.settings.defaultSiteKey = cached.sites[0].key;
    }
  } else {
    store.config = EMPTY_CONFIG();
    store.configFromCache = false;
  }
  store.configError = '';
  store.dailyRequests = getDailyRequestCount();
}

/**
 * 用户主动拉取订阅（设置页调用）。成功则替换配置，失败则保留当前配置并报错。
 */
export async function loadSubscriptionConfig(url, token = '') {
  store.configLoading = true;
  store.configError = '';
  try {
    const { config } = await loadSubscription(url, token);
    store.config = config;
    store.configFromCache = false;
    store.settings.subscriptionUrl = String(url || '').trim();
    store.settings.subscriptionToken = String(token || '').trim();
    if (!config.sites.some((s) => s.key === store.settings.defaultSiteKey)) {
      store.settings.defaultSiteKey = config.sites[0]?.key || '';
    }
    showToast(`订阅加载成功，共 ${config.sites.length} 个源`, 'success');
    return true;
  } catch (err) {
    store.configError = err.message || '订阅加载失败';
    showToast(store.configError, 'error');
    return false;
  } finally {
    store.configLoading = false;
    store.dailyRequests = getDailyRequestCount();
  }
}

export function reportSourceHealth(siteKey, status, latency = 0) {
  const prev = store.sourceHealth[siteKey] || {
    status: 'unknown',
    failCount: 0,
    emptyCount: 0,
    latency: 0,
    updatedAt: 0,
  };

  if (status === 'healthy') {
    store.sourceHealth[siteKey] = {
      status: 'healthy',
      failCount: 0,
      emptyCount: 0,
      latency: latency || prev.latency,
      updatedAt: Date.now(),
    };
  } else if (status === 'empty') {
    store.sourceHealth[siteKey] = {
      ...prev,
      status: prev.failCount >= 2 ? 'degraded' : 'empty',
      emptyCount: prev.emptyCount + 1,
      latency: latency || prev.latency,
      updatedAt: Date.now(),
    };
  } else {
    const failCount = prev.failCount + 1;
    store.sourceHealth[siteKey] = {
      ...prev,
      status: failCount >= 3 ? 'degraded' : status,
      failCount,
      updatedAt: Date.now(),
    };
  }
  store.dailyRequests = getDailyRequestCount();
}

export function getHealthySites(sites = store.config.sites) {
  return [...sites].sort((a, b) => {
    const ha = store.sourceHealth[a.key];
    const hb = store.sourceHealth[b.key];
    const score = (h) => {
      if (!h || h.status === 'unknown') return 1;
      if (h.status === 'healthy') return 2;
      if (h.status === 'empty') return 0;
      if (h.status === 'degraded') return -2;
      return -1;
    };
    return score(hb) - score(ha);
  });
}

export function resetSourceHealth() {
  store.sourceHealth = {};
  showToast('已重置所有源健康状态', 'success');
}

export function toggleFavorite(vod) {
  const id = `${vod.siteKey}::${vod.vod_id}`;
  const idx = store.favorites.findIndex((f) => `${f.siteKey}::${f.vod_id}` === id);
  if (idx !== -1) {
    store.favorites.splice(idx, 1);
    showToast('已取消收藏', 'info');
    return false;
  } else {
    store.favorites.unshift({
      siteKey: vod.siteKey,
      siteName: vod.siteName,
      vod_id: vod.vod_id,
      vod_name: vod.vod_name,
      vod_pic: vod.vod_pic,
      vod_remarks: vod.vod_remarks,
      type_name: vod.type_name,
      addedAt: Date.now(),
    });
    showToast('已加入收藏', 'success');
    return true;
  }
}

export function isFavorite(siteKey, vodId) {
  return store.favorites.some((f) => f.siteKey === siteKey && String(f.vod_id) === String(vodId));
}

export function saveWatchProgress({ siteKey, siteName, vod_id, vod_name, vod_pic, routeName, episodeIndex, episodeTitle, currentTime, duration }) {
  const key = `${siteKey}::${vod_id}`;
  store.progressMap[key] = {
    siteKey,
    siteName,
    vod_id,
    vod_name,
    vod_pic,
    routeName,
    episodeIndex,
    episodeTitle,
    currentTime: Math.floor(currentTime || 0),
    duration: Math.floor(duration || 0),
    updatedAt: Date.now(),
  };

  // 同步更新观看历史（置顶）
  const idx = store.history.findIndex((h) => `${h.siteKey}::${h.vod_id}` === key);
  const entry = {
    siteKey,
    siteName,
    vod_id,
    vod_name,
    vod_pic,
    episodeTitle,
    episodeIndex,
    currentTime: Math.floor(currentTime || 0),
    duration: Math.floor(duration || 0),
    updatedAt: Date.now(),
  };
  if (idx !== -1) store.history.splice(idx, 1);
  store.history.unshift(entry);
  if (store.history.length > 80) store.history.length = 80;
}

export function getWatchProgress(siteKey, vodId) {
  return store.progressMap[`${siteKey}::${vodId}`] || null;
}

export function addSearchKeyword(kw) {
  const clean = String(kw || '').trim();
  if (!clean) return;
  const idx = store.searchHistory.indexOf(clean);
  if (idx !== -1) store.searchHistory.splice(idx, 1);
  store.searchHistory.unshift(clean);
  if (store.searchHistory.length > 15) store.searchHistory.length = 15;
}

export function clearAllCaches() {
  clearMemoryCache();
  localStorage.removeItem('tvbox_subscription_cache_v1');
  showToast('已清理内存与订阅缓存', 'success');
}
