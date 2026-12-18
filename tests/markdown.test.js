// Unit tests for markdown.js: node tests/markdown.test.js
// Runs without a browser: window is stubbed, KaTeX is the vendored copy.
const path = require('path');
const assert = require('assert');
global.window = {};
window.katex = require(path.join(__dirname, '..', 'vendor', 'katex', 'katex.min.js'));
require(path.join(__dirname, '..', 'markdown.js'));
const md = window.FBMarkdown;
const o = { resolveLink: n => (n && n !== 'Fehlt') ? '#notiz-' + encodeURIComponent(n) : '', rawUrl: p => '/api/vault/raw?path=' + encodeURIComponent(p) + '&t=tok' };
let n = 0;
function check(cond, text) { n++; assert(cond, text); }

// Blocks
let h = md.render('# Titel\n\nAbsatz mit **fett**, *kursiv*, `code` und ==markiert==.\n\n## Unter\n\n- eins\n- zwei\n  - zwei a\n\n1. erste\n2. zweite\n\n---\n\n> Zitat', o);
check(h.includes('<h1 id="h-titel">Titel</h1>'), 'heading');
check(h.includes('<b>fett</b>') && h.includes('<i>kursiv</i>') && h.includes('<code>code</code>') && h.includes('<mark>markiert</mark>'), 'inline marks');
check(/<ul><li>eins<\/li><li>zwei<div class="md"><ul><li>zwei a<\/li><\/ul><\/div><\/li><\/ul>/.test(h), 'nested list: ' + h);
check(/<ol><li>erste<\/li><li>zweite<\/li><\/ol>/.test(h), 'ordered list separate from bullet list: ' + h);
check(h.includes('<hr>') && h.includes('<blockquote>'), 'hr and quote');

// Tasks, tables with escaped pipes, alignment
h = md.render('- [ ] offen\n- [x] erledigt\n\n| a | b \\| c | r |\n|---|:---:|---:|\n| 1 | [[N\\|Alias]] | 2 |', o);
check(h.includes('<input type="checkbox" disabled> offen') && h.includes('checked> <s>erledigt</s>'), 'task list');
check(h.includes('<th>a</th><th style="text-align:center">b | c</th><th style="text-align:right">r</th>'), 'table header with escaped pipe: ' + h);
check(h.includes('<a class="wikilink" href="#notiz-N">Alias</a>'), 'wikilink alias inside table cell: ' + h);

// Callouts
h = md.render('> [!success]- Lösung\n> $R = 5\\,\\Omega$ fertig\n\n> [!warning] Achtung\n> Text\n\n> [!fach-nw] NW\n> Kopf', o);
check(h.includes('<details class="callout c-success"><summary>'), 'foldable callout');
check(h.includes('<div class="callout c-warning"><div class="callout-titel">'), 'plain callout');
check(h.includes('class="callout c-fach-nw c-fach"'), 'subject callout class');
check(h.includes('class="katex"'), 'katex inside callout');

// Math: inline, display, fenced
h = md.render('Formel $a = \\frac{v_2 - v_1}{t}$ und Block:\n\n$$v = \\frac{s}{t}$$\n\n```math\nE = m c^2\n```', o);
check((h.match(/class="katex"/g) || []).length === 3, 'three formulas: ' + (h.match(/class="katex"/g) || []).length);
check((h.match(/class="tex-block"/g) || []).length === 2, 'two display blocks');
check(!h.includes('$'), 'no stray dollar signs: ' + h.replace(/<[^>]+>/g, ''));
check(md.inline('Preis 5 $ und 7 $ sind kein LaTeX', o).includes('5 $ und 7 $'), 'dollar with spaces stays text');

// Fallback renderer without KaTeX
const katex = window.katex; window.katex = undefined;
h = md.inline('$a = \\frac{v_2 - v_1}{t}$ $\\text{m/s}^2$ $\\sqrt{2}$ $\\Delta v \\cdot 3$', o);
check(h.includes('<span class="frac"><span class="num"><i>v</i><sub>2</sub>') && h.includes('<span class="rm">m/s</span><sup>2</sup>'), 'fallback frac/text/sup: ' + h);
check(h.includes('√<span class="sqrt">2</span>') && h.includes('Δ') && h.includes('·'), 'fallback sqrt, greek, cdot: ' + h);
window.katex = katex;

// Obsidian specifics: wikilinks, embeds, tags, comments
h = md.render('Siehe [[Mathe]] und [[Fehlt|Alias]] und ![[bild.png]] und ![[skript.pdf|Skript]] %% versteckt %% #fach/nw #2026 ok', o);
check(h.includes('<a class="wikilink" href="#notiz-Mathe">Mathe</a>'), 'wikilink');
check(h.includes('<a class="wikilink fehlt" title="Notiz nicht gefunden">Alias</a>'), 'missing wikilink');
check(h.includes('<img src="/api/vault/raw?path=bild.png&amp;t=tok" alt="bild.png" loading="lazy">'), 'image embed: ' + h);
check(h.includes('📄 Skript</a>'), 'pdf embed');
check(!h.includes('versteckt'), 'comment removed');
check(h.includes('<span class="tag">#fach/nw</span>') && !h.includes('<span class="tag">#2026</span>'), 'tags (not pure numbers): ' + h);

// Links and XSS
h = md.render('<script>alert(1)</script> [x](javascript:alert(1)) [ok](https://example.org) ![a](javascript:x) ![b](https://evil.example/x.png) ![c](bilder/x.png) [[../x|<b>]] $<img src=x onerror=alert(1)>$ **<i>** <https://a.b>', o);
check(!h.includes('<script') && !h.includes('javascript:') && !h.includes('onerror=') && !h.includes('<b>&lt;i') === false, 'no script/javascript/onerror: ' + h);
check(h.includes('<a href="https://example.org" target="_blank" rel="noopener noreferrer">ok</a>'), 'external link safe');
check(!h.includes('evil.example'), 'external images are dropped (CSP img-src self)');
check(h.includes('src="/api/vault/raw?path=bilder%2Fx.png&amp;t=tok"'), 'relative image goes through rawUrl');
check(h.includes('&lt;b&gt;'), 'wikilink alias escaped');
check(h.includes('<a href="https://a.b" target="_blank" rel="noopener noreferrer">https://a.b</a>'), 'autolink');

// Frontmatter is parsed server-side; a note body never starts with it, but a stray one must not break
h = md.render('Zeile mit Umbruch  \nzweite', o);
check(h.includes('<br>'), 'two trailing spaces break the line: ' + h);

const ratio=md.fractions;
check(ratio("(x − (12 − 5x)/3)/2").split('class="math-ratio"').length===3,"nested fraction");
check(ratio("(x − 3)(x + 3)/(x(x + 3))").includes('class="math-top">(x − 3)(x + 3)</span>'),"adjacent factors");
check(ratio("3a/(a + 1)³").includes('class="math-bottom">(a + 1)³</span>'),"power on grouped denominator");
check(ratio("2 500/1 000 000").includes('class="math-bottom">1 000 000</span>'),"digit grouping");
check(ratio("4,5/1,5").includes('class="math-top">4,5</span>'),"decimal comma");
check(ratio("km/h · m/s² · https://example.com/a/b · 12/09/2026")==="km/h · m/s² · https://example.com/a/b · 12/09/2026","units and non-math slashes");
check(!ratio("<img src=x/2>").includes("<img"),"escaped plain text");
check(md.inline("Rechne 1/x und "+String.fromCharCode(96)+"1/x"+String.fromCharCode(96)).includes("<code>1/x</code>"),"literal code");
console.log(n + ' Markdown-Prüfungen bestanden');
