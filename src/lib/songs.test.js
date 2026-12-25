import { describe, it, expect } from "vitest";
import {
  normalizeTitle,
  makeNormKey,
  parseTitle,
  hasCombo,
  parseSongs,
  parseSongsWithLineNo,
  processSongs,
  escapeHtml,
  buildOutputText,
  detectLanguage,
  isHeaderLine,
  isStatisticsLine,
  toUniqueTitles,
  splitNewTitles,
  buildIndex,
  indexAdd,
  similarity,
  classifyDuplicate,
  makePairKey,
  hashInput,
  planImport,
} from "./songs.js";

describe("normalizeTitle（仅展示层）", () => {
  it("capitalizes first letter, lowercases rest", () => {
    expect(normalizeTitle("hello world")).toBe("Hello World");
  });
  it("handles empty string", () => {
    expect(normalizeTitle("")).toBe("");
  });
  it("handles don't contractions", () => {
    expect(normalizeTitle("don't stop")).toBe("Don't Stop");
  });
  it("handles hyphens", () => {
    expect(normalizeTitle("merry-go-round")).toBe("Merry-Go-Round");
  });
  it("preserves non-ASCII characters", () => {
    expect(normalizeTitle("前前前世")).toBe("前前前世");
    expect(normalizeTitle("光るなら")).toBe("光るなら");
  });
  it("handles mixed case", () => {
    expect(normalizeTitle("losT sTars")).toBe("Lost Stars");
    expect(normalizeTitle("crUEL summER")).toBe("Cruel Summer");
  });
});

describe("makeNormKey（唯一比较入口）", () => {
  it("去除 BOM 与零宽字符", () => {
    expect(makeNormKey("\uFEFFLevel\u200B!")).toBe("level");
  });
  it("全角转半角并忽略大小写与标点", () => {
    expect(makeNormKey("Level ！")).toBe(makeNormKey("Level!"));
    expect(makeNormKey("３：３０Ｐｍ")).toBe(makeNormKey("3:30Pm"));
  });
  it("折叠空白、统一连字符、括号转空格", () => {
    expect(makeNormKey("  Hello　World  ")).toBe("hello world");
    expect(makeNormKey("A－B")).toBe(makeNormKey("A—B"));
    expect(makeNormKey("白鸽【Live】")).toBe("白鸽 live");
    // NFKC 先把全角圆括号转成半角 ()，故圆括号内容保留在比较 key 中，由 parseTitle 负责拆标签
    expect(makeNormKey("白鸽（Live）")).toBe("白鸽(live)");
  });
  it("保留组合符 + × & 与连字符，不吞串烧", () => {
    expect(makeNormKey("That Girl+talking To The Moon")).toBe("that girl+talking to the moon");
    expect(makeNormKey("A × B & C")).toBe("a × b & c");
    expect(makeNormKey("merry-go-round")).toBe("merry-go-round");
  });
});

describe("parseTitle（结构化拆解）", () => {
  it("拆出版本标签与 core", () => {
    expect(parseTitle("白鸽乌鸦相爱的戏码 (降速调0.9X)"))
      .toMatchObject({ core: "白鸽乌鸦相爱的戏码", tags: ["降速调0.9X"], parts: [] });
  });
  it("识别多个括号版本与尾部 -版本后缀", () => {
    expect(parseTitle("赛马娘 氛围版 (Live) -黎明将至"))
      .toMatchObject({ core: "赛马娘 氛围版", tags: ["Live", "黎明将至"], parts: [] });
    expect(parseTitle("白鸽乌鸦相爱的戏码-黎明将至"))
      .toMatchObject({ core: "白鸽乌鸦相爱的戏码", tags: ["黎明将至"], parts: [] });
    expect(parseTitle("merry-go-round")).toMatchObject({ core: "merry-go-round", tags: [], parts: [] });
  });
  it("拆出组合 / 串烧 parts", () => {
    expect(parseTitle("That Girl+talking To The Moon"))
      .toMatchObject({ core: "That Girl+talking To The Moon", tags: [], parts: ["That Girl", "talking To The Moon"] });
    expect(parseTitle("Song Feat. Aren Park"))
      .toMatchObject({ parts: ["Song", "Aren Park"] });
  });
  it("括号内的 Feat. 归入版本标签而不是组合符", () => {
    expect(parseTitle("Song (Feat. Aren Park)"))
      .toMatchObject({ core: "Song", tags: ["Feat. Aren Park"], parts: [] });
  });
  it("排除 X- / Xin... 误判", () => {
    expect(hasCombo("X-黎明将至")).toBe(false);
    expect(hasCombo("Xin Tian Kou")).toBe(false);
    expect(hasCombo("Lemon+Lemonade")).toBe(true);
  });
});

describe("parseSongs", () => {
  it("splits text by line and filters empty/header/stats", () => {
    const text = "歌名\n\nSong A\nSong B\n共2首\n";
    expect(parseSongs(text)).toEqual(["Song A", "Song B"]);
  });

  it("解析 SongProcessing 导出的 music.txt（表头 + 5 空行 + 统计行）", () => {
    const text = "歌名\n\nLemon\nShape of You\n\n\n\n\n\n共2首，重新运行本程序以刷新统计数据。";
    expect(parseSongs(text)).toEqual(["Lemon", "Shape of You"]);
  });

  it("遇到统计行即停止，忽略其后内容", () => {
    const text = "歌名\n\nA\n共1首，重新运行本程序以刷新统计数据。\n不该出现的行";
    expect(parseSongs(text)).toEqual(["A"]);
  });

  it("兼容旧版导出（Song Name / 共N首 / Total: N）", () => {
    expect(parseSongs("Song Name\n\nA\nB\n\nTotal: 2")).toEqual(["A", "B"]);
    expect(parseSongs("歌名\n\nA\nB\n\n共2首")).toEqual(["A", "B"]);
  });

  it("兼容无表头的纯歌名列表与 CRLF 换行", () => {
    expect(parseSongs("A\r\nB\r\n")).toEqual(["A", "B"]);
    expect(parseSongs("  A  \n\nB\n")).toEqual(["A", "B"]);
  });

  it("保留原始行号用于审计", () => {
    expect(parseSongsWithLineNo("歌名\n\nNevada\n\nnevada\n共2首"))
      .toEqual([{ name: "Nevada", rawLineNo: 3 }, { name: "nevada", rawLineNo: 5 }]);
  });
});

describe("统计行 / 表头判定", () => {
  it("识别 SongProcessing 的原判定（第 4 个字符是数字）", () => {
    expect(isStatisticsLine("共1234首，重新运行本程序以刷新统计数据。")).toBe(true);
  });
  it("覆盖原判定漏掉的规范统计行", () => {
    expect(isStatisticsLine("共8首，重新运行本程序以刷新统计数据。")).toBe(true);
    expect(isStatisticsLine("共2首")).toBe(true);
    expect(isStatisticsLine("共 8 首")).toBe(true);
  });
  it("识别英文统计行", () => {
    expect(isStatisticsLine("Total: 12")).toBe(true);
    expect(isStatisticsLine("total: 12")).toBe(true);
  });
  it("普通歌名不是统计行", () => {
    expect(isStatisticsLine("光るなら")).toBe(false);
    expect(isStatisticsLine("Blinding Lights")).toBe(false);
    expect(isStatisticsLine("共有8首歌")).toBe(false);
  });
  it("识别表头", () => {
    expect(isHeaderLine("歌名")).toBe(true);
    expect(isHeaderLine(" Song Name ")).toBe(true);
    expect(isHeaderLine("song name")).toBe(true);
    expect(isHeaderLine("Lemon")).toBe(false);
  });
});

describe("toUniqueTitles", () => {
  it("按 makeNormKey 去重，保留首次出现的原文", () => {
    expect(toUniqueTitles(["losT sTars", "Lost Stars", "Lemon", "前前前世"]))
      .toEqual(["losT sTars", "Lemon", "前前前世"]);
  });
  it("忽略空行", () => {
    expect(toUniqueTitles(["", "  ", "Hello"])).toEqual(["Hello"]);
  });
});

describe("splitNewTitles（导入时的库内查重）", () => {
  it("跳过库中已存在的歌名（规范化精确匹配）", () => {
    const existing = [{ name: "Lemon" }, { name: "  shape of you " }];
    expect(splitNewTitles(["Lemon", "Shape Of You", "New Song"], existing))
      .toEqual({ fresh: ["New Song"], skipped: 2 });
  });
  it("支持纯字符串数组并去除同批内重复", () => {
    expect(splitNewTitles(["A", "a", "B"], ["B"])).toEqual({ fresh: ["A"], skipped: 2 });
  });
  it("部分匹配不拦截，仅精确重复才跳过", () => {
    expect(splitNewTitles(["Hello World"], [{ name: "Hello" }]))
      .toEqual({ fresh: ["Hello World"], skipped: 0 });
  });
  it("空库不跳过任何歌", () => {
    expect(splitNewTitles(["A", "B"], [])).toEqual({ fresh: ["A", "B"], skipped: 0 });
  });
});

describe("processSongs", () => {
  it("deduplicates case-insensitively and preserves original text", () => {
    const result = processSongs(["Lover", "lover", "Cruel Summer"]);
    expect(result.unique).toEqual(["Cruel Summer", "Lover"]);
    expect(result.changes).toBe(0);
    expect(result.total).toBe(3);
  });
});

describe("escapeHtml", () => {
  it("escapes HTML special characters", () => {
    expect(escapeHtml('<script>"&')).toBe("&lt;script&gt;&quot;&amp;");
  });
});

describe("buildOutputText", () => {
  it("builds music.txt format", () => {
    const result = buildOutputText(["Song A", "Song B"]);
    expect(result).toContain("歌名");
    expect(result).toContain("Song A");
    expect(result).toContain("Song B");
    expect(result).toContain("共2首");
  });

  it("输出结构与 SongProcessing.html 一致，统计行只保留共N首", () => {
    expect(buildOutputText(["A", "B"]))
      .toBe("歌名\n\nA\nB\n\n\n\n\n\n共2首");
    expect(buildOutputText(["A", "B"]).split("\n").pop()).toBe("共2首");
  });

  it("空列表仍保持格式结构", () => {
    const text = buildOutputText([]);
    expect(text.startsWith("歌名\n\n")).toBe(true);
    expect(text.endsWith("共0首")).toBe(true);
    expect(parseSongs(text)).toEqual([]);
  });

  it("导出 → 导入 往返一致", () => {
    const songs = ["Lemon", "Shape of You", "前前前世", "Blinding Lights"];
    expect(parseSongs(buildOutputText(songs))).toEqual(songs);
  });
});

describe("detectLanguage", () => {
  it("detects English", () => {
    expect(detectLanguage("Hello World")).toBe("en");
    expect(detectLanguage("Lost Stars")).toBe("en");
  });
  it("detects Chinese", () => {
    expect(detectLanguage("前前前世")).toBe("zh");
    expect(detectLanguage("光るなら")).toBe("ja"); // kana → Japanese
  });
  it("detects Japanese (kana)", () => {
    expect(detectLanguage("アイドル")).toBe("ja");
    expect(detectLanguage("光るなら")).toBe("ja");
  });
  it("detects mixed", () => {
    expect(detectLanguage("Lemon (レモン)")).toBe("ja");
  });
  it("detects other for non-CJK/non-Latin", () => {
    expect(detectLanguage("")).toBe("other");
  });
});

/* ── 分级判定验收用例（取自用户歌单） ── */

describe("classifyDuplicate · 应自动合并（L0 / L1）", () => {
  const cases = [
    ["Nevada", "nevada"],
    ["METAMORPHOSIS", "Metamorphosis"],
    ["we never", "We Never"],
    ["打上花火", "打上花火"],
    ["氤氲之森", "氤氲之森"],
    ["Level ！", "Level!"],
  ];
  for (const [a, b] of cases) {
    it(`${a} / ${b} → L0`, () => {
      const index = buildIndex([{ id: "s1", name: a }]);
      expect(classifyDuplicate(b, index).level).toBe("L0");
    });
  }
  it("L1：结构化一致但比较层写法不同", () => {
    const index = buildIndex([{ id: "s1", name: "白鸽乌鸦相爱的戏码（Live）" }]);
    const res = classifyDuplicate("白鸽乌鸦相爱的戏码 [Live]", index);
    expect(res.level).toBe("L1");
    expect(res.candidates[0].id).toBe("s1");
  });
});

describe("classifyDuplicate · 必须保留（禁止自动合并）", () => {
  const cases = [
    ["白鸽乌鸦相爱的戏码", "白鸽乌鸦相爱的戏码 (降速调0.9X)"],
    ["That Girl", "That Girl+talking To The Moon"],
    ["反乌托邦Pt2.0", "反乌托邦Pt.2"],
    ["Lemon", "Lemonade"],
    ["Fade", "Faded异域"],
    ["Love", "Lovely"],
  ];
  for (const [a, b] of cases) {
    it(`${a} vs ${b} 不自动合并`, () => {
      expect(["L0", "L1"]).not.toContain(
        classifyDuplicate(b, buildIndex([{ id: "s1", name: a }])).level
      );
      expect(["L0", "L1"]).not.toContain(
        classifyDuplicate(a, buildIndex([{ id: "s1", name: b }])).level
      );
    });
  }
  it("版本标签不同 → L2，组合符不对称 → L3", () => {
    expect(classifyDuplicate("白鸽乌鸦相爱的戏码 (降速调0.9X)", [{ name: "白鸽乌鸦相爱的戏码" }]).level).toBe("L2");
    expect(classifyDuplicate("That Girl+talking To The Moon", [{ name: "That Girl" }]).level).toBe("L3");
  });
  it("纯子串包含关系不得自动合并", () => {
    for (const [a, b] of [["Lemon", "Lemonade"], ["Fade", "Faded异域"], ["Love", "Lovely"]]) {
      expect(classifyDuplicate(b, [{ name: a }]).level).not.toBe("L0");
      expect(classifyDuplicate(a, [{ name: b }]).level).not.toBe("L0");
    }
  });
});

describe("classifyDuplicate · 应进复核（L4 / L5）", () => {
  const cases = [
    ["Constant Moderto", "Constant Moderato"],
    ["Seetinh", "See Tình"],
    ["I Walk This Earth By Myself", "I Walk This Earth All By Myself"],
  ];
  for (const [a, b] of cases) {
    it(`${a} vs ${b} → 复核队列`, () => {
      const index = buildIndex([{ id: "s1", name: a }]);
      const res = classifyDuplicate(b, index);
      expect(["L4", "L5"]).toContain(res.level);
      expect(res.candidates[0].name).toBe(a);
      expect(res.confidence).toBeGreaterThanOrEqual(0.75);
    });
  }
});

describe("索引与导入计划", () => {
  it("similarity 对完全一致的标题返回 1", () => {
    expect(similarity("Seetinh", "See Tình")).toBe(1);
  });
  it("makePairKey 顺序无关，hashInput 对大小写不敏感", () => {
    expect(makePairKey("Lemon", "Lemonade")).toBe(makePairKey("lemonade", "LEMON"));
    expect(hashInput(["Nevada", "nevada"])).toBe(hashInput(["NEVADA", "Nevada"]));
  });
  it("buildIndex / indexAdd 支持增量更新", () => {
    const index = buildIndex([{ id: "s1", name: "Lemon" }]);
    indexAdd(index, { id: "s2", name: "Lemonade" });
    expect(index.byNormKey.has("lemon")).toBe(true);
    expect(index.byNormKey.has("lemonade")).toBe(true);
    expect(classifyDuplicate("Lemon", index).candidates[0].id).toBe("s1");
  });
  it("planImport 逐条增量查重并输出审计映射", () => {
    const lines = parseSongsWithLineNo("歌名\n\nNevada\nnevada\nThat Girl+talking To The Moon\n共3首");
    const res = planImport(lines, [{ id: "s1", name: "NEVADA" }]);
    expect(res.autoMerged).toHaveLength(2);
    expect(res.autoMerged.every((m) => m.canonicalId === "s1")).toBe(true);
    expect(res.fresh).toHaveLength(1);
    expect(res.review).toHaveLength(0);
    expect(res.audit.find((a) => a.rawLineNo === 4).canonicalId).toBe("s1");
  });
  it("决策表复用：merge / keep 不再重复进复核", () => {
    const lines = parseSongsWithLineNo("Seetinh");
    const decisions = { [makePairKey("Seetinh", "See Tình")]: "keep" };
    const res = planImport(lines, [{ id: "s1", name: "See Tình" }], { decisions });
    expect(res.review).toHaveLength(0);
    expect(res.fresh).toHaveLength(1);
  });
});
