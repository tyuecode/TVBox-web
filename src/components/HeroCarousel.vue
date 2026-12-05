<template>
  <div v-if="items.length" class="hero-wrap" @touchstart="onTouchStart" @touchend="onTouchEnd">
    <div class="hero-slide">
      <img
        :src="currentItem.vod_pic"
        :alt="currentItem.vod_name"
        class="hero-bg"
        referrerpolicy="no-referrer"
      />
      <div class="hero-scrim"></div>
      <div class="hero-content">
        <div class="hero-tags">
          <span class="tag-accent">{{ currentItem.siteName }}</span>
          <span v-if="currentItem.type_name" class="tag-glass">{{ currentItem.type_name }}</span>
          <span v-if="currentItem.vod_remarks" class="tag-glass">{{ currentItem.vod_remarks }}</span>
        </div>
        <h2 class="hero-title line-clamp-1">{{ currentItem.vod_name }}</h2>
        <div class="hero-actions">
          <router-link
            :to="{ name: 'Detail', params: { siteKey: currentItem.siteKey, vodId: currentItem.vod_id } }"
            class="btn-primary"
          >
            <Play :size="16" fill="currentColor" />
            <span>立即播放</span>
          </router-link>
        </div>
      </div>

      <button class="hero-arrow left" aria-label="上一张" @click="prev">
        <ChevronLeft :size="20" />
      </button>
      <button class="hero-arrow right" aria-label="下一张" @click="next">
        <ChevronRight :size="20" />
      </button>

      <div class="hero-dots">
        <button
          v-for="(it, idx) in items"
          :key="it.vod_id + idx"
          class="dot"
          :class="{ active: idx === currentIndex }"
          @click="currentIndex = idx"
        ></button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue';
import { Play, ChevronLeft, ChevronRight } from 'lucide-vue-next';

const props = defineProps({
  items: { type: Array, default: () => [] },
});

const currentIndex = ref(0);
let timer = null;
let touchStartX = 0;

const currentItem = computed(() => props.items[currentIndex.value] || {});

function next() {
  if (!props.items.length) return;
  currentIndex.value = (currentIndex.value + 1) % props.items.length;
}

function prev() {
  if (!props.items.length) return;
  currentIndex.value = (currentIndex.value - 1 + props.items.length) % props.items.length;
}

function onTouchStart(e) {
  touchStartX = e.changedTouches[0].clientX;
}

function onTouchEnd(e) {
  const dx = e.changedTouches[0].clientX - touchStartX;
  if (Math.abs(dx) > 40) {
    dx < 0 ? next() : prev();
  }
}

onMounted(() => {
  timer = setInterval(next, 5000);
});

onUnmounted(() => {
  if (timer) clearInterval(timer);
});
</script>

<style scoped>
.hero-wrap {
  position: relative;
  border-radius: 18px;
  overflow: hidden;
  border: 1px solid var(--border-color);
  box-shadow: var(--shadow-md);
  margin-bottom: 24px;
}

.hero-slide {
  position: relative;
  height: 210px;
  background: #0e1320;
}

@media (min-width: 768px) {
  .hero-slide {
    height: 320px;
  }
}

.hero-bg {
  width: 100%;
  height: 100%;
  object-fit: cover;
  filter: brightness(0.72);
  transition: opacity 0.35s ease;
}

.hero-scrim {
  position: absolute;
  inset: 0;
  background: linear-gradient(90deg, rgba(9, 11, 16, 0.92) 0%, rgba(9, 11, 16, 0.45) 55%, transparent 100%),
    linear-gradient(to top, rgba(9, 11, 16, 0.9) 0%, transparent 60%);
}

.hero-content {
  position: absolute;
  left: 18px;
  right: 18px;
  bottom: 24px;
  z-index: 2;
  max-width: 540px;
}

@media (min-width: 768px) {
  .hero-content {
    left: 36px;
    bottom: 38px;
  }
}

.hero-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 8px;
}

.tag-accent {
  padding: 3px 9px;
  border-radius: 999px;
  background: linear-gradient(135deg, var(--accent), var(--accent-2));
  color: #fff;
  font-size: 11px;
  font-weight: 600;
}

.tag-glass {
  padding: 3px 9px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.14);
  backdrop-filter: blur(8px);
  color: #f8fafc;
  font-size: 11px;
}

.hero-title {
  margin: 0 0 12px;
  font-size: 20px;
  font-weight: 800;
  color: #fff;
}

@media (min-width: 768px) {
  .hero-title {
    font-size: 28px;
  }
}

.hero-arrow {
  display: none;
}

@media (min-width: 768px) {
  .hero-arrow {
    position: absolute;
    top: 50%;
    transform: translateY(-50%);
    width: 38px;
    height: 38px;
    border-radius: 50%;
    background: rgba(0, 0, 0, 0.45);
    color: #fff;
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 3;
    transition: background 0.15s ease;
  }
  .hero-arrow:hover {
    background: rgba(0, 0, 0, 0.75);
  }
  .hero-arrow.left {
    left: 14px;
  }
  .hero-arrow.right {
    right: 14px;
  }
}

.hero-dots {
  position: absolute;
  right: 18px;
  bottom: 14px;
  display: flex;
  gap: 6px;
  z-index: 3;
}

.dot {
  width: 7px;
  height: 7px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.38);
  transition: width 0.2s ease, background 0.2s ease;
}

.dot.active {
  width: 20px;
  background: var(--accent-2);
}
</style>
