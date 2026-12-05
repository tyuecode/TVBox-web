<template>
  <div class="toast-container">
    <transition-group name="toast">
      <div v-for="t in store.toasts" :key="t.id" class="toast-item glass" :class="t.type">
        {{ t.message }}
      </div>
    </transition-group>
  </div>
</template>

<script setup>
import { store } from '../stores/appStore';
</script>

<style scoped>
.toast-container {
  position: fixed;
  top: 18px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 999;
  display: flex;
  flex-direction: column;
  gap: 8px;
  pointer-events: none;
  width: max-content;
  max-width: calc(100vw - 32px);
}

@media (min-width: 768px) {
  .toast-container {
    top: 76px;
  }
}

.toast-item {
  padding: 10px 16px;
  border-radius: 12px;
  font-size: 13px;
  font-weight: 500;
  color: var(--text-primary);
  box-shadow: var(--shadow-md);
}

.toast-item.success {
  border-color: rgba(16, 185, 129, 0.45);
}

.toast-item.warning {
  border-color: rgba(245, 158, 11, 0.45);
}

.toast-item.error {
  border-color: rgba(244, 63, 94, 0.5);
}

.toast-enter-active,
.toast-leave-active {
  transition: all 0.25s ease;
}

.toast-enter-from,
.toast-leave-to {
  opacity: 0;
  transform: translateY(-10px);
}
</style>
