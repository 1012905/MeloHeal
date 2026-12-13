<script setup>
import { reactive, computed, watch, onUnmounted } from "vue";
import { t } from "../lib/i18n.js";
import { detectLanguage } from "../lib/songs.js";

const props = defineProps({
  title: String,
  lang: String,
  categories: { type: Array, default: () => [] },
  initial: { type: Object, default: null },
  duplicateWarnings: { type: Array, default: () => [] },
});

const emit = defineEmits(["auto-save", "close", "dismiss-warnings"]);

const form = reactive({
  name: props.initial?.name || "",
  category: props.initial?.category || "",
  language: props.initial?.language || "",
  favorite: props.initial?.favorite || false,
  customCat: "",
});

// Sync signals when props.initial changes (editing different song)
watch(
  () => props.initial,
  (init) => {
    if (init) {
      form.name = init.name || "";
      form.category = init.category || "";
      form.language = init.language || "";
      form.favorite = init.favorite || false;
      form.customCat = "";
    }
  }
);

// Auto-save on any field change (debounced for name input)
let saveTimer;
const doSave = () => {
  if (!form.name.trim()) return;
  const cat = form.category === "__new__" ? form.customCat.trim() : form.category;
  emit("auto-save", {
    name: form.name.trim(),
    category: cat,
    // 未手动选语言时按歌名自动识别，避免中文歌被一律存成 English
    language: form.language || detectLanguage(form.name.trim()),
    favorite: form.favorite,
    tags: props.initial?.tags || [],
  });
};
watch(
  form,
  () => {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(doSave, 300);
  },
  { deep: true }
);
onUnmounted(() => clearTimeout(saveTimer));

// 未手动选择时显示按歌名识别出的语言，与保存逻辑保持一致
const shownLanguage = computed(() =>
  form.language || (form.name.trim() ? detectLanguage(form.name.trim()) : "en")
);
</script>

<template>
  <div class="modal-overlay" style="display:flex;" @click.self="emit('close')">
    <div class="modal-card glass-panel">
      <div class="modal-header">
        <span class="modal-title">{{ title }}</span>
        <button class="modal-close-btn" @click="emit('close')">
          <svg width="18" height="18" viewBox="0 0 18 18"><path d="M4 4L14 14M14 4L4 14" stroke="currentColor" stroke-width="2" stroke-linecap="round" /></svg>
        </button>
      </div>
      <div class="modal-body">
        <div class="form-group">
          <label>{{ t(lang, "songName") }}</label>
          <input type="text" class="form-input" v-model="form.name" autofocus required />
        </div>
        <div class="form-group">
          <label>{{ t(lang, "category") }}</label>
          <select class="form-input" v-model="form.category">
            <option value="">--</option>
            <option v-for="cat in categories" :key="cat" :value="cat">{{ cat }}</option>
            <option value="__new__">+ {{ t(lang, "addCategory") || "New Category" }}</option>
          </select>
          <input v-if="form.category === '__new__'" type="text" class="form-input" style="margin-top:6px;" :placeholder="t(lang, 'newCategoryPlaceholder')"
            v-model="form.customCat" />
        </div>
        <div class="form-group">
          <label>{{ t(lang, "language") }}</label>
          <select class="form-input" :value="shownLanguage" @change="form.language = $event.target.value">
            <option value="en">{{ t(lang, "langEn") }}</option>
            <option value="zh">{{ t(lang, "langZh") }}</option>
            <option value="ja">{{ t(lang, "langJa") }}</option>
            <option value="other">{{ t(lang, "langOther") }}</option>
          </select>
        </div>
        <div class="form-group">
          <label>{{ t(lang, "favorite") }}</label>
          <button type="button" class="fav-toggle-btn" :class="{ active: form.favorite }"
            @click="form.favorite = !form.favorite">
            <span aria-hidden="true">{{ form.favorite ? "★" : "☆" }}</span> {{ form.favorite ? t(lang, "favorited") : t(lang, "favorite") }}
          </button>
        </div>
      </div>
    </div>
  </div>

  <div v-if="duplicateWarnings.length" class="duplicate-warning">
    <div v-for="w in duplicateWarnings" :key="w.name" class="duplicate-item">
      {{ t(lang, "duplicateWarning", w.name) }}<button class="glass-btn" @click="emit('dismiss-warnings')">
        {{ t(lang, "skip") }}
      </button>
    </div>
  </div>
</template>
