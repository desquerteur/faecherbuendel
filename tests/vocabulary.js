// Run against the local app in an isolated browser context. Does not modify real progress.
const {chromium}=require("playwright");
const assert=require("node:assert/strict");
const path=require("node:path");
(async()=>{
 const browser=await chromium.launch();
 try {
  const page=await browser.newPage({viewport:{width:1250,height:890}});
  page.setDefaultTimeout(4500);
  const errors=[];
  page.on("pageerror",err=>errors.push(err.message));
  const root=process.env.VOCAB_URL || "http://127.0.0.1:8765/";
  const at=s=>page.locator(s);
  const click=s=>at(s).click();
  const pref=(name,val)=>click('[data-pref="'+name+'"][value="'+val+'"]');
  const assertFit=async()=>assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  const shot=async n=>{if(process.env.VOCAB_SCREENSHOTS) await page.screenshot({path:path.join(process.env.VOCAB_SCREENSHOTS,n+".png")})};
  await page.goto(root+"#start");
  await at(".voc-link a").first().click();
  await at("#voc-go").waitFor();
  await page.waitForTimeout(500);
  await shot("desktop");
  const cards=await page.evaluate(()=>FB.kern.alleKarten().filter(c=>c.vocab).map(c=>c.vocab));
  assert(cards.length>=10);
  const defs=cards.filter(v=>v.definition);
  const count=async n=>assert((await at("#voc-go").innerText()).startsWith(n+" "));
  await pref("size","99999");
  await count(cards.length+defs.length);
  await pref("mode","en");await count(cards.length);
  await pref("size","5");await click("#voc-go");
  for(let i=0;i<5;i++){
    const word=await at("#voc-question").innerText();
    const card=cards.find(v=>v.de[0]===word);
    assert(card);
    assert(!(await at("#app").innerText()).includes(card.example));
    await at("#voc-input").fill(i===0?'<img src=x onerror=alert(1)>':"  "+card.en[0].toUpperCase()+"  ");
    await at("#voc-input").press("Enter");
    await at(".voc-compare").waitFor();
    assert.equal(await at(".voc-compare img").count(),0);
    assert.equal(await at(".voc-ok").count(),i?1:0);
    await click('[data-mark="'+(i?2:0)+'"]');
  }
  assert.match(await at(".voc h1").innerText(),/4 von 5/);
  await page.reload();await at("#voc-go").waitFor();
  await pref("mode","en");await pref("filter","miss");await count(1);
  await pref("filter","due");await count(1);
  await click("#voc-go");await click("#voc-skip");await click('[data-mark="0"]');await click("#voc-repeat");
  assert.equal(await at("#voc-input").inputValue(),"");
  await at("#voc-input").fill("alternate");await at("#voc-input").press("Enter");
  await click('[data-mark="2"]');await click("#voc-back");
  assert.equal(await at("#voc-go").count(),0);
  await pref("filter","all");await pref("mode","de");await pref("size","5");await pref("kind","test");
  await click("#voc-go");
  for(let i=0;i<5;i++){
    const word=await at("#voc-question").innerText();
    const card=cards.find(v=>v.en[0]===word);
    assert.equal(await at(".voc-compare").count(),0);
    await at("#voc-input").fill(card.de.at(-1));await at("#voc-input").press("Enter");
  }
  for(let i=0;i<5;i++){await at(".voc-ok").waitFor();await click('[data-mark="2"]');}
  assert.match(await at(".voc h1").innerText(),/5 von 5/);
  await click("#voc-back");
  await page.setViewportSize({width:365,height:795});await page.emulateMedia({colorScheme:"dark"});
  await pref("mode","def");await pref("size","99999");await pref("kind","practice");await count(defs.length);
  await assertFit();await shot("phone");await click("#voc-go");
  const word=await at("#voc-question").innerText();
  const def=defs.find(v=>v.en[0]===word);
  await assertFit();await shot("prompt");
  assert(!(await at("#app").innerText()).includes(def.definition));
  await at("textarea").fill(def.definition);await click('button[type="submit"].knopf.primaer:visible');
  assert((await at(".voc-compare").innerText()).includes(def.criteria));
  await assertFit();await shot("feedback");
  const fid=await page.evaluate(()=>FB.kern.alleKarten().find(c=>c.vocab)._fach);
  for(const hash of ["fach-"+fid,"lernen","tests","start"]){
    await page.goto(root+"#"+hash);await at(".voc-link").first().waitFor();await assertFit();
  }
  assert.deepEqual(errors,[]);
  console.log("OK",cards.length,"words",defs.length,"definitions. Typed, reverse, test, self-rating, due, retry, persistence, mobile fit and navigation.");
 } finally {await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
