import { fetchWithTimeout, getCached, setCached } from './request';

/**
 * 解析 M3U 与 TVBox TXT 直播列表
 */
export function parseLiveText(text = '') {
  const lines = String(text || '')
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) return [];

  const isM3u = lines.some((l) => l.startsWith('#EXTM3U') || l.startsWith('#EXTINF'));
  if (isM3u) {
    return parseM3uLines(lines);
  }
  return parseTxtLines(lines);
}

function parseM3uLines(lines) {
  const groupsMap = new Map();
  let pending = null;

  for (const line of lines) {
    if (line.startsWith('#EXTINF')) {
      const groupMatch = line.match(/group-title="([^"]*)"/i);
      const tvgMatch = line.match(/tvg-name="([^"]*)"/i);
      const commaIdx = line.lastIndexOf(',');
      const name = commaIdx !== -1 ? line.slice(commaIdx + 1).trim() : tvgMatch?.[1] || '未知频道';
      pending = {
        group: groupMatch?.[1]?.trim() || '默认分组',
        name,
        tvgName: tvgMatch?.[1]?.trim() || name,
      };
    } else if (!line.startsWith('#') && pending) {
      if (!groupsMap.has(pending.group)) groupsMap.set(pending.group, []);
      groupsMap.get(pending.group).push({
        name: pending.name,
        tvgName: pending.tvgName,
        url: line,
        group: pending.group,
      });
      pending = null;
    }
  }

  return Array.from(groupsMap.entries()).map(([group, channels]) => ({ group, channels }));
}

function parseTxtLines(lines) {
  const groupsMap = new Map();
  let currentGroup = '默认分组';

  for (const line of lines) {
    if (line.includes(',#genre#')) {
      currentGroup = line.split(',')[0].trim() || '默认分组';
      if (!groupsMap.has(currentGroup)) groupsMap.set(currentGroup, []);
      continue;
    }
    const commaIdx = line.indexOf(',');
    if (commaIdx === -1) continue;
    const name = line.slice(0, commaIdx).trim();
    const urlField = line.slice(commaIdx + 1).trim();
    if (!name || !urlField) continue;
    // 部分 txt 使用 # 分隔同一频道的多条线路
    const firstUrl = urlField.split('#')[0].trim();
    if (!groupsMap.has(currentGroup)) groupsMap.set(currentGroup, []);
    groupsMap.get(currentGroup).push({
      name,
      tvgName: name,
      url: firstUrl,
      group: currentGroup,
    });
  }

  return Array.from(groupsMap.entries())
    .map(([group, channels]) => ({ group, channels }))
    .filter((g) => g.channels.length > 0);
}

export async function fetchLiveChannels(liveSource) {
  if (!liveSource?.url) return [];
  const cacheKey = `live:${liveSource.url}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  const res = await fetchWithTimeout(liveSource.url, {}, 10000);
  const text = await res.text();
  const groups = parseLiveText(text);
  setCached(cacheKey, groups, 15 * 60 * 1000);
  return groups;
}

/**
 * 根据 EPG 模板 {name} {date} 拉取当前节目信息
 */
export async function fetchChannelEpg(epgTemplate, channelName) {
  if (!epgTemplate || !channelName) return null;
  const dateStr = new Date().toISOString().slice(0, 10);
  const url = epgTemplate
    .replace(/\{name\}/g, encodeURIComponent(channelName))
    .replace(/\{date\}/g, dateStr);

  const cacheKey = `epg:${url}`;
  const hit = getCached(cacheKey);
  if (hit !== null) return hit;

  try {
    const res = await fetchWithTimeout(url, {}, 5000);
    const data = await res.json();
    const list = Array.isArray(data?.epg_data)
      ? data.epg_data
      : Array.isArray(data?.data)
      ? data.data
      : Array.isArray(data)
      ? data
      : [];

    if (list.length === 0) {
      setCached(cacheKey, null, 10 * 60 * 1000);
      return null;
    }

    const now = new Date();
    const nowHHMM = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

    let current = null;
    let next = null;
    for (let i = 0; i < list.length; i++) {
      const item = list[i];
      const start = item.start || item.starttime || '';
      const end = item.end || item.endtime || '';
      const title = item.title || item.name || item.program || '';
      if (start && end && nowHHMM >= start && nowHHMM <= end) {
        current = { start, end, title };
        if (list[i + 1]) {
          next = {
            start: list[i + 1].start || list[i + 1].starttime || '',
            title: list[i + 1].title || list[i + 1].name || list[i + 1].program || '',
          };
        }
        break;
      }
    }

    const result = current ? { current, next } : { current: { title: list[0].title || list[0].name || '正在播出' }, next: null };
    setCached(cacheKey, result, 5 * 60 * 1000);
    return result;
  } catch {
    setCached(cacheKey, null, 5 * 60 * 1000);
    return null;
  }
}
