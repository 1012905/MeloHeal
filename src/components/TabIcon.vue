<script setup>
import { computed } from "vue";

/* 导航图标（纯装饰，24×24 线性图标，currentColor 跟随主题） */
const TAB_ICONS = {
  songs: [
    "M9 17.5V6.4l10-2v11.1",
    "M9 17.5a2.6 2.6 0 1 1-5.2 0 2.6 2.6 0 0 1 5.2 0Z",
    "M19 15.5a2.6 2.6 0 1 1-5.2 0 2.6 2.6 0 0 1 5.2 0Z",
  ],
  playlists: ["M4 6.5h12", "M4 12h12", "M4 17.5h7"],
  random: [
    "M5 4.5h14A1.5 1.5 0 0 1 20.5 6v12a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 18V6A1.5 1.5 0 0 1 5 4.5Z",
    "M8.5 9h.01", "M15.5 9h.01", "M12 12h.01", "M8.5 15h.01", "M15.5 15h.01",
  ],
  stats: ["M4 20h16", "M7.5 20v-5.5", "M12 20V6", "M16.5 20v-9"],
  settings: [
    "M4 7h8", "M17 7h3", "M4 17h3", "M12.5 17h7.5",
    "M15 7a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z",
    "M10.5 17a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z",
  ],
};

const props = defineProps({
  tab: { type: String, required: true },
});

const paths = computed(() => TAB_ICONS[props.tab] || []);
</script>

<template>
  <svg class="tab-btn-icon" width="18" height="18" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"
    aria-hidden="true">
    <path v-for="(d, i) in paths" :key="i" :d="d" />
  </svg>
</template>
