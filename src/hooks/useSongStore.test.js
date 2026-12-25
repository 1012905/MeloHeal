// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from "vitest";
import { nextTick } from "vue";
import useSongStore from "./useSongStore.js";
import { parseSongsWithLineNo, makePairKey } from "../lib/songs.js";

function seed(names) {
  localStorage.clear();
  localStorage.setItem("mh-songs", JSON.stringify(
    names.map((name, i) => ({
      id: `s${i + 1}`, name, category: "", language: "", favorite: false, tags: [],
      createdAt: 1, updatedAt: 1,
    }))
  ));
  return useSongStore();
}

describe("useSongStore 导入清洗链路", () => {
  beforeEach(() => localStorage.clear());

  it("exportTxt 直接输出原文，不做 Title Case", () => {
    const store = seed(["we never", "Level ！", "白鸽乌鸦相爱的戏码 (降速调0.9X)"]);
    const text = store.exportTxt();
    expect(text).toContain("we never");
    expect(text).toContain("Level ！");
    expect(text).toContain("白鸽乌鸦相爱的戏码 (降速调0.9X)");
    expect(text).not.toContain("We Never");
    expect(text).not.toContain("Level!");
  });

  it("importSongs 分级处理：L0 自动合并、L2/L3 保留、L4/L5 进复核，并输出行号审计", () => {
    const store = seed([
      "NEVADA", "白鸽乌鸦相爱的戏码", "That Girl", "Seetinh", "Lemon",
    ]);
    const lines = parseSongsWithLineNo(
      "歌名\n\nnevada\n白鸽乌鸦相爱的戏码 (降速调0.9X)\nThat Girl+talking To The Moon\nSee Tình\nLemonade\n共5首"
    );
    const res = store.importSongs(lines);
    expect(res.merged).toBe(1);
    expect(res.added.map((s) => s.name)).toEqual([
      "白鸽乌鸦相爱的戏码 (降速调0.9X)",
      "That Girl+talking To The Moon",
      "Lemonade",
    ]);
    expect(res.review).toHaveLength(1);
    expect(res.review[0].name).toBe("See Tình");
    expect(["L4", "L5"]).toContain(res.review[0].level);
    // 行号 → canonicalId / canonicalName / action 映射
    expect(res.audit.find((a) => a.rawLineNo === 3)).toMatchObject({
      canonicalId: "s1", canonicalName: "NEVADA", action: "merge",
    });
    expect(res.audit.find((a) => a.rawLineNo === 4)).toMatchObject({
      canonicalId: res.added[0].id, canonicalName: "白鸽乌鸦相爱的戏码 (降速调0.9X)", action: "fresh",
    });
    expect(res.audit.find((a) => a.rawLineNo === 6)).toMatchObject({
      canonicalId: null, canonicalName: null, action: "review",
    });
  });

  it("复核决策落库后，重复导入同一份歌单不再反复弹窗", async () => {
    const store = seed(["See Tình"]);
    const lines = parseSongsWithLineNo("Seetinh");
    const first = store.importSongs(lines);
    expect(first.review).toHaveLength(1);
    store.resolveReview(first.review[0], "keep");
    expect(store.songs.some((s) => s.name === "Seetinh")).toBe(true);
    await nextTick();

    const decisions = JSON.parse(localStorage.getItem("mh-decisions"));
    expect(decisions[first.inputHash][makePairKey("Seetinh", "See Tình")]).toBe("keep");

    // 再导入：库内已有 Seetinh → L0 自动合并，不再进复核
    const second = store.importSongs(lines);
    expect(second.review).toHaveLength(0);
    expect(second.merged).toBe(1);
    expect(second.added).toHaveLength(0);
  });

  it("resolveReview 的 merge / split 不新增曲目，并记住决策", async () => {
    const store = seed(["Constant Moderato"]);
    const first = store.importSongs(parseSongsWithLineNo("Constant Moderto"));
    expect(first.review).toHaveLength(1);
    store.resolveReview(first.review[0], "split");
    expect(store.songs).toHaveLength(1);
    await nextTick();
    const decisions = JSON.parse(localStorage.getItem("mh-decisions"));
    expect(decisions[first.inputHash][first.review[0].pairKey]).toBe("split");
  });

  it("importJson 只允许 L0/L1 自动合并，其余一律新建 ID，不丢曲目", () => {
    const store = seed(["Nevada", "白鸽乌鸦相爱的戏码", "See Tình"]);
    const backup = {
      songs: [
        { id: "a", name: "nevada" },
        { id: "b", name: "白鸽乌鸦相爱的戏码 (降速调0.9X)" },
        { id: "c", name: "Seetinh" },
        { id: "d", name: "Brand New Song" },
      ],
      playlists: [{ id: "p1", name: "Imported Mix", songIds: ["a", "b", "c", "d"] }],
    };
    const res = store.importJson(JSON.stringify(backup));
    expect(res.merged).toBe(1);
    expect(res.added).toHaveLength(3);
    expect(store.songs.map((s) => s.name)).toEqual([
      "Nevada", "白鸽乌鸦相爱的戏码", "See Tình",
      "白鸽乌鸦相爱的戏码 (降速调0.9X)", "Seetinh", "Brand New Song",
    ]);
    const pl = store.playlists.find((p) => p.name === "Imported Mix");
    expect(pl.songIds).toHaveLength(4);
    expect(pl.songIds[0]).toBe("s1"); // nevada 映射到已有 ID
    expect(new Set(pl.songIds).size).toBe(4);
  });

  it("addSongs 事务化：批量写入只触发一次 songs 落盘", async () => {
    const store = seed([]);
    await nextTick();
    const setItem = vi.spyOn(Storage.prototype, "setItem");
    store.addSongs(Array.from({ length: 20 }, (_, i) => `Song ${i}`));
    await nextTick();
    const writes = setItem.mock.calls.filter(([key]) => key === "mh-songs");
    expect(writes).toHaveLength(1);
    expect(JSON.parse(writes[0][1])).toHaveLength(20);
    setItem.mockRestore();
  });
});
