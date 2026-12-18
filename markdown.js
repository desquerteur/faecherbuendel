/* Fächerbündel – Markdown renderer for lesson material, Obsidian notes and answers.
   Everything is escaped before it becomes HTML; the only HTML that enters the page is built here
   from tokens. Supports the Obsidian flavour the lesson pipeline writes: headings, lists (nested,
   tasks), tables (with escaped \| in cells), fenced code, blockquotes and callouts (> [!type]- Title),
   horizontal rules, wikilinks [[Note|Alias]] and embeds ![[image.png]], #tags, %% comments %%,
   images, links and LaTeX ($…$, $$…$$) rendered by the vendored KaTeX or a small fallback.
   Exposed as window.FBMarkdown = { render(text, options), inline(text, options), tex(src, display) }.
   options: { resolveLink(name) -> href | "", rawUrl(path) -> url | "", openWikilink(name) } */
(function () {
  "use strict";

  function esc(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  /* ---------- Formulas ---------- */
  var GREEK = { alpha: "α", beta: "β", gamma: "γ", delta: "δ", epsilon: "ε", varepsilon: "ε", zeta: "ζ", eta: "η", theta: "θ", vartheta: "ϑ", iota: "ι", kappa: "κ",
    lambda: "λ", mu: "μ", nu: "ν", xi: "ξ", pi: "π", rho: "ρ", sigma: "σ", tau: "τ", upsilon: "υ", phi: "φ", varphi: "φ", chi: "χ", psi: "ψ", omega: "ω",
    Gamma: "Γ", Delta: "Δ", Theta: "Θ", Lambda: "Λ", Xi: "Ξ", Pi: "Π", Sigma: "Σ", Phi: "Φ", Psi: "Ψ", Omega: "Ω" };
  var SYMBOLS = { cdot: "·", times: "×", div: "÷", pm: "±", mp: "∓", approx: "≈", neq: "≠", ne: "≠", le: "≤", leq: "≤", ge: "≥", geq: "≥", infty: "∞",
    rightarrow: "→", to: "→", Rightarrow: "⇒", leftarrow: "←", Leftarrow: "⇐", leftrightarrow: "↔", Leftrightarrow: "⇔", sum: "Σ", prod: "Π", int: "∫",
    partial: "∂", nabla: "∇", in: "∈", notin: "∉", subset: "⊂", cup: "∪", cap: "∩", emptyset: "∅", forall: "∀", exists: "∃", angle: "∠", perp: "⊥", parallel: "∥",
    sim: "∼", equiv: "≡", propto: "∝", ldots: "…", cdots: "⋯", dots: "…", circ: "∘", degree: "°", prime: "′", ast: "∗", star: "⋆", bullet: "•", checkmark: "✓",
    quad: " ", qquad: "  ", ",": " ", ";": " ", ":": " ", "!": "", " ": " ", "%": "%", "&": "&amp;", "$": "$", "{": "{", "}": "}", "_": "_", "#": "#", "|": "|", backslash: "\\", lbrace: "{", rbrace: "}", langle: "⟨", rangle: "⟩", lvert: "|", rvert: "|", vert: "|", mid: "|" };
  var FUNCTIONS = { sin: 1, cos: 1, tan: 1, cot: 1, arcsin: 1, arccos: 1, arctan: 1, sinh: 1, cosh: 1, tanh: 1, ln: 1, log: 1, lg: 1, exp: 1, min: 1, max: 1, det: 1, lim: 1, gcd: 1, deg: 1 };

  // Fallback renderer when KaTeX is not loaded (e.g. the static index.html opened without the vendor folder).
  // Covers the subset the lesson pipeline writes: fractions, roots, indices, text, units, Greek letters.
  function fallbackTex(src) {
    var i = 0, s = String(src);
    function group() {
      // reads one argument: {…} or a single token
      while (s[i] === " ") i++;
      if (s[i] === "{") {
        i++;
        var depth = 1, start = i;
        while (i < s.length && depth) { if (s[i] === "{") depth++; else if (s[i] === "}") depth--; i++; }
        return render(s.slice(start, i - 1));
      }
      if (s[i] === "\\") { var m = /^\\([a-zA-Z]+|.)/.exec(s.slice(i)); i += m[0].length; return command(m[1]); }
      return item(s[i++]);
    }
    function item(ch) {
      if (/[a-zA-Z]/.test(ch)) return "<i>" + ch + "</i>";
      if (/[0-9.,]/.test(ch)) return ch;
      if (ch === "*") return '<span class="op">·</span>';
      if (ch === "-") return '<span class="op">−</span>';
      if ("+=<>".indexOf(ch) >= 0) return '<span class="op">' + esc(ch) + "</span>";
      if (ch === "'") return "′";
      return esc(ch);
    }
    function textArg() {
      while (s[i] === " ") i++;
      if (s[i] !== "{") return group();
      i++;
      var depth = 1, start = i;
      while (i < s.length && depth) { if (s[i] === "{") depth++; else if (s[i] === "}") depth--; i++; }
      return '<span class="rm">' + esc(s.slice(start, i - 1)) + "</span>";
    }
    function command(name) {
      if (name === "frac" || name === "dfrac" || name === "tfrac") { var a = group(), b = group(); return '<span class="frac"><span class="num">' + a + '</span><span class="den">' + b + "</span></span>"; }
      if (name === "sqrt") { var idx = ""; if (s[i] === "[") { var e = s.indexOf("]", i); idx = render(s.slice(i + 1, e)); i = e + 1; } return (idx ? "<sup>" + idx + "</sup>" : "") + '√<span class="sqrt">' + group() + "</span>"; }
      if (name === "text" || name === "mathrm" || name === "textrm" || name === "mathit" || name === "textbf" || name === "mathbf" || name === "operatorname" || name === "mbox") return textArg();
      if (name === "bar" || name === "overline") return '<span class="ol">' + group() + "</span>";
      if (name === "vec" || name === "overrightarrow") return '<span class="vec">' + group() + "</span>";
      if (name === "hat") return group() + "̂";
      if (name === "dot") return group() + "̇";
      if (name === "left" || name === "right" || name === "big" || name === "Big" || name === "bigl" || name === "bigr" || name === "displaystyle" || name === "textstyle" || name === "limits" || name === "nolimits") return "";
      if (name === "underline") return "<u>" + group() + "</u>";
      if (name === "cancel") return "<s>" + group() + "</s>";
      if (name === "boxed") return '<span class="boxed">' + group() + "</span>";
      if (name === "Omega" && false) return "";
      if (GREEK[name]) return "<i>" + GREEK[name] + "</i>";
      if (SYMBOLS[name] != null) return (name === "sum" || name === "prod" || name === "int") ? '<span class="big">' + SYMBOLS[name] + "</span>" : (name.length > 1 ? '<span class="op">' + SYMBOLS[name] + "</span>" : SYMBOLS[name]);
      if (FUNCTIONS[name]) return '<span class="rm">' + name + "</span>";
      if (name === "\\") return "<br>";
      return '<span class="unbekannt">\\' + esc(name) + "</span>";
    }
    function render(text) {
      var saved = s, savedI = i, out = "";
      s = text; i = 0;
      while (i < s.length) {
        var ch = s[i];
        if (ch === "\\") { var m = /^\\([a-zA-Z]+|.)/.exec(s.slice(i)); i += m[0].length; out += command(m[1]); }
        else if (ch === "^") { i++; out += "<sup>" + group() + "</sup>"; }
        else if (ch === "_") { i++; out += "<sub>" + group() + "</sub>"; }
        else if (ch === "{") { out += group(); }
        else if (ch === "}") { i++; }
        else if (ch === " ") { i++; }
        else if (ch === "&") { i++; out += "&nbsp;&nbsp;"; }
        else { out += item(ch); i++; }
      }
      s = saved; i = savedI;
      return out;
    }
    return render(s);
  }

  function tex(src, display) {
    var html;
    if (window.katex && window.katex.renderToString) {
      try { html = window.katex.renderToString(src, { displayMode: !!display, throwOnError: false, strict: "ignore", output: "html" }); }
      catch (e) { html = null; }
    }
    if (html == null) html = '<span class="tex">' + fallbackTex(src) + "</span>";
    return display ? '<div class="tex-block">' + html + "</div>" : html;
  }

  /* ---------- Inline ---------- */
  function wikilinkHtml(inner, o) {
    var teile = inner.split("|"), ziel = teile[0].trim(), text = (teile[1] || "").trim();
    var abschnitt = "", m = ziel.match(/^([^#]*)#(.*)$/);
    if (m) { ziel = m[1].trim(); abschnitt = m[2]; }
    var anzeige = text || (ziel ? ziel + (abschnitt ? " › " + abschnitt : "") : abschnitt);
    var href = o.resolveLink ? o.resolveLink(ziel || "", abschnitt) : "";
    if (!href) return '<a class="wikilink fehlt" title="Notiz nicht gefunden">' + esc(anzeige) + "</a>";
    return '<a class="wikilink" href="' + esc(href) + '">' + esc(anzeige) + "</a>";
  }
  function embedHtml(inner, o) {
    var teile = inner.split("|"), ziel = teile[0].trim(), alt = (teile[1] || ziel).trim();
    if (/\.(png|jpe?g|gif|webp|svg)$/i.test(ziel)) {
      var url = o.rawUrl && vaultPath(ziel) ? o.rawUrl(vaultPath(ziel)) : "";
      if (url) return '<img src="' + esc(url) + '" alt="' + esc(alt) + '" loading="lazy">';
      return '<span class="embed-fehlt">🖼 ' + esc(alt) + "</span>";
    }
    if (/\.pdf$/i.test(ziel)) {
      var pdf = o.rawUrl && vaultPath(ziel) ? o.rawUrl(vaultPath(ziel)) : "";
      return pdf ? '<a class="wikilink pdf" href="' + esc(pdf) + '" target="_blank" rel="noopener">📄 ' + esc(alt) + "</a>" : '<span class="embed-fehlt">📄 ' + esc(alt) + "</span>";
    }
    // Note embeds are shown as a link; the note itself opens in the reader.
    return '<span class="embed-notiz">' + wikilinkHtml(inner, o) + "</span>";
  }
  function vaultPath(p) {
    p = String(p || "").trim();
    if (!p || /^[a-z][a-z0-9+.-]*:/i.test(p) || p.charAt(0) === "/" || p.indexOf("..") >= 0 || p.indexOf("\\") >= 0) return "";
    return p;
  }
  function decodeURIComponentSafe(s) { try { return decodeURIComponent(s); } catch (e) { return s; } }
  function safeHref(url) {
    url = String(url || "").trim();
    if (/^(https?:|mailto:|obsidian:|#)/i.test(url)) return url;
    return "";
  }
  // Parse only plain text, never HTML. A parenthesis group is one operand;
  // adjoining factors stay together, while an explicit product ends an operand.
  function fractions(value) {
    const text=String(value??"");
    if(!/[\/⁄∕]/.test(text))return esc(text);
    const tokens=text.match(/(?:https?:\/\/|www\.)\S+|\d{1,2}\/\d{1,2}\/\d{2,4}\b|\d+(?:[ \u00a0\u202f]\d{3})*(?:[.,]\d+)?(?:[ \u00a0](?:kg|mg|g|cm|mm|km|ml|m|l|s|h|€|%)(?!\p{L}))?|\p{L}+|[⁰¹²³⁴⁵⁶⁷⁸⁹₀-₉]+|\^[+-]?\d+|[ \t]+|./gsu)||[];
    let pos=0;
    function parse(depth){
      const parts=[];
      const emit=(raw,html=esc(raw),atom=false,inner=null)=>{
        const last=parts.at(-1);
        if(atom&&last?.atom&&!last.fraction){
          last.html+=html; last.raw+=raw;last.inner=null;
        }else parts.push({raw,html,atom,inner});
      };
      while(pos<tokens.length){
        const s=tokens[pos++];
        if(s===")"&&depth){pos--;break;}
        if(s==="("&&depth<32){
          const start=pos, inside=parse(depth+1);
          if(tokens[pos]===")"){
            const raw="("+tokens.slice(start,pos++).join("")+")";
            emit(raw,"("+inside+")",true,inside);
          }else emit("(","("+inside);
        }else emit(s,esc(s),/^(?:\d(?!.*\/)|[a-zA-Zα-ωΑ-Ω]{1,3}$|[⁰¹²³⁴⁵⁶⁷⁸⁹₀-₉]|\^)/u.test(s));
      }
      const result=[];
      for(let i=0;i<parts.length;i++){
        const token=parts[i];
        if(/^[\/⁄∕]$/.test(token.raw)){
          const l=result.length-1-Number(/^[ \t]+$/.test(result.at(-1)?.raw));
          let r=i+1+Number(/^[ \t]+$/.test(parts[i+1]?.raw));
          const sign=/^[−-]$/.test(parts[r]?.raw)?parts[r++].html:"";
          const a=result[l],b=parts[r];
          if(a?.atom&&b?.atom&&!/^(?:km\/h|m\/s|m\/s²|g\/l|mg\/l|kg\/m³|cm\/s|s\/t|und\/oder|Ein\/Aus|I\/O)$/i.test(a.raw+"/"+b.raw)){
            result.length=l;
            result.push({atom:true,fraction:true,raw:"",html:'<span class="math-ratio"><span class="math-top">'+
              (a.inner??a.html)+'</span><span class="math-bottom">'+sign+(b.inner??b.html)+'</span></span>'});
            i=r;continue;
          }
        }
        result.push(token);
      }
      return result.map(t=>t.html).join("");
    }
    return parse(0);
  }

  function inline(text, o) {
    o = o || {};
    var s = String(text == null ? "" : text), out = "", i = 0, n = s.length;
    function flush(plain) { out += fractions(plain); }
    var buf = "";
    while (i < n) {
      var ch = s[i], rest = s.slice(i), m;
      if (ch === "\\" && i + 1 < n && "\\`*_{}[]()#+-.!|$~<>".indexOf(s[i + 1]) >= 0) { buf += s[i + 1]; i += 2; continue; }
      if (ch === "$") {
        m = /^\$\$([\s\S]+?)\$\$/.exec(rest) || /^\$([^$\n]+?)\$/.exec(rest);
        if (m && !/^\s/.test(m[1]) && !/\s$/.test(m[1])) { flush(buf); buf = ""; out += tex(m[1], m[0].slice(0, 2) === "$$"); i += m[0].length; continue; }
      }
      if (ch === "`") {
        m = /^(`+)([^`]|[^`][\s\S]*?[^`])\1(?!`)/.exec(rest);
        if (m) { flush(buf); buf = ""; out += "<code>" + esc(m[2]) + "</code>"; i += m[0].length; continue; }
      }
      if (ch === "!" && rest.slice(0, 3) === "![[") {
        m = /^!\[\[([^\]]+)\]\]/.exec(rest);
        if (m) { flush(buf); buf = ""; out += embedHtml(m[1], o); i += m[0].length; continue; }
      }
      if (ch === "[" && rest.slice(0, 2) === "[[") {
        m = /^\[\[([^\]]+)\]\]/.exec(rest);
        if (m) { flush(buf); buf = ""; out += wikilinkHtml(m[1], o); i += m[0].length; continue; }
      }
      if (ch === "!" && rest.slice(0, 2) === "![") {
        m = /^!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/.exec(rest);
        if (m) {
          flush(buf); buf = "";
          var src = o.rawUrl && vaultPath(decodeURIComponentSafe(m[2])) ? o.rawUrl(vaultPath(decodeURIComponentSafe(m[2]))) : "";
          out += src ? '<img src="' + esc(src) + '" alt="' + esc(m[1]) + '" loading="lazy">' : '<span class="embed-fehlt">🖼 ' + esc(m[1] || m[2]) + "</span>";
          i += m[0].length; continue;
        }
      }
      if (ch === "[") {
        m = /^\[([^\]]+)\]\(((?:[^()\s]|\([^()\s]*\))+)(?:\s+"[^"]*")?\)/.exec(rest);
        if (m) {
          flush(buf); buf = "";
          var href = safeHref(m[2]);
          out += href ? '<a href="' + esc(href) + '"' + (/^https?:/i.test(href) ? ' target="_blank" rel="noopener noreferrer"' : "") + ">" + inline(m[1], o) + "</a>" : esc(m[1]);
          i += m[0].length; continue;
        }
      }
      if (ch === "*" || ch === "_") {
        var dbl = ch + ch;
        if (rest.slice(0, 2) === dbl) {
          var endD = rest.indexOf(dbl, 2);
          if (endD > 2) { flush(buf); buf = ""; out += "<b>" + inline(rest.slice(2, endD), o) + "</b>"; i += endD + 2; continue; }
        } else if (ch === "*" || (i === 0 || /[\s(]/.test(s[i - 1]))) {
          var endS = rest.indexOf(ch, 1);
          while (endS > 0 && rest[endS + 1] === ch) endS = rest.indexOf(ch, endS + 2);
          if (endS > 1 && !/\s/.test(rest[1]) && !/\s/.test(rest[endS - 1]) && (ch === "*" || !/\w/.test(rest[endS + 1] || ""))) {
            flush(buf); buf = ""; out += "<i>" + inline(rest.slice(1, endS), o) + "</i>"; i += endS + 1; continue;
          }
        }
      }
      if (ch === "=" && rest.slice(0, 2) === "==") {
        var endM = rest.indexOf("==", 2);
        if (endM > 2) { flush(buf); buf = ""; out += "<mark>" + inline(rest.slice(2, endM), o) + "</mark>"; i += endM + 2; continue; }
      }
      if (ch === "~" && rest.slice(0, 2) === "~~") {
        var endT = rest.indexOf("~~", 2);
        if (endT > 2) { flush(buf); buf = ""; out += "<s>" + inline(rest.slice(2, endT), o) + "</s>"; i += endT + 2; continue; }
      }
      if (ch === "#" && (i === 0 || /\s|\(/.test(s[i - 1]))) {
        m = /^#([\p{L}\p{N}_\/-]*[\p{L}_\/-][\p{L}\p{N}_\/-]*)/u.exec(rest);
        if (m) { flush(buf); buf = ""; out += '<span class="tag">#' + esc(m[1]) + "</span>"; i += m[0].length; continue; }
      }
      if (ch === "<") {
        m = /^<(https?:\/\/[^\s>]+)>/.exec(rest);
        if (m) { flush(buf); buf = ""; out += '<a href="' + esc(m[1]) + '" target="_blank" rel="noopener noreferrer">' + esc(m[1]) + "</a>"; i += m[0].length; continue; }
        if (rest.slice(0, 4) === "<br>") { flush(buf); buf = ""; out += "<br>"; i += 4; continue; }
      }
      if (ch === "h" && /^https?:\/\/[^\s<>()]+/.test(rest) && (i === 0 || /\s|\(/.test(s[i - 1]))) {
        m = /^https?:\/\/[^\s<>()]+/.exec(rest);
        var url = m[0].replace(/[.,;:!?]+$/, "");
        flush(buf); buf = ""; out += '<a href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' + esc(url) + "</a>"; i += url.length; continue;
      }
      buf += ch; i++;
    }
    flush(buf);
    return out;
  }

  /* ---------- Blocks ---------- */
  function stripComments(text) {
    return String(text || "").replace(/\r/g, "").replace(/%%[\s\S]*?%%/g, "");
  }
  function splitRow(line) {
    var cells = [], cur = "", i = 0, s = line.trim().replace(/^\|/, "").replace(/\|$/, "");
    while (i < s.length) {
      if (s[i] === "\\" && s[i + 1] === "|") { cur += "|"; i += 2; continue; }
      if (s[i] === "|") { cells.push(cur.trim()); cur = ""; i++; continue; }
      cur += s[i]; i++;
    }
    cells.push(cur.trim());
    return cells;
  }
  var CALLOUT_ICONS = { note: "📝", info: "ℹ️", tip: "💡", hint: "💡", important: "❗", success: "✅", check: "✅", done: "✅", question: "❓", help: "❓", faq: "❓",
    warning: "⚠️", caution: "⚠️", attention: "⚠️", danger: "🚫", error: "🚫", bug: "🐛", failure: "❌", example: "📋", quote: "💬", cite: "💬", abstract: "📄", summary: "📄", tldr: "📄", todo: "☑️", merksatz: "🧠", formel: "🧮", fach: "📚" };

  function render(text, o) {
    o = o || {};
    var zeilen = stripComments(text).split("\n"), out = [], i = 0;
    function istLeer(z) { return /^\s*$/.test(z); }
    function blockquote(linien) {
      var inhalt = linien.map(function (z) { return z.replace(/^\s*>\s?/, ""); });
      var m = /^\[!([\w-]+)\]([+-]?)\s*(.*)$/.exec(inhalt[0] || "");
      if (m) {
        var typ = m[1].toLowerCase(), fold = m[2], titel = m[3].trim(), icon = CALLOUT_ICONS[typ] || (typ.indexOf("fach") === 0 ? "📚" : "📝");
        var klasse = "callout c-" + esc(typ.replace(/[^\w-]/g, "")) + (typ.indexOf("fach-") === 0 ? " c-fach" : "");
        var body = render(inhalt.slice(1).join("\n"), o);
        var kopf = '<span class="callout-icon">' + icon + "</span>" + inline(titel || typ.charAt(0).toUpperCase() + typ.slice(1), o);
        if (fold) return '<details class="' + klasse + '"' + (fold === "+" ? " open" : "") + "><summary>" + kopf + '</summary><div class="callout-inhalt">' + body + "</div></details>";
        return '<div class="' + klasse + '"><div class="callout-titel">' + kopf + '</div><div class="callout-inhalt">' + body + "</div></div>";
      }
      return "<blockquote>" + render(inhalt.join("\n"), o) + "</blockquote>";
    }
    function liste(start) {
      // Collects a list starting at zeilen[start]; nested by indentation.
      var ersteEinzug = zeilen[start].match(/^(\s*)/)[1].length, geordnet = /^\s*\d+[.)]\s/.test(zeilen[start]), startNr = geordnet ? parseInt(zeilen[start], 10) : 1;
      var items = [], j = start;
      while (j < zeilen.length) {
        var z = zeilen[j];
        if (istLeer(z)) {
          var folgt = j + 1 < zeilen.length ? /^(\s*)([-*+•]|\d+[.)])\s/.exec(zeilen[j + 1]) : null;
          if (folgt && folgt[1].length >= ersteEinzug && (folgt[1].length > ersteEinzug || /\d/.test(folgt[2]) === geordnet)) { j++; continue; }
          break;
        }
        var einzug = z.match(/^(\s*)/)[1].length;
        var mi = /^\s*([-*+•]|\d+[.)])\s+(.*)$/.exec(z);
        if (mi && einzug === ersteEinzug && /\d/.test(mi[1]) !== geordnet) break;
        if (mi && einzug === ersteEinzug) { items.push({ text: mi[2], kinder: [] }); j++; continue; }
        if (einzug > ersteEinzug && items.length) { items[items.length - 1].kinder.push(z); j++; continue; }
        break;
      }
      var h = geordnet ? (startNr > 1 ? '<ol start="' + startNr + '">' : "<ol>") : "<ul>";
      items.forEach(function (it) {
        var task = /^\[([ xX])\]\s+(.*)$/.exec(it.text), inner;
        if (task) inner = '<input type="checkbox" disabled' + (task[1] !== " " ? " checked" : "") + "> " + (task[1] !== " " ? "<s>" + inline(task[2], o) + "</s>" : inline(task[2], o));
        else inner = inline(it.text, o);
        var kinder = it.kinder.length ? render(it.kinder.map(function (k) { return k.slice(Math.min(k.match(/^(\s*)/)[1].length, ersteEinzug + 2)); }).join("\n"), o) : "";
        h += "<li" + (task ? ' class="aufgabe"' : "") + ">" + inner + kinder + "</li>";
      });
      return { html: h + (geordnet ? "</ol>" : "</ul>"), ende: j };
    }
    while (i < zeilen.length) {
      var z = zeilen[i];
      if (istLeer(z)) { i++; continue; }
      var fence = /^\s*(```+|~~~+)\s*(\w*)/.exec(z);
      if (fence) {
        var code = []; i++;
        while (i < zeilen.length && zeilen[i].trim().indexOf(fence[1]) !== 0) { code.push(zeilen[i]); i++; }
        i++;
        if (fence[2] === "math" || fence[2] === "latex") out.push(tex(code.join("\n"), true));
        else out.push("<pre><code" + (fence[2] ? ' class="lang-' + esc(fence[2]) + '"' : "") + ">" + esc(code.join("\n")) + "</code></pre>");
        continue;
      }
      if (/^\s*\$\$/.test(z)) {
        var mathe = [], single = /^\s*\$\$([\s\S]*?)\$\$\s*$/.exec(z);
        if (single && single[1].trim()) { out.push(tex(single[1], true)); i++; continue; }
        mathe.push(z.replace(/^\s*\$\$/, "")); i++;
        while (i < zeilen.length && zeilen[i].indexOf("$$") < 0) { mathe.push(zeilen[i]); i++; }
        if (i < zeilen.length) { mathe.push(zeilen[i].slice(0, zeilen[i].indexOf("$$"))); i++; }
        out.push(tex(mathe.join("\n"), true));
        continue;
      }
      var hm = /^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/.exec(z);
      if (hm) { var lvl = hm[1].length; out.push("<h" + lvl + ' id="' + esc(anker(hm[2])) + '">' + inline(hm[2], o) + "</h" + lvl + ">"); i++; continue; }
      if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(z)) { out.push("<hr>"); i++; continue; }
      if (/^\s*>/.test(z)) {
        var bq = [];
        while (i < zeilen.length && /^\s*>/.test(zeilen[i])) { bq.push(zeilen[i]); i++; }
        out.push(blockquote(bq));
        continue;
      }
      if (/^\s*\|/.test(z) || (i + 1 < zeilen.length && /^\s*\|?\s*:?-{2,}/.test(zeilen[i + 1]) && z.indexOf("|") >= 0)) {
        var tab = [];
        while (i < zeilen.length && !istLeer(zeilen[i]) && zeilen[i].indexOf("|") >= 0) { tab.push(zeilen[i]); i++; }
        var trenner = tab.length > 1 && /^\s*\|?\s*:?-{1,}:?\s*(\|\s*:?-{1,}:?\s*)*\|?\s*$/.test(tab[1]);
        var ausr = trenner ? splitRow(tab[1]).map(function (c) { return /^:-+:$/.test(c) ? "center" : /-+:$/.test(c) ? "right" : ""; }) : [];
        var h = "<table>";
        tab.forEach(function (r, n) {
          if (trenner && n === 1) return;
          var tag = trenner && n === 0 ? "th" : "td";
          h += "<tr>" + splitRow(r).map(function (c, ci) { return "<" + tag + (ausr[ci] ? ' style="text-align:' + ausr[ci] + '"' : "") + ">" + inline(c, o) + "</" + tag + ">"; }).join("") + "</tr>";
        });
        out.push(h + "</table>");
        continue;
      }
      if (/^\s*([-*+•]|\d+[.)])\s+\S/.test(z)) { var l = liste(i); out.push(l.html); i = l.ende; continue; }
      var p = [];
      while (i < zeilen.length && !istLeer(zeilen[i]) && !/^\s*(```|~~~|\$\$|#{1,6}\s|>|([-*+•]|\d+[.)])\s+\S|\|)/.test(zeilen[i])) { p.push(zeilen[i]); i++; }
      if (p.length) out.push("<p>" + p.map(function (x) { return inline(x.replace(/\s{2,}$/, ""), o); }).join("<br>") + "</p>");
      else { out.push("<p>" + inline(z, o) + "</p>"); i++; }
    }
    return '<div class="md">' + out.join("") + "</div>";
  }
  function anker(text) {
    return "h-" + String(text).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").slice(0, 80);
  }

  window.FBMarkdown = { render: render, inline: inline, tex: tex, esc: esc, anker: anker, fractions: fractions };
})();
