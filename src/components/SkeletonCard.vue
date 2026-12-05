<template>
  <div class="sk-card">
    <div class="skeleton sk-poster"></div>
    <div class="skeleton sk-line"></div>
    <div class="skeleton sk-line short"></div>
  </div>
</template>

<style scoped>
.sk-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.sk-poster {
  width: 100%;
  aspect-ratio: 2 / 3;
  border-radius: 12px;
}

.sk-line {
  height: 13px;
  width: 85%;
  border-radius: 6px;
}

.sk-line.short {
  height: 11px;
  width: 55%;
}
</style>
