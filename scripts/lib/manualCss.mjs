// The style of the manual pages. It starts with the tokens of the app, read from
// src/styles/tokens.css when the pages are built, so the pages wear the colours of the workbench.

const tokensOf = (tokensCss) => {
  const start = tokensCss.indexOf(':root {');
  const end = tokensCss.indexOf('}', start);
  if (start < 0 || end < 0) throw new Error('tokens.css has no :root block');
  return tokensCss.slice(start, end + 1);
};

const valueOf = (tokensCss, name) => {
  const match = tokensCss.match(new RegExp(`${name}:\\s*([^;]+);`));
  if (!match) throw new Error(`tokens.css names no ${name}`);
  return match[1].trim();
};

const RULES = `
*,
*::before,
*::after {
  box-sizing: border-box;
}

:root {
  /* The line every edge of the manual wears: 3:1 on the paper, so an edge is seen. */
  --og-manual-edge: #8d8b83;
}

html {
  color-scheme: light;
  scroll-behavior: smooth;
  -webkit-text-size-adjust: 100%;
}

@media (prefers-reduced-motion: reduce) {
  html {
    scroll-behavior: auto;
  }
}

body {
  margin: 0;
  background: var(--og-canvas);
  color: var(--og-text);
  font: 16px/1.6 var(--og-font-ui);
}

a {
  color: var(--og-accent);
  text-decoration-thickness: 1px;
  text-underline-offset: 2px;
}

a:hover {
  color: var(--og-accent-hover);
  text-decoration-thickness: 2px;
}

:focus-visible {
  outline: 2px solid var(--og-accent);
  outline-offset: 2px;
}

.visually-hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  padding: 0;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
  border: 0;
}

.skip {
  position: absolute;
  left: -999px;
  top: 8px;
  z-index: 2;
  padding: 8px 14px;
  background: var(--og-surface);
  border: 1px solid var(--og-accent);
  border-radius: var(--og-radius-md);
}

.skip:focus {
  left: 8px;
}

.top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 24px;
  padding: 12px clamp(16px, 4vw, 40px);
  background: var(--og-surface);
  border-bottom: 1px solid var(--og-border);
}

.brand {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  color: var(--og-text);
  font-weight: 600;
  text-decoration: none;
}

.brand:hover {
  color: var(--og-text);
}

.brand-part {
  font-weight: 400;
  color: var(--og-text-secondary);
}

.brand-part::before {
  content: '·';
  margin: 0 8px;
  color: var(--og-text-muted);
}

.top-links {
  display: flex;
  flex-wrap: wrap;
  gap: 0 20px;
}

.top-links a {
  display: flex;
  /* A row as tall as the brand beside it, with its word on the line of the brand. */
  align-items: center;
}

.layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
}

.contents {
  padding: 16px clamp(16px, 4vw, 40px) 0;
}

.contents h2 {
  margin: 0 0 6px;
  font-size: 0.8rem;
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--og-text-muted);
}

.contents ol {
  display: flex;
  flex-wrap: wrap;
  gap: 0 18px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.contents a {
  display: inline-flex;
  align-items: center;
  padding: 6px 0;
  color: var(--og-text-secondary);
  text-decoration: none;
}

.contents a:hover {
  color: var(--og-accent);
}

.version {
  margin: 10px 0 0;
  font: 0.8rem var(--og-font-mono);
  color: var(--og-text-muted);
}

.content {
  min-width: 0;
  max-width: 46rem;
  padding: 8px clamp(16px, 4vw, 40px) 48px;
}

h1 {
  margin: 24px 0 8px;
  font-size: clamp(1.7rem, 4vw, 2.25rem);
  line-height: 1.2;
  letter-spacing: -0.01em;
}

.tagline {
  margin: 0;
  font-size: 1.05rem;
  color: var(--og-text-secondary);
}

section {
  margin-top: 40px;
  padding-top: 24px;
  border-top: 1px solid var(--og-border);
}

h2 {
  margin: 0 0 12px;
  font-size: 1.4rem;
  line-height: 1.3;
}

h3 {
  margin: 28px 0 10px;
  font-size: 1.05rem;
}

.subhead {
  margin: 12px 0 6px;
  font-size: 0.8rem;
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--og-text-muted);
}

kbd {
  display: inline-block;
  min-width: 1.9em;
  padding: 1px 7px;
  border: 1px solid var(--og-manual-edge);
  border-bottom-width: 2px;
  border-radius: var(--og-radius-sm);
  background: var(--og-surface);
  color: var(--og-text);
  font: 600 0.82rem/1.5 var(--og-font-mono);
  text-align: center;
  white-space: nowrap;
}

code {
  font-family: var(--og-font-mono);
  font-size: 0.92em;
}

table.keys {
  width: 100%;
  border-collapse: collapse;
}

.keys th,
.keys td {
  padding: 9px 12px 9px 0;
  border-bottom: 1px solid var(--og-border);
  text-align: left;
  vertical-align: top;
  overflow-wrap: anywhere;
}

.keys th {
  width: 1%;
  padding-right: 24px;
  font-weight: 400;
  white-space: nowrap;
}

.keys tr:hover {
  background: var(--og-header);
}

.area {
  display: block;
  margin-top: 2px;
  font-size: 0.82rem;
  color: var(--og-text-muted);
}

ol.steps {
  margin: 0;
  padding-left: 1.4rem;
}

.steps li {
  margin: 6px 0;
  padding-left: 4px;
}

.steps time {
  display: inline-block;
  min-width: 3.2em;
  margin-right: 8px;
  font: 0.85rem var(--og-font-mono);
  color: var(--og-text-muted);
}

ul.recipes,
ul.videos,
ul.features,
ul.faq,
ul.index,
ul.wiki-pages {
  margin: 0;
  padding: 0;
  list-style: none;
}

.recipes li {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 16px;
  padding: 10px 0;
  border-bottom: 1px solid var(--og-border);
}

.formula {
  flex: 1 1 auto;
  min-width: 0;
  padding: 3px 8px;
  border-radius: var(--og-radius-sm);
  background: var(--og-header);
  color: var(--og-text);
  /* A long formula breaks anywhere rather than making the page scroll sideways on a phone. */
  overflow-wrap: anywhere;
}

details {
  margin-bottom: 10px;
  border: 1px solid var(--og-border);
  border-radius: var(--og-radius-md);
  background: var(--og-surface);
}

details[open] {
  border-color: var(--og-manual-edge);
}

summary {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 16px;
  min-height: 44px;
  padding: 12px 44px 12px 14px;
  border-radius: var(--og-radius-md);
  cursor: pointer;
  list-style: none;
}

summary::-webkit-details-marker {
  display: none;
}

summary:hover {
  background: var(--og-header);
}

summary::after {
  content: '';
  position: absolute;
  top: 50%;
  right: 16px;
  width: 8px;
  height: 8px;
  margin-top: -6px;
  border-right: 2px solid var(--og-text-muted);
  border-bottom: 2px solid var(--og-text-muted);
  transform: rotate(45deg);
}

details > summary {
  position: relative;
}

details[open] > summary::after {
  margin-top: -2px;
  transform: rotate(225deg);
}

section,
.features li,
.videos li {
  scroll-margin-top: 16px;
}

.video-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 16px;
  padding: 12px 44px 12px 14px;
}

.video-thumb {
  flex: 0 0 auto;
  width: 128px;
  height: 72px;
  border: 1px solid var(--og-border);
  border-radius: var(--og-radius-sm);
  background: var(--og-header);
  object-fit: cover;
}

.video-thumb-empty::after {
  content: '';
  position: absolute;
  margin: 24px 0 0 54px;
  border-top: 12px solid transparent;
  border-bottom: 12px solid transparent;
  border-left: 18px solid var(--og-manual-edge);
}

.video-thumb-empty {
  position: relative;
}

.video-text {
  flex: 1 1 12rem;
  min-width: 0;
}

.video-title,
.video-summary,
.video-meta,
.video-note {
  display: block;
}

.video-title {
  font-weight: 600;
}

.video-summary,
.video-note {
  font-size: 0.95rem;
  color: var(--og-text-secondary);
}

.video-meta {
  margin-top: 2px;
  font-size: 0.82rem;
  color: var(--og-text-muted);
}

.video-body,
.feature-body {
  padding: 0 14px 14px;
}

.feature-body p,
.video-body p {
  margin: 0 0 10px;
}

video {
  display: block;
  width: 100%;
  height: auto;
  aspect-ratio: 16 / 9;
  margin-bottom: 12px;
  border-radius: var(--og-radius-sm);
  background: #000;
}

.video-files {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  font-size: 0.95rem;
  color: var(--og-text-secondary);
}

.dot {
  margin: 0 8px;
  color: var(--og-text-muted);
}

.feature-title {
  font-weight: 600;
}

.badge {
  flex: 0 0 auto;
  padding: 1px 8px;
  border-radius: 999px;
  background: var(--og-accent-soft);
  color: var(--og-accent);
  font-size: 0.75rem;
  font-weight: 600;
}

.where .label {
  margin-right: 8px;
  font-size: 0.85rem;
  color: var(--og-text-muted);
}

.keys-line {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 8px 16px;
}

.links {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  font-size: 0.95rem;
}

.features-pending .pending {
  margin-bottom: 10px;
  padding: 12px 14px;
  border: 1px dashed var(--og-manual-edge);
  border-radius: var(--og-radius-md);
}

.pending p {
  margin: 6px 0;
}

.index {
  margin-bottom: 20px;
  columns: 12rem;
  column-gap: 24px;
  font-size: 0.95rem;
}

.index li {
  break-inside: avoid;
  padding: 2px 0;
}

.index a {
  display: flex;
  align-items: center;
  text-decoration: none;
}

dl.glossary {
  margin: 0;
}

.term {
  padding: 10px 0;
  border-bottom: 1px solid var(--og-border);
}

.term dt {
  font-weight: 600;
}

.term dd {
  margin: 2px 0 0;
  color: var(--og-text-secondary);
}

.faq summary {
  font-weight: 600;
}

.foot {
  max-width: 72rem;
  margin: 0 auto;
  padding: 24px clamp(16px, 4vw, 40px) 40px;
  border-top: 1px solid var(--og-border);
  color: var(--og-text-secondary);
  font-size: 0.95rem;
}

.foot h2 {
  margin: 20px 0 0;
  font-size: 1rem;
}

.wiki-pages {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 18px;
  margin-top: 8px;
}

.wiki-pages a {
  display: flex;
  align-items: center;
}

@media (min-width: 1000px) {
  .layout {
    grid-template-columns: 15rem minmax(0, 1fr);
    gap: 40px;
    max-width: 72rem;
    margin: 0 auto;
    padding: 0 40px;
  }

  .contents {
    position: sticky;
    top: 24px;
    align-self: start;
    padding: 32px 0 0;
  }

  .contents ol {
    display: block;
  }

  .content {
    padding: 24px 0 48px;
  }
}

/* A finger needs more room than a pointer: the links of the navigation, of the index and of
   every block carry 44 px on every device. An inline link takes no room of its own, so each
   one is laid out as a row: alone in its block, or beside the others of its line. */
.top-links a,
.contents a,
.index a,
.links a,
.video-files a,
.wiki-pages a,
.brand {
  min-height: 44px;
  min-width: 44px;
}

@media (max-width: 640px), (pointer: coarse) {
  summary {
    padding: 12px;
  }

  .video-head {
    gap: 8px 12px;
  }

  .video-thumb {
    width: 96px;
    height: 54px;
  }

  .video-thumb-empty::after {
    margin: 15px 0 0 39px;
  }

  .feature-body,
  .video-body {
    padding: 0 12px 12px;
  }
}

@media print {
  .skip,
  .top-links,
  .contents,
  video,
  .video-files {
    display: none;
  }

  html,
  body {
    background: #fff;
  }

  body {
    font-size: 11pt;
  }

  a {
    color: inherit;
    text-decoration: none;
  }

  details {
    break-inside: avoid;
    border-color: #bbb;
  }

  summary {
    padding: 6pt 0;
  }

  summary::after,
  .badge {
    display: none;
  }

  details::details-content {
    content-visibility: visible !important;
  }

  h2 {
    break-after: avoid;
  }

  .content,
  .feature-body,
  .video-body {
    padding: 0;
  }
}
`;

/** The style sheet of the manual pages, on the tokens of the app. */
export const manualCss = (tokensCss) =>
  [
    '/* OpenGrid manual. Generated by scripts/build-help-pages.mjs: the tokens of the app, then the page. */',
    tokensOf(tokensCss),
    RULES.trim(),
    '',
  ].join('\n');

/** The accent of the app as a literal, for the one file that cannot read a custom property. */
export const accentOf = (tokensCss) => valueOf(tokensCss, '--os-accent');
