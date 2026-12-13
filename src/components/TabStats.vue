<script setup>
import { computed, inject } from "vue";
import { APP_CTX_KEY } from "../context.js";
import { t } from "../lib/i18n.js";
import { stripEmoji } from "./display.js";

const ctx = inject(APP_CTX_KEY);

const LANG_KEYS = { zh: "langZh", en: "langEn", ja: "langJa", other: "langOther" };

const stats = computed(() => ctx.store.getStats());

const langLabel = (code) => (LANG_KEYS[code] ? t(ctx.lang, LANG_KEYS[code]) : code || "—");
</script>

<template>
  <div class="section-card">
    <div class="section-title">{{ stripEmoji(t(ctx.lang, "tabStats")) }}</div>
    <div class="stats-row">
      <div class="stat-badge highlight">
        <div class="stat-num">{{ stats.total }}</div>
        <div class="stat-label">{{ t(ctx.lang, "totalSongs") }}</div>
      </div>
      <div class="stat-badge">
        <div class="stat-num">{{ stats.weekly }}</div>
        <div class="stat-label">{{ t(ctx.lang, "weeklyNew") }}</div>
      </div>
      <div class="stat-badge">
        <div class="stat-num">{{ stats.monthly }}</div>
        <div class="stat-label">{{ t(ctx.lang, "monthlyNew") }}</div>
      </div>
      <div class="stat-badge">
        <div class="stat-num">{{ stats.favorites }}</div>
        <div class="stat-label">{{ t(ctx.lang, "favorites") }}</div>
      </div>
      <div class="stat-badge">
        <div class="stat-num">{{ stats.playlists }}</div>
        <div class="stat-label">{{ t(ctx.lang, "totalPlaylists") }}</div>
      </div>
      <div class="stat-badge">
        <div class="stat-num">{{ stats.categories.length }}</div>
        <div class="stat-label">{{ t(ctx.lang, "totalCategories") }}</div>
      </div>
    </div>
  </div>

  <div class="section-card">
    <div class="section-title">{{ t(ctx.lang, "categoryDist") }}</div>
    <template v-if="stats.categories.length > 0">
      <div class="chart-bars chart-bars--tall">
        <div v-for="cat in stats.categories" :key="cat.name" class="chart-bar-wrapper" :title="`${cat.name}: ${cat.count}`">
          <div class="chart-bar" :style="{ height: `${(cat.count / stats.categories[0].count) * 100}%` }" />
        </div>
      </div>
      <div class="chart-labels">
        <span v-for="cat in stats.categories" :key="cat.name" class="chart-label-item">{{ cat.name }}</span>
      </div>
    </template>
    <div v-else class="empty-state empty-state--sm">{{ t(ctx.lang, "noCategories") }}</div>
  </div>

  <div class="section-card">
    <div class="section-title">{{ t(ctx.lang, "langDist") }}</div>
    <template v-if="stats.languages.length > 0">
      <div class="chart-bars">
        <div v-for="langItem in stats.languages" :key="langItem.name" class="chart-bar-wrapper" :title="`${langItem.name}: ${langItem.count}`">
          <div class="chart-bar" :style="{ height: `${(langItem.count / stats.languages[0].count) * 100}%` }" />
        </div>
      </div>
      <div class="chart-labels">
        <span v-for="langItem in stats.languages" :key="langItem.name" class="chart-label-item">{{ langLabel(langItem.name) }}</span>
      </div>
    </template>
    <div v-else class="empty-state empty-state--sm">{{ t(ctx.lang, "noLanguages") }}</div>
  </div>
</template>
