"use strict";

/**
 * MeloHeal song utilities
 * 显示层（normalizeTitle）与比较层（makeNormKey）彻底分离：
 * 导入 / 导出 / 查重一律使用原始歌名与 makeNormKey，绝不改写用户文本。
 */

import { TITLE_RULES } from "./rules.js";

/** 显示层 Title Case —— 仅用于展示，不参与导入、导出、查重 */
export function normalizeTitle(title) {
  let result = "", newWord = true;
  for (const ch of title) {
    if (/[a-zA-Z]/.test(ch)) {
      result += newWord ? ch.toUpperCase() : ch.toLowerCase();
      newWord = false;
    } else if (ch === "'" || ch === "\u2019") {
      result += ch;
    } else if (ch === "-" || ch === "\u30FB") {
      result += ch;
      newWord = true;
    } else {
      result += ch;
      if (ch === " " || ch === "\u3000" || ch === "\t") newWord = true;
    }
  }
  return result;
}

/** 唯一比较入口：BOM/零宽 → NFKC 全角转半角 → lowercase → 空白折叠 → 连字符 → 括号 → 去标点 */
export function makeNormKey(raw) {
  return String(raw)
    .replace(/[\uFEFF\u200B-\u200D\u2060]/g, "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\s\u3000]+/g, " ")
    .replace(/[－—–~～〜]/g, "-")
    .replace(/[（）〔〕【】\[\]]/g, " ")
    .replace(/[！!:：,，、。;；?"'“”‘’]/g, "")
    .trim();
}

/** 相似度专用宽松 key：去变音符号与空白，使 Seetinh ≈ See Tình */
function looseKey(normKey) {
  return normKey.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, "");
}

/** 是否包含组合 / 串烧分隔符（排除 X-、Xin... 等误伤） */
export function hasCombo(raw) {
  const text = makeNormKey(raw);
  if (!text) return false;
  const stripped = TITLE_RULES.comboExclusions.reduce((s, re) => s.replace(re, ""), text);
  return TITLE_RULES.comboSplit.some((re) => re.test(stripped));
}

/**
 * 结构化拆解标题：versionTags[] / collabParts[] / titleCore（保留原文大小写）
 * 例：parseTitle("白鸽乌鸦相爱的戏码 (降速调0.9X)")
 *   → { core: "白鸽乌鸦相爱的戏码", tags: ["降速调0.9X"], parts: [] }
 */
export function parseTitle(raw) {
  const s = String(raw ?? "").trim();
  const tags = [];
  let work = s.replace(TITLE_RULES.versionPatterns[0], (full, inner) => {
    const tag = inner.trim();
    if (tag) tags.push(tag);
    return " ";
  });
  for (const pattern of TITLE_RULES.versionPatterns.slice(1)) {
    const suffix = pattern.exec(work);
    if (suffix && suffix[1].trim()) {
      tags.push(suffix[1].trim());
      work = work.slice(0, suffix.index);
    }
  }
  const core = work.trim();
  const parts = hasCombo(core)
    ? TITLE_RULES.comboSplit
        .reduce((chunks, re) => chunks.flatMap((c) => c.split(re)), [core])
        .map((p) => p.trim())
        .filter(Boolean)
    : [];
  return { core, tags, parts, raw: s };
}

/* ── music.txt 格式（与 SongProcessing.html 的导出/导入保持一致） ── */

/** 表头行：歌名 / Song Name */
export function isHeaderLine(line) {
  const t = String(line).trim();
  return t === "歌名" || /^song\s*name$/i.test(t);
}

/**
 * 统计行判定（对齐 SongProcessing.html 的 isStatisticsLine，并覆盖其漏判）：
 * · 规范统计行："共N首"（本项目导出格式）
 * · 原判定：以"共"开头且第 4 个字符是数字 → 如 "共1234首，..."、"共1234首，重新运行…"
 * · 补充："共" 后紧跟数字 → 如 "共8首，重新运行本程序以刷新统计数据。"
 * · 兼容英文统计行 "Total: 12"
 */
export function isStatisticsLine(line) {
  const t = String(line).trim();
  if (t.startsWith("共")) {
    if (/^共\s*\d/.test(t)) return true;
    if (t.length >= 4 && /\d/.test(t[3])) return true;
  }
  return /^total\s*[:\uff1a]/i.test(t);
}

/**
 * 按 music.txt 格式解析出歌名行及原始行号（1-based）：
 * 跳过表头及其后的空行 → 遇到统计行停止 → 忽略空行。
 * 无表头的纯歌名列表（粘贴批量导入）同样适用。
 */
export function parseSongsWithLineNo(text) {
  const lines = String(text).split(/\r?\n/);
  let start = 0;
  if (lines.length > 0 && isHeaderLine(lines[0])) {
    start = 1;
    if (start < lines.length && lines[start].trim() === "") start += 1;
  }
  const result = [];
  for (let i = start; i < lines.length; i++) {
    if (isStatisticsLine(lines[i])) break;
    const t = lines[i].trim();
    if (t && !isHeaderLine(t)) result.push({ name: t, rawLineNo: i + 1 });
  }
  return result;
}

export function parseSongs(text) {
  return parseSongsWithLineNo(text).map((item) => item.name);
}

/** 按 makeNormKey 在本次导入内去重，保留首次出现的原文（不做 Title Case） */
export function toUniqueTitles(lines) {
  const seen = new Set();
  const unique = [];
  for (const line of lines) {
    const name = String(line).trim();
    const key = makeNormKey(name);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    unique.push(name);
  }
  return unique;
}

/**
 * 导入前的库内查重：Map<normKey> O(1) 精确匹配，已存在的计入 skipped，
 * 其余按原顺序保留（同批内重复也一并去掉）。部分子串匹配不拦截。
 * @param names 待导入歌名数组
 * @param existing 库中歌曲对象数组或纯歌名字符串数组
 * @returns {{ fresh: string[], skipped: number }}
 */
export function splitNewTitles(names, existing) {
  const seen = new Set();
  for (const item of existing || []) {
    const key = makeNormKey(typeof item === "string" ? item : item?.name || "");
    if (key) seen.add(key);
  }
  const fresh = [];
  let skipped = 0;
  for (const name of names) {
    const key = makeNormKey(name);
    if (!key) continue;
    if (seen.has(key)) {
      skipped++;
      continue;
    }
    seen.add(key);
    fresh.push(name);
  }
  return { fresh, skipped };
}

export function processSongs(songs) {
  const seen = new Set();
  const unique = [];
  let changes = 0;
  for (const s of songs) {
    const name = String(s).trim();
    const key = makeNormKey(name);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    unique.push(name);
    if (name !== s) changes++;
  }
  unique.sort((a, b) => a.localeCompare(b, "zh"));
  return { unique, changes, total: songs.length };
}

export function escapeHtml(s) {
  const map = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  return String(s).replace(/[&<>"']/g, (ch) => map[ch]);
}

/**
 * 生成 music.txt 文本，结构与 SongProcessing.html 的导出一致：
 * 表头"歌名" → 空行 → 歌名列表 → 5 个空行 → 统计行（只保留"共N首"）
 * 例：歌名\n\nA\nB\n\n\n\n\n\n共2首
 */
export function buildOutputText(uniqueSongs) {
  const count = uniqueSongs.length;
  return "歌名\n\n" + uniqueSongs.join("\n") + "\n" + "\n\n\n\n\n" +
    `共${count}首`;
}

/* ── language detection ── */
export function detectLanguage(name) {
  // Kana (hiragana/katakana) → Japanese, regardless of kanji presence
  if (/[\u3040-\u309f\u30a0-\u30ff]/.test(name)) return "ja";
  // CJK without kana → Chinese
  if (/[\u4e00-\u9fff\u3400-\u4dbf]/.test(name)) return "zh";
  if (/[a-zA-Z]/.test(name)) return "en";
  return "other";
}

/* ── 分级查重：索引 → 召回 → 判定 ── */

function pushTo(map, key, entry) {
  let arr = map.get(key);
  if (!arr) { arr = []; map.set(key, arr); }
  arr.push(entry);
}

/** 把歌曲对象/歌名字符串转成比较层条目（不修改原对象） */
export function makeEntry(item) {
  const name = typeof item === "string" ? String(item).trim() : String(item?.name ?? "").trim();
  const normKey = makeNormKey(name);
  const parsed = parseTitle(name);
  const loose = looseKey(normKey);
  return {
    id: typeof item === "string" ? null : item?.id ?? null,
    name,
    item: typeof item === "string" ? null : item,
    normKey,
    core: makeNormKey(parsed.core),
    tags: parsed.tags.map(makeNormKey).filter(Boolean).sort(),
    parts: parsed.parts.map(makeNormKey).filter(Boolean).sort(),
    combo: hasCombo(parsed.core),
    loose,
    lenBucket: Math.floor(loose.length / 3),
    prefix: loose.slice(0, 2),
  };
}

/**
 * 建索引：normKey O(1) 精确表 + core 精确桶 + 首 2 字符倒排 + 长度分桶（core.length/3）
 * 模糊召回只扫候选桶，避免 O(n²)
 */
export function buildIndex(existing = []) {
  const index = {
    entries: [],
    byNormKey: new Map(),
    byCore: new Map(),
    byPrefix: new Map(),
    byLength: new Map(),
  };
  for (const item of existing) indexAdd(index, item);
  return index;
}

/** 增量写入索引（导入逐条更新用） */
export function indexAdd(index, item) {
  const entry = makeEntry(item);
  if (!entry.normKey) return entry;
  index.entries.push(entry);
  if (!index.byNormKey.has(entry.normKey)) index.byNormKey.set(entry.normKey, entry);
  if (entry.core) pushTo(index.byCore, entry.core, entry);
  if (entry.prefix) pushTo(index.byPrefix, entry.prefix, entry);
  pushTo(index.byLength, entry.lenBucket, entry);
  return entry;
}

function bigrams(s) {
  const chars = Array.from(s);
  if (chars.length < 2) return new Set(chars);
  const set = new Set();
  for (let i = 0; i < chars.length - 1; i++) set.add(chars[i] + chars[i + 1]);
  return set;
}

function jaccard(a, b) {
  if (!a.size && !b.size) return 1;
  let inter = 0;
  for (const g of a) if (b.has(g)) inter++;
  return inter / (a.size + b.size - inter);
}

function editDistance(a, b) {
  const x = Array.from(a), y = Array.from(b);
  const m = x.length, n = y.length;
  if (!m) return n;
  if (!n) return m;
  let prev = new Array(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[n];
}

/** 纯 JS 相似度：0.6 × 字符 bigram Jaccard + 0.4 × (1 - 编辑距离 / maxLen) */
export function similarity(a, b) {
  const la = looseKey(makeNormKey(a));
  const lb = looseKey(makeNormKey(b));
  if (!la || !lb) return 0;
  const maxLen = Math.max(la.length, lb.length);
  return 0.6 * jaccard(bigrams(la), bigrams(lb)) + 0.4 * (1 - editDistance(la, lb) / maxLen);
}

function sameArray(a, b) {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

/** 单对判定：三条硬约束优先于分级 */
function pairClassify(cand, other) {
  const sim = similarity(cand.normKey, other.normKey);
  const sameNorm = cand.normKey === other.normKey;
  const sameCore = cand.core !== "" && cand.core === other.core;
  const sameTags = sameArray(cand.tags, other.tags);
  const sameParts = sameArray(cand.parts, other.parts);
  const comboAsym = cand.combo !== other.combo;

  // 硬约束 1：版本标签不同 → 禁止自动合并
  if (sameNorm && !sameTags) return { level: "L2", confidence: sim, reason: "同曲不同版本" };
  // 硬约束 2：一方含组合符、另一方不含 → 禁止自动合并
  if (comboAsym) return { level: "L3", confidence: sim, reason: "组合/串烧" };
  if (sameNorm) return { level: "L0", confidence: 1, reason: "归一化完全一致" };
  if (sameCore) {
    if (!sameTags || !sameParts) return { level: "L2", confidence: sim, reason: "同曲不同版本" };
    return { level: "L1", confidence: 1, reason: "结构化完全一致" };
  }
  // 硬约束 3：纯子串包含 → 禁止自动合并，最高只能进复核
  const isSubstring = cand.normKey.includes(other.normKey) || other.normKey.includes(cand.normKey);
  if (sim >= 0.75) {
    return isSubstring
      ? { level: "L5", confidence: sim, reason: "子串包含（疑似）" }
      : { level: sim >= 0.90 ? "L4" : "L5", confidence: sim, reason: sim >= 0.90 ? "高度相似" : "疑似相似" };
  }
  return { level: "L6", confidence: sim, reason: "独立曲目" };
}

function recall(index, cand) {
  const seen = new Set();
  const out = [];
  const add = (entry) => { if (entry && !seen.has(entry)) { seen.add(entry); out.push(entry); } };
  add(index.byNormKey.get(cand.normKey));
  if (cand.core) for (const e of index.byCore.get(cand.core) || []) add(e);
  if (cand.prefix) for (const e of index.byPrefix.get(cand.prefix) || []) add(e);
  for (let b = cand.lenBucket - 1; b <= cand.lenBucket + 1; b++) {
    for (const e of index.byLength.get(b) || []) add(e);
  }
  return out;
}

const LEVEL_ORDER = { L0: 0, L1: 1, L2: 2, L3: 3, L4: 4, L5: 5, L6: 6 };

/**
 * 分级判定：{ level, confidence, candidates[] }
 * L0/L1 自动合并；L2/L3 保留；L4/L5 进复核队列；L6 独立曲目
 * @param candidate 歌名字符串或 { id, name }
 * @param existingIndex buildIndex() 的结果，或歌曲数组（自动建索引）
 */
export function classifyDuplicate(candidate, existingIndex) {
  const index = Array.isArray(existingIndex) ? buildIndex(existingIndex) : existingIndex;
  const cand = makeEntry(candidate);
  if (!cand.normKey || !index) return { level: "L6", confidence: 0, candidates: [] };
  const hits = [];
  for (const entry of recall(index, cand)) {
    const r = pairClassify(cand, entry);
    if (r.level === "L6") continue;
    hits.push({ id: entry.id, name: entry.name, item: entry.item, ...r });
  }
  hits.sort((a, b) => LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level] || b.confidence - a.confidence);
  return {
    level: hits[0]?.level || "L6",
    confidence: hits[0]?.confidence || 0,
    candidates: hits,
  };
}

/** 决策表 pairKey：两首歌 normKey 排序后拼接，顺序无关 */
export function makePairKey(a, b) {
  return [makeNormKey(a), makeNormKey(b)].sort().join("||");
}

/** 输入歌单哈希（FNV-1a），用于 mh-decisions 幂等分桶 */
export function hashInput(lines) {
  let h = 0x811c9dc5;
  const text = (lines || []).map((l) => makeNormKey(typeof l === "string" ? l : l?.name || "")).join("\n");
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

/**
 * 导入计划（纯函数）：parseTitle → classifyDuplicate（索引增量更新）
 * → { autoMerged[], fresh[], review[], audit[] }
 * 决策表命中的 merge/keep/split 直接复用，不再重复弹窗。
 */
export function planImport(names, existing = [], options = {}) {
  const index = buildIndex(existing);
  const decisions = options.decisions || {};
  const autoMerged = [];
  const fresh = [];
  const review = [];
  const audit = [];
  const pendingByKey = new Map();
  let seq = 0;

  for (let i = 0; i < (names || []).length; i++) {
    const raw = names[i];
    const name = String(typeof raw === "string" ? raw : raw?.name ?? "").trim();
    const rawLineNo = typeof raw === "string" ? null : raw.rawLineNo ?? null;
    if (!name) continue;
    const key = makeNormKey(name);
    if (!key) continue;

    if (pendingByKey.has(key)) {
      const item = pendingByKey.get(key);
      audit.push({ rawLineNo, name, canonicalId: item.canonicalId, canonicalName: item.name, action: "review" });
      continue;
    }

    const res = classifyDuplicate(name, index);
    const best = res.candidates[0] || null;
    const pairKey = best ? makePairKey(name, best.name) : "";
    const saved = pairKey ? decisions[pairKey] : null;
    const canMerge = best && best.id != null;

    // L0/L1 自动合并；已有的 merge 决策同样复用
    if (canMerge && (res.level === "L0" || res.level === "L1" || saved === "merge")) {
      autoMerged.push({ name, rawLineNo, canonicalId: best.id, level: res.level, pairKey });
      audit.push({ rawLineNo, name, canonicalId: best.id, canonicalName: best.name, action: "merge" });
      continue;
    }
    // 已决策为保留 / 跳过：不再进复核
    if (saved === "keep" || saved === "split") {
      const tempId = `tmp${++seq}`;
      indexAdd(index, { id: tempId, name });
      fresh.push({ name, rawLineNo, tempId, canonicalId: null, action: saved });
      audit.push({ rawLineNo, name, canonicalId: tempId, canonicalName: name, action: saved });
      continue;
    }
    // L4/L5 进复核队列，待用户决策
    if (res.level === "L4" || res.level === "L5") {
      const item = {
        name, rawLineNo, pairKey, level: res.level, confidence: res.confidence,
        candidates: res.candidates, canonicalId: best?.id ?? null,
      };
      review.push(item);
      pendingByKey.set(key, item);
      audit.push({ rawLineNo, name, canonicalId: null, canonicalName: null, action: "review" });
      continue;
    }
    // L2/L3/L6 保留独立曲目，绝不自动合并
    const tempId = `tmp${++seq}`;
    indexAdd(index, { id: tempId, name });
    fresh.push({ name, rawLineNo, tempId, canonicalId: null, action: "keep" });
    audit.push({ rawLineNo, name, canonicalId: tempId, canonicalName: name, action: "fresh" });
  }
  return { autoMerged, fresh, review, audit };
}
