import { fetchJsonSafe, fetchWithTimeout } from './request';

/**
 * 严格按苹果 CMS V10 + 中转规则拼接查询参数：
 * 若 api 已含 ?（如 https://example.com/?url=<加密源>），使用 & 追加，避免破坏 url= 参数；
 * 否则使用 ? 拼接。
 */
export function buildApiUrl(api, params = {}) {
  if (!api) return '';
  const sep = api.includes('?') ? '&' : '?';
  const query = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
    .join('&');
  return query ? `${api}${sep}${query}` : api;
}

/**
 * 拉取分类与列表
 */
export async function fetchSiteList(site, { pg = 1, type = '', year = '', area = '', sort = '' } = {}) {
  // 苹果 CMS V10：ac=videolist 才会返回 vod_pic / vod_play_url / vod_content 等完整字段；
  // ac=list 只返回裁剪过的精简字段（无封面、无播放地址）。
  // 分类筛选参数为 class（不是 type），但部分源站会忽略该参数。
  const params = { ac: 'videolist', pg };
  if (type !== '' && type !== null && type !== undefined) {
    params.class = type;
  }
  if (year) params.year = year;
  if (area) params.area = area;
  if (sort) params.sort = sort;

  const url = buildApiUrl(site.api, params);
  const { data, latency, fromCache } = await fetchJsonSafe(url, {
    timeoutMs: 8500,
    cacheTtlMs: 5 * 60 * 1000,
  });

  const list = Array.isArray(data?.list) ? data.list : [];
  // videolist 不返回 class 分类表，用 ac=list 单独取一次（带缓存）
  let classes = Array.isArray(data?.class) ? data.class : [];
  if (classes.length === 0) {
    try {
      const classUrl = buildApiUrl(site.api, { ac: 'list', pg: 1 });
      const { data: classData } = await fetchJsonSafe(classUrl, {
        timeoutMs: 8500,
        cacheTtlMs: 30 * 60 * 1000,
      });
      if (Array.isArray(classData?.class)) classes = classData.class;
    } catch {
      // 分类表非必需，取不到就降级为无分类
    }
  }

  return {
    siteKey: site.key,
    siteName: site.name,
    list: list.map((item) => normalizeVodItem(item, site)),
    classes,
    page: Number(data?.page ?? pg),
    pagecount: Number(data?.pagecount ?? (list.length > 0 ? pg + 1 : pg)),
    total: Number(data?.total ?? list.length),
    latency,
    fromCache,
  };
}

/**
 * 搜索单个源（仅当 searchable !== 0 时调用）
 */
export async function searchSite(site, keyword) {
  if (Number(site.searchable) === 0) {
    return { siteKey: site.key, siteName: site.name, list: [], skipped: true };
  }
  const kw = String(keyword || '').trim();
  if (!kw) return { siteKey: site.key, siteName: site.name, list: [] };

  const url = buildApiUrl(site.api, { ac: 'videolist', wd: kw });
  const { data, latency, fromCache } = await fetchJsonSafe(url, {
    timeoutMs: 8000,
    cacheTtlMs: 10 * 60 * 1000,
  });

  const list = Array.isArray(data?.list) ? data.list : [];
  return {
    siteKey: site.key,
    siteName: site.name,
    list: list.map((item) => normalizeVodItem(item, site)),
    latency,
    fromCache,
  };
}

/**
 * 获取视频详情
 */
export async function fetchVodDetail(site, vodId) {
  const url = buildApiUrl(site.api, { ac: 'videolist', ids: vodId });
  const { data, latency, fromCache } = await fetchJsonSafe(url, {
    timeoutMs: 9000,
    cacheTtlMs: 15 * 60 * 1000,
  });

  const raw = Array.isArray(data?.list) && data.list.length > 0 ? data.list[0] : null;
  if (!raw) {
    throw new Error('未找到影片详情');
  }

  return {
    ...normalizeVodItem(raw, site),
    vod_content: stripHtml(raw.vod_content || raw.vod_blurb || ''),
    vod_actor: raw.vod_actor || '',
    vod_director: raw.vod_director || '',
    vod_year: raw.vod_year || '',
    vod_area: raw.vod_area || '',
    vod_lang: raw.vod_lang || '',
    routes: parsePlaySources(raw.vod_play_from, raw.vod_play_url),
    latency,
    fromCache,
  };
}

export function normalizeVodItem(raw, site) {
  return {
    vod_id: String(raw.vod_id ?? ''),
    vod_name: String(raw.vod_name ?? '未知影片'),
    vod_pic: raw.vod_pic ? String(raw.vod_pic).trim() : '',
    type_id: raw.type_id ?? '',
    type_name: raw.type_name ?? '',
    vod_en: raw.vod_en ?? '',
    vod_time: raw.vod_time ?? '',
    vod_remarks: raw.vod_remarks ?? '',
    vod_play_from: raw.vod_play_from ?? '',
    vod_play_url: raw.vod_play_url ?? '',
    siteKey: site.key,
    siteName: site.name,
  };
}

/**
 * 解析播放线路与剧集：
 * vod_play_from 用逗号（或 $$$）分隔线路
 * vod_play_url 用 $$$ 分线路，每条线路内 # 分隔 "集数标题$播放地址"
 */
export function parsePlaySources(playFromStr = '', playUrlStr = '') {
  const fromRaw = String(playFromStr || '').trim();
  const urlRaw = String(playUrlStr || '').trim();
  if (!urlRaw) return [];

  const fromParts = fromRaw.includes('$$$')
    ? fromRaw.split('$$$')
    : fromRaw
    ? fromRaw.split(',')
    : [];
  const urlGroups = urlRaw.split('$$$');

  return urlGroups
    .map((group, idx) => {
      const routeName = (fromParts[idx] || `线路 ${idx + 1}`).trim();
      const episodes = group
        .split('#')
        .map((ep, epIdx) => {
          const clean = ep.trim();
          if (!clean) return null;
          const dollarIdx = clean.indexOf('$');
          if (dollarIdx === -1) {
            return { title: `第 ${epIdx + 1} 集`, url: clean };
          }
          const title = clean.slice(0, dollarIdx).trim() || `第 ${epIdx + 1} 集`;
          const url = clean.slice(dollarIdx + 1).trim();
          return url ? { title, url } : null;
        })
        .filter(Boolean);

      return { name: routeName, episodes };
    })
    .filter((r) => r.episodes.length > 0);
}

export function isDirectMediaUrl(url = '') {
  const clean = url.split('?')[0].toLowerCase();
  return /\.(m3u8|mp4|flv|webm|mkv|mov|ts)$/.test(clean) || url.includes('.m3u8');
}

/**
 * 当播放地址不是直链时，尝试二次解析真实 m3u8/mp4，或匹配 parses 解析器
 */
export async function resolvePlayUrl(rawUrl, parses = []) {
  const target = String(rawUrl || '').trim();
  if (!target) throw new Error('播放地址为空');

  if (isDirectMediaUrl(target)) {
    return { mode: 'direct', url: target };
  }

  // 尝试直接拉取源站播放页 HTML 提取内嵌 m3u8 / mp4
  if (/^https?:\/\//i.test(target)) {
    try {
      const res = await fetchWithTimeout(target, {}, 6000);
      const html = await res.text();
      const m3u8Match = html.match(/https?:\/\/[^"'\\\s<>]+\.m3u8[^"'\\\s<>]*/i);
      if (m3u8Match) {
        return { mode: 'direct', url: m3u8Match[0].replace(/\\/g, '') };
      }
      const mp4Match = html.match(/https?:\/\/[^"'\\\s<>]+\.mp4[^"'\\\s<>]*/i);
      if (mp4Match) {
        return { mode: 'direct', url: mp4Match[0].replace(/\\/g, '') };
      }
    } catch {
      // 跨域或超时则回退到解析器
    }
  }

  // 回退到订阅中的 parses 解析器（iframe 兜底）
  const firstParse = Array.isArray(parses) ? parses.find((p) => p && p.url) : null;
  if (firstParse) {
    return {
      mode: 'iframe',
      url: `${firstParse.url}${encodeURIComponent(target)}`,
      parserName: firstParse.name || '内置解析',
    };
  }

  return { mode: 'direct', url: target };
}

function stripHtml(str = '') {
  return String(str)
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
