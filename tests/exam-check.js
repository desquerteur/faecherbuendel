// Standalone browser smoke check. No local server, personal data or AI required.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const path = require("node:path");
(async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({viewport:{width:360,height:800}});
    page.setDefaultTimeout(4000);
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.route("http://fixture.invalid/**", route => route.fulfill({
      contentType:"text/html", body:'<main id="app"></main>'
    }));
    await page.goto("http://fixture.invalid/");
    await page.addStyleTag({path:path.resolve(__dirname,"../app.css")});
    await page.addScriptTag({path:path.resolve(__dirname,"../markdown.js")});
    await page.evaluate(() => {
      const topics = ["A","B"].map(name => ({name,ref:"S. 1",examCheck:[1,2,3].map(n =>
        [n+"/3", "Result "+n, "Book <img>", "Practise "+n])}));
      const plan = {id:"mock",date:"2099-01-01",title:"Test",subject:"Mock",topics,
        sessions:[{day:"2098-12-01",title:"Test",minutes:10}]};
      window.FB = {kern:{heuteIso:()=>"2098-01-01",esc:s=>FBMarkdown.fractions(s)},
        lokal:{plans:[plan]},seite:(_,render)=>{
          window.onhashchange=()=>render(location.hash.slice("#lernplan-".length));
        }};
    });
    await page.addScriptTag({path:path.resolve(__dirname,"../plans.js")});
    await page.evaluate(()=>document.querySelector("#app").innerHTML=FB.planLink(null));
    const first = s => page.locator(s).first();
    await first('a[href*="check~"]').click();
    await first(".check-grid a").click();
    await first("#sp-draft0").fill("1/2 <img>");
    await first("#sp-preview0 .math-ratio").waitFor();
    assert.equal(await page.locator(".check-key,img").count(),0);
    await first('a[href*="~key~"]').click();
    await first(".check-key").waitFor();
    assert.equal(await page.locator(".check-key").count(),3);
    await first('[data-grade="no"]').click();
    await first('[data-task="1"][data-grade="yes"]').click();
    await first('a[href="#lernplan-check~mock"]').click();
    await first(".check-no").waitFor();
    assert.equal(await page.locator(".check-yes").count(),1);
    assert.match(await first(".check-grid tbody").innerText(),/Practise 1/);
    await first(".check-grid a").click();
    assert.equal(await first("#sp-draft0").inputValue(),"1/2 <img>");
    await first("#sp-draft0").fill("changed");
    await first('a[href="#lernplan-check~mock"]').click();
    await first(".check-yes").waitFor();
    assert.equal(await page.locator(".check-no").count(),0);
    assert.deepEqual(errors,[]);
    console.log("OK: levels, hidden key, draft persistence, independent marks and retry.");
  } finally { await browser.close(); }
})().catch(err=>{console.error(err);process.exitCode=1;});
