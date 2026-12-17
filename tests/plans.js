// Isolated profile, mock AI only. No real plans, vault, keys or provider.
const { chromium }=require("playwright");
const { spawn }=require("child_process");
const assert=require("node:assert/strict");
const path=require("node:path");
(async()=>{
 const py=process.env.FB_TEST_PYTHON||path.join(__dirname,"..","pipeline",".venv",process.platform==="win32"?"Scripts/python.exe":"bin/python");
 const server=spawn(py,[path.join(__dirname,"local_fixture.py")],{windowsHide:true});
 let browser;
 try {
  const url=await new Promise((ok,no)=>{
   const timer=setTimeout(()=>no(Error("Fixture timeout")),15000);
   server.stdout.once("data",b=>{clearTimeout(timer);ok(b.toString().trim());});
   server.stderr.on("data",b=>process.stderr.write(b));server.on("error",no);
  });
  browser=await chromium.launch();
  const page=await browser.newPage({viewport:{width:375,height:812}});
  const errors=[];page.on("pageerror",e=>errors.push(e.message));
  page.setDefaultTimeout(4500);
  const el=s=>page.locator(s),click=s=>el(s).first().click();
  const fit=async()=>assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),page.url());
  await page.goto(url+"/#tests");await click('a[href^="#lernplan-neu"]');
  await el("#sp-title").fill("Mock exam");
  await el("#sp-custom").fill("Topic A\nTopic B\nTopic A");
  await fit();await click("#sp-form button");
  await el("#sp-open").waitFor();await fit();
  assert.equal(await el("#sp-filter option").count(),3);
  await click('[data-index="0"]');await page.getByText("1 / 4 Blöcke erledigt").waitFor();
  await page.reload();await page.getByText("1 / 4 Blöcke erledigt").waitFor();
  await click("#sp-check");await click('[data-panel="sources"]');
  await click("#sp-add");await el("#sp-list textarea").first().fill("ALLOW_CONTENT");
  await el("#sp-list select").first().selectOption("scope");
  await el("#sp-file").setInputFiles({name:"notes.txt",mimeType:"text/plain",buffer:Buffer.from("DENY_CONTENT")});
  await el("#sp-list select").nth(1).waitFor();
  await click("#sp-add");await el("#sp-list textarea").nth(2).fill("CHECK_ONLY");
  await el("#sp-list select").nth(2).selectOption("check");
  await fit();await click("#sp-save");await page.getByText("Lokal gespeichert ✓").waitFor();
  await click("#sp-preview");await el("#sp-preview-box pre").waitFor();
  const text=await el("#sp-preview-box pre").innerText();
  assert(text.includes("ALLOW_CONTENT")&&!text.includes("DENY_CONTENT")&&!text.includes("CHECK_ONLY"));
  await fit();await click("#sp-send");await page.getByText(/Mock lesson/).first().waitFor();
  assert.equal(await el("#sp-output img").count(),0);
  await el("#sp-mode").selectOption("check");assert.equal(await el("#sp-send").count(),0);
  await el("#sp-note").fill("Solution");await click("#sp-preview");await el("#sp-preview-box pre").waitFor();
  assert((await el("#sp-preview-box pre").innerText()).includes("CHECK_ONLY"));
  await page.reload();await click('[data-panel="sources"]');assert.equal(await el("#sp-list select").count(),3);
  const code=await page.evaluate(async()=> {
    const L=FB.lokal,plan=L.plans[0];
    const post=async(path,v)=> (await fetch("/api/plans"+path,{method:"POST",headers:{"X-FB-Token":L.token},body:JSON.stringify(v)})).status;
    const cfg={provider:"openai",model:"fixture",mode:"schule",language:"de",endpoint:"http://127.0.0.1:1234"};
    const req={plan,mode:"practice",topic:-1,note:""};
    const preview=async()=> (await L.api("/api/plans/preview",{method:"POST",body:JSON.stringify(req)})).json();
    const before=await preview();
    await L.api("/api/settings",{method:"POST",body:JSON.stringify(cfg)});
    const after=await preview();
    return [(await fetch("/api/plans")).status,await post("",{...plan,rev:0}),await post("/ask",{...req,tag:before.tag,consent:true}),
     await post("/ask",{...req,tag:after.tag}),await post("/ask",{...req,tag:after.tag,consent:true})];
  });
  assert.deepEqual(code,[403,400,400,400,200]);assert.deepEqual(errors,[]);
  console.log("OK: create, dedupe, tracking, mobile, text import, role isolation, provider switch, consent, revision conflict.");
 } finally {if(browser)await browser.close();server.kill();}
})().catch(err=>{console.error(err);process.exitCode=1;});
