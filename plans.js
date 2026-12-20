// Exam schedules are private records. Do not mix their completion with subject-wide XP.
(function (FB) {
  "use strict";
  const K=FB.kern, L=FB.lokal, esc=K.esc, app=document.querySelector("#app");
  const math=window.FBMarkdown.fractions;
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
  // Three authored levels per topic. Keep drafts and self-ratings out of timed scores.
  const levels=["Basis","Mittel","Prüfungsniveau"];
  function hasCheck(p){
    return p.topics.length>0 && p.topics.every(t=>Array.isArray(t.examCheck) &&
      t.examCheck.length===3 && t.examCheck.every(row=>Array.isArray(row) &&
        row.length===4 && row.every(v=>typeof v==="string" && v.trim())));
  }
  const checkLink=p=>hasCheck(p)?link("check~"+p.id,"Prüfungscheck"):"";
  function examCheck(id){
    const [,pid,mode,num]=id.split("~"), p=plans().find(t=>t.id===pid);
    if(!p||!hasCheck(p))return index();
    const base="check~"+p.id;
    const route=(i,answer=false)=>base+(answer?"~key~":"~work~")+i;
    const storage="fb.check.1."+p.id;
    let data;
    try{
      data=JSON.parse(localStorage.getItem(storage)??"{}");
      if(!data||typeof data!=="object"||Array.isArray(data))throw Error();
    }catch{
      page("<p>Prüfungscheck nicht lesbar. Keine Daten überschrieben.</p>"+link(p.id,"Lernplan"));
      return;
    }
    const rows=p.topics.map(t=>t.examCheck.map(([q,a,ref,hint])=>{
      const key=JSON.stringify([t.name,q]);
      const record=data[key]||{};
      return {q,a,ref,hint,key,work:typeof record.work==="string"?record.work:"",
        mark:["yes","no"].includes(record.mark)?record.mark:""};
    }));
    const total=rows.flat().length, marked=rows.flat().filter(r=>r.mark).length;
    const nav='<div class="sp-tools">'+link(p.id,"← Lernplan")+link("blocks~"+pid,"Übungsblöcke")+'</div>';
    const i=Number(num), answers=mode==="key";
    if(!Number.isInteger(i)||!rows[i]||(!answers&&mode!=="work")){
      const first=rows.findIndex(group=>group.some(r=>!r.mark));
      const weak=rows.findIndex(group=>group.some(r=>r.mark==="no"));
      const target=first>=0?first:weak;
      page(nav+'<div class="sp-hero"><h1>Prüfungscheck</h1><b>'+esc(p.title)+'</b>'+
        '<p>Rechne pro Thema drei Aufgaben ohne Hilfe. Vergleiche danach deine Schritte auf der Lösungsseite und markiere jede Aufgabe selbst.</p>'+
        '<progress aria-label="Kontrolliert" max="'+total+'" value="'+marked+'"></progress>'+
        '<div class="sp-top"><b>'+marked+' von '+total+' kontrolliert · '+rows.flat().filter(r=>r.mark==="yes").length+' richtig</b>'+
        (target>=0?link(route(target),first>=0?(marked?"Weiter":"Starten")+" · "+(target+1):"Fehler üben"):"Alle richtig")+
        '</div></div><p>1 Basis · 2 Mittel · 3 Prüfungsniveau &nbsp; | &nbsp; – offen · ✓ richtig · ✗ falsch</p>'+
        '<table class="check-grid"><thead><tr><th scope="col">Thema</th><th scope="col">1</th><th scope="col">2</th><th scope="col">3</th><th scope="col">Weiter üben</th></tr></thead><tbody>'+
        rows.map((group,k)=>{
          const wrong=group.filter(r=>r.mark==="no"),open=group.some(r=>!r.mark);
          return '<tr><th scope="row">'+link(route(k),(k+1)+". "+p.topics[k].name)+'</th>'+
            group.map(r=>'<td class="check-'+r.mark+'">'+({yes:"✓",no:"✗"}[r.mark]||"–")+'</td>').join("")+
            '<td>'+(wrong.length?wrong.map(r=>esc(r.hint)).join(" · "):open?"Noch offen":"Alle drei richtig")+
            '<small>'+esc(p.topics[k].ref)+'</small></td></tr>';
        }).join("")+'</tbody></table><p>Rechenwege und Bewertungen bleiben in diesem Browser. Sie ändern weder die Ampel noch die Übungsblöcke.</p>');
      return;
    }
    const topic=p.topics[i], group=rows[i];
    const controls='<div class="sp-tools">'+link(base,"Alle Themen")+
      (answers?link(route(i),"Zurück zum Rechnen"):link(route(i,true),"Lösungen & Selbstkontrolle"))+
      (answers&&i+1<rows.length?link(route(i+1),"Nächstes Thema →"):"")+'</div>';
    page(controls+'<div class="sp-hero"><b>Prüfungscheck · '+(answers?"Lösungen":"Aufgaben")+' · '+(i+1)+' von '+rows.length+'</b>'+
      '<h1>'+esc(topic.name)+'</h1><p>Buch laut Stoffblatt: '+esc(topic.ref)+'</p></div>'+
      '<p id="sp-saved" role="status">Nur in diesem Browser gespeichert.</p>'+
      group.map((r,j)=>'<article class="box check-task"><h2>'+(i+1)+'.'+(j+1)+' · '+levels[j]+'</h2>'+
        '<div class="ex-ref">'+esc(r.ref)+'</div><p class="ex-lines">'+math(r.q)+'</p>'+
        (answers?'<h3>Dein Rechenweg</h3><div class="ex-lines">'+math(r.work||"Keine Eingabe · vergleiche mit deinem Heft.")+'</div>'+
          '<h3>Lösungsweg</h3><div class="ex-lines check-key">'+math(r.a)+'</div>'+
          '<div class="sp-tools" role="group" aria-label="Aufgabe '+(j+1)+' bewerten">'+
          [["yes","✓ Richtig"],["no","✗ Falsch"]].map(([value,label])=>'<button class="chip" data-task="'+j+'" data-grade="'+value+'" aria-pressed="'+(value===r.mark)+'">'+label+'</button>').join("")+
          '</div><p id="sp-tip'+j+'"></p>':
          '<label>Dein Rechenweg<textarea id="sp-draft'+j+'" rows="6" maxlength="4000" placeholder="Hier rechnen oder im Heft lösen"></textarea></label>'+
          '<div class="ex-lines" id="sp-preview'+j+'"></div>')+'</article>').join("")+controls);
    function save(r){
      data[r.key]={work:r.work,mark:r.mark};
      try{
        localStorage.setItem(storage,JSON.stringify(data));
        by("saved").textContent="In diesem Browser gespeichert.";
      }catch{by("saved").textContent="Speichern fehlgeschlagen. Sichere deinen Rechenweg vor dem Wechsel.";K.melde("Nicht gespeichert!");}
    }
    group.forEach((r,j)=>{
      if(!answers){
        const field=by("draft"+j);
        field.value=r.work;
        by("preview"+j).innerHTML=math(r.work);
        field.oninput=()=>{
          r.work=field.value;r.mark="";save(r);
          by("preview"+j).innerHTML=math(r.work);
        };
        return;
      }
      const buttons=app.querySelectorAll('[data-task="'+j+'"]');
      function update(){
        buttons.forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.grade===r.mark)));
        by("tip"+j).textContent=r.mark==="no"?"Übe: "+r.hint:r.mark==="yes"?"Richtig markiert.":"Noch nicht bewertet.";
      }
      buttons.forEach(b=>b.onclick=()=>{
        r.mark=r.mark===b.dataset.grade?"":b.dataset.grade;save(r);update();
      });
      update();
    });
  }


  function summary(p) {
    const s=next(p);
    return '<article class="plan-item sp-link"><div class="plan-icon" aria-hidden="true">✓</div><div class="plan-text"><b>'+esc(p.title)+'</b><span>'+
      esc(p.subject)+' · '+full(p.date)+' · '+done(p)+'/'+p.sessions.length+' erledigt</span>'+
      (s?'<span>'+pretty(s.day)+' · '+esc(s.title)+' · '+s.minutes+' min</span>':'<span>Alle Blöcke erledigt</span>')+
      '</div><div class="sp-tools">'+checkLink(p)+link("blocks~"+p.id,"Übungsblöcke")+link(p.id,"Lernplan öffnen")+'</div></article>';
  }
  FB.planLink = (f,home=false)=>{
    if (!L.plans) return "";
    const p=plans().find(p=>(!f||p.subject===f.name) && p.date>=K.heuteIso() && next(p));
    if(home) return (p?summary(p):"")+'<div class="sp-tools">'+link("ampel","Prüfungsampel · Training auf Zeit")+'</div>';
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
    page('<div class="sp-top"><h1>Lernpläne</h1>'+link("neu","+ Neuer Plan")+link("ampel","Prüfungsampel")+'</div><p class="unter">Ein Termin, ausgewählte Themen und ein eigener Fortschritt pro Prüfung.</p>'+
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
    group(p.topics,5,"Lernziele & Kurzchecks",(t,i)=>'<article><b>'+(i+1)+' · '+esc(t.name)+'</b><br><em>'+esc(t.ref||"")+'</em><p>'+esc(t.goal||"")+'</p><strong>'+math(t.question||"Notiere ein passendes Beispiel.")+'</strong></article>',
      "Zuerst selbst lösen. Schreib den ganzen Rechenweg auf ein eigenes Blatt. Die Kontrollen folgen getrennt.");
    const checks=p.topics.map((t,i)=>({...t,n:i+1})).filter(t=>t.answer);
    group(checks,10,"Kontrolle & Probe",t=>'<article><b>'+t.n+' · '+esc(t.name)+'</b><br>'+math(t.answer)+'</article>',
      "Vergleiche erst nach dem Rechnen. Markiere die erste abweichende Zeile und löse die Aufgabe morgen neu.");
    return '<div class="sp-paper">'+pages.join("")+'</div>';
  }
  function detail(p,tab="schedule") {
    const f=subject(p), n=done(p), s=next(p);
    page('<div class="sp-top">'+link("","← Lernpläne")+link("ampel~p:"+p.id,"Prüfungsampel")+button("print","Drucken / PDF")+'<span>'+esc(p.subject)+' · '+esc(p.kind)+'</span></div>'+
      '<header class="sp-hero" style="--fachfarbe:'+esc(f?.farbe||"var(--akzent)")+'"><div class="sp-top"><b>'+full(p.date)+'</b><b>'+until(p.date)+'</b></div><h1>'+esc(p.title)+'</h1>'+
      '<progress max="'+p.sessions.length+'" value="'+n+'" aria-label="Erledigte Lernblöcke"></progress>'+
      '<div class="sp-top"><span>'+n+' / '+p.sessions.length+' Blöcke erledigt</span><span>'+p.topics.length+' Lernziele</span></div></header>'+
      '<div class="sp-tools">'+checkLink(p)+link("blocks~"+p.id,"Übungsblöcke")+Object.entries({schedule:"Zeitplan",topics:"Lernziele & Checks",sources:"Quellen & KI"}).map(([v,t])=>'<button class="chip" data-panel="'+v+'" aria-pressed="'+(v===tab)+'">'+t+'</button>').join("")+'</div><div id="sp-body"></div>'+paper(p));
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
        (t.question?'<h3>Kurzcheck</h3><div>'+math(t.question)+'</div><details class="sp-answer"><summary>Lösung & Probe</summary>'+math(t.answer)+'</details>':'')+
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
      delete snapshot.cardScope;
      try{
        await persist(snapshot);
        if(p.cardScope){if(root.isConnected)location.hash="lernplan-"+snapshot.id;return;}
        working.rev=snapshot.rev;
        p.rev=snapshot.rev;p.sources=copy(snapshot.sources);
        status.textContent=JSON.stringify(working.sources)===JSON.stringify(snapshot.sources)?"Lokal gespeichert ✓":"Ungespeicherte Quellen";
      }catch(err){status.textContent=err.message;}
      finally{e.target.disabled=false;list.inert=false;}
    };
    const tools=document.createElement("section");
    tools.innerHTML='<div class="sp-tools">'+link("journal~p:"+p.id,"Lernverlauf")+button("build","KI-Wochenprobe A/B")+button("read","Alte Prüfung / Buchfoto einlesen")+'</div>'+
      '<p class="unter">Nur eigene oder freigegebene Materialien verwenden. Fotos werden nur von lokalen Bildmodellen verarbeitet. Prüfe erkannte Zahlen und Vorzeichen.</p>';
    if(p.cardScope){
      tools.querySelector("a").href="#lernplan-journal~"+encodeURIComponent(p.cardScope);
      tools.querySelector("#sp-build").remove();
      tools.insertAdjacentHTML("afterbegin","<p>Einzelthema · Erst „Quellen speichern“ legt einen eigenen Themenplan an.</p>");
    }
    root.prepend(tools);
    by("mode").insertAdjacentHTML("beforeend",option("pair","Wochenprobe mit Parallelaufgaben",false)+option("scan","Foto als Text erfassen",false));
    by("note").parentElement.insertAdjacentHTML("afterend",'<div id="sp-attached"></div>'+pickPhoto("photo","Optionales Foto für Kontrolle oder Texterkennung")+
      '<label class="sp-check"><input type="checkbox" id="sp-log" checked>Frage und Antwort im lokalen Lernverlauf behalten</label>');
    by("photo").onchange=invalidate;
    by("attached").onchange=invalidate;
    if(p.cardScope){
      by("mode").querySelector('[value="pair"]').remove();
      by("topic").value=0;
      by("topic").disabled=true;
    }
    else by("build").onclick=()=>{invalidate();by("mode").value="pair";by("topic").value=-1;by("note").value="Erstelle beide Versionen auf dem Niveau meiner freigegebenen Übungsaufgaben. Berücksichtige alle ausgewählten Lernziele.";by("mode").scrollIntoView({block:"center"});};
    by("read").onclick=()=>{invalidate();by("mode").value="scan";by("note").value="";by("photo").click();by("photo").scrollIntoView({block:"center"});};
    async function handleAnswer(payload,answer,out){
      const t=planTopic(p,payload.topic);
      const log=by("log").checked;
      if(payload.mode==="pair"){
        let x;
        try{x=examEntry(p,payload,answer);}
        catch{out.textContent="Die KI hat keine vollständigen Aufgabenpaare mit gültigen Quellen geliefert. Bitte neu erstellen oder die normale große Probe verwenden.";return;}
        out.innerHTML='<p>'+x.exam.length+' Aufgabenpaare · KI-Vorschlag, prüfe die Lösungen nach der Abgabe.</p>'+button("launch","Wochenprobe starten",true);
        by("launch").onclick=()=>runExam(x);
        if(log)await journal("put",[x]);
        return;
      }
      out.innerHTML=math(answer)+"\n\nKI-Vorschlag · Zahlen, Vorzeichen und Ergebnis selbst nachprüfen.";
      if(payload.mode==="scan"){
        out.appendChild(document.createElement("br"));
        out.insertAdjacentHTML("beforeend",button("adopt","Als Quelle übernehmen und prüfen"));
        by("adopt").onclick=()=>{
          add("Prüfungs- oder Buchfoto",answer);list.lastElementChild?.scrollIntoView({block:"center"});
          K.melde("Text prüfen, Rolle wählen und speichern.");
        };
      }else{
        out.insertAdjacentHTML("beforeend",'<div class="sp-tools">'+button("follow","Rückfrage stellen")+'</div>');
        by("follow").onclick=()=>{
          by("note").value=("Vorher: "+payload.note.slice(-650)+"\nAntwort: "+answer.slice(-1400)+"\nMeine Rückfrage: ");
          by("photo").value="";by("attached").replaceChildren();by("note").focus();invalidate();
        };
      }
      if(log)await journal("put",[entry(t,{note:payload.note,answer,photo:payload.photo,
        refs:payload.mode==="scan"?"Lokales Foto":payload.plan.sources.filter(s=>s.role!=="off"&&(s.role!=="check"||payload.mode==="check")).map(s=>s.name).join(" · ")})]);
    }
    ["note","topic","mode"].forEach(id=>by(id).oninput=invalidate);
    by("preview").onclick=async()=>{
      invalidate(); const request=epoch;
      const payload={plan:copy(working),topic:+by("topic").value,mode:by("mode").value,note:by("note").value};
      msg.textContent="Prüfe Auswahl …";
      try{
        payload.photo=await photoData(by("photo").files[0])||(by("use-photo")?.checked?by("attached").querySelector("img").src:"");
        if(request!==epoch||!root.isConnected)return;
        const result=await api("/preview",payload);
        if(!root.isConnected||request!==epoch)return;
        msg.textContent="";
        box.innerHTML='<h3>'+esc(result.provider)+' · '+esc(result.model||"Kein Modell ausgewählt")+'</h3>'+
          picture(payload.photo)+'<pre tabindex="0">'+esc(result.prompt)+'</pre>'+
          (result.cloud?'<label class="sp-check"><input type="checkbox" id="sp-consent">Diese Vorschau einmal an '+esc(result.provider)+' senden. Es können Kosten entstehen.</label>':'<p>Lokales Modell · kein Cloud-Versand.</p>')+
          '<div class="sp-tools">'+button("copy","Auftrag kopieren")+button("send",result.cloud?"An Cloud-KI senden":"Lokale KI starten",true)+'</div><div id="sp-output" role="status"></div>';
        const send=by("send"),out=by("output");
        by("copy").onclick=async()=>{try{await navigator.clipboard.writeText(result.prompt);K.melde("Auftrag kopiert.");}catch{K.melde("Text in der Vorschau markieren und kopieren.");}};
        if(result.cloud){send.disabled=true;by("consent").onchange=e=>{send.disabled=!e.target.checked;};}
        send.onclick=async()=>{
          const consent=!!by("consent")?.checked;
          if(by("consent")){by("consent").disabled=true;by("consent").checked=false;}
          send.disabled=true;out.textContent="Antwort wird erstellt … Bei lokalen Modellen kann dies mehrere Minuten dauern. Bitte die Seite offen lassen.";
          try{
            const a=await api("/ask",{...payload,tag:result.tag,consent});
            if(root.isConnected&&request===epoch){
              try{await handleAnswer(payload,a.answer,out);}catch{K.melde("Lernverlauf konnte nicht gespeichert werden.");}
            }
          }
          catch(err){out.textContent=err.message;}
          finally{if(root.isConnected&&request===epoch){if(result.cloud)by("consent").disabled=false;else send.disabled=false;}}
        };
      }catch(err){if(request===epoch)msg.textContent=err.message;}
    };
  }
  // Private journal: keep photos and long answers out of localStorage and plan exports.
  function journal(action,value){
    return new Promise((resolve,reject)=>{
      const req=indexedDB.open("fb.training",1);
      req.onupgradeneeded=()=>req.result.createObjectStore("events",{keyPath:"id"});
      req.onerror=()=>reject(req.error);
      req.onsuccess=()=>{
        const db=req.result,tx=db.transaction("events",action==="getAll"?"readonly":"readwrite");
        const store=tx.objectStore("events");
        const op=action==="put"?value.map(v=>store.put(v)):action==="delete"?store.delete(value):store.getAll();
        tx.oncomplete=()=>{db.close();resolve(op.result);};
        tx.onabort=()=>{db.close();reject(tx.error);};
      };
    });
  }
  function entry(t,values){
    return {id:crypto.randomUUID(),time:Date.now(),date:K.heuteIso(),scope:t.scope,
      name:t.name,subject:t.subject,...values};
  }
  async function photoData(file){
    if(!file)return "";
    if(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>20000000)throw Error("JPG, PNG oder WebP bis 20 MB wählen.");
    const bitmap=await createImageBitmap(file);
    const scale=Math.min(1,1800/Math.max(bitmap.width,bitmap.height));
    const canvas=document.createElement("canvas");
    canvas.width=Math.round(bitmap.width*scale);canvas.height=Math.round(bitmap.height*scale);
    const ctx=canvas.getContext("2d");ctx.fillStyle="white";ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();
    const data=canvas.toDataURL("image/jpeg",.84);
    if(data.length>2350000)throw Error("Bitte einen kleineren Bildausschnitt wählen.");
    return data;
  }
  const pickPhoto=(id,text)=>'<label>'+text+'<input type="file" accept="image/jpeg,image/png,image/webp" id="sp-'+id+'"></label>';
  const picture=data=>typeof data==="string"&&data.startsWith("data:image/jpeg;base64,")?'<img loading="lazy" class="ma-photo" alt="Dein Aufgabenfoto" src="'+esc(data)+'">':"";
  function planTopic(plan,i){
    return {scope:plan.cardScope||"p:"+plan.id,subject:plan.subject,name:plan.topics[i]?.name||"Alle Themen"};
  }
  function openJournalItem(item){
    const p=plans().find(p=>"p:"+p.id===item.scope)||cardPlan(item.scope,item.name);
    if(!p)return K.melde("Kein passendes Thema mehr vorhanden.");
    const i=p.topics.findIndex(t=>t.name===item.name);
    detail(p,"sources");by("topic").value=i;
    by("mode").value=item.answer?"explain":"check";
    by("note").value=(item.answer?"Meine erste Frage: "+item.note+"\nLetzte Antwort: "+item.answer.slice(-1400)+"\nMeine Rückfrage: ":
      "Aufgabe: "+item.question+"\nMeine Lösung: "+(item.response||"siehe Foto oder hier ergänzen")+"\nBitte prüfe unabhängig und zeige den ersten falschen Schritt.").slice(0,3000);
    if(item.photo)by("attached").innerHTML='<label class="sp-check"><input type="checkbox" id="sp-use-photo">Dieses Foto lokal mitprüfen</label>'+picture(item.photo);
    by("note").focus();by("note").scrollIntoView({block:"center"});
  }
  async function diary(scope="",review=""){
    page('<div id="sp-diary">Lade Lernverlauf …</div>');
    const root=by("diary");
    let list;
    try{list=(await journal("getAll")).filter(x=>!scope||x.scope===scope).sort((a,b)=>b.time-a.time);}
    catch{root.textContent="Lernverlauf nicht lesbar. Bitte Browserspeicher prüfen.";return;}
    if(!root.isConnected)return;
    const target=list.find(x=>x.id===review);
    if(target)return openJournalItem(target);
    root.innerHTML=link("ampel"+(scope?"~"+scope:""),"← Prüfungsampel")+'<h1>Lernverlauf</h1><p>Nur in diesem Browser · nicht in der Familienübersicht. Beim Löschen der Browserdaten gehen diese Einträge verloren.</p>'+
      (list.map((x,i)=>'<details class="box"><summary>'+esc(x.date+" · "+x.subject+" · "+x.name+" · "+(x.answer?"KI-Gespräch":x.exam?"Wochenprobe":signals[x.level]))+'</summary>'+
        (x.exam?'<p>KI-Vorschlag · '+x.exam.length+' Aufgabenpaare. Kontrolllösungen können Fehler enthalten.</p><button class="knopf" data-exam="'+i+'">Probe starten</button>':
        x.answer?'<pre>'+esc(x.note)+'</pre><pre>'+math(x.answer)+'</pre><p>'+esc(x.refs||"")+'</p>':
        '<p>'+math(x.question)+'</p><pre>'+math(x.response||"Auf Papier")+'</pre><p>'+esc(x.reason+" · "+clock(x.elapsed)+" für die Runde")+'</p><p>'+math(x.solution)+'</p>')+
        picture(x.photo)+(!x.exam?'<button class="knopf" data-ask="'+i+'">'+(x.answer?"Rückfrage stellen":"Lösung prüfen lassen")+'</button>':'')+
        '<button class="chip" data-remove="'+i+'">Eintrag löschen</button></details>').join("")||"<p>Noch keine gespeicherten Runden.</p>");
    root.querySelectorAll("[data-ask]").forEach(b=>b.onclick=()=>openJournalItem(list[b.dataset.ask]));
    root.querySelectorAll("[data-exam]").forEach(b=>b.onclick=()=>runExam(list[b.dataset.exam]));
    root.querySelectorAll("[data-remove]").forEach(b=>b.onclick=async()=>{
      if(confirm("Diesen Eintrag einschließlich Foto entfernen? Die Ampel bleibt erhalten.")){
        await journal("delete",list[b.dataset.remove].id);diary(scope);
      }
    });
  }
  function cardPlan(scope,name){
    if(!scope.startsWith("f:"))return;
    const t=bank().find(t=>t.scope===scope&&t.name===name);
    if(!t)return;
    return {id:crypto.randomUUID(),rev:0,subject:t.subject,title:("Training · "+name).slice(0,120),kind:"Thema",date:K.datumPlus(7),cardScope:scope,
      topics:[{name}],sessions:[{title:name,topics:[0],day:K.heuteIso(),action:"Selbstständig lösen und kontrollieren.",minutes:5,done:false}],
      sources:t.pool.length?[{role:"practice",name:"Karten zum Thema",text:t.pool.slice(0,5).map(v=>v[0]).join("\n").slice(0,6000)}]:[]};
  }
  function runExam(x){
    const topics=bank().filter(t=>t.scope===x.scope);
    const items=x.exam.map(e=>({...topics.find(t=>t.name===e.name),pool:[e.a,e.b],fixed:true}));
    if(items.some(t=>!t.key))return K.melde("Der Plan hat sich geändert. Neue Probe erstellen.");
    const mins=Number(prompt("Prüfungszeit in Minuten für "+items.length+" Aufgaben",String(items.length*5)));
    if(Number.isInteger(mins)&&mins>=1&&mins<=360)begin(items,mins,x.scope);
  }
  function examEntry(p,payload,answer){
    const pairs=JSON.parse(answer.trim().replace(/^\x60{3}(?:json)?/i,"").replace(/\x60{3}$/,""));
    const topics=payload.topic<0?p.topics:[p.topics[payload.topic]];
    if(!Array.isArray(pairs)||pairs.length!==topics.length)throw Error();
    const exam=pairs.map((e,i)=>{
      if(![e.a,e.b].every(a=>Array.isArray(a)&&a.length===2&&a.every(s=>typeof s==="string"&&s.trim()&&s.length<=3000))||
         e.a[0].trim()===e.b[0].trim()||!Number.isInteger(e.source)||!["practice","scope","explain"].includes(payload.plan.sources[e.source-1]?.role))throw Error();
      const addRef=pair=>[pair[0],pair[1]+" · Quelle: "+payload.plan.sources[e.source-1].name];
      return {name:topics[i].name,a:addRef(e.a),b:addRef(e.b)};
    });
    return entry(planTopic(p,payload.topic),{exam});
  }
  function family(rows,d,title){
    const text=[title+" · "+K.heuteIso(),"Selbstkontrolle · letzte vier Ergebnisse",...rows.map(t=>
      t.subject+" · "+t.name+": "+(history(d,t).slice(-4).map(h=>signals[h.level]).join(" → ")||"Offen"))].join("\n");
    page('<h1>Familienübersicht</h1><p>Nur dieser Text wird exportiert. Keine Fotos, Lösungen oder Gespräche. Du entscheidest, wem du ihn gibst.</p><pre>'+esc(text)+'</pre><div class="sp-tools">'+button("download","Als Text speichern")+button("share","Teilen …")+button("close","Zurück")+'</div>');
    by("download").onclick=()=>{
      const u=URL.createObjectURL(new Blob([text],{type:"text/plain;charset=utf-8"}));
      const a=document.createElement("a");a.href=u;a.download="Lernstand-"+K.heuteIso()+".txt";a.click();setTimeout(()=>URL.revokeObjectURL(u),3000);
    };
    by("share").onclick=async()=>{try{if(navigator.share)await navigator.share({text});else{await navigator.clipboard.writeText(text);K.melde("Übersicht kopiert.");}}catch(e){if(e.name!=="AbortError")K.melde("Bitte als Text speichern.");}};
    by("close").onclick=()=>mastery(new Set(rows.map(t=>t.scope)).size===1?rows[0].scope:"");
    window.scrollTo(0,0);
  }
  // Timed practice is deliberately independent of XP, schedule ticks and AI calls.
  const signals=["Offen","Rot","Gelb","Grün"];
  const clock=s=>Math.floor(s/60)+":"+String(s%60).padStart(2,"0");
  const badge=n=>'<span class="ma-tag ma-'+n+'">'+signals[n]+'</span>';
  const memoryKey="fb.mastery.1";
  function records(){
    try {
      const data=JSON.parse(localStorage.getItem(memoryKey)||"{}");
      if(data && typeof data==="object" && !Array.isArray(data))return data;
    } catch {}
    return null;
  }
  function saveRecords(change){
    const data=records();
    try{
      if(!data)throw Error();
      change(data);
      localStorage.setItem(memoryKey,JSON.stringify(data));
      return true;
    }catch{K.melde("Speichern fehlgeschlagen. Bitte Browserspeicher prüfen.");return false;}
  }
  function bank(){
    const items=[];
    function add(scope,subject,name,questions,plan,index){
      const key=JSON.stringify([scope,name]);
      const pool=questions.filter((pair,i)=>Array.isArray(pair)&&pair.every(v=>typeof v==="string"&&v.trim())&&pair.length===2&&questions.findIndex(q=>q?.[0]===pair[0])===i);
      items.push({key,scope,subject,name,pool,plan,index});
    }
    for(const p of plans())p.topics.forEach((t,i)=>{
      const cards=subject(p)?.karten?.filter(c=>c.thema===t.name)||[];
      add("p:"+p.id,p.subject,t.name,[[t.question,t.answer],...(Array.isArray(t.variants)?t.variants:[]),...cards.map(c=>[c.frage,c.antwort])],p,i);
    });
    for(const f of FB.faecher)for(const name of K.themenVon(f)){
      add("f:"+f.id,f.name,name,f.karten.filter(c=>c.thema===name).map(c=>[c.frage,c.antwort]));
    }
    return items;
  }
  function history(d,t){return Array.isArray(d[t.key])?d[t.key]:[];}
  function level(d,t){const n=history(d,t).at(-1)?.level;return [1,2,3].includes(n)?n:0;}
  function mastery(scope=""){
    const d=records();
    if(!d)return page("<p>Lokaler Speicher nicht lesbar. Dein Stand wurde nicht überschrieben.</p>");
    const all=bank(), scopes=new Map(all.map(t=>[t.scope,t.plan?t.subject+" · "+t.plan.title:t.subject+" · Karten"]));
    if(!scopes.has(scope))scope="";
    const rows=all.filter(t=>!scope||scope===t.scope);
    const pin=Array.isArray(d.priority)?d.priority:[];
    const totals=signals.map((_,n)=>rows.filter(t=>level(d,t)===n).length);
    const trail=t=>history(d,t).slice(-4).map(h=>signals[h.level]).join(" → ")||"Noch nicht geprüft";
    const rank=t=>[2,0,1,3][level(d,t)]+(pin.includes(t.subject)?0:4);
    rows.sort((a,b)=>rank(a)-rank(b)||history(d,a).length-history(d,b).length);
    const p=rows[0]?.plan;
    const title=scopes.get(scope)||"Alle Fächer & Pläne";
    page('<div class="sp-top"><a href="#start">← Start</a>'+link(scope&&p?p.id:"",scope&&p?"Zum Plan":"Lernpläne")+button("family","Übersicht drucken / PDF")+'</div>'+
      '<h1>Prüfungsampel</h1><label>Bereich<select id="sp-scope">'+option("","Alle Fächer & Pläne",!scope)+[...scopes].map(([k,v])=>option(k,v,k===scope)).join("")+'</select></label>'+
      '<div class="ma-count">'+signals.map((v,n)=>'<button class="ma-'+n+'" data-level="'+n+'" aria-pressed="false"><b>'+totals[n]+'</b>'+v+'</button>').join("")+'</div>'+
      '<p class="unter">Rot: noch nicht verstanden · Gelb: mit Hilfe oder mehr Zeit · Grün: selbstständig im Zeitlimit. Farbe zum Filtern antippen.</p>'+
      '<details><summary>Fächer vorziehen · '+pin.length+' gewählt</summary><div class="sp-tools">'+[...new Set(all.map(t=>t.subject))].map(s=>'<label class="sp-check"><input type="checkbox" data-priority value="'+esc(s)+'" '+(pin.includes(s)?"checked":"")+'>'+esc(s)+'</label>').join("")+'</div></details>'+
      '<form class="box" id="sp-setup"><h2>Ohne Hilfe antreten</h2><div class="sp-tools">'+button("mini","Kurzrunde · 3 in 15 min")+button("full","Wochenprobe · ohne KI")+'</div>'+
      '<div class="sp-grid"><label>Aufgaben<input type="number" id="sp-size" min="1" max="60" required></label><label>Minuten gesamt<input type="number" min="1" max="360" id="sp-time" required></label></div>'+
      '<p id="sp-choice"></p><button class="knopf primaer" id="sp-go">Training starten</button><p class="unter">Täglich kurz, einmal pro Woche eine große Probe. Zeiten sind Vorschläge. Bewertung durch dich, nur in diesem Browser.</p></form>'+
      '<div id="sp-board"></div><div class="sp-paper"><section class="sp-sheet"><header>'+esc(K.heuteIso())+' · Selbstkontrolle</header><h1>'+esc(title)+'</h1><p>'+signals.map((v,n)=>v+": "+totals[n]).join(" · ")+'</p>'+
      rows.map(t=>'<article><b>'+esc(t.subject+" · "+t.name)+'</b> — '+esc(trail(t))+'</article>').join("")+'</section></div>');
    by("family").onclick=()=>window.print();
    by("family").insertAdjacentHTML("afterend",button("sharing","Familienansicht")+link("journal"+(scope?"~"+scope:""),"Lernverlauf"));
    by("sharing").onclick=()=>family(rows,d,title);
    const countDays=n=>new Set(rows.flatMap(t=>history(d,t).filter(h=>h.date>=K.datumPlus(-n)).map(h=>h.date))).size;
    const week=rows.some(t=>history(d,t).some(h=>h.weekly&&h.date>=K.datumPlus(-6)));
    by("setup").insertAdjacentHTML("afterbegin",'<p><b>'+countDays(6)+' von 7 Tagen trainiert</b> · Heute '+(countDays(0)?"trainiert":"noch offen")+' · Wochenprobe '+(week?"erledigt":"offen")+'</p>');
    if(scope&&p){
      by("full").insertAdjacentHTML("afterend",button("generate","KI-Wochenprobe aus Quellen"));
      by("generate").onclick=()=>{detail(p,"sources");by("build").click();};
    }
    by("scope").onchange=e=>{location.hash="lernplan-ampel"+(e.target.value?"~"+encodeURIComponent(e.target.value):"");};
    app.querySelectorAll("[data-priority]").forEach(b=>b.onchange=()=>{
      if(saveRecords(data=>{data.priority=[...app.querySelectorAll("[data-priority]:checked")].map(x=>x.value);}))mastery(scope);
    });
    let selected=-1, pool=[],weekly=false;
    function preset(full){
      weekly=full;
      const size=Math.max(1,Math.min(full?60:3,pool.length));
      by("size").value=size;
      by("time").value=size*5;
      preview();
    }
    function preview(){
      const n=Math.min(pool.length,Math.max(0,Math.min(60,+by("size").value)));
      by("choice").textContent=n? n+" Aufgaben · zuerst "+pool.slice(0,3).slice(0,n).map(t=>t.name).join(", ")+(n>3?" …":""):"Keine Aufgaben mit Lösung in dieser Auswahl.";
      by("go").disabled=!n;
      by("go").textContent=weekly?"Wochenprobe starten":"Training starten";
    }
    function draw(){
      const shown=rows.filter(t=>selected<0||level(d,t)===selected);
      pool=shown.filter(t=>t.pool.length);
      by("size").max=Math.max(1,Math.min(pool.length,60));
      preset(false);
      by("board").innerHTML=shown.map((t,i)=>{
        const h=history(d,t), last=h.at(-1);
        return '<article class="ma-row"><div><small>'+esc(scopes.get(t.scope))+'</small><h3>'+esc(t.name)+'</h3>'+badge(level(d,t))+' '+esc(trail(t))+
          (last?'<p>'+esc(last.date)+' · '+esc(last.reason)+' · Runde: '+clock(last.elapsed)+' von '+esc(last.minutes)+':00 min ('+esc(last.count)+' Aufg.)</p>':'')+
          '</div><div class="sp-tools">'+(t.pool.length?'<button class="knopf klein" data-solo="'+i+'">Einzeln · 5 min</button>':'')+
          (t.plan?'<button class="chip" data-extra="'+i+'">+ Aufgabe</button>':'')+'<button class="chip" data-coach="'+i+'">Quellen & KI</button></div></article>';
      }).join("")||"<p>Noch keine Themen in dieser Auswahl.</p>";
      by("board").querySelectorAll("[data-solo]").forEach(b=>b.onclick=()=>begin([shown[b.dataset.solo]],5,scope));
      by("board").querySelectorAll("[data-extra]").forEach(b=>b.onclick=()=>extra(shown[b.dataset.extra],scope));
      by("board").querySelectorAll("[data-coach]").forEach(b=>b.onclick=()=>coach(shown[b.dataset.coach]));
      app.querySelectorAll("[data-level]").forEach(b=>b.setAttribute("aria-pressed",String(+b.dataset.level===selected)));
    }
    app.querySelectorAll("[data-level]").forEach(b=>b.onclick=()=>{selected=selected===+b.dataset.level?-1:+b.dataset.level;draw();});
    by("mini").onclick=()=>preset(false);by("full").onclick=()=>preset(true);
    by("size").oninput=()=>{weekly=false;preview();};
    by("setup").onsubmit=e=>{e.preventDefault();begin(pool.slice(0,+by("size").value),+by("time").value,scope,false,weekly);};
    draw();
  }
  function extra(t,scope){
    page('<form id="sp-new" class="box"><h2>'+esc(t.name)+'</h2><p>Ergänze z. B. eine Aufgabe aus deiner alten Prüfung. Nur im lokalen Plan, keine automatische KI-Anfrage.</p><label>Aufgabe<textarea required maxlength="2000" id="sp-q"></textarea></label><label>Kontrolllösung<textarea required maxlength="3000" id="sp-a"></textarea></label><button class="knopf primaer">Im Plan speichern</button>'+button("back","Zurück")+'<p role="status" id="sp-msg"></p></form>');
    by("back").onclick=()=>mastery(scope);
    by("new").onsubmit=async e=>{
      e.preventDefault();const root=e.target,q=by("q").value.trim(),a=by("a").value.trim();
      if(!q||!a||t.pool.some(x=>x[0]===q)){by("msg").textContent="Bitte eine neue Aufgabe mit Lösung eintragen.";return;}
      const draft=copy(t.plan), topic=draft.topics[t.index];
      topic.variants=[...(topic.variants||[]),[q,a]];
      root.inert=true;
      try{await persist(draft);if(root.isConnected){mastery(scope);K.melde("Aufgabe ergänzt.");}}
      catch(err){if(root.isConnected){root.inert=false;by("msg").textContent=err.message;}}
    };
  }
  function coach(t){
    if(!t.plan)t={...t,plan:cardPlan(t.scope,t.name),index:0};
    detail(t.plan,"sources");by("topic").value=t.index;by("mode").value="explain";
    by("note").value="Erkläre die Grundidee mit den freigegebenen Quellen. Frage nach meinem ersten Fehler und gib danach eine ähnliche Aufgabe mit anderen Werten, ohne die Lösung zu verraten.";
    by("note").scrollIntoView({block:"center"});
  }

  function begin(items,minutes,scope,second=false,weekly=false){
    const d=records();
    if(!d||!items.length)return;
    const set=items.map(t=>{
      const idx=t.fixed?Number(second):((history(d,t).filter(h=>!h.generated).at(-1)?.idx??-1)+1)%t.pool.length;
      return {t,idx,pair:t.pool[idx]};
    });
    const start=Date.now(), end=start+minutes*60000;
    page('<div class="ma-clock"><b>'+(second?"Training 2":"Training 1")+' · '+set.length+' Aufgaben</b><strong id="sp-clock" role="timer"></strong></div>'+
      '<p>Arbeite ohne KI oder Unterlagen. Auf Papier? Markiere jede fertige Aufgabe vor Ablauf. Nicht markierte Aufgaben zählen bei Zeitablauf als offen.</p>'+
      set.map(({t,pair},i)=>'<section class="box"><small>'+esc(t.subject+" · "+t.name)+'</small><h2>Aufgabe '+(i+1)+'</h2>'+K.md(pair[0])+
      '<label>Dein Ergebnis (optional)<textarea id="sp-response'+i+'" rows="2" maxlength="4000"></textarea></label><label class="sp-check"><input id="sp-ready'+i+'" type="checkbox">Aufgabe fertig</label></section>').join("")+
      '<div class="sp-tools">'+button("finish","Abgeben & vergleichen",true)+button("cancel","Abbrechen")+'</div>');
    window.scrollTo(0,0);
    const el=by("clock");
    function tick(){
      if(!el.isConnected){clearInterval(timer);return;}
      const remain=Math.ceil((end-Date.now())/1000);
      if(remain<=0)return finish(true);
      el.textContent=clock(remain);
    }
    const timer=setInterval(tick,250);tick();
    by("cancel").onclick=()=>{clearInterval(timer);mastery(scope);};
    by("finish").onclick=()=>finish(Date.now()>=end);
    function finish(expired){
      clearInterval(timer);
      if(!el.isConnected)return;
      const elapsed=Math.min(minutes*60,Math.ceil((Date.now()-start)/1000));
      set.forEach((v,i)=>{
        v.response=by("response"+i).value.trim();
        v.ready=by("ready"+i).checked||(!expired&&!!v.response);
      });
      const reasons=["Noch nicht verstanden","Rechen- oder Lesefehler","Zu langsam / mit Hilfe","Selbstständig richtig"];
      page('<h1>'+(expired?"Zeit abgelaufen":"Abgegeben")+' · '+clock(elapsed)+'</h1><p>Vergleiche deine Lösung ehrlich. Grün ist nur für fristgerecht abgeschlossene Aufgaben möglich.</p>'+
        '<form id="sp-mark">'+set.map(({t,pair,ready,response},i)=>'<section class="box"><h2>'+(i+1)+' · '+esc(t.name)+'</h2>'+K.md(pair[0])+
        '<p><b>Dein Ergebnis:</b> '+math(response||(ready?"siehe Papier":"nicht abgegeben"))+'</p><div class="sp-answer"><b>Kontrolle</b>'+K.md(pair[1])+'</div>'+
        pickPhoto("proof"+i,"Foto deiner Rechnung (optional)")+'<div id="sp-thumb'+i+'"></div>'+
        '<label>Selbstkontrolle<select required id="sp-grade'+i+'"><option value="">Bitte auswählen</option>'+
        reasons.map((r,j)=>j===3&&!ready?"":option(j,r,false)).join("")+'</select></label></section>').join("")+
        '<label class="sp-check"><input type="checkbox" id="sp-keep" checked>Rechenwege und Fotos lokal im Lernverlauf speichern</label><p class="unter">Nur so kannst du sie anschließend gezielt zur KI-Kontrolle auswählen. Kein automatischer Versand.</p><p id="sp-warning" role="status"></p><button class="knopf primaer">Auswertung speichern</button></form>');
      window.scrollTo(0,0);
      set.forEach((v,i)=>{by("proof"+i).onchange=async e=>{
        const target=by("thumb"+i);
        try{target.innerHTML=picture(await photoData(e.target.files[0]));}
        catch(error){target.textContent=error.message;e.target.value="";}
      };});
      by("mark").onsubmit=async e=>{
        e.preventDefault();
        const form=e.target,warning=by("warning"),keep=by("keep").checked;
        if(form.inert)return;
        const results=set.map(({idx,t},i)=>{
          const grade=+by("grade"+i).value;
          return {date:K.heuteIso(),idx,minutes,count:set.length,elapsed,weekly:weekly||!!t.fixed,generated:!!t.fixed,level:[1,2,2,3][grade],reason:reasons[grade]};
        });
        const entries=[];
        if(keep){
          form.inert=true;
          try{
            const files=set.map((_,i)=>by("proof"+i).files[0]);
            for(const [i,v] of set.entries()){
              entries.push(entry(v.t,{...results[i],question:v.pair[0],solution:v.pair[1],response:v.response,photo:await photoData(files[i])}));
            }
            if(!form.isConnected)return;
            await journal("put",entries);
          }catch(err){
            warning.textContent="Nicht gespeichert. Foto und Speicherplatz prüfen oder den Lernverlauf abwählen. "+err.message;
            form.inert=false;return;
          }
          if(!form.isConnected)return;
          form.inert=false;
        }
        if(!saveRecords(data=>set.forEach(({t},i)=>{data[t.key]=[...history(data,t),results[i]].slice(-40);})))return;
        const missed=set.filter((_,i)=>results[i].level!==3);
        const previous=history(d,set[0].t).at(-1);
        page('<h1>'+(second?"Vergleich":"Lernphase")+'</h1><h2>'+(set.length-missed.length)+' von '+set.length+' sicher im Zeitlimit</h2>'+
          '<p>Rundenzeit: '+(second&&previous?clock(previous.elapsed)+' → ':"")+clock(elapsed)+' · Limit: '+minutes+':00 min</p>'+
          '<p>'+(missed.length?"Finde den ersten falschen Schritt. Löse die Aufgabe erneut auf Papier und erkläre, was du jetzt anders machst.":"Gut gemacht. Prüfe später mit etwas Abstand, ob es noch sitzt.")+'</p>'+
          set.map(({t,pair,response},i)=>'<article class="box">'+badge(results[i].level)+' <b>'+esc(t.name)+'</b><p>'+esc(results[i].reason)+'</p>'+
          (keep?'<a class="knopf klein" target="_blank" rel="noopener" href="#lernplan-review~'+entries[i].id+'">Lösung mit KI prüfen ↗</a>':'')+
          (second?'<p>'+esc(signals[level(d,t)])+' → '+signals[results[i].level]+'</p>':'')+
          (results[i].level!==3?'<details><summary>Aufgabe & Kontrolle</summary>'+K.md(pair[0])+
          (response?'<b>Dein Ergebnis</b><pre>'+math(response)+'</pre>':'')+'<b>Kontrolle</b>'+K.md(pair[1])+'</details>'+
          (t.plan?'<a class="knopf klein" target="_blank" rel="noopener" href="#lernplan-coach~'+esc(t.plan.id)+'~'+t.index+'">Mit Quellen lernen ↗</a>':''):"")+'</article>').join("")+
          '<p>'+(set.every(v=>v.t.pool.length>1)?"Nächste Runde: gleiche Themen, andere Aufgaben.":"Themen mit nur einer Aufgabe wiederholen dieselbe Frage. Im Plan kannst du Varianten ergänzen.")+'</p>'+
          '<div class="sp-tools">'+(second&&items[0].fixed?"":button("again",second?"Weitere Runde":"Training 2 starten",true))+button("back","Zur Ampel")+link("journal"+(scope?"~"+scope:""),"Lernverlauf")+'</div>');
        if(by("again"))by("again").onclick=()=>begin(items,minutes,scope,true,weekly);
        by("back").onclick=()=>mastery(scope);
        window.scrollTo(0,0);
      };
    }
  }


  FB.seite("lernplan",id=>{
    filter=-1;
    if(!L.plans){page('<p>Für Lernpläne brauchst du den lokalen Server. Öffne die Fächerbündel-App. Wenn sie bereits läuft, warte kurz oder lade neu.</p>');return;}
    if(id?.startsWith("check~"))return examCheck(id);
    if(id?.startsWith("blocks~")){
      const p=plans().find(x=>x.id===id.slice(7));
      if(!p||!FB.blocks)return index();
      return FB.blocks(p,{page,esc,link,bank,persist,copy,option,button,by,app,journal,entry,planTopic,api});
    }
    if(id==="journal"||id?.startsWith("journal~"))return diary(id.slice(8));
    if(id?.startsWith("review~"))return diary("",id.slice(7));
    if(id==="ampel"||id?.startsWith("ampel~"))return mastery(id.slice(6));
    if(id?.startsWith("coach~")){
      const [,pid,i]=id.split("~"), p=plans().find(p=>p.id===pid);
      if(p&&Number.isInteger(+i)&&p.topics[+i])return coach({plan:p,index:+i});
    }
    if(id==="neu"||id?.startsWith("neu~")) return create(id.split("~")[1]);
    const p=plans().find(p=>p.id===id);
    if(p) detail(p);else index();
  });
})(window.FB);
