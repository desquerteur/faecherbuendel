// Exam schedules are private records. Do not mix their completion with subject-wide XP.
(function (FB) {
  "use strict";
  const K=FB.kern, L=FB.lokal, esc=K.esc, app=document.querySelector("#app");
  const by = id => app.querySelector("#sp-"+id);
  const plans = () => L.plans || [];
  const copy = v => JSON.parse(JSON.stringify(v));
  const day = d => new Date(d+"T12:00:00");
  const pretty = d => day(d).toLocaleDateString("de-AT",{weekday:"short",day:"2-digit",month:"2-digit"});
  const distance = (a,b) => Math.round((day(b)-day(a))/86400000);
  const until = d => {
    const n=distance(K.heuteIso(),d);
    return n<0?"Abgeschlossenes Datum":n===0?"Heute":n===1?"Morgen":"Noch "+n+" Tage";
  };
  const full = d => day(d).toLocaleDateString("de-AT",{day:"2-digit",month:"2-digit",year:"numeric"});
  const done = p => p.sessions.filter(s=>s.done).length;
  const option = (v,t,on) => '<option value="'+esc(v)+'"'+(on?" selected":"")+'>'+esc(t)+'</option>';
  const button = (id,title,primary=false) => '<button type="button" class="knopf'+(primary?' primaer':'')+'" id="sp-'+id+'">'+esc(title)+'</button>';
  const link = (href,label) => '<a class="knopf klein" href="#lernplan'+(href?'-'+esc(href):'')+'">'+esc(label)+'</a>';
  const subject = p => FB.faecher.find(f=>f.name===p.subject);
  const roles={off:"Nicht verwenden",scope:"Prüfungsstoff begrenzen",practice:"Übungsaufgaben",explain:"Erklärungen",check:"Nur zur Kontrolle"};
  const actions={practice:"Neue Aufgaben",explain:"Schritt für Schritt erklären",check:"Meine Lösung prüfen",test:"Probetest ohne Lösungen",plan:"Lernreihenfolge empfehlen"};
  let filter=-1;
  function next(p) {return p.sessions.find(s=>!s.done);}
  function summary(p) {
    const s=next(p);
    return '<article class="plan-item sp-link"><div class="plan-icon" aria-hidden="true">✓</div><div class="plan-text"><b>'+esc(p.title)+'</b><span>'+
      esc(p.subject)+' · '+full(p.date)+' · '+done(p)+'/'+p.sessions.length+' erledigt</span>'+
      (s?'<span>'+pretty(s.day)+' · '+esc(s.title)+' · '+s.minutes+' min</span>':'<span>Alle Blöcke erledigt</span>')+
      '</div>'+link(p.id,"Lernplan öffnen")+'</article>';
  }
  FB.planLink = (f,home=false)=>{
    if (!L.plans) return "";
    const p=plans().find(p=>(!f||p.subject===f.name) && p.date>=K.heuteIso() && next(p));
    if(home) return p?summary(p):"";
    return (p?summary(p):"")+'<div class="sp-tools">'+link("","Alle Lernpläne")+link("neu"+(f?"~"+f.id:""),"+ Themenplan")+'</div>';
  };
  async function api(endpoint,value,ext) {
    const body=ext?value:JSON.stringify(value);
    const headers=ext?{"X-Ext":ext}:{"Content-Type":"application/json"};
    return (await L.api("/api/plans"+endpoint,{method:"POST",headers,body})).json();
  }
  async function persist(p) {
    const result=await api("",p);
    p.rev=result.rev;
    const i=plans().findIndex(t=>t.id===p.id);
    if(i<0) plans().push(p); else plans()[i]=p;
    plans().sort((a,b)=>a.date.localeCompare(b.date));
  }
  function page(html) {app.innerHTML='<section class="sp">'+html+'</section>';}
  function index() {
    page('<div class="sp-top"><h1>Lernpläne</h1>'+link("neu","+ Neuer Plan")+'</div><p class="unter">Ein Termin, ausgewählte Themen und ein eigener Fortschritt pro Prüfung.</p>'+
      (plans().map(summary).join("")||'<p>Noch kein Plan. Starte mit einem Thema.</p>'));
  }
  function create(fid) {
    page(link("","← Alle Pläne")+'<h1>Neuer Themenplan</h1><form class="box" id="sp-form">'+
      '<div class="sp-grid"><label>Fach<select id="sp-subject">'+FB.faecher.map(f=>option(f.id,f.name,f.id===fid)).join("")+'</select></label>'+
      '<label>Art<select id="sp-kind"><option>Test</option><option>Schularbeit</option><option>Prüfung</option><option>Thema</option></select></label></div>'+
      '<label>Titel<input id="sp-title" required maxlength="100" placeholder="z. B. Bruchgleichungen"></label>'+
      '<div class="sp-grid"><label>Termin<input type="date" id="sp-date" min="'+K.datumPlus(1)+'" value="'+K.datumPlus(14)+'" required></label>'+
      '<label>Minuten pro Block<input id="sp-duration" type="number" min="5" max="120" value="25" required></label></div>'+
      '<fieldset><legend>Themen aus dem Fach</legend><div class="sp-tools" id="sp-existing"></div></fieldset>'+
      '<label>Eigene Themen · eines pro Zeile<textarea id="sp-custom" rows="3" placeholder="z. B. Betrag auflösen"></textarea></label>'+
      '<p>Der Plan verteilt die Themen bis zum Vortag. Wenn Zeit bleibt, folgen Wiederholungen und eine Probe. Quellen kannst du danach zuordnen.</p>'+
      '<p role="status" id="sp-msg"></p><button class="knopf primaer">Plan erstellen</button></form>');
    function populate(){
      const names=K.themenVon(K.fachVon(by("subject").value));
      by("existing").innerHTML=names.map(n=>'<label class="sp-check"><input type="checkbox" value="'+esc(n)+'">'+esc(n)+'</label>').join("")||'Noch keine Karten. Eigene Themen unten ergänzen.';
    }
    by("subject").onchange=populate; populate();
    by("form").onsubmit=async ev=>{
      ev.preventDefault();
      const names=[...new Set([...by("existing").querySelectorAll(":checked")].map(x=>x.value)
        .concat(by("custom").value.split("\n")).map(n=>n.trim()).filter(Boolean))];
      const msg=by("msg"), btn=ev.submitter||by("form").querySelector("button");
      if(!names.length||names.length>60||names.some(n=>n.length>160)) {msg.textContent="Wähle 1 bis 60 Themen mit höchstens 160 Zeichen pro Thema.";return;}
      const p={id:crypto.randomUUID(),rev:0,subject:K.fachVon(by("subject").value).name,title:by("title").value.trim(),
        kind:by("kind").value,date:by("date").value,topics:names.map(name=>({name})),sessions:[],sources:[]};
      const n=distance(K.heuteIso(),p.date), ids=names.map((_,i)=>i), minutes=+by("duration").value;
      const steps=ids.map(i=>({title:names[i],topics:[i],action:"Ohne Hilfe erklären, zwei Aufgaben lösen und mit den Unterlagen vergleichen."}));
      if(n>steps.length+1) {
        for(let i=0;i<ids.length && steps.length<n-1;i+=3) steps.push({title:"Freier Abruf · "+(1+i/3),topics:ids.slice(i,i+3),action:"Je Thema eine Aufgabe ohne Vorlage lösen. Fehler korrigieren und den Grund notieren."});
      }
      if(n>steps.length) steps.push({title:"Probe & Fehlerkontrolle",topics:ids,action:"Mische die Themen. Erst ohne Hilfe lösen, danach kontrollieren und unsichere Stellen erneut bearbeiten."});
      p.sessions=steps.map((s,i)=>({...s,done:false,minutes,day:K.datumPlus(Math.floor(i*(n-1)/Math.max(1,steps.length-1)))}));
      btn.disabled=true;
      try{await persist(p);if(msg.isConnected)location.hash="lernplan-"+p.id;}
      catch(e){msg.textContent=e.message;btn.disabled=false;}
    };
  }
  function paper(p){
    const pages=[];
    function group(items,size,title,body,hint) {
      for(let i=0;i<items.length;i+=size){
        pages.push('<section class="sp-sheet"><header>'+esc(p.subject)+' &nbsp; / &nbsp; '+esc(p.kind)+' &nbsp; · &nbsp; '+full(p.date)+'</header><h1>'+title+'</h1>'+
          '<p>'+esc(hint)+'</p>'+items.slice(i,i+size).map((x,j)=>body(x,i+j)).join("")+
          '<footer>'+esc(p.title)+' &nbsp; · &nbsp; '+(pages.length+1)+'</footer></section>');
      }
    }
    group(p.sessions,11,"Dein Zeitplan",(s,i)=>'<div class="sp-print-row"><b>'+(s.done?"✓":"□")+' '+pretty(s.day)+'<br>'+s.minutes+' min</b><div><b>'+esc(s.title)+'</b> · Ziel '+s.topics.map(n=>n+1).join(", ")+
      '<br>'+esc(s.action)+'</div></div>',p.intro||"Nach dem Üben abhaken. Markiere, was du noch einmal ohne Hilfe lösen möchtest.");
    group(p.topics,5,"Lernziele & Kurzchecks",(t,i)=>'<article><b>'+(i+1)+' · '+esc(t.name)+'</b><br><em>'+esc(t.ref||"")+'</em><p>'+esc(t.goal||"")+'</p><strong>'+esc(t.question||"Notiere ein passendes Beispiel.")+'</strong></article>',
      "Zuerst selbst lösen. Schreib den ganzen Rechenweg auf ein eigenes Blatt. Die Kontrollen folgen getrennt.");
    const checks=p.topics.map((t,i)=>({...t,n:i+1})).filter(t=>t.answer);
    group(checks,10,"Kontrolle & Probe",t=>'<article><b>'+t.n+' · '+esc(t.name)+'</b><br>'+esc(t.answer)+'</article>',
      "Vergleiche erst nach dem Rechnen. Markiere die erste abweichende Zeile und löse die Aufgabe morgen neu.");
    return '<div class="sp-paper">'+pages.join("")+'</div>';
  }
  function detail(p,tab="schedule") {
    const f=subject(p), n=done(p), s=next(p);
    page('<div class="sp-top">'+link("","← Lernpläne")+button("print","Drucken / PDF")+'<span>'+esc(p.subject)+' · '+esc(p.kind)+'</span></div>'+
      '<header class="sp-hero" style="--fachfarbe:'+esc(f?.farbe||"var(--akzent)")+'"><div class="sp-top"><b>'+full(p.date)+'</b><b>'+until(p.date)+'</b></div><h1>'+esc(p.title)+'</h1>'+
      '<progress max="'+p.sessions.length+'" value="'+n+'" aria-label="Erledigte Lernblöcke"></progress>'+
      '<div class="sp-top"><span>'+n+' / '+p.sessions.length+' Blöcke erledigt</span><span>'+p.topics.length+' Lernziele</span></div></header>'+
      '<div class="sp-tools">'+Object.entries({schedule:"Zeitplan",topics:"Lernziele & Checks",sources:"Quellen & KI"}).map(([v,t])=>'<button class="chip" data-panel="'+v+'" aria-pressed="'+(v===tab)+'">'+t+'</button>').join("")+'</div><div id="sp-body"></div>'+paper(p));
    by("print").onclick=()=>window.print();
    app.querySelectorAll("[data-panel]").forEach(b=>b.onclick=()=>detail(p,b.dataset.panel));
    if(tab==="sources") return sources(p);
    if(tab==="topics") return goals(p);
    by("body").innerHTML=(s?'<div class="box sp-now"><strong>'+ (s.day===K.heuteIso()?"Heute":s.day<K.heuteIso()?"Noch offen":"Als Nächstes")+' · '+pretty(s.day)+' · '+s.minutes+' min</strong><h2>'+esc(s.title)+'</h2><p>'+esc(s.action)+'</p><div class="sp-tools">'+button("open","Zum Block",true)+button("check","Kurzcheck")+'</div></div>':'<p>Alle Lernblöcke erledigt. Wiederhole unsichere Aufgaben bei Bedarf.</p>')+
      (p.intro?'<p>'+esc(p.intro)+'</p>':'')+'<label>Thema filtern<select id="sp-filter">'+option(-1,"Alle Themen",filter===-1)+p.topics.map((t,i)=>option(i,t.name,i===filter)).join("")+'</select></label>'+
      '<div id="sp-sessions"></div><p id="sp-msg" role="status"></p>';
    function show(){
      by("sessions").innerHTML=p.sessions.map((a,i)=>filter>=0&&!a.topics.includes(filter)?"":'<article id="sp-row'+i+'" class="sp-row '+(a.done?"sp-done":a===s?"sp-next":"")+'">'+
        '<input type="checkbox" aria-label="'+esc(a.title)+' erledigt" data-index="'+i+'" '+(a.done?'checked':'')+'>'+
        '<details '+(a===s?"open":"")+'><summary><span>'+pretty(a.day)+' · '+a.minutes+' min</span><b>'+esc(a.title)+'</b></summary>'+
        '<p>'+esc(a.action)+'</p>'+a.topics.map(j=>'<button class="chip" data-goal="'+j+'">'+esc(p.topics[j].name)+'</button>').join(" ")+
        '<label>Verschieben<input type="date" data-move="'+i+'" value="'+a.day+'" max="'+p.date+'"></label></details></article>').join("");
      by("sessions").querySelectorAll("[data-goal]").forEach(b=>b.onclick=()=>jump(p,+b.dataset.goal));
      by("sessions").querySelectorAll("input").forEach(input=>input.onchange=async()=>{
        const draft=copy(p), i=+(input.dataset.index??input.dataset.move), a=draft.sessions[i];
        if(input.type==="checkbox")a.done=input.checked;
        else {if(!input.value||!input.validity.valid){input.value=a.day;return;} a.day=input.value;draft.sessions.sort((a,b)=>a.day.localeCompare(b.day));}
        const root=by("sessions"); root.inert=true;
        try{await persist(draft);if(root.isConnected){detail(draft);by("row"+draft.sessions.indexOf(a))?.querySelector("input").focus({preventScroll:true});}}
        catch(e){if(root.isConnected){root.inert=false;show();by("msg").textContent=e.message;K.melde(e.message);}}
      });
    }
    by("filter").onchange=()=>{filter=+by("filter").value;show();};show();
    if(s){
      by("open").onclick=()=>{filter=-1;by("filter").value="-1";show();by("row"+p.sessions.indexOf(s)).scrollIntoView({block:"center"});};
      by("check").onclick=()=>jump(p,s.topics[0]);
    }
  }
  function jump(p,i){
    detail(p,"topics");
    const el=by("goal"+i);el.open=true;el.scrollIntoView({block:"start"});
  }
  function goals(p){
    by("body").innerHTML='<p>Erst ohne Hilfe lösen, dann die Kontrolle öffnen.</p>'+p.topics.map((t,i)=>{
      const blocks=p.sessions.filter(s=>s.topics.includes(i));
      return '<details class="box" id="sp-goal'+i+'"><summary><b>'+(i+1)+' · '+esc(t.name)+'</b> · '+blocks.filter(s=>s.done).length+'/'+blocks.length+' Blöcke</summary>'+
        '<p>'+esc(t.ref||"")+'</p><div>'+esc(t.goal||"Erkläre die Grundidee ohne Unterlagen und löse zwei passende Aufgaben.")+'</div>'+
        (t.question?'<h3>Kurzcheck</h3><div>'+esc(t.question)+'</div><details class="sp-answer"><summary>Lösung & Probe</summary>'+esc(t.answer)+'</details>':'')+
        '<div class="sp-tools"><button class="knopf klein" data-ai="'+i+'">Mit Quellen üben</button><button class="knopf klein" data-days="'+i+'">Termine zeigen</button></div></details>';
    }).join("");
    app.querySelectorAll("[data-ai]").forEach(b=>b.onclick=()=>{detail(p,"sources");by("topic").value=b.dataset.ai;by("topic").focus();});
    app.querySelectorAll("[data-days]").forEach(b=>b.onclick=()=>{filter=+b.dataset.days;detail(p);by("filter").scrollIntoView({block:"center"});});
  }
  function sources(p){
    let working=copy(p);
    const f=subject(p);
    const lessons=(L.stoff?.faecher||[]).find(x=>x.id===f?.id)?.stunden||[];
    const opts=obj=>Object.entries(obj).map(([v,t])=>option(v,t,false)).join("");
    by("body").innerHTML='<div class="box"><h2>Welche Quellen darf die KI nutzen?</h2>'+
      '<p>Wähle die Rolle je Auszug. „Nicht verwenden“ bleibt draußen. Kontrolllösungen gehen nur bei „Meine Lösung prüfen“ mit. Die Vorschau zeigt den genauen Auftrag.</p>'+
      '<div id="sp-list"></div><div class="sp-tools">'+button("add","+ Text einfügen")+'<label class="knopf">Datei einlesen<input type="file" id="sp-file" class="sp-file" accept=".pdf,.txt,.md,.docx,.pptx"></label></div>'+
      '<p>PDF mit Text, DOCX, PPTX, TXT oder Markdown · bis 12 MB. Nur der Textauszug wird lokal gespeichert.</p>'+
      (lessons.length?'<label>Aus dem Fach übernehmen<select id="sp-lesson"><option value="">Stunde wählen …</option>'+lessons.map((t,i)=>option(i,t.titel,false)).join("")+'</select></label>':'')+
      '<div class="sp-tools">'+button("save","Quellen speichern")+'<span id="sp-saved" role="status"></span></div></div>'+
      '<div class="box"><h2>Was soll die KI tun?</h2><label>Thema<select id="sp-topic">'+option(-1,"Alle Plan-Themen",true)+p.topics.map((t,i)=>option(i,t.name,false)).join("")+'</select></label>'+
      '<label>Auftrag<select id="sp-mode">'+opts(actions)+'</select></label><label>Eigene Anweisung oder Rechnung<textarea id="sp-note" rows="3" maxlength="3000" placeholder="z. B. Erst einen Hinweis geben, noch nicht lösen."></textarea></label>'+
      '<p>Vorschau lokal erstellen. Sie speichert keine Änderungen und sendet nichts an eine KI.</p>'+button("preview","Vorschau erstellen",true)+
      '<p id="sp-msg" role="status"></p><div id="sp-preview-box"></div></div>';
    const root=by("body"), list=by("list"), status=by("saved"), msg=by("msg"), box=by("preview-box");
    let epoch=0;
    function invalidate(){epoch++;box.replaceChildren();msg.textContent="";}
    function changed(){invalidate();status.textContent="Ungespeicherte Quellen";}
    function draw(){
      list.innerHTML=working.sources.map((s,i)=>'<div class="sp-source"><b>['+(i+1)+'] '+esc(s.name)+'</b>'+
        '<select aria-label="Rolle Quelle '+(i+1)+'">'+Object.entries(roles).map(([k,t])=>option(k,t,s.role===k)).join("")+'</select>'+
        '<details><summary>Auszug bearbeiten</summary><label>Name<input maxlength="240" value="'+esc(s.name)+'"></label>'+
        '<label>Verwendeter Text<textarea rows="6" maxlength="60000">'+esc(s.text)+'</textarea></label>'+
        button("remove"+i,"Aus Plan entfernen")+'</details></div>').join("")||'<p>Noch keine Quellen. Eine Datei wählen oder Text einfügen.</p>';
      list.querySelectorAll(".sp-source").forEach((el,i)=>{
        const src=working.sources[i];
        el.querySelector("select").onchange=e=>{src.role=e.target.value;changed();};
        el.querySelector("input").oninput=e=>{src.name=e.target.value;el.querySelector("b").textContent="["+(i+1)+"] "+src.name;changed();};
        el.querySelector("textarea").oninput=e=>{src.text=e.target.value;changed();};
        by("remove"+i).onclick=()=>{working.sources.splice(i,1);draw();changed();};
      });
    }
    function add(name,text){
      if(working.sources.length>=20){status.textContent="Höchstens 20 Quellen.";return;}
      if(text.length>60000){status.textContent="Bitte einen kürzeren Auszug einfügen.";return;}
      working.sources.push({name,text,role:"off"});draw();changed();
      const last=list.lastElementChild; last.querySelector("details").open=true;
      last.querySelector(text?"select":"textarea").focus();
    }
    draw();
    by("add").onclick=()=>add("Eigene Notizen","");
    if(by("lesson"))by("lesson").onchange=e=>{
      if(e.target.value==="")return;
      const t=lessons[+e.target.value];add(t.titel,t.zusammenfassung||t.themen.map(t=>t.erklaerung).join("\n"));e.target.value="";
    };
    by("file").onchange=async e=>{
      const file=e.target.files[0];if(!file)return;
      e.target.value="";status.textContent="Lese lokal …";invalidate();
      try{
        const data=await api("/text",file,"."+file.name.split(".").pop().toLowerCase());
        if(root.isConnected)add(file.name,data.text);
      }catch(err){status.textContent=err.message;}
    };
    by("save").onclick=async e=>{
      const snapshot=copy(working);e.target.disabled=true;list.inert=true;
      try{
        await persist(snapshot);
        working.rev=snapshot.rev;
        p.rev=snapshot.rev;p.sources=copy(snapshot.sources);
        status.textContent=JSON.stringify(working.sources)===JSON.stringify(snapshot.sources)?"Lokal gespeichert ✓":"Ungespeicherte Quellen";
      }catch(err){status.textContent=err.message;}
      finally{e.target.disabled=false;list.inert=false;}
    };
    ["note","topic","mode"].forEach(id=>by(id).oninput=invalidate);
    by("preview").onclick=async()=>{
      invalidate(); const request=epoch;
      const payload={plan:copy(working),topic:+by("topic").value,mode:by("mode").value,note:by("note").value};
      msg.textContent="Prüfe Auswahl …";
      try{
        const result=await api("/preview",payload);
        if(!root.isConnected||request!==epoch)return;
        msg.textContent="";
        box.innerHTML='<h3>'+esc(result.provider)+' · '+esc(result.model||"Kein Modell ausgewählt")+'</h3>'+
          '<pre tabindex="0">'+esc(result.prompt)+'</pre>'+
          (result.cloud?'<label class="sp-check"><input type="checkbox" id="sp-consent">Diese Vorschau einmal an '+esc(result.provider)+' senden. Es können Kosten entstehen.</label>':'<p>Lokales Modell · kein Cloud-Versand.</p>')+
          '<div class="sp-tools">'+button("copy","Auftrag kopieren")+button("send",result.cloud?"An Cloud-KI senden":"Lokale KI starten",true)+'</div><div id="sp-output" role="status"></div>';
        const send=by("send"),out=by("output");
        by("copy").onclick=async()=>{try{await navigator.clipboard.writeText(result.prompt);K.melde("Auftrag kopiert.");}catch{K.melde("Text in der Vorschau markieren und kopieren.");}};
        if(result.cloud){send.disabled=true;by("consent").onchange=e=>{send.disabled=!e.target.checked;};}
        send.onclick=async()=>{
          const consent=!!by("consent")?.checked;
          if(by("consent")){by("consent").disabled=true;by("consent").checked=false;}
          send.disabled=true;out.textContent="Antwort wird erstellt …";
          try{const a=await api("/ask",{...payload,tag:result.tag,consent});out.textContent=a.answer;}
          catch(err){out.textContent=err.message;}
          finally{if(root.isConnected&&request===epoch){if(result.cloud)by("consent").disabled=false;else send.disabled=false;}}
        };
      }catch(err){if(request===epoch)msg.textContent=err.message;}
    };
  }
  FB.seite("lernplan",id=>{
    filter=-1;
    if(!L.plans){page('<p>Für Lernpläne brauchst du den lokalen Server. Öffne die Fächerbündel-App. Wenn sie bereits läuft, warte kurz oder lade neu.</p>');return;}
    if(id==="neu"||id?.startsWith("neu~")) return create(id.split("~")[1]);
    const p=plans().find(p=>p.id===id);
    if(p) detail(p);else index();
  });
})(window.FB);
