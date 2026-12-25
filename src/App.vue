<script setup>
import {
  ref,
  computed,
  watchEffect,
  onMounted,
  onUnmounted,
  provide,
  reactive,
  defineAsyncComponent,
} from "vue";
import Header from "./components/Header.vue";
import SongFormModal from "./components/SongFormModal.vue";
import TabIcon from "./components/TabIcon.vue";
import SkeletonPage from "./components/Skeleton.vue";
import useSongStore from "./hooks/useSongStore.js";
import { t, getSystemLang } from "./lib/i18n.js";
import { parseSongsWithLineNo } from "./lib/songs.js";
import { stripEmoji } from "./components/display.js";
import { APP_CTX_KEY } from "./context.js";

/* Tab 懒加载：加载中用骨架屏占位，delay 0 让占位立即可见（本地单文件构建，无需节流闪烁） */
const TabSongs = defineAsyncComponent({
  loader: () => import("./components/TabSongs.vue"),
  loadingComponent: SkeletonPage,
  delay: 0,
});
const TabPlaylists = defineAsyncComponent({
  loader: () => import("./components/TabPlaylists.vue"),
  loadingComponent: SkeletonPage,
  delay: 0,
});
const TabRandom = defineAsyncComponent({
  loader: () => import("./components/TabRandom.vue"),
  loadingComponent: SkeletonPage,
  delay: 0,
});
const TabStats = defineAsyncComponent({
  loader: () => import("./components/TabStats.vue"),
  loadingComponent: SkeletonPage,
  delay: 0,
});
const TabSettings = defineAsyncComponent({
  loader: () => import("./components/TabSettings.vue"),
  loadingComponent: SkeletonPage,
  delay: 0,
});

const themes = ["pink", "blue", "green", "purple"];
/** 首次访问使用的品牌默认主题（深靛/梅子），不随机 */
const DEFAULT_THEME = "purple";

function applyDark(dark, theme) {
  themes.forEach((t) => document.body.classList.remove("theme-" + t));
  document.body.classList.add("theme-" + theme);
  if (dark) document.body.setAttribute("data-theme", "dark");
  else document.body.removeAttribute("data-theme");
  localStorage.setItem("mh-dark", dark);
  localStorage.setItem("mh-theme", theme);
}

const savedTheme = localStorage.getItem("mh-theme");
const prefersDark = window.matchMedia("(prefers-color-scheme:dark)").matches;
const saved = localStorage.getItem("mh-dark");
// 首次访问固定用品牌默认主题（purple 深靛），不再随机 ——
// 随机配色会让同一份设计每次打开都不一样，既影响品牌识别，
// 也让分享截图/文档配图无法复现。用户仍可在设置里换成其余三套。
const currentTheme = ref(
  savedTheme && themes.includes(savedTheme) ? savedTheme : DEFAULT_THEME
);
const isDark = ref(saved !== null ? saved === "true" : prefersDark);
watchEffect(() => applyDark(isDark.value, currentTheme.value));

const savedLang = localStorage.getItem("mh-lang");
const lang = ref(savedLang || getSystemLang());
watchEffect(() => {
  document.documentElement.lang = lang.value === "en" ? "en" : "zh-CN";
  localStorage.setItem("mh-lang", lang.value);
});
const toggleLang = () => (lang.value = lang.value === "zh" ? "en" : "zh");

const store = useSongStore();
const activeTab = ref("songs");
const searchQuery = ref(""); // 输入框回显值（即时）
const debouncedQuery = ref(""); // 实际过滤词（防抖）
let searchTimer;
/** 搜索防抖：字符即时回显，停顿 120ms 后才触发列表过滤/排序，避免逐字重算 */
const handleSearchInput = (value) => {
  searchQuery.value = value;
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => (debouncedQuery.value = value), 120);
};
const sortBy = ref("az");
const viewMode = ref("list");
const filters = ref({ category: "", language: "", favoriteOnly: false });
const selectedPlaylist = ref("all");
// Set 一律「换新 Set」更新，绝不原地 mutate：否则依赖它的渲染与持久化不会触发
const selectedSongs = ref(new Set());
const showAddModal = ref(false);
const showBatchModal = ref(false);
const editSong = ref(null);
const batchText = ref("");
const newPlaylistName = ref("");
const toastMsg = ref("");
const toastType = ref("info");
const duplicateWarnings = ref([]);
const addCreatedId = ref(null);
const reviewQueue = ref([]);
const importAudit = ref([]);
const showAllAudit = ref(false);
const importSummary = ref({ added: 0, merged: 0, review: 0 });
const showImportConfirm = ref(false);
const randomFilters = ref({ category: "", language: "" });
const randomResult = ref(null);
const randomAnimating = ref(false);

let toastTimer;
const showToast = (msg, type = "info") => {
  toastMsg.value = msg;
  toastType.value = type;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (toastMsg.value = ""), 2500);
};

const handleKeyDown = (e) => {
  if (e.ctrlKey && e.key === "n") { e.preventDefault(); showAddModal.value = true; }
  if (e.ctrlKey && e.key === "f") { e.preventDefault(); document.getElementById("searchInput")?.focus(); }
  // 在输入框中不响应 Delete 快捷键，避免误删
  if (e.key === "Delete" && !["INPUT", "TEXTAREA"].includes(e.target.tagName) && selectedSongs.value.size > 0) { handleDeleteSelected(); }
  if (e.ctrlKey && e.key === "z") { if (store.undoDelete()) showToast(t(lang.value, "saved"), "success"); }
};

onMounted(() => window.addEventListener("keydown", handleKeyDown));
onUnmounted(() => {
  window.removeEventListener("keydown", handleKeyDown);
  clearTimeout(searchTimer);
  clearTimeout(toastTimer);
});

// 过滤 + 排序结果做记忆化：只在搜索词/筛选/排序/曲库变化时重算一次，
// 而不是列表里每一行渲染时都重算一遍（400 首时那是每次按键 300ms+ 的来源）
const displayedSongs = computed(() => {
  const q = debouncedQuery.value;
  const flt = filters.value;
  const pl = selectedPlaylist.value;
  let list;
  if (pl && pl !== "all") {
    list = store.getPlaylistSongs(pl);
    if (q) list = list.filter((s) => s.name.toLowerCase().includes(q.toLowerCase()));
  } else {
    list = store.searchSongs(q, flt);
  }
  return store.sortSongs(list, sortBy.value);
});

const handleEditSong = (id, updates) => {
  store.updateSong(id, updates);
  editSong.value = null;
  showToast(t(lang.value, "saved"), "success");
};

const handleDeleteSelected = () => {
  const ids = Array.from(selectedSongs.value);
  if (ids.length === 0) return;
  store.deleteSongs(ids);
  selectedSongs.value = new Set();
  showToast(t(lang.value, "deleted"), "warning");
};

/** 导入提示：导入 N 首 / 自动合并 M 首 / 待复核 K 首 */
const importToast = (added, merged, review) =>
  t(lang.value, "importSummary", added, merged, review);

/** 展示导入结果：有待复核或自动合并时打开确认弹窗，可展开查看行号映射 */
const presentImportResult = (res) => {
  const { added, merged, review, audit } = res;
  showToast(importToast(added.length, merged, review.length), "success");
  reviewQueue.value = review;
  importAudit.value = audit || [];
  showAllAudit.value = false;
  importSummary.value = { added: added.length, merged, review: review.length };
  if (review.length > 0 || merged > 0) showImportConfirm.value = true;
};

const closeImportConfirm = () => {
  showImportConfirm.value = false;
  reviewQueue.value = [];
  importAudit.value = [];
  showAllAudit.value = false;
};

const handleReviewAction = (item, action) => {
  store.resolveReview(item, action);
  reviewQueue.value = reviewQueue.value.filter((r) => r !== item);
  if (action === "keep") showToast(t(lang.value, "saved"), "success");
};

// 默认只列「合并 / 待复核 / 跳过」等需要核对的行，普通新增行可一键展开
const auditFocus = computed(() => importAudit.value.filter((a) => a.action !== "fresh"));
const visibleAudit = computed(() => showAllAudit.value ? importAudit.value : auditFocus.value);
const AUDIT_ACTION_KEYS = {
  merge: "auditActionMerge",
  fresh: "auditActionFresh",
  review: "auditActionReview",
  split: "auditActionSplit",
  keep: "auditActionKeep",
};
const auditAction = (a) => t(lang.value, AUDIT_ACTION_KEYS[a.action] || "auditActionFresh");
const auditTarget = (a) =>
  a.canonicalName
    ? `${a.canonicalName}${a.canonicalId ? ` (${a.canonicalId})` : ""}`
    : t(lang.value, a.action === "review" ? "importPending" : "skip");

const handleBatchImport = () => {
  // 与 TXT 导入同一套 music.txt 解析规则（跳过表头、遇统计行停止），保留原始行号
  const lines = parseSongsWithLineNo(batchText.value);
  if (lines.length === 0) return;
  const res = store.importSongs(lines);
  batchText.value = "";
  showBatchModal.value = false;
  presentImportResult(res);
};

/** 批量导入弹窗关闭：连同输入内容一起清空（与 Solid 版三处关闭逻辑一致） */
const closeBatchModal = () => {
  showBatchModal.value = false;
  batchText.value = "";
};

const handleExportTxt = () => {
  // 与 SongProcessing.html 相同：music.txt（UTF-8）
  const text = store.exportTxt();
  downloadBlob(text, "music.txt", "text/plain;charset=utf-8");
};

const handleExportJson = () => {
  const text = store.exportJson();
  downloadBlob(text, "meloheal-backup.json", "application/json;charset=utf-8");
};

/** 下载文件的辅助函数 */
function downloadBlob(content, filename, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click();
  document.body.removeChild(a); URL.revokeObjectURL(url);
}

const handleImportTxt = () => {
  const input = document.createElement("input");
  input.type = "file"; input.accept = ".txt";
  input.onchange = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      presentImportResult(store.importTxt(ev.target.result));
    };
    reader.readAsText(file);
  };
  input.click();
};

const handleImportJson = () => {
  const input = document.createElement("input");
  input.type = "file"; input.accept = ".json";
  input.onchange = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const res = store.importJson(ev.target.result);
      if (!res) {
        showToast(t(lang.value, "importFailed"), "warning");
        return;
      }
      showToast(importToast(res.added.length, res.merged, res.review.length), "success");
    };
    reader.readAsText(file);
  };
  input.click();
};

const handleRandomPick = () => {
  randomAnimating.value = true;
  randomResult.value = null;
  setTimeout(() => {
    const pick = store.pickRandom(randomFilters.value);
    randomResult.value = pick;
    randomAnimating.value = false;
  }, 400);
};

const openSearch = (name, platform) => {
  const q = encodeURIComponent(name);
  const urls = {
    bilibili: `https://search.bilibili.com/all?keyword=${q}`,
    youtube: `https://www.youtube.com/results?search_query=${q}`,
    netease: `https://music.163.com/#/search/m/?s=${q}`,
  };
  window.open(urls[platform], "_blank");
};

const toggleSelect = (id) => {
  const next = new Set(selectedSongs.value);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  selectedSongs.value = next;
};

const selectAll = () => (selectedSongs.value = new Set(displayedSongs.value.map((s) => s.id)));
const clearSelection = () => (selectedSongs.value = new Set());

const categories = computed(() => {
  const cats = new Set(store.songs.map((s) => s.category || ""));
  return Array.from(cats).filter(Boolean);
});

/* 添加弹窗的自动保存（原来内联在 JSX 里）：首次落库记下 id，后续自动保存改为更新，
   避免每次按键都新增一首 */
const onAddAutoSave = (data) => {
  if (!data.name.trim()) return;
  const id = addCreatedId.value;
  if (id) {
    store.updateSong(id, data);
  } else {
    // 检测重复
    const dups = store.checkDuplicates(data.name);
    if (dups.length > 0) duplicateWarnings.value = [{ name: data.name, dups }];
    const song = store.addSong(data.name, data);
    addCreatedId.value = song.id;
  }
};

const closeAddModal = () => {
  showAddModal.value = false;
  addCreatedId.value = null;
};

// Shared props passed to all tab components（reactive 让 lang / categories 在子组件里自动解包）
provide(
  APP_CTX_KEY,
  reactive({ store, lang, categories, showToast, openSearch, toggleSelect, selectAll, clearSelection })
);

/* 导航项：与 activeTab 的取值一一对应，顺序即展示顺序 */
const navTabs = ["songs", "playlists", "random", "stats", "settings"];
</script>

<template>
  <div class="glass-panel app-shell">
    <!-- ── 左侧导航列：≤1023px 折叠为顶部横向 Tab，≤768px 固定为底部 Tab Bar ── -->
    <aside class="app-rail">
      <div class="rail-brand">
        <span class="app-mark" aria-hidden="true">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
            stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <path d="M9 17V5l10-2v10" />
            <path d="M9 17a2.8 2.8 0 1 1-5.6 0 2.8 2.8 0 0 1 5.6 0Z" />
            <path d="M19 15a2.8 2.8 0 1 1-5.6 0 2.8 2.8 0 0 1 5.6 0Z" />
          </svg>
        </span>
        <div class="rail-brand-text">
          <strong>{{ stripEmoji(t(lang, "appTitle")) }}</strong>
          <span>{{ t(lang, "appSubtitle") }}</span>
        </div>
      </div>

      <nav class="tab-bar" :aria-label="stripEmoji(t(lang, 'appTitle'))">
        <button v-for="tab in navTabs" :key="tab" class="tab-btn" :class="{ active: activeTab === tab }"
          :aria-current="activeTab === tab ? 'page' : undefined" @click="activeTab = tab">
          <TabIcon :tab="tab" />
          <span class="tab-btn-label">{{ stripEmoji(t(lang, `tab${tab.charAt(0).toUpperCase() + tab.slice(1)}`)) }}</span>
        </button>
      </nav>

      <div class="rail-foot">
        <span class="rail-foot-count">{{ t(lang, "songCount", store.songs.length) }}</span>
        <span class="rail-foot-hint">{{ t(lang, "appSubtitle") }}</span>
      </div>
    </aside>

    <Header :is-dark="isDark" :lang="lang" @toggle-theme="isDark = !isDark" @toggle-lang="toggleLang" />

    <div class="toast-container">
      <div :class="`toast toast-${toastType}`" role="status"
        :style="{ opacity: toastMsg ? '1' : '0', transform: toastMsg ? 'translateY(0)' : 'translateY(-20px)' }">
        {{ toastMsg }}
      </div>
    </div>

    <main class="tab-content">
      <!-- search-query 不用 v-model 糖：写入必须经过 handleSearchInput 才能保留 120ms 防抖 -->
      <TabSongs v-if="activeTab === 'songs'"
        :search-query="searchQuery" @update:search-query="handleSearchInput"
        v-model:sort-by="sortBy" v-model:view-mode="viewMode"
        v-model:filters="filters" v-model:selected-songs="selectedSongs"
        :displayed-songs="displayedSongs"
        @open-add="showAddModal = true" @open-batch="showBatchModal = true"
        @edit-song="editSong = $event" @delete-selected="handleDeleteSelected" />

      <TabPlaylists v-if="activeTab === 'playlists'"
        v-model:new-playlist-name="newPlaylistName" v-model:selected-playlist="selectedPlaylist" />

      <TabRandom v-if="activeTab === 'random'"
        v-model:random-filters="randomFilters" v-model:random-result="randomResult"
        v-model:random-animating="randomAnimating" @pick="handleRandomPick" />

      <TabStats v-if="activeTab === 'stats'" />

      <TabSettings v-if="activeTab === 'settings'" v-model:current-theme="currentTheme"
        @import-txt="handleImportTxt" @import-json="handleImportJson"
        @export-txt="handleExportTxt" @export-json="handleExportJson" />
    </main>

    <!-- ── Modals (kept inline for closure access) ── -->
    <SongFormModal v-if="showAddModal" :title="t(lang, 'addSong')" :lang="lang" :categories="categories"
      :duplicate-warnings="duplicateWarnings"
      @auto-save="onAddAutoSave" @close="closeAddModal" @dismiss-warnings="duplicateWarnings = []" />

    <SongFormModal v-if="editSong" :title="t(lang, 'editSong')" :lang="lang" :categories="categories"
      :initial="editSong" @auto-save="(data) => store.updateSong(editSong.id, data)" @close="editSong = null" />

    <div v-if="showBatchModal" class="modal-overlay" style="display:flex;" @click.self="closeBatchModal">
      <div class="modal-card glass-panel">
        <div class="modal-header">
          <span class="modal-title">{{ t(lang, "batchAdd") }}</span>
          <button class="modal-close-btn" @click="closeBatchModal">
            <svg width="18" height="18" viewBox="0 0 18 18"><path d="M4 4L14 14M14 4L4 14" stroke="currentColor" stroke-width="2" stroke-linecap="round" /></svg>
          </button>
        </div>
        <div class="modal-body">
          <textarea class="batch-textarea" :placeholder="t(lang, 'importText')" v-model="batchText" />
          <div class="btn-row" style="margin-top:12px;">
            <button class="btn-primary" @click="handleBatchImport">{{ t(lang, "importBtn") }}</button>
            <button class="glass-btn" @click="closeBatchModal">{{ t(lang, "cancel") }}</button>
          </div>
        </div>
      </div>
    </div>

    <!-- ── 导入结果确认 / 疑似重复复核 ── -->
    <div v-if="showImportConfirm" class="modal-overlay" style="display:flex;" @click.self="closeImportConfirm">
      <div class="modal-card glass-panel">
        <div class="modal-header">
          <span class="modal-title">{{ t(lang, "importReviewTitle") }}</span>
          <button class="modal-close-btn" @click="closeImportConfirm">
            <svg width="18" height="18" viewBox="0 0 18 18"><path d="M4 4L14 14M14 4L4 14" stroke="currentColor" stroke-width="2" stroke-linecap="round" /></svg>
          </button>
        </div>
        <div class="modal-body">
          <p class="import-summary">
            {{ t(lang, "importSummary", importSummary.added, importSummary.merged, importSummary.review) }}
          </p>
          <div v-if="reviewQueue.length" class="review-list">
            <div v-for="item in reviewQueue" :key="item.pairKey || item.name" class="review-card">
              <div class="review-card-head">
                <strong>{{ item.name }}</strong>
                <span class="review-level">{{ t(lang, "reviewReason" + item.level) }}</span>
              </div>
              <div v-if="item.candidates[0]" class="review-card-cand">
                ≈ {{ item.candidates[0].name }} · {{ Math.round(item.confidence * 100) }}%
              </div>
              <div class="btn-row">
                <button class="btn-primary" @click="handleReviewAction(item, 'merge')">{{ t(lang, "merge") }}</button>
                <button class="glass-btn" @click="handleReviewAction(item, 'keep')">{{ t(lang, "keep") }}</button>
                <button class="glass-btn" @click="handleReviewAction(item, 'split')">{{ t(lang, "skip") }}</button>
              </div>
            </div>
          </div>
          <details v-if="importAudit.length" class="audit-details">
            <summary>{{ t(lang, "importAudit") }}</summary>
            <button v-if="importAudit.length > auditFocus.length" type="button" class="audit-toggle-btn"
              @click="showAllAudit = !showAllAudit">
              {{ showAllAudit ? t(lang, "auditOnlyChanges") : t(lang, "auditShowAll", importAudit.length - auditFocus.length) }}
            </button>
            <ul v-if="visibleAudit.length" class="audit-list">
              <li v-for="(a, i) in visibleAudit" :key="i">
                <code>#{{ a.rawLineNo ?? "-" }}</code>
                <span class="audit-action" :class="`audit-action-${a.action}`">{{ auditAction(a) }}</span>
                {{ a.name }} → {{ auditTarget(a) }}
              </li>
            </ul>
            <p v-else class="audit-empty">{{ t(lang, "auditNoChanges") }}</p>
          </details>
        </div>
      </div>
    </div>
  </div>
</template>
