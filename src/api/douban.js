import { fetchJsonSafe } from './request';

/**
 * 豆瓣热播榜单（TVBox 风格）
 * 豆瓣 movie.douban.com 有跨域限制，需经中转访问。
 * 默认复用订阅源的中转域名（subscriptionUrl 同源），也允许自定义中转。
 */

// 可用的榜单标签
export const DOUBAN_TAGS = [
  { key: 'movie_hot', label: '豆瓣热播', tag: '热门', type: 'movie' },
  { key: 'movie_high', label: '豆瓣高分', tag: '豆瓣高分', type: 'movie' },
  { key: 'movie_new', label: '最新上映', tag: '最新', type: 'movie' },
  { key: 'movie_classic', label: '经典电影', tag: '经典', type: 'movie' },
  { key: 'tv_hot', label: '热播剧集', tag: '热门', type: 'tv' },
  { key: 'movie_american', label: '欧美电影', tag: '欧美', type: 'movie' },
];

/**
 * 中转域名由调用方提供（从用户在设置页配置的订阅 api 推断），不再内置任何默认域名。
 */

/**
 * 构建经中转的豆瓣榜单 URL
 */
export function buildDoubanUrl(tag, type = 'movie', start = 0, count = 20, relayBase = '') {
  const doubanApi = 'https://movie.douban.com/j/search_subjects';
  const inner = `${doubanApi}?${new URLSearchParams({
    type,
    tag,
    sort: 'recommend',
    page_limit: String(count),
    page_start: String(start),
  }).toString()}`;
  const base = String(relayBase || '').replace(/\/?$/, '/');
  return `${base}?url=${encodeURIComponent(inner)}`;
}

/**
 * 拉取单个豆瓣榜单
 */
export async function fetchDoubanList(tag, { type = 'movie', start = 0, count = 20, relayBase = '' } = {}) {
  if (!relayBase) throw new Error('未配置中转域名');
  const url = buildDoubanUrl(tag, type, start, count, relayBase);
  let result;
  // 豆瓣偶发 403 限流，失败后重试一次
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      result = await fetchJsonSafe(url, {
        timeoutMs: 10000,
        cacheTtlMs: 30 * 60 * 1000,
        headers: { Referer: 'https://movie.douban.com/' },
      });
      break;
    } catch (err) {
      if (attempt === 1) throw err;
      await new Promise((r) => setTimeout(r, 600));
    }
  }
  const { data, latency, fromCache } = result;

  const subjects = Array.isArray(data?.subjects) ? data.subjects : [];
  return {
    list: subjects.map((s) => ({
      id: String(s.id ?? ''),
      title: String(s.title ?? ''),
      rate: String(s.rate ?? ''),
      cover: normalizeCover(s.cover),
      url: String(s.url ?? ''),
      isNew: Boolean(s.is_new),
    })),
    latency,
    fromCache,
  };
}

/**
 * 豆瓣图片 CDN 防盗链处理：
 * img2/img3/img9 等域名在无 Referer 时返回 418，img1.doubanio.com 可正常直连。
 * 统一把域名替换为 img1，保证浏览器 <img> 能加载。
 */
function normalizeCover(cover = '') {
  const url = String(cover || '').trim();
  if (!url) return '';
  return url.replace(/https?:\/\/img\d+\.doubanio\.com/i, 'https://img1.doubanio.com');
}

/**
 * 批量拉取多个榜单
 */
export async function fetchDoubanBoards(boards, relayBase = '') {
  if (!relayBase) {
    return boards.map((b) => ({ ...b, items: [], error: '未配置数据源' }));
  }
  const results = await Promise.all(
    boards.map(async (b) => {
      try {
        const res = await fetchDoubanList(b.tag, { type: b.type, relayBase });
        return { ...b, items: res.list, error: '' };
      } catch (err) {
        return { ...b, items: [], error: err.message || '加载失败' };
      }
    })
  );
  return results;
}

export function getDefaultRelay() {
  return '';
}
