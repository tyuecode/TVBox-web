<template>
  <div
    ref="containerRef"
    class="player-box"
    @touchstart="onTouchStart"
    @touchmove="onTouchMove"
    @touchend="onTouchEnd"
    @click="handleTap"
  >
    <!-- Iframe 解析兜底 -->
    <iframe
      v-if="mode === 'iframe'"
      :src="src"
      class="video-el"
      allowfullscreen
      allow="autoplay; encrypted-media; picture-in-picture"
      referrerpolicy="no-referrer"
    ></iframe>

    <!-- 原生 / hls.js 视频 -->
    <video
      v-else
      ref="videoRef"
      class="video-el"
      :style="{ filter: `brightness(${brightness})` }"
      controls
      playsinline
      webkit-playsinline
      autoplay
      @timeupdate="onTimeUpdate"
      @ended="onEnded"
      @error="onMediaError"
      @loadedmetadata="onLoadedMetadata"
    ></video>

    <!-- 手势 HUD 提示 -->
    <div v-if="gestureHint" class="gesture-hud glass">{{ gestureHint }}</div>

    <!-- 顶部/底部扩展控制栏（倍速、选集上下集、全屏） -->
    <div v-if="mode !== 'iframe'" class="extra-bar">
      <div class="bar-left">
        <button v-if="hasPrev" class="ctrl-chip" @click.stop="$emit('prev')">
          <SkipBack :size="14" /> 上一集
        </button>
        <button v-if="hasNext" class="ctrl-chip" @click.stop="$emit('next')">
          下一集 <SkipForward :size="14" />
        </button>
        <span v-if="title" class="ep-label line-clamp-1">{{ title }}</span>
      </div>
      <div class="bar-right">
        <select v-model.number="playbackRate" class="rate-select" @click.stop @change="applyRate">
          <option :value="0.5">0.5x</option>
          <option :value="1">1.0x</option>
          <option :value="1.25">1.25x</option>
          <option :value="1.5">1.5x</option>
          <option :value="2">2.0x</option>
        </select>
        <button class="ctrl-chip" @click.stop="toggleFullscreen">
          <Maximize :size="14" /> 全屏
        </button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, watch, onBeforeUnmount } from 'vue';
import Hls from 'hls.js';
import { SkipBack, SkipForward, Maximize } from 'lucide-vue-next';

const props = defineProps({
  src: { type: String, default: '' },
  mode: { type: String, default: 'direct' }, // 'direct' | 'iframe'
  title: { type: String, default: '' },
  startTime: { type: Number, default: 0 },
  hasPrev: { type: Boolean, default: false },
  hasNext: { type: Boolean, default: false },
  autoPlayNext: { type: Boolean, default: true },
  isLive: { type: Boolean, default: false },
});

const emit = defineEmits(['progress', 'ended', 'error', 'prev', 'next']);

const containerRef = ref(null);
const videoRef = ref(null);
const playbackRate = ref(1);
const brightness = ref(1);
const gestureHint = ref('');

let hls = null;
let lastTapTime = 0;
let lastProgressEmit = 0;
let initialSeekDone = false;

// Touch gesture state
let touchStartX = 0;
let touchStartY = 0;
let touchStartTime = 0;
let gestureType = ''; // 'seek' | 'brightness' | 'volume'
let seekTarget = 0;

function destroyHls() {
  if (hls) {
    hls.destroy();
    hls = null;
  }
}

function loadSource(url) {
  if (props.mode === 'iframe' || !url || !videoRef.value) return;
  destroyHls();
  initialSeekDone = false;

  const video = videoRef.value;
  const isM3u8 = url.includes('.m3u8') || url.includes('m3u8');

  if (isM3u8 && Hls.isSupported()) {
    hls = new Hls({
      enableWorker: true,
      lowLatencyMode: props.isLive,
      backBufferLength: 60,
    });
    hls.loadSource(url);
    hls.attachMedia(video);
    hls.on(Hls.Events.MANIFEST_PARSED, () => {
      video.playbackRate = playbackRate.value;
      video.play().catch(() => {});
    });
    hls.on(Hls.Events.ERROR, (_, data) => {
      if (data.fatal) {
        emit('error', data.details || 'HLS 播放失败');
      }
    });
  } else {
    video.src = url;
    video.playbackRate = playbackRate.value;
    video.play().catch(() => {});
  }
}

watch(
  () => [props.src, props.mode],
  ([newSrc, newMode]) => {
    if (newMode !== 'iframe' && newSrc) {
      setTimeout(() => loadSource(newSrc), 0);
    } else {
      destroyHls();
    }
  },
  { immediate: true }
);

function onLoadedMetadata() {
  const video = videoRef.value;
  if (!video) return;
  if (!initialSeekDone && props.startTime > 5 && !props.isLive) {
    if (!video.duration || props.startTime < video.duration - 10) {
      video.currentTime = props.startTime;
    }
    initialSeekDone = true;
  }
  video.playbackRate = playbackRate.value;
}

function onTimeUpdate() {
  const video = videoRef.value;
  if (!video || props.isLive) return;
  const now = Date.now();
  if (now - lastProgressEmit >= 3000) {
    lastProgressEmit = now;
    emit('progress', { currentTime: video.currentTime, duration: video.duration || 0 });
  }
}

function onEnded() {
  emit('ended');
  if (props.autoPlayNext && props.hasNext && !props.isLive) {
    emit('next');
  }
}

function onMediaError() {
  emit('error', '视频加载失败');
}

function applyRate() {
  if (videoRef.value) {
    videoRef.value.playbackRate = playbackRate.value;
  }
}

function toggleFullscreen() {
  const el = containerRef.value;
  if (!el) return;
  if (!document.fullscreenElement) {
    el.requestFullscreen?.().catch(() => {
      videoRef.value?.webkitEnterFullscreen?.();
    });
  } else {
    document.exitFullscreen?.();
  }
}

// 双击播放/暂停
function handleTap() {
  if (props.mode === 'iframe' || !videoRef.value) return;
  const now = Date.now();
  if (now - lastTapTime < 260) {
    if (videoRef.value.paused) {
      videoRef.value.play().catch(() => {});
      showHint('继续播放');
    } else {
      videoRef.value.pause();
      showHint('已暂停');
    }
  }
  lastTapTime = now;
}

function onTouchStart(e) {
  if (props.mode === 'iframe' || !videoRef.value || e.touches.length !== 1) return;
  const t = e.touches[0];
  touchStartX = t.clientX;
  touchStartY = t.clientY;
  touchStartTime = videoRef.value.currentTime || 0;
  gestureType = '';
}

function onTouchMove(e) {
  if (props.mode === 'iframe' || !videoRef.value || e.touches.length !== 1) return;
  const t = e.touches[0];
  const dx = t.clientX - touchStartX;
  const dy = t.clientY - touchStartY;

  if (!gestureType) {
    if (Math.abs(dx) > 18 && Math.abs(dx) > Math.abs(dy)) {
      gestureType = 'seek';
    } else if (Math.abs(dy) > 18 && Math.abs(dy) > Math.abs(dx)) {
      const rect = containerRef.value.getBoundingClientRect();
      gestureType = t.clientX < rect.left + rect.width / 2 ? 'brightness' : 'volume';
    }
  }

  if (gestureType === 'seek' && !props.isLive) {
    e.preventDefault();
    const deltaSec = Math.round(dx / 5);
    seekTarget = Math.max(0, touchStartTime + deltaSec);
    showHint(`${deltaSec >= 0 ? '+' : ''}${deltaSec}s (${formatSec(seekTarget)})`);
  } else if (gestureType === 'brightness') {
    e.preventDefault();
    brightness.value = Math.min(1.4, Math.max(0.35, 1 - dy / 250));
    showHint(`亮度 ${Math.round(brightness.value * 100)}%`);
  } else if (gestureType === 'volume') {
    e.preventDefault();
    const nextVol = Math.min(1, Math.max(0, videoRef.value.volume - dy / 250));
    videoRef.value.volume = nextVol;
    showHint(`音量 ${Math.round(nextVol * 100)}%`);
  }
}

function onTouchEnd() {
  if (gestureType === 'seek' && videoRef.value && !props.isLive) {
    videoRef.value.currentTime = seekTarget;
  }
  gestureType = '';
}

let hintTimer = null;
function showHint(text) {
  gestureHint.value = text;
  if (hintTimer) clearTimeout(hintTimer);
  hintTimer = setTimeout(() => {
    gestureHint.value = '';
  }, 1100);
}

function formatSec(sec) {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

onBeforeUnmount(() => {
  destroyHls();
});
</script>

<style scoped>
.player-box {
  position: relative;
  width: 100%;
  background: #000;
  border-radius: 14px;
  overflow: hidden;
  border: 1px solid var(--border-color);
  box-shadow: var(--shadow-md);
}

.video-el {
  width: 100%;
  aspect-ratio: 16 / 9;
  display: block;
  border: none;
  background: #000;
}

.gesture-hud {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  padding: 8px 16px;
  border-radius: 10px;
  color: #fff;
  font-weight: 600;
  font-size: 14px;
  pointer-events: none;
  z-index: 10;
}

.extra-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 12px;
  background: var(--bg-secondary);
  border-top: 1px solid var(--border-color);
  flex-wrap: wrap;
}

.bar-left,
.bar-right {
  display: flex;
  align-items: center;
  gap: 8px;
}

.ep-label {
  font-size: 12px;
  color: var(--text-secondary);
  max-width: 220px;
}

.ctrl-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 5px 10px;
  border-radius: 8px;
  background: var(--bg-hover);
  border: 1px solid var(--border-color);
  font-size: 12px;
  color: var(--text-primary);
}

.rate-select {
  padding: 4px 8px;
  border-radius: 8px;
  background: var(--bg-hover);
  border: 1px solid var(--border-color);
  font-size: 12px;
  outline: none;
}
</style>
