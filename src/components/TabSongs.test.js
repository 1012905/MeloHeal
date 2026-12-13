import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { reactive, nextTick } from "vue";
import { mount } from "@vue/test-utils";
import TabSongs from "./TabSongs.vue";
import { APP_CTX_KEY } from "../context.js";

const SONGS = [
  { id: "s1", name: "月亮代表我的心", language: "zh", category: "", favorite: false, createdAt: 1 },
  { id: "s2", name: "Moon River", language: "en", category: "", favorite: false, createdAt: 2 },
];

/** 挂载一个最小化的 TabSongs，只关心选择相关行为 */
function mountTabSongs(initialSelected = []) {
  const host = document.createElement("div");
  document.body.appendChild(host);
  // App 侧持有的状态：与 App.vue 的 v-model / @事件 绑定等价，子组件不自己保管
  const state = reactive({
    searchQuery: "",
    sortBy: "az",
    viewMode: "list",
    filters: { category: "", language: "", favoriteOnly: false },
    selectedSongs: new Set(initialSelected),
  });
  const parent = { openAdd: 0, openBatch: 0, editSong: null, deleteSelected: 0 };
  const store = reactive({
    songs: SONGS,
    playlists: [{ id: "default", name: "All Songs", songIds: SONGS.map((s) => s.id), sortOrder: [] }],
    deleteSongs: vi.fn(),
    updateSong: vi.fn(),
    getPlaylistSongs: vi.fn(() => []),
  });
  let wrapper;
  const write = (patch) => {
    Object.assign(state, patch);
    return wrapper.setProps(patch);
  };
  const ctx = reactive({
    store,
    lang: "zh",
    categories: [],
    showToast: vi.fn(),
    openSearch: vi.fn(),
    toggleSelect: (id) => {
      const next = new Set(state.selectedSongs);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return write({ selectedSongs: next });
    },
    selectAll: () => write({ selectedSongs: new Set(SONGS.map((s) => s.id)) }),
    clearSelection: () => write({ selectedSongs: new Set() }),
  });
  wrapper = mount(TabSongs, {
    attachTo: host,
    props: {
      searchQuery: state.searchQuery,
      sortBy: state.sortBy,
      viewMode: state.viewMode,
      filters: state.filters,
      selectedSongs: state.selectedSongs,
      displayedSongs: SONGS,
      "onUpdate:searchQuery": (value) => write({ searchQuery: value }),
      "onUpdate:sortBy": (value) => write({ sortBy: value }),
      "onUpdate:viewMode": (value) => write({ viewMode: value }),
      "onUpdate:filters": (value) => write({ filters: value }),
      "onUpdate:selectedSongs": (value) => write({ selectedSongs: value }),
      onOpenAdd: () => parent.openAdd++,
      onOpenBatch: () => parent.openBatch++,
      onEditSong: (song) => (parent.editSong = song),
      onDeleteSelected: () => parent.deleteSelected++,
    },
    global: { provide: { [APP_CTX_KEY]: ctx } },
  });
  return {
    host,
    wrapper,
    ctx,
    store,
    state,
    parent,
    get selected() {
      return state.selectedSongs;
    },
    flush: async () => {
      await nextTick();
      await nextTick();
    },
    dispose() {
      wrapper.unmount();
      host.remove();
    },
  };
}

describe("TabSongs 选择", () => {
  let ctx;
  beforeEach(() => {
    document.body.innerHTML = "";
  });
  afterEach(() => ctx?.dispose());

  it("点击复选框能选中歌曲（回归：曾因行 onClick 与 onChange 双触发而选不中）", async () => {
    ctx = mountTabSongs();
    // 注意：工具栏「仅收藏」也是 checkbox，必须精确定位歌曲行内的那个
    const checkbox = ctx.host.querySelector('.song-row .song-row-check input[type="checkbox"]');
    checkbox.click();
    await ctx.flush();
    expect([...ctx.selected]).toEqual(["s1"]);
    expect(ctx.host.querySelector(".song-row").classList.contains("selected")).toBe(true);
    // 再点一次应取消
    ctx.host.querySelector('.song-row .song-row-check input[type="checkbox"]').click();
    await ctx.flush();
    expect([...ctx.selected]).toEqual([]);
    expect(ctx.host.querySelector(".song-row").classList.contains("selected")).toBe(false);
  });

  it("点击整行能切换选中", async () => {
    ctx = mountTabSongs();
    const rows = ctx.host.querySelectorAll(".song-row");
    rows[1].click();
    await ctx.flush();
    expect([...ctx.selected]).toEqual(["s2"]);
    expect([...ctx.host.querySelectorAll(".song-row")][1].classList.contains("selected")).toBe(true);
  });

  it("选中后工具栏按钮使用中文本地化文案，不出现原始 key", () => {
    ctx = mountTabSongs(["s1"]);
    const bar = ctx.host.querySelector(".selection-bar");
    expect(bar).toBeTruthy();
    const text = bar.textContent;
    expect(text).toContain("已选择");
    expect(text).toContain("全选");
    expect(text).toContain("清空选择");
    expect(text).not.toMatch(/selectAll|clearSelection/);
  });

  it("选择栏在未选中时不渲染", () => {
    ctx = mountTabSongs();
    expect(ctx.host.querySelector(".selection-bar")).toBeNull();
  });

  it("全选与清空按钮改写父级选中集合", async () => {
    ctx = mountTabSongs();
    ctx.host.querySelector('.song-row .song-row-check input[type="checkbox"]').click();
    await ctx.flush();
    let buttons = [...ctx.host.querySelector(".selection-bar").querySelectorAll("button")];
    buttons[0].click();
    await ctx.flush();
    expect([...ctx.selected]).toEqual(["s1", "s2"]);
    buttons = [...ctx.host.querySelector(".selection-bar").querySelectorAll("button")];
    buttons[1].click();
    await ctx.flush();
    expect([...ctx.selected]).toEqual([]);
    expect(ctx.host.querySelector(".selection-bar")).toBeNull();
  });

  it("新增/批量/编辑/删除只抛事件，不直接改数据", async () => {
    ctx = mountTabSongs(["s1"]);
    const bar = ctx.host.querySelector(".selection-bar");
    [...bar.querySelectorAll("button")][2].click();
    ctx.host.querySelector(".btn-primary").click();
    ctx.host.querySelectorAll(".toolbar-row > button")[1].click();
    ctx.host.querySelector(".song-row .icon-btn-small").click();
    await ctx.flush();
    expect(ctx.parent.openAdd).toBe(1);
    expect(ctx.parent.openBatch).toBe(1);
    expect(ctx.parent.editSong).toBe(SONGS[0]);
    expect(ctx.parent.deleteSelected).toBe(1);
    expect(ctx.store.deleteSongs).not.toHaveBeenCalled();
    expect([...ctx.selected]).toEqual(["s1"]);
  });

  it("筛选 chip 只改 filters，不影响选中集合", async () => {
    ctx = mountTabSongs();
    ctx.host.querySelector('.toggle-chip input[type="checkbox"]').click();
    await ctx.flush();
    expect(ctx.wrapper.emitted("update:filters")).toEqual([[{ category: "", language: "", favoriteOnly: true }]]);
    expect(ctx.state.filters.favoriteOnly).toBe(true);
    expect(ctx.host.querySelector(".toggle-chip").classList.contains("active")).toBe(true);
    expect([...ctx.selected]).toEqual([]);
    expect(ctx.host.querySelector(".selection-bar")).toBeNull();
  });

  it("排序与视图切换通过 v-model 写回父级", async () => {
    ctx = mountTabSongs();
    const selects = ctx.host.querySelectorAll(".filter-select");
    expect([...selects[0].querySelectorAll("option")].map((o) => o.value)).toEqual(["az", "za", "newest", "random"]);
    selects[0].value = "newest";
    selects[0].dispatchEvent(new Event("change"));
    await ctx.flush();
    expect(ctx.wrapper.emitted("update:sortBy")).toEqual([["newest"]]);
    expect(ctx.state.sortBy).toBe("newest");
    ctx.host.querySelector(".view-toggle-btn").click();
    await ctx.flush();
    expect(ctx.wrapper.emitted("update:viewMode")).toEqual([["cards"]]);
    expect(ctx.state.viewMode).toBe("cards");
    expect(ctx.host.querySelectorAll(".song-card")).toHaveLength(2);
    expect(ctx.host.querySelector(".song-row")).toBeNull();
  });
});
