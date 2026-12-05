<template>
  <router-link
    :to="{ name: 'Detail', params: { siteKey: item.siteKey, vodId: item.vod_id } }"
    class="poster-card"
  >
    <div class="poster-wrap">
      <img
        :src="imgSrc"
        :alt="item.vod_name"
        loading="lazy"
        referrerpolicy="no-referrer"
        @error="onImgError"
      />
      <div class="poster-overlay"></div>
      <span v-if="item.vod_remarks" class="badge-remarks line-clamp-1">{{ item.vod_remarks }}</span>
      <span v-if="showSource && item.siteName" class="badge-source line-clamp-1">{{ item.siteName }}</span>
    </div>
    <div class="poster-info">
      <div class="poster-title line-clamp-1">{{ item.vod_name }}</div>
      <div v-if="item.type_name || item.vod_time" class="poster-sub line-clamp-1">
        {{ item.type_name || item.vod_time?.slice(0, 10) }}
      </div>
    </div>
  </router-link>
</template>

<script setup>
import { ref, watch } from 'vue';

const FALLBACK_SVG =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 300" fill="none">
      <rect width="200" height="300" fill="#181c28"/>
      <rect x="65" y="105" width="70" height="56" rx="10" stroke="#4b5563" stroke-width="4"/>
      <polygon points="92,121 92,145 114,133" fill="#6366f1"/>
      <text x="100" y="190" text-anchor="middle" fill="#6b7280" font-size="13" font-family="sans-serif">暂无封面</text>
    </svg>`
  );

const props = defineProps({
  item: { type: Object, required: true },
  showSource: { type: Boolean, default: false },
});

const imgSrc = ref(props.item.vod_pic || FALLBACK_SVG);

watch(
  () => props.item.vod_pic,
  (val) => {
    imgSrc.value = val || FALLBACK_SVG;
  }
);

function onImgError() {
  if (imgSrc.value !== FALLBACK_SVG) {
    imgSrc.value = FALLBACK_SVG;
  }
}
</script>

<style scoped>
.poster-card {
  display: flex;
  flex-direction: column;
  gap: 7px;
  transition: transform 0.2s ease;
}

.poster-card:hover {
  transform: translateY(-4px);
}

.poster-wrap {
  position: relative;
  width: 100%;
  aspect-ratio: 2 / 3;
  border-radius: 12px;
  overflow: hidden;
  background: var(--skeleton-base);
  border: 1px solid var(--border-color);
  box-shadow: var(--shadow-sm);
}

.poster-wrap img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  transition: transform 0.3s ease;
}

.poster-card:hover .poster-wrap img {
  transform: scale(1.04);
}

.poster-overlay {
  position: absolute;
  inset: 0;
  background: linear-gradient(to top, rgba(0, 0, 0, 0.72) 0%, transparent 42%);
  pointer-events: none;
}

.badge-remarks {
  position: absolute;
  right: 6px;
  bottom: 6px;
  max-width: calc(100% - 12px);
  padding: 2px 7px;
  border-radius: 6px;
  background: rgba(0, 0, 0, 0.7);
  backdrop-filter: blur(6px);
  color: #f8fafc;
  font-size: 11px;
  font-weight: 500;
}

.badge-source {
  position: absolute;
  left: 6px;
  top: 6px;
  max-width: calc(100% - 12px);
  padding: 2px 7px;
  border-radius: 6px;
  background: linear-gradient(135deg, rgba(99, 102, 241, 0.9), rgba(34, 211, 238, 0.88));
  color: #fff;
  font-size: 10px;
  font-weight: 600;
}

.poster-info {
  padding: 0 2px;
}

.poster-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--text-primary);
}

.poster-sub {
  font-size: 11px;
  color: var(--text-muted);
  margin-top: 2px;
}
</style>
