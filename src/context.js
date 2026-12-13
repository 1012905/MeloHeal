/**
 * 应用级共享上下文
 *
 * Solid 时代各 Tab 组件靠 `{...tabCtx}` 展开传参（store / lang / t / categories / showToast），
 * 迁移到 Vue 后改用 provide/inject：App.vue 里 provide(APP_CTX_KEY, reactive({...}))，
 * 子组件用 useAppCtx() 取回同一个 reactive 对象。
 *
 * 必须用 reactive 包裹再 provide：这样 ctx.lang 直接是字符串、ctx.store.songs 直接是数组，
 * 子组件里不用再写 .value（裸 ref 在注入后不会自动解包）。
 */
import { inject } from "vue";

export const APP_CTX_KEY = Symbol("meloheal-app-ctx");

/** 在 App.vue 的后代组件里读取共享上下文 */
export function useAppCtx() {
  return inject(APP_CTX_KEY);
}
