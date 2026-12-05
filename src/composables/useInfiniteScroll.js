import { onMounted, onUnmounted } from 'vue';

export function useInfiniteScroll(targetRef, callback) {
  let observer = null;

  onMounted(() => {
    if (!('IntersectionObserver' in window)) return;
    observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          callback();
        }
      },
      { rootMargin: '240px' }
    );
    if (targetRef.value) {
      observer.observe(targetRef.value);
    }
  });

  onUnmounted(() => {
    if (observer) observer.disconnect();
  });
}
