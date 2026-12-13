<script setup>
import { inject, ref } from "vue";
import { APP_CTX_KEY } from "../context.js";
import { t } from "../lib/i18n.js";
import { coverStyle, coverInitial, stripEmoji } from "./display.js";

const newPlaylistName = defineModel("newPlaylistName", { type: String, default: "" });
const selectedPlaylist = defineModel("selectedPlaylist", { type: String, default: "all" });

const ctx = inject(APP_CTX_KEY);
const dragId = ref(null);

const handleDragOver = (e) => { e.preventDefault(); };

const handleDragStart = (e, songId) => {
  e.dataTransfer.setData("text/plain", songId);
  dragId.value = songId;
};

const removeSong = (songId) => {
  ctx.store.removeSongFromPlaylist(songId, selectedPlaylist.value);
  ctx.showToast(t(ctx.lang, "deleted"), "warning");
};

const handleDrop = (e, targetSongId) => {
  e.preventDefault();
  const fromId = dragId.value;
  const toId = targetSongId;
  if (!fromId || fromId === toId) return;
  const plId = selectedPlaylist.value;
  if (!plId || plId === "all") return;
  const songs = ctx.store.getPlaylistSongs(plId);
  const fromIdx = songs.findIndex((s) => s.id === fromId);
  const toIdx = songs.findIndex((s) => s.id === toId);
  if (fromIdx === -1 || toIdx === -1) return;
  const reordered = [...songs.map((s) => s.id)];
  reordered.splice(fromIdx, 1);
  reordered.splice(toIdx, 0, fromId);
  ctx.store.updatePlaylistSortOrder(plId, reordered);
  dragId.value = null;
};

const createPlaylist = () => {
  const name = newPlaylistName.value.trim();
  if (!name) return;
  ctx.store.addPlaylist(name);
  newPlaylistName.value = "";
  ctx.showToast(t(ctx.lang, "saved"), "success");
};
</script>

<template>
  <div class="section-card">
    <div class="section-title">{{ stripEmoji(t(ctx.lang, 'tabPlaylists')) }}</div>
    <div class="toolbar-row">
      <input type="text" class="search-input" style="flex:1"
        :placeholder="t(ctx.lang, 'playlistName')" v-model="newPlaylistName" />
      <button class="btn-primary" @click="createPlaylist">{{ t(ctx.lang, 'newPlaylist') }}</button>
    </div>
    <div class="playlist-list">
      <div v-for="pl in ctx.store.playlists" :key="pl.id" class="playlist-item"
        :class="{ active: selectedPlaylist === pl.id }" @click="selectedPlaylist = pl.id">
        <span class="playlist-icon" aria-hidden="true">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
            stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <path d="M3 7.5A1.5 1.5 0 0 1 4.5 6h4l2 2.5h7A1.5 1.5 0 0 1 19 10v7a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 3 17V7.5Z" />
          </svg>
        </span>
        <span class="playlist-name">{{ pl.name }}</span>
        <span class="playlist-count">{{ t(ctx.lang, 'songCount', pl.songIds.length) }}</span>
        <button v-if="pl.id !== 'default'" class="icon-btn-small" :aria-label="t(ctx.lang, 'deleteSelected')"
          @click.stop="ctx.store.deletePlaylist(pl.id)">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor"
            stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M4 7h16M9.5 7V5h5v2M6.5 7l1 12.5h9L17.5 7" />
          </svg>
        </button>
      </div>
    </div>
  </div>

  <div v-if="selectedPlaylist && selectedPlaylist !== 'all'" class="section-card">
    <div class="section-title">{{ ctx.store.playlists.find((p) => p.id === selectedPlaylist)?.name }}</div>
    <div class="song-table">
      <div v-for="song in ctx.store.getPlaylistSongs(selectedPlaylist)" :key="song.id"
        class="song-row song-row--drag" draggable="true"
        @dragstart="handleDragStart($event, song.id)"
        @dragover="handleDragOver($event)" @drop="handleDrop($event, song.id)">
        <span class="song-row-handle" aria-hidden="true">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor"
            stroke-width="2" stroke-linecap="round"><path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01" /></svg>
        </span>
        <span class="song-cover" :style="coverStyle(song.name)" aria-hidden="true">{{ coverInitial(song.name) }}</span>
        <span class="song-row-main">
          <span class="song-row-name">{{ song.name }}</span>
          <span class="song-row-meta">
            <span v-if="song.category" class="song-row-category">{{ song.category }}</span>
          </span>
        </span>
        <button class="icon-btn-small" :aria-label="t(ctx.lang, 'deleted')" @click="removeSong(song.id)">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor"
            stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
        </button>
      </div>
    </div>
  </div>
</template>
