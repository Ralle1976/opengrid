// The manual pages beside the app: public/hilfe.html and public/help.html. A static page of
// the help in one language, with no script and nothing loaded from another site: the server
// sends a strict Content-Security-Policy, so the page gets by with what HTML can do alone.

const esc = (value) =>
  String(value).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
const kbd = (keys) => `<kbd>${esc(keys)}</kbd>`;

const MARK =
  '<svg class="mark" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false">' +
  '<rect width="24" height="24" rx="5" fill="var(--og-accent)"/><path d="M5 7h14M5 12h14M5 17h14M10 7v10M15 7v10" stroke="#fff" stroke-width="1.8" fill="none"/></svg>';

/** The pages the manual has, in the language of each. */
export const MANUAL_FILES = { de: 'hilfe.html', en: 'help.html' };
const CSS_FILE = 'hilfe.css';
const ICON_FILE = 'favicon.svg';

const SECTIONS = [
  ['start', (m) => m.text(m.manual.startTitle)],
  ['shortcuts', (m) => m.t('help.tab.shortcuts')],
  ['formulas', (m) => m.t('help.formulas.quickTitle')],
  ['videos', (m) => m.text(m.manual.walkthroughsTitle)],
  ['functions', (m) => m.t('help.ref.title')],
  ['glossary', (m) => m.t('help.glossary.title')],
  ['faq', (m) => m.t('help.faq.title')],
];

const heading = (id, level, text) => `<h${level} id="h-${id}">${esc(text)}</h${level}>`;
const openSection = (id, title) => `<section id="${id}" aria-labelledby="h-${id}">\n${heading(id, 2, title)}`;
const sectionLinks = (links) => `<p class="links">${links.join('<span class="dot" aria-hidden="true">·</span>')}</p>`;
const anchor = (href, text, extra = '') => `<a href="${esc(href)}"${extra ? ` ${extra}` : ''}>${esc(text)}</a>`;
/** A link that opens a page of the wiki beside the manual, not in place of it. */
const WIKI_LINK = 'target="_blank" rel="noopener noreferrer"';

function startSection(m) {
  const steps = m.manual.startSteps.map((step) => `<li>${esc(m.text(step)).replace('{formula}', `<code>${esc(m.exampleFormula)}</code>`)}</li>`);
  return `${openSection('start', m.text(m.manual.startTitle))}\n<ol class="steps">\n${steps.join('\n')}\n</ol>\n</section>`;
}

function keysTable(rows, labelOf, extraOf = () => '') {
  const body = rows
    .map((row) => `<tr><th scope="row">${kbd(row.keys)}</th><td>${esc(labelOf(row))}${extraOf(row)}</td></tr>`)
    .join('\n');
  return `<table class="keys">\n<tbody>\n${body}\n</tbody>\n</table>`;
}

function keysSection(m) {
  return [
    openSection('shortcuts', m.t('help.tab.shortcuts')),
    heading('grid-keys', 3, m.t('help.keys.gridTitle')),
    keysTable(m.gridKeys, (key) => key.label),
    heading('command-keys', 3, m.t('help.keys.commandsTitle')),
    keysTable(m.commands, (command) => command.label, (command) => `<span class="area">${esc(command.category)}</span>`),
    '</section>',
  ].join('\n');
}

function formulasSection(m) {
  const recipes = m.recipes.map(
    (recipe) => `<li><code class="formula">${esc(recipe.formula)}</code><span>${esc(recipe.label)}</span></li>`
  );
  return [
    openSection('formulas', m.t('help.formulas.quickTitle')),
    `<p>${esc(m.text(m.manual.formulaNote))}</p>`,
    `<ul class="recipes">\n${recipes.join('\n')}\n</ul>`,
    '</section>',
  ].join('\n');
}

function videoCard(m, video) {
  const title = `${video.number}. ${video.title}`;
  const { track } = video;
  if (!track) {
    return [
      '<li class="video is-missing">',
      '<div class="video-head">',
      '<span class="video-thumb video-thumb-empty" aria-hidden="true"></span>',
      `<span class="video-text"><span class="video-title">${esc(title)}</span>`,
      `<span class="video-summary">${esc(video.summary)}</span>`,
      `<span class="video-note">${esc(m.t('help.videos.missing'))}</span></span>`,
      '</div>',
      '</li>',
    ].join('\n');
  }
  const steps = track.steps
    .map((step) => `<li><time>${m.duration(step.at)}</time><span>${esc(step[m.locale])}</span></li>`)
    .join('\n');
  const label = m.locale === 'de' ? 'Deutsch' : 'English';
  return [
    '<li>',
    `<details class="video" id="video-${video.id}">`,
    '<summary class="video-head">',
    `<img class="video-thumb" src="${esc(track.poster)}" alt="" width="128" height="72" loading="lazy">`,
    `<span class="video-text"><span class="video-title">${esc(title)}</span>`,
    `<span class="video-summary">${esc(video.summary)}</span>`,
    `<span class="video-meta">${esc(m.text(m.manual.length))} ${m.duration(track.duration)}</span></span>`,
    '</summary>',
    '<div class="video-body">',
    `<video controls preload="none" playsinline width="${track.width}" height="${track.height}" poster="${esc(track.poster)}" aria-label="${esc(title)}">`,
    `<source src="${esc(`${track.file}.webm`)}" type="video/webm">`,
    `<source src="${esc(`${track.file}.mp4`)}" type="video/mp4">`,
    // The walkthroughs are silent; the captions carry what they say.
    `<track kind="captions" src="${esc(track.captions[m.locale])}" srclang="${m.locale}" label="${label}" default>`,
    '</video>',
    `<p class="subhead">${esc(m.t('help.videos.steps'))}</p>`,
    `<ol class="steps">\n${steps}\n</ol>`,
    `<p class="video-files">${esc(m.text(m.manual.transcript))}: ${anchor(track.captions.de, 'Deutsch', 'download')}<span class="dot" aria-hidden="true">·</span>${anchor(track.captions.en, 'English', 'download')}</p>`,
    '</div>',
    '</details>',
    '</li>',
  ].join('\n');
}

function videosSection(m) {
  return [
    openSection('videos', m.text(m.manual.walkthroughsTitle)),
    `<p>${esc(m.t('help.videos.intro'))}</p>`,
    `<ul class="videos">\n${m.videos.map((video) => videoCard(m, video)).join('\n')}\n</ul>`,
    '</section>',
  ].join('\n');
}

function featureEntry(m, feature) {
  const wikiTitle = m.wiki.pages.find((page) => page.file === feature.doc)?.title ?? feature.doc;
  const links = [];
  if (feature.video) links.push(anchor(`#video-${feature.video}`, m.t('help.ref.video')));
  links.push(anchor(`${m.wiki.base}/${feature.doc}`, `${m.text(m.manual.inTheWiki)}: ${wikiTitle}`, WIKI_LINK));
  const keys = feature.keys.length
    ? `<p class="keys-line">${feature.keys.map((key) => `${kbd(key.keys)} <span>${esc(key.label)}</span>`).join('')}</p>`
    : '';
  const steps = feature.steps.length ? `<p class="subhead">${esc(m.t('help.ref.steps'))}</p>\n<ol class="steps">\n${feature.steps.map((step) => `<li>${esc(step)}</li>`).join('\n')}\n</ol>` : '';
  return [
    '<li>',
    `<details class="feature" id="${feature.id}">`,
    '<summary>',
    `<span class="feature-title">${esc(feature.title)}</span>`,
    feature.video ? `<span class="badge">${esc(m.t('help.kind.video'))}</span>` : '',
    '</summary>',
    '<div class="feature-body">',
    `<p>${esc(feature.summary)}</p>`,
    `<p class="where"><span class="label">${esc(m.t('help.ref.where'))}</span>${esc(feature.where)}</p>`,
    keys,
    steps,
    sectionLinks(links),
    '</div>',
    '</details>',
    '</li>',
  ]
    .filter(Boolean)
    .join('\n');
}

function pendingEntry(m, feature) {
  const wikiTitle = m.wiki.pages.find((page) => page.file === feature.doc)?.title ?? feature.doc;
  return [
    `<li class="pending" id="${feature.id}">`,
    `<span class="feature-title">${esc(feature.title)}</span>`,
    `<p>${esc(feature.summary)}</p>`,
    sectionLinks([anchor(`${m.wiki.base}/${feature.doc}`, `${m.text(m.manual.inTheWiki)}: ${wikiTitle}`, WIKI_LINK)]),
    '</li>',
  ].join('\n');
}

function functionsSection(m) {
  const live = m.features.filter((feature) => feature.status === 'live');
  const pending = m.features.filter((feature) => feature.status === 'pending');
  const compare = new Intl.Collator(m.locale === 'de' ? 'de' : 'en');
  const index = [...live]
    .sort((a, b) => compare.compare(a.title, b.title))
    .map((feature) => `<li>${anchor(`#${feature.id}`, feature.title)}</li>`)
    .join('\n');
  return [
    openSection('functions', m.t('help.ref.title')),
    heading('index', 3, m.text(m.manual.indexTitle)),
    `<ul class="index">\n${index}\n</ul>`,
    `<ul class="features">\n${live.map((feature) => featureEntry(m, feature)).join('\n')}\n</ul>`,
    heading('pending', 3, m.t('help.ref.pendingTitle')),
    `<p>${esc(m.t('help.ref.pendingIntro'))}</p>`,
    `<ul class="features features-pending">\n${pending.map((feature) => pendingEntry(m, feature)).join('\n')}\n</ul>`,
    '</section>',
  ].join('\n');
}

function glossarySection(m) {
  const terms = m.glossary
    .map((term) => `<div class="term" id="term-${term.id}"><dt>${esc(term.term)}</dt><dd>${esc(term.text)}</dd></div>`)
    .join('\n');
  return `${openSection('glossary', m.t('help.glossary.title'))}\n<dl class="glossary">\n${terms}\n</dl>\n</section>`;
}

function faqSection(m) {
  const items = m.faq
    .map((item) => `<li><details class="faq" id="question-${item.id}"><summary>${esc(item.question)}</summary><p>${esc(item.answer)}</p></details></li>`)
    .join('\n');
  return `${openSection('faq', m.t('help.faq.title'))}\n<ul class="faq">\n${items}\n</ul>\n</section>`;
}

/** The manual in the language of the model. */
export function manualHtml(m) {
  const { locale, t, text } = m;
  const other = locale === 'de' ? 'en' : 'de';
  const title = `OpenGrid — ${text(m.manual.title)}`;
  const contents = SECTIONS.map(([id, name]) => `<li>${anchor(`#${id}`, name(m))}</li>`).join('\n');
  const wikiPages = m.wiki.pages.map((page) => `<li>${anchor(`${m.wiki.base}/${page.file}`, page.title, WIKI_LINK)}</li>`).join('\n');
  return `<!doctype html>
<html lang="${locale}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(text(m.manual.tagline))}">
<link rel="icon" href="${ICON_FILE}" type="image/svg+xml">
<link rel="stylesheet" href="${CSS_FILE}">
<link rel="alternate" hreflang="de" href="${MANUAL_FILES.de}">
<link rel="alternate" hreflang="en" href="${MANUAL_FILES.en}">
</head>
<body>
<a class="skip" href="#content">${esc(text(m.manual.skip))}</a>
<header class="top">
<a class="brand" href="./">${MARK}<span>OpenGrid</span><span class="brand-part">${esc(text(m.manual.title))}</span></a>
<nav class="top-links" aria-label="${esc(text(m.manual.topNav))}">
${anchor('./', text(m.manual.openApp))}
${anchor(MANUAL_FILES[other], m.manual.otherPage[other], `lang="${other}" hreflang="${other}" rel="alternate"`)}
</nav>
</header>
<div class="layout">
<nav class="contents" aria-labelledby="h-contents">
${heading('contents', 2, text(m.manual.contents))}
<ol>
${contents}
</ol>
<p class="version">${esc(text(m.manual.version).replace('{version}', m.version))}</p>
</nav>
<main id="content" class="content">
<h1>${esc(title)}</h1>
<p class="tagline">${esc(text(m.manual.tagline))}</p>
${startSection(m)}
${keysSection(m)}
${formulasSection(m)}
${videosSection(m)}
${functionsSection(m)}
${glossarySection(m)}
${faqSection(m)}
</main>
</div>
<footer class="foot">
<p>${esc(text(m.manual.footnote))} ${anchor('./?help=1#shortcuts', text(m.manual.openHelp))}.</p>
${heading('wiki', 2, text(m.manual.wikiTitle))}
<ul class="wiki-pages">
${wikiPages}
</ul>
</footer>
</body>
</html>
`;
}

/** The mark of the app as a file, in the colour of the tokens. */
export const faviconSvg = (accent) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><rect width="24" height="24" rx="5" fill="${accent}"/><path d="M5 7h14M5 12h14M5 17h14M10 7v10M15 7v10" stroke="#fff" stroke-width="1.8" fill="none"/></svg>\n`;
