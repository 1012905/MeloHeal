// @vitest-environment jsdom
import { describe, it, expect, afterEach } from "vitest";
import { nextTick } from "vue";
import { mount } from "@vue/test-utils";
import SongFormModal from "./SongFormModal.vue";

const lastSaved = (wrapper) => {
  const saved = wrapper.emitted("auto-save") || [];
  return saved.length ? saved[saved.length - 1][0] : undefined;
};

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

describe("SongFormModal 语言默认值", () => {
  let wrapper;
  afterEach(() => {
    wrapper?.unmount();
    wrapper = null;
    document.body.innerHTML = "";
  });

  it("新增中文歌名时自动保存为 zh，而不是固定 en", async () => {
    wrapper = mount(SongFormModal, {
      props: { title: "添加歌曲", lang: "zh", categories: [] },
    });
    expect(wrapper.emitted("auto-save")).toBeUndefined();

    const nameInput = wrapper.find(".form-input");
    await nameInput.setValue("月亮代表我的心");
    await nextTick();
    // 自动保存是 debounce 触发，未到 300ms 前不应产生 emit
    expect(wrapper.emitted("auto-save")).toBeUndefined();

    await wait(450);
    expect((wrapper.emitted("auto-save") || []).length).toBeGreaterThan(0);
    expect(lastSaved(wrapper).language).toBe("zh");
  });

  it("新增英文歌名时自动保存为 en", async () => {
    wrapper = mount(SongFormModal, {
      props: { title: "Add Song", lang: "en", categories: [] },
    });

    const nameInput = wrapper.find(".form-input");
    await nameInput.setValue("Moon River");
    await wait(450);

    expect((wrapper.emitted("auto-save") || []).length).toBeGreaterThan(0);
    expect(lastSaved(wrapper).language).toBe("en");
  });

  it("手动选择语言后以手动选择为准", async () => {
    wrapper = mount(SongFormModal, {
      props: { title: "添加歌曲", lang: "zh", categories: [] },
    });

    const nameInput = wrapper.find(".form-input");
    await nameInput.setValue("月亮代表我的心");

    const selects = wrapper.findAll("select.form-input");
    const langSelect = selects[selects.length - 1];
    await langSelect.setValue("ja");
    await wait(450);

    expect(lastSaved(wrapper).language).toBe("ja");
  });
});
