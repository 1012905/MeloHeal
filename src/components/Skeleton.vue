<script setup>
defineOptions({ inheritAttrs: false });
</script>

<!-- 🦴 骨架屏组件 — 首屏加载占位动画（纯展示）
     歌曲行占位：与真实条目同构（封面块 + 标题 + 元信息） -->
<template>
  <div class="section-card skeleton-card">
    <div class="skeleton-line skeleton-title" style="width:40%;"></div>
    <div class="skeleton-line skeleton-body"></div>
    <div class="skeleton-line skeleton-body"></div>
    <div class="skeleton-line skeleton-body skeleton-body--short"></div>
  </div>
  <div class="section-card skeleton-card">
    <div class="skeleton-line skeleton-title" style="width:55%;"></div>
    <div class="song-row skeleton-row" aria-hidden="true">
      <span class="song-row-check"><span class="skeleton-circle" style="width:18px;height:18px;"></span></span>
      <span class="skeleton-circle" style="width:46px;height:46px;border-radius:12px;"></span>
      <span class="song-row-main">
        <span class="skeleton-line skeleton-title" style="width:52%;margin-bottom:6px;"></span>
        <span class="skeleton-line skeleton-body" style="width:34%;margin-bottom:0;"></span>
      </span>
    </div>
    <div class="song-row skeleton-row" aria-hidden="true">
      <span class="song-row-check"><span class="skeleton-circle" style="width:18px;height:18px;"></span></span>
      <span class="skeleton-circle" style="width:46px;height:46px;border-radius:12px;"></span>
      <span class="song-row-main">
        <span class="skeleton-line skeleton-title" style="width:52%;margin-bottom:6px;"></span>
        <span class="skeleton-line skeleton-body" style="width:34%;margin-bottom:0;"></span>
      </span>
    </div>
    <div class="song-row skeleton-row" aria-hidden="true">
      <span class="song-row-check"><span class="skeleton-circle" style="width:18px;height:18px;"></span></span>
      <span class="skeleton-circle" style="width:46px;height:46px;border-radius:12px;"></span>
      <span class="song-row-main">
        <span class="skeleton-line skeleton-title" style="width:52%;margin-bottom:6px;"></span>
        <span class="skeleton-line skeleton-body" style="width:34%;margin-bottom:0;"></span>
      </span>
    </div>
  </div>
</template>
