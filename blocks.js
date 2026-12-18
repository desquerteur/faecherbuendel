// Untimed exam practice. Each exercise keeps its own history, independent of XP and timed rounds.
(function(FB){
  "use strict";
  const K=FB.kern;
  const math=window.FBMarkdown.fractions;
  function reference(text,context){
    const rx=/^(?:(?:Nr\.?|Beispiel|Aufgabe|Übung)\s*)?(\d+(?:\.\d+)+|[A-Z]\d+|\d+(?=[.)]\s|\s*[a-z]\)))(?:[.)])?(?:\s*\(?([a-z])\))?/i;
    const match=context.trim().match(rx);
    const letter=text.trim().match(/^\(?([a-z])\)/i)?.[1]||match?.[2];
    return [match?.[1]||"",letter||""];
  }
  function identity(text){
    let a=2166136261,b=5381;
    for(const c of text){a=Math.imul(a^c.codePointAt(0),16777619);b=Math.imul(b,33)^c.codePointAt(0);}
    return (a>>>0).toString(36)+"-"+(b>>>0).toString(36);
  }
  function pageList(s,offset){
    const nums=new Set();
    for(const part of s.split(/[,;]/)){
      const match=part.trim().match(/^(\d+)(?:\s*[-–]\s*(\d+))?$/);
      if(!match)throw Error("Zum Beispiel: 8, 93–96, 101");
      const lo=+match[1],hi=+(match[2]||match[1]);
      if(!lo||hi<lo||lo+offset<1||hi-lo>=40)throw Error("Seitenbereich oder Versatz prüfen.");
      for(let n=lo;n<=hi;n++)nums.add(n+offset);
    }
    if(nums.size>40)throw Error("Höchstens 40 Seiten auf einmal.");
    return [...nums];
  }
  function suggested(ref){
    return [...(ref||"").matchAll(/S\.\s*(\d+(?:\s*[-–]\s*\d+)?)/gi)].map(m=>m[1]).join(", ");
  }
  FB.blocks=function(p,ui){
    const {page,esc,link,bank,persist,copy,option,button,by,app,journal,entry,planTopic}=ui;
    const key="fb.blocks.1."+p.id;
    function load(){
      const d=JSON.parse(localStorage.getItem(key)||'{"turn":0,"items":{}}');
      if(!d?.items||!Number.isInteger(d.turn))throw Error();
      return d;
    }
    let d;
    try{d=load();}catch{return page("<p>Übungsstand nicht lesbar. Keine Daten überschrieben.</p>");}
    const groups=[],all=[],pool=bank().filter(t=>t.plan?.id===p.id);
    p.topics.forEach((topic,i)=>{
      const rows=topic.exercises?.length?topic.exercises:(pool.find(t=>t.index===i)?.pool||[]).map(pair=>[...pair,"Kurzcheck / Lernkarte"]);
      const items=rows.map(([q,a,source],n)=>({q,a,source,i,n,id:identity(JSON.stringify([topic.name,q]))}));
      all.push(...items);
      for(let j=0;j<items.length;j+=4)groups.push({i,items:items.slice(j,j+4),part:j/4+1});
    });
    groups.sort((a,b)=>a.part-b.part||a.i-b.i);
    const status=x=>d.items[x.id]||{};
    const done=x=>status(x).mark==="right";
    const due=x=>!done(x)&&status(x).mark&&(d.turn>=status(x).after||Date.now()>=status(x).at);
    const waiting=x=>status(x).mark&&!done(x)&&!due(x);
    const pending=()=>all.filter(due).sort((a,b)=>status(a).after-status(b).after);
    const label=x=>done(x)?"Richtig":({wrong:"Falsch",later:"Später",again:"1× richtig · festigen"})[status(x).mark]||"Offen";
    const top=()=>'<div class="sp-tools"><a href="#tests">← Tests</a>'+link(p.id,"Lernplan")+link("ampel~p:"+p.id,"Prüfungsampel")+link("journal~p:"+p.id,"Lernverlauf")+'</div>';
    function suggest(){
      const review=pending();
      if(review.length)return {items:review.slice(0,4),review:true};
      const next=groups.find(g=>g.items.some(x=>!status(x).mark));
      return next&&{...next,items:next.items.filter(x=>!status(x).mark)};
    }
    function heading(g){
      return g.review?"Wiederholung":p.topics[g.i].name+(groups.filter(h=>h.i===g.i).length>1?" · Teil "+g.part:"");
    }
    function overview(){
      const next=suggest(),ok=all.filter(done).length,later=all.filter(waiting).length;
      page(top()+'<h1>Übungsblöcke</h1><p>'+esc(p.title)+'</p><div class="sp-hero"><div class="sp-top"><b>'+ok+' / '+all.length+' sicher</b><span>'+pending().length+' fällig · '+later+' vorgemerkt</span></div>'+
        '<progress max="'+Math.max(1,all.length)+'" value="'+ok+'" aria-label="Sicher gelöste Aufgaben"></progress>'+
        (next?'<h2>'+esc(heading(next))+'</h2>'+button("continue","Weiter · "+next.items.length+" Aufgaben",true):
         all.length?'<h2>'+(later?"Kurze Pause – die Wiederholung kommt.":"Alle Aufgaben geschafft!")+'</h2>'+(later?button("refresh","Fälligkeit prüfen"):""):"Noch keine Übungsaufgaben.")+'</div>'+
        '<p>Rechne erst selbst. Bei „Falsch“ oder „Später“ kommt die Aufgabe nach vier anderen Versuchen oder zehn Minuten wieder. Nach einem Fehler zählen zwei richtige Durchgänge mit Abstand.</p>'+
        '<div class="sp-tools">'+button("import","Aufgaben aus PDF / Text")+(later?button("early","Vorgemerkte jetzt üben"):"")+'</div>'+
        groups.map((g,j)=>'<article class="ma-row"><div><small>Block '+(j+1)+' · '+g.items.filter(done).length+' / '+g.items.length+' sicher</small><h3>'+esc(heading(g))+'</h3><small>'+esc(p.topics[g.i].ref||"")+'</small>'+
        '<div class="ex-dots">'+g.items.map((x,k)=>'<span class="ma-tag ma-'+(done(x)?3:status(x).mark==="wrong"?1:status(x).mark?2:0)+'">'+(k+1)+' · '+label(x)+'</span>').join("")+'</div></div><button class="knopf klein" data-block="'+j+'">Öffnen</button></article>').join("")+
        p.topics.map((t,i)=>groups.some(g=>g.i===i)?"":'<p>'+esc(t.name)+' · noch keine Aufgabe</p>').join(""));
      if(next)by("continue").onclick=()=>work(suggest()||next);
      if(later)by("early").onclick=()=>work({items:all.filter(x=>status(x).mark&&!done(x)).slice(0,4),review:true});
      if(by("refresh"))by("refresh").onclick=overview;
      by("import").onclick=importPage;
      app.querySelectorAll("[data-block]").forEach(b=>b.onclick=()=>work(groups[+b.dataset.block]));
      const anchor=by("import");
      if(later){
        const expiry=Math.min(...all.filter(waiting).map(x=>status(x).at));
        setTimeout(()=>{if(anchor.isConnected)overview();},Math.max(100,expiry-Date.now()+100));
      }
      window.scrollTo(0,0);
    }
    function work(g){
      const seen=new Set();
      page('<div class="sp-tools">'+button("overview","← Alle Blöcke")+link(p.id,"Lernplan")+'</div><h1>'+esc(heading(g))+'</h1>'+
        '<p>Auf Papier oder hier rechnen. Öffne den Lösungsweg erst zum Vergleichen.</p>'+
        g.items.map((x,i)=>'<article class="box ex-task" id="sp-task'+i+'"><small>'+esc(p.topics[x.i].name)+'</small><h2>Aufgabe '+(i+1)+'</h2><div class="ex-ref">'+esc(x.source)+'</div><div class="ex-lines">'+math(x.q)+'</div>'+
          '<label>Dein Rechenweg (optional)<textarea id="sp-work'+i+'" rows="3" maxlength="2200"></textarea></label>'+
          '<div class="ex-lines" id="sp-math'+i+'"></div><details><summary>Lösung & Rechenweg</summary><div class="ex-lines sp-answer">'+math(x.a)+'</div></details>'+
          '<div class="sp-tools"><button class="knopf ma-3" data-mark="right">Richtig</button><button class="knopf ma-1" data-mark="wrong">Falsch</button><button class="knopf ma-2" data-mark="later">Später</button></div>'+
          '<div class="sp-tools">'+button("help"+i,"Mit KI prüfen ↗")+'<span role="status" id="sp-status'+i+'">'+label(x)+'</span></div></article>').join("")+
        '<section class="box" id="sp-more"></section>');
      by("overview").onclick=overview;
      function nextAction(){
        const next=suggest();
        by("more").innerHTML='<p>'+seen.size+' / '+g.items.length+' bewertet · '+pending().length+' zur Wiederholung fällig</p>'+
          (next?button("advance","Weiter: "+heading(next),true):button("advance","Zur Auswertung",true));
        by("advance").onclick=()=>{const n=suggest();if(n)work(n);else overview();};
      }
      g.items.forEach((x,i)=>{
        const root=by("task"+i),msg=by("status"+i);
        by("work"+i).oninput=e=>{by("math"+i).innerHTML=/[\/⁄∕]/.test(e.target.value)?math(e.target.value):"";};
        by("help"+i).onclick=async()=>{
          const response=by("work"+i).value.trim();
          const item=entry(planTopic(p,x.i),{question:x.q,response,solution:x.a,reason:"Übungsblock",level:done(x)?3:1,elapsed:0});
          try{
            await journal("put",[item]);
            const a=document.createElement("a");a.href="#lernplan-review~"+item.id;a.target="_blank";a.rel="noopener";a.textContent="KI-Vorschau öffnen ↗";
            msg.replaceChildren(a);a.click();
          }catch{msg.textContent="Lernverlauf nicht verfügbar.";}
        };
        let initial;
        root.querySelectorAll("[data-mark]").forEach(b=>b.onclick=()=>{
          try{
            d=load();
            const old=initial||status(x);initial=old;
            const mark=b.dataset.mark;
            if(!seen.has(x.id))d.turn++;
            const needs=mark==="wrong"||old.needs;
            const again=mark==="right"&&needs&&(old.mark!=="again"||(d.turn-1<old.after&&Date.now()<old.at));
            d.items[x.id]={mark:again?"again":mark,needs:mark==="right"?again:!!needs,after:d.turn+4,at:Date.now()+600000};
            localStorage.setItem(key,JSON.stringify(d));seen.add(x.id);
          }catch{msg.textContent="Speichern fehlgeschlagen. Browserspeicher prüfen.";return;}
          root.querySelectorAll("[data-mark]").forEach(btn=>btn.setAttribute("aria-pressed",String(btn===b)));
          msg.textContent=label(x)+(done(x)?" ✓":" · kommt wieder");
          nextAction();
          if(b.dataset.mark==="wrong")root.querySelector("details").open=true;
          else (by("task"+(i+1))||by("more")).scrollIntoView({block:"start"});
        });
      });
      nextAction();window.scrollTo(0,0);
    }
    function importPage(){
      page(button("cancel","← Übungsblöcke")+'<h1>Aufgaben übernehmen</h1><section class="box"><label>Thema<select id="sp-index">'+p.topics.map((t,i)=>option(i,t.name,i===0)).join("")+'</select></label>'+
        '<p id="sp-ref"></p><label>PDF · bleibt lokal<input type="file" id="sp-book" accept=".pdf"></label>'+
        '<div class="sp-grid"><label>Buchseiten<input id="sp-pages" placeholder="8, 93–96"></label><label>Versatz (PDF-Seite − Buchseite)<input id="sp-offset" type="number" value="0"></label></div>'+
        button("readpages","Nur diese Seiten lesen")+'<p id="sp-notice" role="status"></p><div id="sp-texts"></div></section>'+
        '<form id="sp-capture" class="box"><h2>Aufgabe prüfen</h2><p>Vergleiche Bruchstriche, Vorzeichen und Aufgabennummer mit der Vorlage. Entferne ausgeschlossene Beispiele.</p>'+
        '<label>Quelle mit Seite<input required maxlength="400" id="sp-refname" value="Eigene Aufgabe"></label>'+
        '<div class="sp-grid"><label>Buchnummer<input id="sp-number" maxlength="24" placeholder="z. B. 2.45"></label><label>Teilaufgabe<input id="sp-letter" maxlength="8" placeholder="z. B. b"></label></div>'+
        '<p class="unter">Nummer und Buchstaben an der Vorlage prüfen. Leer lassen, wenn nicht angegeben.</p>'+
        '<label>Aufgabenstellung<textarea required rows="5" maxlength="4000" id="sp-problem"></textarea></label>'+
        '<label>Lösung mit Rechenweg<textarea required rows="6" maxlength="8000" id="sp-path"></textarea></label>'+
        '<div class="sp-tools">'+button("solve","Lösungsweg mit KI erarbeiten ↗")+'<button class="knopf primaer">Zum Block hinzufügen</button></div><p id="sp-msg" role="status"></p></form>');
      const topic=()=>p.topics[+by("index").value];
      function takeProblem(q,context,name){
        const [number,letter]=reference(q,context);
        by("number").value=number;by("letter").value=letter;
        by("problem").value=q;by("refname").value=name.slice(0,330);by("path").value="";
        by("number").focus();by("capture").scrollIntoView();
      }
      function change(){
        by("ref").textContent=topic().ref||"Keine Seiten vorgegeben.";
        by("pages").value=suggested(topic().ref);by("texts").replaceChildren();
        by("problem").value=by("path").value="";by("refname").value="Eigene Aufgabe";
        by("number").value=by("letter").value="";
      }
      change();by("index").onchange=change;by("cancel").onclick=overview;
      by("readpages").onclick=async()=>{
        const file=by("book").files[0],notice=by("notice"),texts=by("texts"),index=by("index").value;
        texts.replaceChildren();
        try{
          if(!file||file.size>512*1024*1024)throw Error("PDF bis 512 MB auswählen.");
          const offset=Number(by("offset").value);
          if(!Number.isInteger(offset))throw Error("Der Versatz muss ganzzahlig sein.");
          const pages=pageList(by("pages").value,offset);
          notice.textContent="Lese PDF lokal …";
          const result=await (await FB.lokal.api("/api/plans/pages",{method:"POST",body:file,headers:{"X-Pages":pages.join(",")}})).json();
          if(!texts.isConnected||index!==by("index").value)return;
          notice.textContent="Aufgabe antippen oder Text markieren. Bei Scans: Lernplan → Quellen & KI → Buchfoto einlesen.";
          for(const row of result.pages){
            const name=file.name+" · S. "+(row.page-offset)+(offset?" (PDF "+row.page+")":"");
            const part=document.createElement("details");
            part.innerHTML="<summary>"+esc(name)+"</summary>";
            if(!row.text){
              const scan=document.createElement("button");scan.type="button";scan.className="knopf";scan.textContent="Scan lokal ansehen";
              part.appendChild(scan);
              scan.onclick=async()=>{
                scan.disabled=true;
                try{
                  const {photo}=await (await FB.lokal.api("/api/plans/pages",{method:"POST",body:file,headers:{"X-Pages":String(row.page),"X-Scan":"1"}})).json();
                  if(!part.isConnected)return;
                  const img=document.createElement("img");img.src=photo;img.className="ma-photo";img.alt=name;
                  const use=document.createElement("button");use.className="knopf";use.type="button";use.textContent="Mit lokaler KI in Text umwandeln";
                  const text=document.createElement("textarea");text.rows=7;text.placeholder="Oder einzelne Aufgabe hier abschreiben.";
                  const take=document.createElement("button");take.className="knopf";take.type="button";take.textContent="Auswahl oder Text übernehmen";
                  take.onclick=()=>{
                    const q=text.value.slice(text.selectionStart,text.selectionEnd)||text.value;
                    if(!q.trim()||q.length>4000){notice.textContent="Eine Aufgabe mit höchstens 4 000 Zeichen markieren.";return;}
                    const prefix=text.value.slice(0,text.selectionStart).split(/\n/).reverse().find(line=>reference("",line)[0]);
                    takeProblem(q.trim(),reference("",q)[0]?q:prefix||q,name);
                  };
                  const result=document.createElement("p");result.setAttribute("role","status");
                  use.onclick=async()=>{
                    use.disabled=true;
                    try{
                      const payload={plan:p,topic:+index,mode:"scan",note:"",photo};
                      const preview=await ui.api("/preview",payload);
                      if(preview.cloud||!part.isConnected)throw Error("Ein lokales Bildmodell ist nötig.");
                      result.textContent="Erkenne Text lokal … Das kann mehrere Minuten dauern.";
                      text.value=(await ui.api("/ask",{...payload,tag:preview.tag})).answer;
                      result.textContent="Prüfe Zahlen und Vorzeichen am Bild. Markiere nur die gewünschte Aufgabe.";
                    }catch(err){result.textContent=err.message;}finally{use.disabled=false;}
                  };
                  scan.replaceWith(img,use,result,text,take);
                }catch(e){scan.disabled=false;notice.textContent=e.message;}
              };
            }
            for(const q of row.text.split(/\n(?=\s*(?:(?:Aufgabe|Beispiel|Übung)\s*\d+|\d+\.\d+\b|[A-Z]\d+\b|\d+[.)]\s))/i).filter(s=>s.trim())){
              const b=document.createElement("button");b.type="button";b.className="ex-snippet";b.textContent=q;
              b.onclick=()=>{
                const sel=window.getSelection();
                const text=sel&&b.contains(sel.anchorNode)&&b.contains(sel.focusNode)&&sel.toString().trim()||q.trim();
                if(text.length>4000){notice.textContent="Bitte eine einzelne Aufgabe markieren.";return;}
                takeProblem(text,q,name);
              };
              part.appendChild(b);
            }
            texts.appendChild(part);
          }
        }catch(e){notice.textContent=e.message;}
      };
      by("solve").onclick=async()=>{
        const q=by("problem").value.trim(),msg=by("msg");
        if(!q){msg.textContent="Zuerst eine Aufgabe auswählen.";return;}
        const item=entry(planTopic(p,+by("index").value),{question:q,response:"Noch kein Rechenweg. Bitte löse diese Aufgabe Schritt für Schritt, mit Probe und Antwortsatz.",solution:"",reason:"Aufgabenimport",elapsed:0,level:0});
        try{await journal("put",[item]);msg.innerHTML='<a target="_blank" rel="noopener" href="#lernplan-review~'+item.id+'">Vorschau öffnen ↗</a> · Kontrolliere die Lösung und trage sie oben ein.';msg.querySelector("a").click();}
        catch{msg.textContent="Lernverlauf nicht verfügbar.";}
      };
      by("capture").onsubmit=async e=>{
        e.preventDefault();
        const i=+by("index").value,row=["problem","path","refname"].map(id=>by(id).value.trim()),msg=by("msg");
        const number=by("number").value.trim(),letter=by("letter").value.trim().replace(/[()]/g,"");
        if(letter&&!number){msg.textContent="Bitte die zugehörige Nummer eintragen.";return;}
        if(number)row[2]="Nr. "+number+(letter?" "+letter+")":"")+" · "+row[2];
        else if(row[2].includes(" · S. "))row[2]="Nr. nicht angegeben · "+row[2];
        if(row[2].length>400){msg.textContent="Bitte die Quellenangabe kürzen.";return;}
        if(row.some(v=>!v)||all.some(x=>x.i===i&&x.q===row[0])){msg.textContent="Neue Aufgabe, Quelle und Lösung angeben.";return;}
        const draft=copy(p);
        draft.topics[i].exercises=[...all.filter(x=>x.i===i).map(x=>[x.q,x.a,x.source]),row];
        e.target.inert=true;
        try{await persist(draft);if(msg.isConnected){FB.blocks(draft,ui);K.melde("Aufgabe ergänzt.");}}
        catch(err){msg.textContent=err.message;e.target.inert=false;}
      };
      window.scrollTo(0,0);
    }
    overview();
  };
})(window.FB);
