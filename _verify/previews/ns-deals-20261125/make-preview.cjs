const fs = require('node:fs');
const path = require('node:path');

const project = path.resolve(__dirname, '../../../');
const source = path.join(project, 'dist/blog/2026-11-25-switch-deals/index.html');
const target = path.join(__dirname, 'index.html');
const html = fs.readFileSync(source, 'utf8');
const match = html.match(/<article class="prose px-frame panel">([\s\S]*?)<\/article>/);
if (!match) throw new Error('没有找到正式文章正文');

let body = match[1]
  .replace(/href="\.\.\/\.\.\//g, 'href="../../../dist/')
  .replace(/href="\.\.\//g, 'href="../../../dist/blog/')
  .replace(/src="\.\.\/\.\.\//g, 'src="../../../dist/');

const page = `<!doctype html>
<html lang="zh-CN" data-theme="light">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<title>NS 好价文章 · 本地版式预览</title>
<style>
:root {
  color-scheme: light;
  --font-body: "Source Han Sans SC", "Noto Sans CJK SC", "Noto Sans SC", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif;
  --canvas: 220 24% 90%;
  --surface: 0 0% 100%;
  --surface-soft: 42 54% 96%;
  --surface-muted: 220 20% 96%;
  --ink: 222 28% 14%;
  --muted: 220 12% 42%;
  --faint: 220 14% 62%;
  --line: 220 18% 84%;
  --line-strong: 220 22% 72%;
  --brand: 166 64% 29%;
  --brand-strong: 166 72% 23%;
  --brand-soft: 166 58% 93%;
  --accent: 14 78% 52%;
  --accent-soft: 14 82% 95%;
  --warning: 38 82% 43%;
  --warning-soft: 42 90% 93%;
  --danger: 354 64% 45%;
  --danger-soft: 354 72% 96%;
  --stripe: 220 24% 98%;
  --hover: 166 52% 95%;
  --shadow: 222 30% 20% / 0.13;
  --grid: 220 20% 76% / 0.24;
}
html[data-theme="dark"] {
  color-scheme: dark;
  --canvas: 222 26% 10%;
  --surface: 222 24% 15%;
  --surface-soft: 220 22% 18%;
  --surface-muted: 220 18% 20%;
  --ink: 210 30% 94%;
  --muted: 215 16% 72%;
  --faint: 215 14% 60%;
  --line: 218 18% 30%;
  --line-strong: 218 20% 40%;
  --brand: 162 58% 62%;
  --brand-strong: 162 66% 72%;
  --brand-soft: 166 42% 20%;
  --accent: 16 82% 66%;
  --accent-soft: 14 44% 23%;
  --warning: 42 88% 66%;
  --warning-soft: 40 42% 22%;
  --danger: 354 76% 72%;
  --danger-soft: 354 38% 23%;
  --stripe: 222 22% 18%;
  --hover: 166 32% 21%;
  --shadow: 0 0% 0% / 0.32;
  --grid: 215 20% 40% / 0.16;
}
* { box-sizing: border-box; }
html { scroll-behavior: smooth; }
body {
  margin: 0;
  padding: 72px 24px 48px;
  background-color: hsl(var(--canvas));
  background-image: linear-gradient(hsl(var(--grid)) 1px, transparent 1px), linear-gradient(90deg, hsl(var(--grid)) 1px, transparent 1px);
  background-size: 16px 16px;
  color: hsl(var(--ink));
  font-family: var(--font-body);
  font-size: 16px;
  line-height: 1.75;
  -webkit-font-smoothing: auto;
}
button { font: inherit; }
a { color: hsl(var(--brand)); text-underline-offset: 3px; }
a:hover { color: hsl(var(--brand-strong)); }
.preview-bar {
  position: fixed;
  inset: 0 0 auto 0;
  z-index: 50;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  min-height: 56px;
  padding: 10px 22px;
  border-bottom: 1px solid hsl(var(--line));
  background: hsl(var(--surface) / 0.96);
  backdrop-filter: blur(12px);
}
.preview-bar__label { display: flex; align-items: center; gap: 10px; font-size: 13px; font-weight: 700; }
.preview-bar__dot { width: 9px; height: 9px; border-radius: 50%; background: hsl(var(--accent)); box-shadow: 0 0 0 4px hsl(var(--accent-soft)); }
.preview-bar__note { color: hsl(var(--muted)); font-size: 12px; font-weight: 400; }
.preview-controls { display: flex; align-items: center; gap: 8px; }
.preview-controls button {
  min-height: 34px;
  padding: 6px 12px;
  border: 1px solid hsl(var(--line));
  border-radius: 8px;
  background: hsl(var(--surface));
  color: hsl(var(--ink));
  cursor: pointer;
}
.preview-controls button:hover { background: hsl(var(--surface-muted)); }
.preview-controls button[aria-pressed="true"] { border-color: hsl(var(--brand)); background: hsl(var(--brand-soft)); color: hsl(var(--brand-strong)); }
.preview-shell {
  width: min(1180px, 100%);
  margin: 0 auto;
  overflow: hidden;
  border: 1px solid hsl(var(--line-strong));
  border-radius: 20px;
  background: hsl(var(--surface));
  box-shadow: 0 14px 40px hsl(var(--shadow)), 6px 6px 0 hsl(var(--line-strong) / 0.35);
  transition: max-width 180ms ease;
}
body.mobile-preview .preview-shell { max-width: 430px; }
.preview-sitebar {
  display: flex;
  align-items: center;
  gap: 28px;
  min-height: 72px;
  padding: 14px 26px;
  border-bottom: 1px solid hsl(var(--line));
  background: hsl(var(--surface-soft));
}
.preview-sitebar img { width: auto; height: 38px; }
.preview-sitebar nav { display: flex; flex-wrap: wrap; gap: 8px 20px; margin-left: auto; font-size: 13px; }
.preview-sitebar nav a { color: hsl(var(--muted)); text-decoration: none; }
.preview-sitebar nav a:hover { color: hsl(var(--brand)); }
.preview-main { padding: 30px 42px 46px; }
.preview-crumb { display: flex; flex-wrap: wrap; gap: 8px; margin: 0 0 22px; color: hsl(var(--muted)); font-size: 12px; }
.preview-crumb a { color: inherit; text-decoration: none; }
.preview-hero { margin-bottom: 26px; }
.preview-kicker { display: flex; align-items: center; gap: 10px; margin: 0 0 12px; color: hsl(var(--brand)); font-size: 12px; font-weight: 800; letter-spacing: 0.08em; }
.preview-kicker::before { content: ""; width: 22px; height: 4px; background: hsl(var(--brand)); }
.preview-hero h1 { max-width: 1040px; margin: 0; font-size: clamp(30px, 3.7vw, 42px); font-weight: 800; line-height: 1.22; letter-spacing: -0.035em; }
.preview-hero h1 span { display: inline-block; margin-top: 6px; color: hsl(var(--muted)); font-size: 0.66em; font-weight: 650; letter-spacing: -0.02em; }
.preview-meta { display: flex; flex-wrap: wrap; gap: 6px 14px; margin: 14px 0 0; color: hsl(var(--muted)); font-size: 12px; }
.preview-meta span + span::before { content: "·"; margin-right: 14px; color: hsl(var(--faint)); }
.feature-cover {
  position: relative;
  display: grid;
  grid-template-columns: 1.08fr 0.92fr;
  gap: 24px;
  min-height: 0;
  margin: 0 0 30px;
  padding: 42px;
  overflow: hidden;
  isolation: isolate;
  aspect-ratio: 16 / 9;
  border: 1px solid hsl(var(--line-strong));
  border-radius: 18px;
  background: hsl(var(--surface-soft));
}
.feature-cover::before {
  content: "";
  position: absolute;
  inset: 0;
  z-index: -1;
  opacity: 0.7;
  background-image: linear-gradient(hsl(var(--line) / 0.34) 1px, transparent 1px), linear-gradient(90deg, hsl(var(--line) / 0.34) 1px, transparent 1px);
  background-size: 18px 18px;
}
.cover-copy { position: relative; z-index: 2; align-self: center; }
.cover-eyebrow { display: inline-flex; align-items: center; min-height: 28px; margin-bottom: 20px; padding: 4px 10px; border: 1px solid hsl(var(--brand) / 0.35); border-radius: 999px; background: hsl(var(--brand-soft)); color: hsl(var(--brand-strong)); font-size: 11px; font-weight: 800; letter-spacing: 0.08em; }
.cover-title { margin: 0; font-size: clamp(48px, 6vw, 72px); font-weight: 850; line-height: 0.98; letter-spacing: -0.055em; }
.cover-subtitle { max-width: 420px; margin: 18px 0 0; color: hsl(var(--muted)); font-size: 15px; line-height: 1.7; }
.cover-stats { display: flex; flex-wrap: wrap; gap: 12px; margin-top: 28px; }
.cover-stat { min-width: 138px; padding: 12px 16px; border-left: 4px solid hsl(var(--brand)); background: hsl(var(--surface) / 0.88); }
.cover-stat--accent { border-left-color: hsl(var(--accent)); }
.cover-stat strong { display: block; color: hsl(var(--ink)); font-size: 27px; font-weight: 850; line-height: 1.1; font-variant-numeric: tabular-nums; }
.cover-stat span { display: block; margin-top: 5px; color: hsl(var(--muted)); font-size: 11px; }
.cover-foot { display: flex; align-items: center; gap: 12px; margin-top: 24px; color: hsl(var(--muted)); font-size: 11px; }
.cover-foot b { color: hsl(var(--ink)); font-weight: 800; letter-spacing: 0.08em; }
.cover-art { position: relative; min-height: 300px; }
.price-ticket {
  position: absolute;
  display: grid;
  align-content: center;
  width: 210px;
  min-height: 126px;
  padding: 20px 22px;
  border: 1px solid hsl(var(--line-strong));
  border-radius: 14px;
  background: hsl(var(--surface));
  box-shadow: 7px 7px 0 hsl(var(--shadow));
}
.price-ticket::after { content: ""; position: absolute; top: 50%; right: -7px; width: 13px; height: 13px; border: 1px solid hsl(var(--line-strong)); border-left: 0; border-bottom: 0; background: inherit; transform: translateY(-50%) rotate(45deg); }
.price-ticket small { color: hsl(var(--muted)); font-size: 11px; font-weight: 700; }
.price-ticket strong { display: block; margin-top: 4px; font-size: 31px; font-weight: 850; line-height: 1.1; letter-spacing: -0.04em; font-variant-numeric: tabular-nums; }
.price-ticket span { margin-top: 8px; color: hsl(var(--muted)); font-size: 11px; }
.price-ticket--one { top: 8px; left: 4%; transform: rotate(-5deg); }
.price-ticket--two { top: 116px; right: 0; transform: rotate(4deg); border-color: hsl(var(--accent) / 0.45); background: hsl(var(--accent-soft)); }
.price-ticket--two strong { color: hsl(var(--accent)); }
.price-ticket--three { bottom: 0; left: 18%; transform: rotate(-2deg); border-color: hsl(var(--brand) / 0.45); background: hsl(var(--brand-soft)); }
.price-ticket--three strong { color: hsl(var(--brand-strong)); font-size: 25px; }
.preview-article {
  padding: 36px 40px 42px;
  border: 1px solid hsl(var(--line));
  border-radius: 18px;
  background: hsl(var(--surface));
}
.prose { color: hsl(var(--ink)); font-family: var(--font-body); font-size: 16px; line-height: 1.85; }
.prose p { margin: 0 0 20px; font-size: inherit; line-height: inherit; }
.prose h2, .prose h3, .prose h4 { font-family: var(--font-body); text-shadow: none; letter-spacing: -0.02em; }
.prose h2 { margin: 44px 0 18px; padding-left: 15px; font-size: 27px; font-weight: 800; line-height: 1.35; }
.prose h2::before { top: 7px; width: 6px; height: 24px; border-radius: 2px; }
.prose h3 { margin: 32px 0 14px; color: hsl(var(--brand-strong)); font-size: 21px; font-weight: 780; line-height: 1.45; }
.prose h4 { font-size: 17px; font-weight: 750; }
.prose ul, .prose ol { margin: 0 0 22px; }
.prose li { margin-bottom: 9px; font-size: inherit; line-height: 1.8; }
.prose strong { font-weight: 750; }
.prose blockquote {
  margin: 24px 0;
  padding: 18px 20px;
  border: 1px solid hsl(var(--warning) / 0.32);
  border-radius: 12px;
  background: hsl(var(--warning-soft));
}
.prose blockquote p { margin: 0; }
.prose .table-wrap {
  position: relative;
  margin: 24px 0 30px;
  padding: 0;
  overflow-x: auto;
  overscroll-behavior-x: contain;
  scroll-margin-top: 72px;
  border: 1px solid hsl(var(--line));
  border-radius: 12px;
  background: hsl(var(--surface));
  scrollbar-color: hsl(var(--line-strong)) hsl(var(--surface-muted));
}
.table-swipe-hint { display: none; margin: -12px 0 10px; color: hsl(var(--muted)); font-size: 11px; text-align: right; }
.prose table { width: 100%; min-width: 760px; border-collapse: separate; border-spacing: 0; font-family: var(--font-body); font-size: 14px; line-height: 1.55; }
.prose th, .prose td { padding: 13px 12px; text-align: left; vertical-align: top; border-bottom: 1px solid hsl(var(--line)); background: var(--row-bg, hsl(var(--surface))); }
.prose th { position: sticky; top: 0; z-index: 3; padding-top: 12px; padding-bottom: 12px; border-bottom: 2px solid hsl(var(--line-strong)); background: hsl(var(--surface-muted)); color: hsl(var(--muted)); font-family: var(--font-body); font-size: 11px; font-weight: 750; letter-spacing: 0.04em; white-space: nowrap; }
.prose tbody tr { --row-bg: hsl(var(--surface)); }
.prose tbody tr:nth-child(even) { --row-bg: hsl(var(--stripe)); }
.prose tbody tr:hover { --row-bg: hsl(var(--hover)); }
.prose tbody tr:last-child td { border-bottom: 0; }
.prose .col-index { width: 46px; min-width: 46px; color: hsl(var(--faint)); font-size: 11px; text-align: center; font-variant-numeric: tabular-nums; }
.prose .col-name { min-width: 174px; color: hsl(var(--ink)); font-size: 15px; font-weight: 750; }
.mobile-subline { display: none; }
.prose .col-version, .prose .col-region { min-width: 116px; color: hsl(var(--muted)); font-size: 12px; }
.prose .col-price { min-width: 128px; text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
.prose th.col-price { text-align: right; }
.price-main { display: block; color: hsl(var(--brand-strong)); font-size: 18px; font-weight: 850; line-height: 1.25; letter-spacing: -0.025em; }
.price-sub { display: block; max-width: 190px; margin-top: 5px; color: hsl(var(--muted)); font-size: 10.5px; font-weight: 400; line-height: 1.5; white-space: normal; }
.prose .col-deadline { min-width: 112px; color: hsl(var(--muted)); font-size: 12px; white-space: nowrap; font-variant-numeric: tabular-nums; }
.prose .col-note { min-width: 270px; color: hsl(var(--muted)); font-size: 12.5px; }
.tag {
  display: inline-flex;
  align-items: center;
  min-height: 20px;
  margin: 0 5px 3px 0;
  padding: 2px 7px;
  border: 1px solid transparent;
  border-radius: 999px;
  font-size: 10px;
  font-weight: 750;
  line-height: 1.2;
  vertical-align: 1px;
  white-space: nowrap;
}
.tag--new { border-color: hsl(var(--brand) / 0.24); background: hsl(var(--brand-soft)); color: hsl(var(--brand-strong)); }
.tag--normal { border-color: hsl(var(--line)); background: hsl(var(--surface-muted)); color: hsl(var(--muted)); }
.tag--low { border-color: hsl(var(--brand) / 0.3); background: transparent; color: hsl(var(--brand)); }
.tag--expired { border-color: hsl(var(--danger) / 0.25); background: hsl(var(--danger-soft)); color: hsl(var(--danger)); }
.tag--ending { border-color: hsl(var(--warning) / 0.28); background: hsl(var(--warning-soft)); color: hsl(var(--warning)); }
.prose tr.is-expired .col-name, .prose tr.is-expired .price-main { color: hsl(var(--muted)); }
.prose tr.is-expired .price-main { text-decoration: line-through; text-decoration-thickness: 1px; text-decoration-color: hsl(var(--faint)); }
.prose tr.is-ending .price-main { color: hsl(var(--warning)); }
.preview-endnote { margin: 26px 0 0; padding: 16px 18px; border: 1px dashed hsl(var(--line-strong)); border-radius: 12px; background: hsl(var(--surface-muted)); color: hsl(var(--muted)); font-size: 12px; }
.preview-endnote strong { color: hsl(var(--ink)); }
@media (max-width: 900px) {
  body { padding: 68px 14px 32px; }
  .preview-shell { border-radius: 15px; }
  .preview-sitebar { padding: 12px 18px; }
  .preview-sitebar nav { display: none; }
  .preview-main { padding: 24px 22px 34px; }
  .feature-cover { min-height: 340px; padding: 30px; }
  .preview-article { padding: 28px 26px 34px; }
}
@media (max-width: 640px) {
  body { padding-top: 64px; }
  .preview-bar { min-height: 54px; padding: 8px 12px; }
  .preview-bar__note { display: none; }
  .preview-controls { gap: 5px; }
  .preview-controls button { min-height: 32px; padding: 5px 8px; font-size: 11px; }
  .preview-main { padding: 20px 14px 26px; }
  .preview-crumb { margin-bottom: 17px; }
  .preview-hero h1 { font-size: 30px; }
  .preview-meta { font-size: 11px; }
  .feature-cover { grid-template-columns: 1fr; min-height: 0; padding: 18px 16px; aspect-ratio: 16 / 9; border-radius: 14px; }
  .cover-copy { max-width: 74%; }
  .cover-eyebrow { min-height: 22px; margin-bottom: 9px; padding: 3px 8px; font-size: 8px; }
  .cover-title { font-size: 39px; }
  .cover-subtitle { display: none; }
  .cover-stats { gap: 6px; margin-top: 11px; }
  .cover-stat { min-width: 0; flex: 1 1 82px; padding: 7px 9px; border-left-width: 3px; }
  .cover-stat strong { font-size: 20px; }
  .cover-stat span { margin-top: 3px; font-size: 9px; }
  .cover-foot { gap: 7px; margin-top: 10px; font-size: 8px; }
  .cover-foot span { display: none; }
  .cover-art { position: absolute; right: -18px; bottom: 6px; width: 126px; min-height: 150px; margin: 0; }
  .price-ticket { width: 120px; min-height: 82px; padding: 11px 13px; border-radius: 10px; box-shadow: 4px 4px 0 hsl(var(--shadow)); }
  .price-ticket small { font-size: 8px; }
  .price-ticket strong { margin-top: 3px; font-size: 22px; }
  .price-ticket span { margin-top: 5px; font-size: 8px; }
  .price-ticket--one { top: 0; left: 0; transform: rotate(-5deg); }
  .price-ticket--two, .price-ticket--three { display: none; }
  .preview-article { padding: 23px 16px 28px; border-radius: 14px; }
  .prose { font-size: 15.5px; line-height: 1.82; }
  .prose h2 { margin-top: 36px; font-size: 23px; }
  .prose h3 { font-size: 19px; }
  .prose blockquote { padding: 15px 16px; }
  .table-swipe-hint { display: block; }
  .prose .table-wrap { margin-left: -6px; margin-right: -6px; border-radius: 10px; }
  .prose table { min-width: 700px; }
  .prose th, .prose td { padding: 12px 10px; }
  .prose .col-index { position: sticky; left: 0; z-index: 2; width: 32px; min-width: 32px; }
  .prose th.col-index { z-index: 5; }
  .prose .col-name { position: sticky; left: 32px; z-index: 2; min-width: 140px; box-shadow: 5px 0 0 hsl(var(--line) / 0.55); }
  .prose th.col-name { z-index: 5; }
  .prose .col-version, .prose .col-region { display: none; }
  .prose .mobile-subline { display: block; margin-top: 3px; color: hsl(var(--muted)); font-size: 10px; font-weight: 400; line-height: 1.35; }
  .prose .col-price { min-width: 132px; white-space: normal; }
  .prose .price-main { white-space: normal; font-size: 16px; }
  .prose .col-note { min-width: 250px; }
}
@media (prefers-reduced-motion: reduce) {
  html { scroll-behavior: auto; }
  .preview-shell { transition: none; }
}
</style>
</head>
<body>
<div class="preview-bar">
  <div class="preview-bar__label"><span class="preview-bar__dot" aria-hidden="true"></span>本地版式预览<span class="preview-bar__note">未改正式源码 · 未发布</span></div>
  <div class="preview-controls" aria-label="预览控制">
    <button type="button" data-view="desktop" aria-pressed="true">桌面</button>
    <button type="button" data-view="mobile" aria-pressed="false">手机</button>
    <button type="button" id="theme-toggle" aria-pressed="false">夜间</button>
  </div>
</div>
<div class="preview-shell">
  <header class="preview-sitebar">
    <img src="../../../dist/assets/img/logo-header.png" alt="存档点" width="524" height="120">
    <nav aria-label="预览导航">
      <a href="../../../dist/index.html">首页</a>
      <a href="../../../dist/blog/c/deals/index.html">好价情报</a>
      <a href="../../../dist/tools/handheld/index.html">掌机数据库</a>
    </nav>
  </header>
  <main class="preview-main">
    <nav class="preview-crumb" aria-label="位置"><a href="../../../dist/index.html">首页</a><span>›</span><a href="../../../dist/blog/index.html">文章</a><span>›</span><span>好价情报</span></nav>
    <header class="preview-hero">
      <p class="preview-kicker">好价情报 · 存档 15</p>
      <h1>NS 好价：卡带 16 款、数字版 32 款<span>（11 月 25 日整理）</span></h1>
      <p class="preview-meta"><span>2026-11-25</span><span>约 9 分钟读完</span><span>折扣 / 正版</span></p>
    </header>
    <figure class="feature-cover" aria-label="本期封面版式样张">
      <div class="cover-copy">
        <span class="cover-eyebrow">NINTENDO SWITCH · 本期好价</span>
        <h2 class="cover-title">NS 好价</h2>
        <p class="cover-subtitle">卡带看渠道到手价，数字版看区服商店折扣。两条价格线，一张表看明白。</p>
        <div class="cover-stats">
          <div class="cover-stat"><strong>16</strong><span>款卡带</span></div>
          <div class="cover-stat cover-stat--accent"><strong>32</strong><span>款数字版</span></div>
        </div>
        <div class="cover-foot"><b>2026.11.25</b><span>价格快照 · 截止状态已标注</span></div>
      </div>
      <div class="cover-art" aria-hidden="true">
        <div class="price-ticket price-ticket--one"><small>卡带到手价</small><strong>¥121 起</strong><span>16 款 · 按价格排列</span></div>
        <div class="price-ticket price-ticket--two"><small>数字版</small><strong>32 款</strong><span>港服 / 日服 / 巴西服</span></div>
        <div class="price-ticket price-ticket--three"><small>本期整理</small><strong>11 月 25 日</strong><span>已截止条目单独标记</span></div>
      </div>
    </figure>
    <article class="prose preview-article">${body}</article>
    <p class="preview-endnote"><strong>预览说明：</strong>这一页只用于确认表格、字体和封面方向。封面目前是 HTML 版式样张，不是最终图片资产；正文与价格沿用正式文章，没有改写内容。</p>
  </main>
</div>
<script>
(function () {
  var escapeHtml = function (text) {
    return String(text).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  };
  var tagClass = { '新史低': 'tag--new', '非史低': 'tag--normal', '平史低': 'tag--low', '史低': 'tag--low', '已截止': 'tag--expired', '当日截止': 'tag--ending' };
  var badgeText = function (text) {
    return escapeHtml(text).replace(/(当日截止|已截止|新史低|非史低|平史低|史低)/g, function (term) {
      return '<span class="tag ' + tagClass[term] + '">' + term + '</span>';
    });
  };
  var columnClass = { '#': 'col-index', '游戏': 'col-name', '版本': 'col-version', '区服': 'col-region', '到手价': 'col-price', '折后价': 'col-price', '截止': 'col-deadline', '备注': 'col-note' };
  document.querySelectorAll('.prose table').forEach(function (table) {
    var heads = Array.from(table.querySelectorAll('thead th'));
    var classes = heads.map(function (th) { return columnClass[th.textContent.trim()] || ''; });
    heads.forEach(function (th, i) { if (classes[i]) th.classList.add(classes[i]); });
    var wrap = table.closest('.table-wrap');
    if (wrap && !wrap.previousElementSibling?.classList.contains('table-swipe-hint')) {
      var hint = document.createElement('div');
      hint.className = 'table-swipe-hint';
      hint.textContent = '← 左右滑动查看完整表格 →';
      wrap.parentNode.insertBefore(hint, wrap);
    }
    Array.from(table.querySelectorAll('tbody tr')).forEach(function (row) {
      var cells = Array.from(row.cells);
      cells.forEach(function (cell, i) {
        if (classes[i]) cell.classList.add(classes[i]);
        var raw = cell.textContent.trim();
        if (classes[i] === 'col-price') {
          var split = raw.indexOf('（');
          if (split > 0) {
            cell.innerHTML = '<span class="price-main">' + escapeHtml(raw.slice(0, split)) + '</span><span class="price-sub">' + badgeText(raw.slice(split)) + '</span>';
          } else {
            cell.innerHTML = '<span class="price-main">' + escapeHtml(raw) + '</span>';
          }
        } else if (classes[i] === 'col-note' || classes[i] === 'col-deadline') {
          cell.innerHTML = badgeText(raw);
        }
      });
      var nameIndex = classes.indexOf('col-name');
      var metaIndex = classes.findIndex(function (name) { return name === 'col-version' || name === 'col-region'; });
      var meta = metaIndex >= 0 ? cells[metaIndex]?.textContent.trim() : '';
      if (nameIndex >= 0 && meta && meta !== '—') {
        cells[nameIndex].insertAdjacentHTML('beforeend', '<span class="mobile-subline">' + escapeHtml(meta) + '</span>');
      }
      var deadline = cells[classes.indexOf('col-deadline')]?.textContent || '';
      if (deadline.includes('已截止')) row.classList.add('is-expired');
      else if (deadline.includes('当日截止')) row.classList.add('is-ending');
    });
  });
  document.querySelectorAll('[data-view]').forEach(function (button) {
    button.addEventListener('click', function () {
      var mobile = button.dataset.view === 'mobile';
      document.body.classList.toggle('mobile-preview', mobile);
      document.querySelectorAll('[data-view]').forEach(function (item) { item.setAttribute('aria-pressed', String(item === button)); });
    });
  });
  document.getElementById('theme-toggle').addEventListener('click', function () {
    var dark = document.documentElement.dataset.theme !== 'dark';
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    this.textContent = dark ? '日间' : '夜间';
    this.setAttribute('aria-pressed', String(dark));
  });
})();
</script>
</body>
</html>`;

fs.writeFileSync(target, page, 'utf8');
console.log('预览已生成：' + target);
console.log('字节：' + Buffer.byteLength(page));
