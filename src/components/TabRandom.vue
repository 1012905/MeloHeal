<script setup>
import { computed, inject } from "vue";
import { APP_CTX_KEY } from "../context.js";
import { t } from "../lib/i18n.js";
import { stripEmoji, coverStyle, coverInitial } from "./display.js";

const props = defineProps({
  randomFilters: { type: Object, required: true },
  randomResult: { type: Object, default: null },
  randomAnimating: Boolean,
});

const emit = defineEmits([
  "update:random-filters",
  "update:random-result",
  "update:random-animating",
  "pick",
]);

const ctx = inject(APP_CTX_KEY);

const LANG_KEYS = { zh: "langZh", en: "langEn", ja: "langJa", other: "langOther" };

const langLabel = (code) => (LANG_KEYS[code] ? t(ctx.lang, LANG_KEYS[code]) : code || "");

const setFilter = (key, value) =>
  emit("update:random-filters", { ...props.randomFilters, [key]: value });

const recentPicks = computed(() =>
  ctx.store.recentPicks
    .slice(0, 10)
    .map((pick) => ({ pick, song: ctx.store.songs.find((s) => s.id === pick.songId) }))
    .filter((item) => item.song)
);

const pickTime = (ts) => new Date(ts).toLocaleTimeString();
</script>

<template>
  <div class="section-card spotlight">
    <div class="section-title">{{ stripEmoji(t(ctx.lang, "tabRandom")) }}</div>
    <div class="toolbar-row toolbar-row--wrap">
      <select class="filter-select" :value="randomFilters.category"
        @change="setFilter('category', $event.target.value)">
        <option value="">{{ t(ctx.lang, "pickFilterCategory") }}</option>
        <option v-for="c in ctx.categories" :key="c" :value="c">{{ c }}</option>
      </select>
      <select class="filter-select" :value="randomFilters.language"
        @change="setFilter('language', $event.target.value)">
        <option value="">{{ t(ctx.lang, "pickFilterLanguage") }}</option>
        <option value="zh">{{ t(ctx.lang, "langZh") }}</option>
        <option value="en">{{ t(ctx.lang, "langEn") }}</option>
        <option value="ja">{{ t(ctx.lang, "langJa") }}</option>
      </select>
    </div>

    <div class="pick-stage">
      <button class="btn-primary btn-pick" @click="emit('pick')" :disabled="randomAnimating" :aria-busy="randomAnimating">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M5 4.5h14A1.5 1.5 0 0 1 20.5 6v12a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 18V6A1.5 1.5 0 0 1 5 4.5Z" />
          <path d="M8.5 9h.01M15.5 9h.01M12 12h.01M8.5 15h.01M15.5 15h.01" />
        </svg>{{ stripEmoji(t(ctx.lang, "pickSong")) }}
      </button>

      <div v-if="randomAnimating" class="pick-loading" aria-hidden="true">
        <div class="pick-loading-track" />
      </div>

      <div v-if="!randomAnimating && !randomResult && ctx.store.songs.length === 0" class="empty-state">
        <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M9 17V5l10-2v10" />
          <path d="M9 17a2.8 2.8 0 1 1-5.6 0 2.8 2.8 0 0 1 5.6 0Z" />
          <path d="M19 15a2.8 2.8 0 1 1-5.6 0 2.8 2.8 0 0 1 5.6 0Z" />
        </svg>
        <p>{{ t(ctx.lang, "noSongs") }}</p>
      </div>

      <div v-if="randomResult" class="result-card-inner random-animate">
        <div class="result-label">{{ t(ctx.lang, "pickResult") }}</div>
        <div class="result-song">{{ randomResult.name }}</div>
        <div class="result-meta">
          <span class="song-cover song-cover--sm" :style="coverStyle(randomResult.name)" aria-hidden="true">{{ coverInitial(randomResult.name) }}</span>
          <span v-if="randomResult.language" class="lang-tag">{{ langLabel(randomResult.language) }}</span>
          <span v-if="randomResult.category" class="cat-tag">{{ randomResult.category }}</span>
        </div>
        <div class="btn-row btn-row--center">
          <button class="glass-btn" @click="ctx.openSearch(randomResult.name, 'bilibili')">{{ t(ctx.lang, "searchBilibili") }}</button>
          <button class="glass-btn" @click="ctx.openSearch(randomResult.name, 'youtube')">{{ t(ctx.lang, "searchYoutube") }}</button>
          <button class="glass-btn" @click="ctx.openSearch(randomResult.name, 'netease')">{{ t(ctx.lang, "searchNetEase") }}</button>
        </div>
        <button class="glass-btn pick-again" @click="emit('pick')">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
            stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M20 11a8 8 0 1 0-2.3 6.3" /><path d="M20 5v6h-6" />
          </svg>{{ stripEmoji(t(ctx.lang, "pickSong")) }}
        </button>
      </div>
    </div>
  </div>

  <div v-if="ctx.store.recentPicks.length > 0" class="section-card">
    <div class="section-title">{{ stripEmoji(t(ctx.lang, "pickHistory")) }}</div>
    <div class="recent-picks">
      <div v-for="{ pick, song } in recentPicks" :key="`${pick.songId}-${pick.pickedAt}`" class="recent-pick-item">
        <span class="recent-pick-name">
          <span class="recent-pick-dot" aria-hidden="true" />{{ song.name }}
        </span>
        <span class="text-muted">{{ pickTime(pick.pickedAt) }}</span>
      </div>
    </div>
  </div>
</template>
