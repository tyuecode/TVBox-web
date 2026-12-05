import { fetchJsonSafe } from './request';

// 默认不预置订阅地址：首次打开使用内置优质源，用户可在设置页自行填写订阅地址。
export const DEFAULT_SUBSCRIPTION_URL = '';
const CONFIG_CACHE_KEY = 'tvbox_subscription_cache_v1';

export function normalizeConfig(raw) {
  const sites = Array.isArray(raw?.sites)
    ? raw.sites
        .filter((s) => s && s.api)
        .map((s, idx) => ({
          key: s.key || `site_${idx}`,
          name: s.name || s.key || `源 ${idx + 1}`,
          type: Number(s.type ?? 1),
          api: String(s.api).trim(),
          searchable: s.searchable === undefined ? 1 : Number(s.searchable),
          quickSearch: s.quickSearch === undefined ? 1 : Number(s.quickSearch),
          filterable: s.filterable === undefined ? 0 : Number(s.filterable),
          changeable: s.changeable === undefined ? 1 : Number(s.changeable),
          ext: s.ext ?? '',
        }))
    : [];

  const lives = Array.isArray(raw?.lives)
    ? raw.lives.filter((l) => l && l.url).map((l, idx) => ({
        name: l.name || `直播源 ${idx + 1}`,
        type: Number(l.type ?? 0),
        url: String(l.url).trim(),
        epg: l.epg ? String(l.epg).trim() : '',
      }))
    : [];

  const parses = Array.isArray(raw?.parses) ? raw.parses : [];
  const flags = Array.isArray(raw?.flags)
    ? raw.flags
    : ['youku', 'qq', 'iqiyi', 'qiyi', 'letv', 'sohu', 'mgtv'];

  return { sites, lives, parses, flags, updatedAt: Date.now() };
}

export function getCachedSubscription() {
  try {
    const raw = localStorage.getItem(CONFIG_CACHE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/**
 * 用户主动拉取订阅（仅在设置页填入地址后调用）。
 * 仅由用户在设置页主动调用；首屏不自动拉取订阅。
 */
export async function loadSubscription(url = DEFAULT_SUBSCRIPTION_URL, token = '') {
  const targetUrl = String(url || '').trim();
  if (!targetUrl) {
    throw new Error('请先填写订阅地址');
  }
  const headers = token ? { Authorization: `Bearer ${token}` } : {};

  const { data } = await fetchJsonSafe(targetUrl, {
    timeoutMs: 10000,
    cacheTtlMs: 0, // 用户主动加载， always 取最新
    headers,
  });
  const normalized = normalizeConfig(data);
  if (normalized.sites.length === 0 && normalized.lives.length === 0) {
    throw new Error('订阅配置有效源为空');
  }
  try {
    localStorage.setItem(CONFIG_CACHE_KEY, JSON.stringify(normalized));
  } catch {
    // ignore storage quota errors
  }
  return { config: normalized, fromCache: false };
}
