<script setup>
import { inject } from "vue";
import { APP_CTX_KEY } from "../context.js";
import { t } from "../lib/i18n.js";
import { coverStyle, coverInitial, shortDate, stripEmoji } from "./display.js";

/* 语言代码 → 既有 i18n key（不新增文案） */
const LANG_KEYS = { zh: "langZh", en: "langEn", ja: "langJa", other: "langOther" };

const searchQuery = defineModel("searchQuery", { type: String, default: "" });
const sortBy = defineModel("sortBy", { type: String, default: "az" });
const viewMode = defineModel("viewMode", { type: String, default: "list" });
const filters = defineModel("filters", {
  type: Object,
  default: () => ({ category: "", language: "", favoriteOnly: false })
});
const selectedSongs = defineModel("selectedSongs", { type: Object, default: () => new Set() });

const props = defineProps({
  displayedSongs: { type: Array, default: () => [] }
});
const emit = defineEmits(["open-add", "open-batch", "edit-song", "delete-selected"]);

const ctx = inject(APP_CTX_KEY);

const langLabel = (code) => (LANG_KEYS[code] ? t(ctx.lang, LANG_KEYS[code]) : code || "—");
</script>

<template>
  <div class="section-card">
    <div class="toolbar-row">
      <input id="searchInput" type="text" class="search-input"
        :placeholder="t(ctx.lang, 'searchPlaceholder')" v-model="searchQuery" />
      <button class="btn-primary" @click="emit('open-add')">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
        {{ stripEmoji(t(ctx.lang, 'addSong')) }}
      </button>
      <button class="glass-btn" @click="emit('open-batch')">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M4 7h16M4 12h16M4 17h10" />
        </svg>
        {{ stripEmoji(t(ctx.lang, 'batchAdd')) }}
      </button>
    </div>

    <div class="toolbar-row toolbar-row--wrap toolbar-row--filters">
      <select class="filter-select" v-model="sortBy" :aria-label="t(ctx.lang, 'sortAZ')">
        <option value="az">{{ t(ctx.lang, 'sortAZ') }}</option>
        <option value="za">{{ t(ctx.lang, 'sortZA') }}</option>
        <option value="newest">{{ t(ctx.lang, 'sortNewest') }}</option>
        <option value="random">{{ t(ctx.lang, 'sortRandom') }}</option>
      </select>
      <select class="filter-select" :value="filters.category"
        @change="filters = { ...filters, category: $event.target.value }"
        :aria-label="t(ctx.lang, 'allCategories')">
        <option value="">{{ t(ctx.lang, 'allCategories') }}</option>
        <option v-for="c in ctx.categories" :key="c" :value="c">{{ c }}</option>
      </select>
      <select class="filter-select" :value="filters.language"
        @change="filters = { ...filters, language: $event.target.value }"
        :aria-label="t(ctx.lang, 'allLanguages')">
        <option value="">{{ t(ctx.lang, 'allLanguages') }}</option>
        <option value="zh">{{ t(ctx.lang, 'langZh') }}</option>
        <option value="en">{{ t(ctx.lang, 'langEn') }}</option>
        <option value="ja">{{ t(ctx.lang, 'langJa') }}</option>
        <option value="other">{{ t(ctx.lang, 'langOther') }}</option>
      </select>
      <label class="toggle-chip" :class="{ active: filters.favoriteOnly }">
        <input type="checkbox" :checked="filters.favoriteOnly"
          @change="filters = { ...filters, favoriteOnly: $event.target.checked }" />
        <span class="chip-star" aria-hidden="true">★</span> {{ t(ctx.lang, 'filterFavorite') }}
      </label>
      <button class="glass-btn view-toggle-btn" @click="viewMode = viewMode === 'list' ? 'cards' : 'list'">
        <svg v-if="viewMode === 'list'" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z" />
        </svg>
        <svg v-else width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16" /></svg>
        {{ t(ctx.lang, viewMode === 'list' ? 'viewCards' : 'viewList') }}
      </button>
    </div>

    <div v-if="selectedSongs.size > 0" class="selection-bar">
      <span>{{ selectedSongs.size }} {{ t(ctx.lang, 'selected') }}</span>
      <button class="glass-btn" @click="ctx.selectAll()">{{ t(ctx.lang, 'selectAll') }}</button>
      <button class="glass-btn" @click="ctx.clearSelection()">{{ t(ctx.lang, 'clearSelection') }}</button>
      <button class="glass-btn danger-btn" @click="emit('delete-selected')">
        {{ t(ctx.lang, 'deleteSelected') }} ({{ selectedSongs.size }})
      </button>
    </div>
  </div>

  <div class="section-card">
    <div v-if="displayedSongs.length === 0" class="empty-state">
      <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M9 17V5l10-2v10" />
        <path d="M9 17a2.8 2.8 0 1 1-5.6 0 2.8 2.8 0 0 1 5.6 0Z" />
        <path d="M19 15a2.8 2.8 0 1 1-5.6 0 2.8 2.8 0 0 1 5.6 0Z" />
      </svg>
      <p>{{ stripEmoji(t(ctx.lang, 'noSongs')) }}</p>
    </div>

    <!-- 入场错峰只给前 10 行（上限 300ms），避免 400 首时逐行 indexOf 的 O(n²) 与 12 秒延迟 -->
    <div v-if="viewMode === 'list'" class="song-table">
      <div v-for="(song, i) in displayedSongs" :key="song.id" class="song-row"
        :class="{ selected: selectedSongs.has(song.id) }" @click="ctx.toggleSelect(song.id)"
        :style="{ 'animation-delay': `${Math.min(i, 10) * 30}ms` }">
        <span class="song-row-check">
          <!-- 复选框自行处理点击：拦截 click 冒泡，避免同时触发行 onClick，导致"选中→取消"净零 -->
          <input type="checkbox" :checked="selectedSongs.has(song.id)" :aria-label="song.name"
            @click="$event.stopPropagation()" @change="ctx.toggleSelect(song.id)" />
        </span>
        <span class="song-cover" :style="coverStyle(song.name)" aria-hidden="true">{{ coverInitial(song.name) }}</span>
        <span class="song-row-main">
          <span class="song-row-name">
            <span v-if="song.favorite" class="song-row-fav" aria-hidden="true">★</span>
            {{ song.name }}
          </span>
          <span class="song-row-meta">
            <span class="song-row-lang">{{ langLabel(song.language) }}</span>
            <span v-if="song.category" class="song-row-category">{{ song.category }}</span>
            <span v-if="shortDate(song.createdAt)" class="song-row-date">{{ shortDate(song.createdAt) }}</span>
          </span>
        </span>

        <span class="song-row-actions">
          <button class="icon-btn-small" @click.stop="emit('edit-song', song)" :title="t(ctx.lang, 'editSong')" :aria-label="t(ctx.lang, 'editSong')">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor"
              stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M4 20h4l10-10-4-4L4 16v4Z" /><path d="M13.5 6.5 17.5 10.5" />
            </svg>
          </button>
          <button class="icon-btn-small" @click.stop="ctx.openSearch(song.name, 'bilibili')" :title="t(ctx.lang, 'searchBilibili')">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor"
              stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M7 4.5 9.5 7M17 4.5 14.5 7" />
              <path d="M5 7h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2Z" />
              <path d="M9.5 11v3M14.5 11v3" />
            </svg>
            <span class="btn-label">B站</span>
          </button>
          <button class="icon-btn-small" @click.stop="ctx.openSearch(song.name, 'youtube')" :title="t(ctx.lang, 'searchYoutube')" :aria-label="t(ctx.lang, 'searchYoutube')">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor"
              stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M5 5.5h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2Z" />
              <path d="M10.5 9.5 15 12l-4.5 2.5v-5Z" />
            </svg>
          </button>
        </span>
      </div>
    </div>

    <div v-if="viewMode === 'cards'" class="song-cards">
      <div v-for="(song, i) in displayedSongs" :key="song.id" class="song-card"
        :class="{ selected: selectedSongs.has(song.id) }" @click="ctx.toggleSelect(song.id)"
        :style="{ 'animation-delay': `${Math.min(i, 10) * 30}ms` }">
        <div class="song-card-cover" :style="coverStyle(song.name)" aria-hidden="true">
          {{ coverInitial(song.name) }}
        </div>
        <div class="song-card-header">
          <span class="song-card-fav" aria-hidden="true">{{ song.favorite ? "★" : "" }}</span>
          <button class="icon-btn-small" @click.stop="emit('edit-song', song)" :aria-label="t(ctx.lang, 'editSong')">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor"
              stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M4 20h4l10-10-4-4L4 16v4Z" /><path d="M13.5 6.5 17.5 10.5" />
            </svg>
          </button>
        </div>
        <div class="song-card-name">{{ song.name }}</div>
        <div class="song-card-meta">
          <span class="lang-tag">{{ langLabel(song.language) }}</span>
          <span v-if="song.category" class="cat-tag">{{ song.category }}</span>
        </div>

        <div class="song-card-actions">
          <button class="glass-btn btn-compact" @click.stop="ctx.openSearch(song.name, 'bilibili')">{{ t(ctx.lang, 'searchBilibili') }}</button>
          <button class="glass-btn btn-compact" @click.stop="ctx.openSearch(song.name, 'youtube')">{{ t(ctx.lang, 'searchYoutube') }}</button>
        </div>
      </div>
    </div>
  </div>
</template>
