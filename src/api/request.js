// 内存缓存：key -> { data, expireAt }
const memoryCache = new Map();

const DAILY_COUNT_KEY = 'tvbox_daily_req_count';

function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

export function incrementRequestCount() {
  try {
    const raw = localStorage.getItem(DAILY_COUNT_KEY);
    const today = todayKey();
    const parsed = raw ? JSON.parse(raw) : { date: today, count: 0 };
    const next = parsed.date === today ? { date: today, count: parsed.count + 1 } : { date: today, count: 1 };
    localStorage.setItem(DAILY_COUNT_KEY, JSON.stringify(next));
    return next.count;
  } catch {
    return 0;
  }
}

export function getDailyRequestCount() {
  try {
    const raw = localStorage.getItem(DAILY_COUNT_KEY);
    if (!raw) return 0;
    const parsed = JSON.parse(raw);
    return parsed.date === todayKey() ? parsed.count : 0;
  } catch {
    return 0;
  }
}

export function getCached(key) {
  const entry = memoryCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expireAt) {
    memoryCache.delete(key);
    return null;
  }
  return entry.data;
}

export function setCached(key, data, ttlMs = 5 * 60 * 1000) {
  if (memoryCache.size > 400) {
    // 清理最早写入的一批条目，防止内存膨胀
    const keys = Array.from(memoryCache.keys()).slice(0, 100);
    keys.forEach((k) => memoryCache.delete(k));
  }
  memoryCache.set(key, { data, expireAt: Date.now() + ttlMs });
}

export function clearMemoryCache() {
  memoryCache.clear();
}

export async function fetchWithTimeout(url, options = {}, timeoutMs = 8500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  incrementRequestCount();

  try {
    const res = await fetch(url, {
      ...options,
      signal: controller.signal,
      mode: 'cors',
      credentials: 'omit',
    });
    if (!res.ok) {
      const err = new Error(`HTTP ${res.status}`);
      err.code = 'HTTP_ERROR';
      err.status = res.status;
      throw err;
    }
    return res;
  } catch (err) {
    if (err.name === 'AbortError') {
      const timeoutErr = new Error('请求超时');
      timeoutErr.code = 'TIMEOUT';
      throw timeoutErr;
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchJsonSafe(url, { timeoutMs = 8500, cacheTtlMs = 5 * 60 * 1000, headers = {} } = {}) {
  if (cacheTtlMs > 0) {
    const hit = getCached(url);
    if (hit !== null) return { data: hit, fromCache: true, latency: 0 };
  }

  const start = performance.now();
  const res = await fetchWithTimeout(url, { headers }, timeoutMs);
  const text = (await res.text()).replace(/^\uFEFF/, '').trim();

  if (!text) {
    const err = new Error('源返回空响应');
    err.code = 'EMPTY_RESPONSE';
    throw err;
  }

  if (text.startsWith('<')) {
    const err = new Error('源返回 HTML 页面而非 JSON');
    err.code = 'HTML_RESPONSE';
    throw err;
  }

  let data;
  try {
    data = JSON.parse(text);
  } catch {
    const err = new Error('JSON 解析失败');
    err.code = 'INVALID_JSON';
    throw err;
  }

  const latency = Math.round(performance.now() - start);
  if (cacheTtlMs > 0) {
    setCached(url, data, cacheTtlMs);
  }
  return { data, fromCache: false, latency };
}

/**
 * 并发池控制器：限制同时发出的请求数量（建议 8~10）
 */
export async function runWithConcurrency(tasks, limit = 8, onItemDone) {
  const results = new Array(tasks.length);
  let cursor = 0;

  async function worker() {
    while (cursor < tasks.length) {
      const idx = cursor++;
      try {
        const val = await tasks[idx]();
        results[idx] = { status: 'fulfilled', value: val };
        if (onItemDone) onItemDone(idx, results[idx]);
      } catch (reason) {
        results[idx] = { status: 'rejected', reason };
        if (onItemDone) onItemDone(idx, results[idx]);
      }
    }
  }

  const workers = Array.from({ length: Math.min(limit, tasks.length) }, () => worker());
  await Promise.all(workers);
  return results;
}
