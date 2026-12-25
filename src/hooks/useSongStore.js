/**
 * MeloHeal song store — reactive data layer wrapping localStorage
 * Songs, playlists, recent picks, deleted songs, and dedup decisions are managed as Vue refs.
 * All CRUD operations are exposed via the returned object.
 *
 * 返回值用 reactive() 包一层：内部仍是 ref，但消费方写 store.songs 直接拿到数组
 * （Solid 时代是 store.songs() 函数式 getter，若这里返回裸 ref，
 *  组件里 store.songs 会是 RefImpl 对象，渲染成 [object Object]）。
 */

import { ref, reactive, watch } from "vue";
import {
  detectLanguage,
  buildOutputText,
  parseSongsWithLineNo,
  planImport,
  buildIndex,
  indexAdd,
  classifyDuplicate,
  makePairKey,
  hashInput,
} from "../lib/songs.js";

/* ── helpers ── */
let _idCounter = Date.now();
function uid() { return `s${++_idCounter}`; }

function loadJSON(key, fallback) {
  try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; }
  catch (e) { console.warn("loadJSON error for", key, e); return fallback; }
}
function saveJSON(key, val) {
  try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) { console.warn("saveJSON error for", key, e); }
}

/* ── storage keys ── */
const SONGS_KEY = "mh-songs";
const PLAYLISTS_KEY = "mh-playlists";
const RECENT_PICKS_KEY = "mh-recent-picks";
const DELETED_KEY = "mh-deleted";
const DECISIONS_KEY = "mh-decisions";

export default function useSongStore() {
  const songs = ref(loadJSON(SONGS_KEY, []));
  const playlists = ref(loadJSON(PLAYLISTS_KEY, getDefaultPlaylists()));
  const recentPicks = ref(loadJSON(RECENT_PICKS_KEY, []));
  const deletedSongs = ref(loadJSON(DELETED_KEY, []));
  // { [inputHash]: { [pairKey]: "merge" | "keep" | "split" } }
  const decisions = ref(loadJSON(DECISIONS_KEY, {}));

  // persist on change
  // immediate: true 对齐 Solid 的 createEffect —— 首帧就跑一次，
  // 会把默认歌单 "All Songs" 立刻落盘；去掉就改变首启行为。
  watch(songs, (v) => saveJSON(SONGS_KEY, v), { deep: true, immediate: true });
  watch(playlists, (v) => saveJSON(PLAYLISTS_KEY, v), { deep: true, immediate: true });
  watch(recentPicks, (v) => saveJSON(RECENT_PICKS_KEY, v), { deep: true, immediate: true });
  watch(deletedSongs, (v) => saveJSON(DELETED_KEY, v), { deep: true, immediate: true });
  watch(decisions, (v) => saveJSON(DECISIONS_KEY, v), { deep: true, immediate: true });

  // ── defaults ──
  function getDefaultPlaylists() {
    return [{ id: "default", name: "All Songs", songIds: [], sortOrder: [] }];
  }

  // ── song CRUD ──
  function addSong(name, overrides = {}) {
    return addSongs([name], overrides)[0] || null;
  }

  /** 批量事务化写入：一次性构造新 songs / playlists 数组后各赋值一次 */
  function addSongs(names, overrides = {}) {
    const now = Date.now();
    const created = [];
    for (const name of names || []) {
      const trimmed = String(name ?? "").trim();
      if (!trimmed) continue;
      created.push({
        id: uid(),
        name: trimmed,
        category: overrides.category || "",
        language: overrides.language || detectLanguage(trimmed),
        favorite: overrides.favorite || false,
        tags: overrides.tags || [],
        createdAt: now,
        updatedAt: now,
      });
    }
    if (created.length === 0) return [];
    const ids = created.map((s) => s.id);
    songs.value = [...songs.value, ...created];
    playlists.value = playlists.value.map((p) =>
      p.id === "default" ? { ...p, songIds: [...p.songIds, ...ids] } : p
    );
    return created;
  }

  function updateSong(id, updates) {
    songs.value = songs.value.map((s) =>
      s.id === id ? { ...s, ...updates, updatedAt: Date.now() } : s
    );
  }

  function deleteSongs(ids) {
    const removed = songs.value.filter((s) => ids.includes(s.id));
    deletedSongs.value = [...removed, ...deletedSongs.value].slice(0, 50); // keep last 50 deletions
    songs.value = songs.value.filter((s) => !ids.includes(s.id));
    // Remove from all playlists
    playlists.value = playlists.value.map((p) => ({
      ...p,
      songIds: p.songIds.filter((sid) => !ids.includes(sid)),
      sortOrder: p.sortOrder.filter((sid) => !ids.includes(sid)),
    }));
  }

  function undoDelete() {
    const last = deletedSongs.value[0];
    if (!last) return false;
    deletedSongs.value = deletedSongs.value.slice(1);
    songs.value = [...songs.value, last];
    playlists.value = playlists.value.map((p) =>
      p.id === "default" ? { ...p, songIds: [...p.songIds, last.id] } : p
    );
    return true;
  }

  // ── playlist CRUD ──
  function addPlaylist(name) {
    const pl = { id: uid(), name, songIds: [], sortOrder: [] };
    playlists.value = [...playlists.value, pl];
    return pl;
  }

  function updatePlaylist(id, updates) {
    playlists.value = playlists.value.map((p) => (p.id === id ? { ...p, ...updates } : p));
  }

  function deletePlaylist(id) {
    if (id === "default") return; // can't delete All Songs
    playlists.value = playlists.value.filter((p) => p.id !== id);
  }

  function addSongToPlaylist(songId, playlistId) {
    playlists.value = playlists.value.map((p) =>
      p.id === playlistId && !p.songIds.includes(songId)
        ? { ...p, songIds: [...p.songIds, songId] }
        : p
    );
  }

  function removeSongFromPlaylist(songId, playlistId) {
    playlists.value = playlists.value.map((p) =>
      p.id === playlistId
        ? {
            ...p,
            songIds: p.songIds.filter((id) => id !== songId),
            sortOrder: p.sortOrder.filter((id) => id !== songId),
          }
        : p
    );
  }

  function updatePlaylistSortOrder(playlistId, songIds) {
    playlists.value = playlists.value.map((p) =>
      p.id === playlistId ? { ...p, sortOrder: songIds } : p
    );
  }

  // ── get songs for a playlist ──
  // 普通函数即可：组件在 computed / 模板里调用时会追踪 songs / playlists 这两个 ref
  function getPlaylistSongs(playlistId) {
    const pl = playlists.value.find((p) => p.id === playlistId);
    if (!pl) return [];
    const all = songs.value;
    const ids = pl.sortOrder.length > 0 ? pl.sortOrder : pl.songIds;
    const list = ids.map((id) => all.find((s) => s.id === id)).filter(Boolean);
    // Append any songs not in sortOrder
    const inOrder = new Set(list.map((s) => s.id));
    for (const s of all) {
      if (pl.songIds.includes(s.id) && !inOrder.has(s.id)) {
        list.push(s);
      }
    }
    return list;
  }

  // ── search & filter ──
  function searchSongs(query, filters = {}) {
    let result = songs.value;
    // text search
    if (query) {
      const q = query.toLowerCase();
      result = result.filter((s) => s.name.toLowerCase().includes(q));
    }
    // playlist filter
    if (filters.playlistId && filters.playlistId !== "all") {
      const pl = playlists.value.find((p) => p.id === filters.playlistId);
      if (pl) result = result.filter((s) => pl.songIds.includes(s.id));
    }
    // category
    if (filters.category) {
      result = result.filter((s) => s.category === filters.category);
    }
    // language
    if (filters.language) {
      result = result.filter((s) => s.language === filters.language);
    }
    // favorite only
    if (filters.favoriteOnly) {
      result = result.filter((s) => s.favorite);
    }
    return result;
  }

  // ── sorting ──
  function sortSongs(list, sortBy) {
    const sorted = [...list];
    sorted.sort((a, b) => {
      // 收藏置顶
      if (a.favorite !== b.favorite) return b.favorite ? 1 : -1;
      switch (sortBy) {
        case "az": return a.name.localeCompare(b.name);
        case "za": return b.name.localeCompare(a.name);
        case "newest": return b.createdAt - a.createdAt;
        case "random": return Math.random() - 0.5;
        default: return 0;
      }
    });
    return sorted;
  }

  // ── random pick ──
  function pickRandom(filters = {}) {
    let pool = searchSongs("", filters);
    if (pool.length === 0) return null;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    // record pick
    recentPicks.value = [{ songId: pick.id, pickedAt: Date.now() }, ...recentPicks.value].slice(0, 10);
    return pick;
  }

  // ── import/export（music.txt 格式，与 SongProcessing.html 保持一致） ──
  // 导出原文，不做 Title Case（比较层与展示层分离）
  function exportTxt() {
    return buildOutputText(songs.value.map((s) => s.name));
  }

  /**
   * 统一导入入口：parseTitle → classifyDuplicate（索引增量更新）→ 事务化入库
   * @param names 字符串数组，或 { name, rawLineNo } 数组（带原始行号供审计）
   * @returns {{ added: object[], skipped: number, merged: number, review: object[], audit: object[], inputHash: string }}
   */
  function importSongs(names, options = {}) {
    const inputHash = options.inputHash || hashInput(names);
    const bucket = decisions.value[inputHash] || {};
    const plan = planImport(names, songs.value, { decisions: bucket });
    // 一次性入库，替代逐首 addSong 导致的 N 次数组复制 + N 次 deep watch 落盘
    const added = addSongs(plan.fresh.map((f) => f.name));
    const tempToSong = new Map(plan.fresh.map((f, i) => [f.tempId, added[i]]));
    const resolveId = (id) => (id && tempToSong.has(id) ? tempToSong.get(id)?.id : id);
    const autoMerged = plan.autoMerged.map((m) => ({ ...m, canonicalId: resolveId(m.canonicalId) }));
    return {
      added,
      skipped: autoMerged.length,
      merged: autoMerged.length,
      review: plan.review.map((r) => ({ ...r, canonicalId: resolveId(r.canonicalId), inputHash })),
      audit: plan.audit.map((a) => ({
        ...a,
        canonicalId: resolveId(a.canonicalId),
        canonicalName: a.canonicalName || tempToSong.get(a.canonicalId)?.name || null,
      })),
      inputHash,
    };
  }

  // TXT 导入：跳过表头/空行、遇到统计行停止，保留行号供审计
  function importTxt(text) {
    return importSongs(parseSongsWithLineNo(text));
  }

  /** 复核卡片决策落库：merge 复用已有 ID，keep 新增曲目，split 跳过本条 */
  function resolveReview(item, action) {
    if (!["merge", "keep", "split"].includes(action)) return null;
    const hash = item.inputHash;
    const pairKey = item.pairKey || makePairKey(item.name, item.candidates?.[0]?.name || "");
    if (pairKey) {
      decisions.value = {
        ...decisions.value,
        [hash]: { ...(decisions.value[hash] || {}), [pairKey]: action },
      };
    }
    return action === "keep" ? addSong(item.name) : null;
  }

  function exportJson() {
    return JSON.stringify({ songs: songs.value, playlists: playlists.value }, null, 2);
  }

  /** JSON 备份恢复：只允许 L0/L1 自动合并，其余一律新建 ID，不丢数据 */
  function importJson(jsonStr) {
    try {
      const data = JSON.parse(jsonStr);
      if (!data || typeof data !== "object") return null;
      const idMap = {};
      const newSongs = [];
      const now = Date.now();
      let merged = 0;
      const index = buildIndex(songs.value);
      if (Array.isArray(data.songs)) {
        for (const s of data.songs) {
          const name = String(s?.name ?? "").trim();
          if (!name) continue;
          const res = classifyDuplicate(name, index);
          const best = res.candidates[0] || null;
          if (best && best.id != null && (res.level === "L0" || res.level === "L1")) {
            idMap[s.id] = best.id;
            merged++;
            continue;
          }
          const newId = uid();
          idMap[s.id] = newId;
          const song = { ...s, id: newId, name, createdAt: s.createdAt || now, updatedAt: now };
          newSongs.push(song);
          indexAdd(index, song);
        }
      }
      const newPlaylists = [];
      if (Array.isArray(data.playlists)) {
        for (const pl of data.playlists) {
          if (playlists.value.some((p) => p.name === pl.name) || newPlaylists.some((p) => p.name === pl.name)) continue;
          const mappedSongIds = (pl.songIds || []).map((id) => idMap[id]).filter(Boolean);
          newPlaylists.push({ ...pl, id: uid(), songIds: mappedSongIds });
        }
      }
      // 事务化：数组只各赋值一次
      if (newSongs.length) songs.value = [...songs.value, ...newSongs];
      if (newPlaylists.length) playlists.value = [...playlists.value, ...newPlaylists];
      return { added: newSongs, skipped: merged, merged, review: [], audit: [] };
    } catch { return null; }
  }

  // ── fuzzy dedup check ──
  function checkDuplicates(name, excludeId = null) {
    const existing = excludeId ? songs.value.filter((s) => s.id !== excludeId) : songs.value;
    return classifyDuplicate(name, buildIndex(existing)).candidates;
  }

  // ── stats ──
  function getStats() {
    const all = songs.value;
    const now = new Date();
    const weekAgo = now.getTime() - 7 * 24 * 60 * 60 * 1000;
    const monthAgo = now.getTime() - 30 * 24 * 60 * 60 * 1000;
    const categories = {};
    const languages = {};
    let weeklyCount = 0, monthlyCount = 0, favCount = 0;

    for (const s of all) {
      const cat = s.category || "Uncategorized";
      categories[cat] = (categories[cat] || 0) + 1;
      const lang = s.language || "other";
      languages[lang] = (languages[lang] || 0) + 1;
      if (s.createdAt >= weekAgo) weeklyCount++;
      if (s.createdAt >= monthAgo) monthlyCount++;
      if (s.favorite) favCount++;
    }

    // Sort categories/languages by count desc
    const catSorted = Object.entries(categories)
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);
    const langSorted = Object.entries(languages)
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);

    return {
      total: all.length,
      weekly: weeklyCount,
      monthly: monthlyCount,
      favorites: favCount,
      playlists: playlists.value.length,
      categories: catSorted,
      languages: langSorted,
    };
  }

  return reactive({
    songs,
    playlists,
    recentPicks,
    deletedSongs,
    decisions,
    addSong,
    addSongs,
    updateSong,
    deleteSongs,
    undoDelete,
    addPlaylist,
    updatePlaylist,
    deletePlaylist,
    addSongToPlaylist,
    removeSongFromPlaylist,
    updatePlaylistSortOrder,
    getPlaylistSongs,
    searchSongs,
    sortSongs,
    pickRandom,
    exportTxt,
    importSongs,
    importTxt,
    resolveReview,
    exportJson,
    importJson,
    checkDuplicates,
    getStats,
    detectLanguage,
  });
}
