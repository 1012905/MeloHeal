<script setup>
import { inject } from "vue";
import { APP_CTX_KEY } from "../context.js";
import { t } from "../lib/i18n.js";
import { stripEmoji } from "./display.js";

const themes = ["pink", "blue", "green", "purple"];

defineProps({
  currentTheme: String,
});

const emit = defineEmits([
  "update:current-theme",
  "import-txt",
  "import-json",
  "export-txt",
  "export-json",
]);

const ctx = inject(APP_CTX_KEY);
</script>

<!-- --swatch-* 定义在 tokens.css，与各主题 --accent-solid 保持同步 -->
<template>
  <div class="section-card">
    <div class="section-title">{{ stripEmoji(t(ctx.lang, "themeTitle")) }}</div>
    <div class="theme-picker">
      <button v-for="th in themes" :key="th" class="theme-swatch" :class="{ active: currentTheme === th }"
        :style="{ '--swatch-color': `var(--swatch-${th})` }"
        @click="emit('update:current-theme', th)">
        <span class="theme-swatch-circle" />
        <span class="theme-swatch-label">{{ stripEmoji(t(ctx.lang, `theme${th.charAt(0).toUpperCase() + th.slice(1)}`)) }}</span>
      </button>
    </div>
  </div>

  <div class="section-card">
    <div class="section-title">{{ stripEmoji(t(ctx.lang, "importBtn")) }} / {{ stripEmoji(t(ctx.lang, "exportBtn")) }}</div>
    <div class="btn-row">
      <button class="glass-btn" @click="emit('import-txt')">{{ t(ctx.lang, "importTxt") }}</button>
      <button class="glass-btn" @click="emit('import-json')">{{ t(ctx.lang, "importJson") }}</button>
      <button class="glass-btn" @click="emit('export-txt')">{{ t(ctx.lang, "exportTxt") }}</button>
      <button class="glass-btn" @click="emit('export-json')">{{ t(ctx.lang, "exportJson") }}</button>
    </div>
  </div>

  <div class="section-card">
    <div class="section-title">{{ stripEmoji(t(ctx.lang, "shortcutsTitle")) }}</div>
    <div class="shortcuts-list">
      <div class="shortcut-item"><kbd>Ctrl+N</kbd> <span>{{ t(ctx.lang, "shortcutAdd") }}</span></div>
      <div class="shortcut-item"><kbd>Ctrl+F</kbd> <span>{{ t(ctx.lang, "shortcutSearch") }}</span></div>
      <div class="shortcut-item"><kbd>Del</kbd> <span>{{ t(ctx.lang, "shortcutDelete") }}</span></div>
      <div class="shortcut-item"><kbd>Ctrl+Z</kbd> <span>{{ t(ctx.lang, "shortcutUndo") }}</span></div>
    </div>
  </div>
</template>
