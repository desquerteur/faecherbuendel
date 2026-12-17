// Private vocabulary is optional metadata on ordinary local lesson cards.
(function (FB) {
  "use strict";
  const K = FB.kern, esc = K.esc, app = document.getElementById("app");
  const selector = s => app.querySelector(s);
  const modes = {mix:"Gemischt", en:"Deutsch → Englisch", de:"Englisch → Deutsch", def:"Auf Englisch erklären"};
  const valid = a => Array.isArray(a) && a.length && a.every(s => typeof s === "string" && s.trim());
  function words(f) {
    return (f ? f.karten || [] : K.alleKarten()).filter(c => {
      const v = c.vocab;
      return v && valid(v.en) && valid(v.de) && typeof v.deck === "string" && v.deck;
    });
  }
  const hasDef = c => typeof c.vocab.definition === "string" && c.vocab.definition.trim();
  const key = c => c._fach + "~" + c.vocab.deck;
  const task = (c, mode) => ({c, mode, id:c.id + ":" + mode});
  const track = q => (K.stand.vocab || {})[q.id];
  const due = q => !track(q) || track(q).next <= K.heuteIso();
  const prompt = q => q.c.vocab[q.mode === "en" ? "de" : "en"][0];
  const target = q => q.mode === "def" ? q.c.vocab.definition : q.c.vocab[q.mode][0];
  const normalize = s => s.normalize("NFC").toLowerCase().trim().replace(/[-‐‑–]/g," ")
    .replace(/[.,!?;:…]+$/u,"").replace(/\s+/g," ").trim().replace(/ß/g,"ss");
  function matches(q, input) {
    if (q.mode === "def" || !input.trim()) return false;
    const clean = s => normalize(s).replace(q.mode === "en" ? /^(a|an|the) / : /^(der|die|das) /,"");
    const s = clean(input).replace(/\bsth\.?$/,"something").replace(/\betw\.(?= |$)/,"etwas");
    return q.c.vocab[q.mode].some(a => clean(a) === s ||
      (q.mode === "en" && a.startsWith("to ") && clean(a.slice(3)) === s));
  }
  function booklet(cards) {
    if (!FB.lokal?.token || new Set(cards.map(key)).size !== 1) return "";
    const path = cards.map(c => c.vocab.booklet).find(v => typeof v === "string" && /[.]pdf$/i.test(v));
    return path ? '<p><a class="knopf klein" target="_blank" rel="noreferrer" href="' +
      esc(FB.lokal.rawUrl(path)) + '">Vokabelheft (PDF)</a></p>' : "";
  }
  FB.vocabLink = function (f) {
    const all = words(f);
    if (!all.length) return "";
    const count = all.filter(hasDef).length;
    const n = all.reduce((n,c) => n + ["en","de","def"].filter(d =>
      (d !== "def" || hasDef(c)) && track(task(c,d)) && due(task(c,d))).length, 0);
    return '<article class="plan-item voc-link"><div class="plan-icon" aria-hidden="true">Aa</div>' +
      '<div class="plan-text"><b>Vokabeltest</b><span>' + all.length + ' Begriffe · beide Richtungen' +
      (count ? ' · ' + count + ' Erklärungen' : '') + (n ? ' · ' + n + ' fällig' : '') +
      '</span></div><a class="knopf primaer klein" href="#vokabeln-' + encodeURIComponent(key(all[0])) + '">Vokabeln üben</a></article>' + (f ? booklet(all) : '');
  };
  let round, prefs = {mode:"mix", size:10, kind:"practice", filter:"all"};
  function priority(q) {
    return !track(q) ? "1" : (due(q) ? "0" : "2") + track(q).next;
  }
  function order(list) {
    return K.mische(list).sort((a,b) => priority(a).localeCompare(priority(b)));
  }
  function selectTasks(cards) {
    const eligible = q => prefs.filter === "all" || (prefs.filter === "due" ? track(q) && due(q) : track(q)?.miss);
    const pool = dir => cards.filter(c => dir !== "def" || hasDef(c)).map(c => task(c,dir)).filter(eligible);
    if (prefs.mode !== "mix") return order(pool(prefs.mode)).slice(0,prefs.size);
    // One translation per word, plus a spaced explanation for key terms.
    const defs = order(pool("def"));
    const pairs = K.mische(cards).map((c,i) => {
      const choices = (i%2 ? ["de","en"] : ["en","de"]).map(d => task(c,d)).filter(eligible);
      return choices.sort((a,b) => priority(a).localeCompare(priority(b)))[0];
    }).filter(Boolean);
    const translations = order(pairs);
    const limit = Math.min(prefs.size, defs.length + translations.length);
    const n = Math.min(defs.length, Math.max(limit - translations.length, Math.round(limit/5)));
    const chosen = defs.slice(0,n);
    const ids = new Set(chosen.map(q => q.c.id));
    const unique = translations.filter(q => !ids.has(q.c.id));
    const both = translations.filter(q => ids.has(q.c.id));
    const pick = unique.concat(both).slice(0,limit-n);
    // Keep an explanation and its corresponding translation apart in a full round.
    const repeat = pick.filter(q => ids.has(q.c.id));
    const rest = pick.filter(q => !ids.has(q.c.id));
    if (!repeat.length) return K.mische(pick.concat(chosen));
    const sequence = new Map(repeat.map((q,i) => [q.c.id,i]));
    return repeat.concat(rest,chosen.sort((a,b)=>(sequence.get(a.c.id)??-1)-(sequence.get(b.c.id)??-1)));
  }
  function setup(id) {
    const all = words(), decks = new Map(all.map(c => [key(c),c.vocab.deck]));
    if (!decks.size) { app.innerHTML = '<p>Keine Vokabeln geladen. <a href="#lernen">Zum Lernen</a></p>'; return; }
    const deck = decks.has(id) ? id : key(all[0]);
    const cards = all.filter(c => key(c) === deck);
    const defs = cards.filter(hasDef).length;
    if (!defs && prefs.mode === "def") prefs.mode = "mix";
    const choices = (name,label,opts) => '<fieldset><legend>'+label+'</legend><div class="voc-row">'+
      Object.entries(opts).map(([v,t]) => '<button class="chip" data-pref="'+name+'" value="'+v+'" aria-pressed="'+
        (String(prefs[name])===v)+'">'+esc(t)+'</button>').join("")+'</div></fieldset>';
    const list = selectTasks(cards);
    const last = K.stand.vocabLast?.[deck];
    app.innerHTML = '<section class="voc"><div class="voc-kicker">Englisch · Vokabeltest</div><h1>'+esc(decks.get(deck))+'</h1>'+booklet(cards)+
      (decks.size>1 ? '<label>Wortliste <select id="voc-deck">'+Array.from(decks,([k,t]) => '<option value="'+esc(k)+'"'+(k===deck?' selected':'')+'>'+esc(t)+'</option>').join("")+'</select></label>' : '')+
      '<p class="unter">'+cards.length+' Begriffe'+(defs?' · '+defs+' Erklärungen auf Englisch':'')+
      (last ? ' · Zuletzt: '+esc(last.score)+'/'+esc(last.total)+' im ersten Versuch' : '')+'</p>'+
      '<div class="box">'+choices("kind","Rückmeldung",{practice:"Üben · sofort",test:"Test · erst am Ende"})+
      choices("mode","Aufgabe",defs?modes:{mix:"Gemischt",en:modes.en,de:modes.de})+
      choices("filter","Auswahl",{all:"Alle Begriffe",due:"Heute fällig",miss:"Meine Fehler"})+
      choices("size","Rundenlänge",{5:"5",10:"10",20:"20",99999:"Alle"})+
      '<p id="voc-help">'+(prefs.mode==="mix"?'Beide Richtungen'+(defs?' und kurze Erklärungen':'')+'. ':prefs.mode==="def"?'Formuliere selbst und vergleiche die Kernaussagen. ':'')+
      (prefs.kind==="test"?'Die Lösungen bleiben bis zur Auswertung verdeckt.':'Tippe deine Antwort. Am Ende kannst du unsichere Karten gezielt wiederholen.')+'</p>'+
      (list.length?'<button class="knopf primaer" id="voc-go" aria-describedby="voc-help">'+list.length+' '+(list.length===1?'Aufgabe':'Aufgaben')+' starten →</button>':'<p role="status">Für diese Auswahl ist nichts offen. Wähle „Alle Begriffe“.</p>')+
      '</div><a href="#fach-'+esc(cards[0]._fach)+'">Zurück zum Fach</a></section>';
    selector("#voc-deck")?.addEventListener("change",e=>{location.hash="vokabeln-"+encodeURIComponent(e.target.value);});
    app.querySelectorAll("[data-pref]").forEach(b=>b.onclick=()=>{
      const k=b.dataset.pref;
      prefs[k]=k==="size"?Number(b.value):b.value;
      setup(deck);
      selector('[data-pref="'+k+'"][aria-pressed="true"]').focus({preventScroll:true});
    });
    selector("#voc-go")?.addEventListener("click",()=>begin(deck,list,prefs.kind==="test"));
  }
  FB.seite("vokabeln", id => {
    if (round && (!id || id === round.deck) && selector("#voc-active")) return;
    round=null;
    setup(id);
  });
  function begin(deck,list,test,repeat=false) {
    round={deck,list,test,repeat,answers:[],results:[],pos:0};
    ask();
  }
  function frame(q,review,body) {
    const r=round, total=r.list.length;
    app.innerHTML='<section class="voc" id="voc-active"><div class="voc-row voc-top"><strong>'+
      (review?'Auswertung':r.repeat?'Fehlerrunde':r.test?'Test':'Übung')+' · '+(r.pos+1)+' / '+total+
      '</strong><button class="chip" id="voc-exit">Beenden</button></div>'+
      '<progress aria-label="Fortschritt" value="'+(r.pos+Number(review))+'" max="'+total+'"></progress>'+
      '<article class="box"><div class="voc-kicker">'+modes[q.mode]+'</div><h1 id="voc-question" lang="'+(q.mode==="en"?"de":"en")+'">'+esc(prompt(q))+'</h1>'+body+'</article></section>';
    selector("#voc-exit").onclick=()=>{
      K.rueckfrage(selector(".voc-top"), "Nur bereits bewertete Antworten bleiben gespeichert.", "Runde beenden", () => {round=null;setup(r.deck);});
    };
    window.scrollTo(0,0);
  }
  function ask() {
    const r=round,q=r.list[r.pos], explain=q.mode==="def";
    frame(q,false,'<form><label for="voc-input">'+(explain?'Explain this term in your own words.':'Deine Übersetzung')+'</label>'+
      (explain?'<textarea rows="3"':'<input type="text"')+
      ' id="voc-input" aria-describedby="voc-question" lang="'+(q.mode==="de"?'de':'en')+'" spellcheck="false" autocorrect="off" autocomplete="off" autocapitalize="off" maxlength="600">'+
      (explain?'</textarea>':'')+'<div class="voc-row"><button type="submit" class="knopf primaer">'+
      (r.test?(r.pos+1===r.list.length?'Auswerten':'Weiter →'):'Prüfen')+'</button><button type="button" class="knopf" id="voc-skip">Weiß ich nicht</button></div></form>');
    const input=selector("#voc-input");
    input.focus({preventScroll:true});
    selector("form").onsubmit=e=>{e.preventDefault(); if(input.value.trim()) submit(input.value.trim()); else input.focus();};
    selector("#voc-skip").onclick=()=>submit("");
  }
  function submit(value) {
    const r=round;
    r.answers.push(value);
    if (r.test && ++r.pos<r.list.length) return ask();
    if (r.test) r.pos=0;
    review();
  }
  function review() {
    const r=round,q=r.list[r.pos], v=q.c.vocab, a=r.answers[r.pos], ok=matches(q,a), def=q.mode==="def";
    const label=!a?"Ausgelassen":def?"Vergleiche die Kernaussagen":ok?"✓ Richtig":"Andere Antwort";
    const rating=(n,t,primary)=>'<button data-mark="'+n+'" class="knopf'+(primary?' primaer':'')+'">'+t+'</button>';
    frame(q,true,'<div class="voc-compare '+(ok?'voc-ok':'')+'"><strong>'+label+'</strong><p>Deine Antwort: '+esc(a||"–")+
      '</p><b lang="'+(q.mode==="de"?"de":"en")+'">'+esc(target(q))+'</b>'+
      (def && v.criteria?'<p>Check: '+esc(v.criteria)+'</p>':'')+'</div>'+
      '<p lang="en">'+esc(v.example)+'</p>'+
      (!def && v.definition?'<details><summary>Auf Englisch erklärt</summary><p lang="en">'+esc(v.definition)+'</p></details>':'')+
      (a && def?'<p>Bewerte den Inhalt, nicht den genauen Wortlaut.</p>':'')+
      (a && !def && !ok?'<p>Passt dein Ausdruck im Beispielsatz? Nur dann als eigene Variante werten.</p>':'')+
      '<div class="voc-row">'+rating(0,"Nochmal",!a||(!ok&&!def))+
      (a?rating(1,"Unsicher",false)+rating(2,ok?"Gewusst ✓":def?"Inhalt stimmt":"Meine Variante stimmt",ok):"")+'</div>');
    app.querySelectorAll("[data-mark]").forEach(b=>b.onclick=()=>grade(Number(b.dataset.mark)));
    (selector(".voc-row .primaer") || selector("[data-mark]")).focus({preventScroll:true});
  }
  function grade(mark) {
    const r=round,q=r.list[r.pos], old=track(q), today=K.heuteIso();
    const store=K.stand.vocab ||= {};
    // Repeating immediately is not evidence of long-term recall.
    const level=mark===0?0:mark===1?1:Math.min(5,(old?.level||0)+(old?.next>today?0:1));
    const next = mark===2 && old?.next>today ? old.next : K.datumPlus([0,1,3,7,16,30][level]);
    store[q.id]={day:today,next,level,miss:mark<2};
    K.registriere();
    K.zaehleAntwort(q.c,mark===2);
    if (!r.repeat && old?.day!==today) K.xpGeben(mark===2?K.XP.gewusst:mark===1?K.XP.teilweise:0);
    if (mark<2 || !K.stand.karten[q.c.id]?.faellig || K.stand.karten[q.c.id].faellig<=today) K.lernbewertung(q.c,mark);
    K.speichere();
    r.results.push(mark);
    if (++r.pos===r.list.length) return finish();
    if (r.test) review(); else ask();
  }
  function finish() {
    const r=round, missed=r.list.filter((q,i)=>r.results[i]<2), score=r.list.length-missed.length;
    if (!r.repeat) {
      (K.stand.vocabLast ||= {})[r.deck]={score,total:r.list.length};
      K.speichere();
    }
    app.innerHTML='<section class="voc"><div class="voc-kicker">'+(r.repeat?'Fehlerrunde':'Erster Versuch')+'</div><h1>'+score+' von '+r.list.length+' sicher</h1>'+
      '<p class="unter">'+(missed.length?missed.length+' noch unsicher oder offen.':'Alle geschafft. Die nächste Wiederholung wird automatisch eingeplant.')+'</p>'+
      '<div class="voc-row">'+(missed.length?'<button id="voc-repeat" class="knopf primaer">Nur Fehler üben · '+missed.length+'</button>':'')+
      '<button class="knopf" id="voc-back">Neue Runde</button></div><div class="box"><h2>Deine Antworten</h2>'+
      r.list.map((q,i)=>'<div class="voc-result"><strong>'+['↻ Nochmal','~ Unsicher','✓ Sicher'][r.results[i]]+' · '+esc(prompt(q))+
      '</strong><p>'+esc(r.answers[i]||'–')+' → '+esc(target(q))+'</p></div>').join("")+'</div></section>';
    selector("#voc-back").onclick=()=>{round=null;setup(r.deck);};
    if (missed.length) selector("#voc-repeat").onclick=()=>begin(r.deck,K.mische(missed),false,true);
    window.scrollTo(0,0);
  }
})(window.FB);
