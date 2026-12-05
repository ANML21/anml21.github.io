// Targeted live retest of publication search, using actual CSS Custom Highlight API.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const site='https://anml21.github.io';
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  const ctx=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:'block'});
  await ctx.route('**/*',r=>new URL(r.request().url()).origin===site&&['GET','HEAD'].includes(r.request().method())?r.continue():r.abort());
  const p=await ctx.newPage();p.setDefaultTimeout(15000);
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  for(const url of ['/section-paper.html','/section.html?view=paper']){
   await p.goto(site+url,{waitUntil:'domcontentloaded'});await p.waitForFunction(()=>window.ANMLDetailRendered===true);
   const total=Number(await p.locator('.paper-results strong').textContent());
   await p.locator('#paper-search').fill('J. Lee');
   await p.waitForFunction(()=>CSS.highlights.get('anml-search-match')?.size>0);
   const inspect=()=>p.evaluate(()=>({count:Number(document.querySelector('.paper-results strong').textContent),shown:document.querySelectorAll('.paper-item:not([hidden])').length,highlights:CSS.highlights.get('anml-search-match')?.size||0,q:new URL(location.href).searchParams.get('q'),status:new URL(location.href).searchParams.get('status')}));
   await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
   const search=await inspect();assert(search.count>0&&search.count<total&&search.count===search.shown&&search.q==='J. Lee');
   await p.locator('#paper-status').selectOption('published');
   await p.waitForFunction(()=>new URL(location.href).searchParams.get('status')==='published'&&CSS.highlights.get('anml-search-match')?.size>0);
   await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
   const filtered=await inspect();assert(filtered.count>0&&filtered.count<=search.count&&filtered.count===filtered.shown);
   await p.reload();await p.waitForFunction(()=>window.ANMLDetailRendered===true&&CSS.highlights.get('anml-search-match')?.size>0);
   await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
   const reload=await inspect();assert.deepEqual(reload,filtered);assert(await p.evaluate(()=>[...CSS.highlights.get('anml-search-match')].every(range=>!range.startContainer.parentElement.closest('[hidden]'))),'Hidden range remains');
   await p.locator('#paper-search').fill('zzzz-no-matching-paper-zzzz');
   await p.waitForFunction(()=>document.querySelector('.paper-results strong').textContent==='0'&&!CSS.highlights.has('anml-search-match'));
   console.log('OAT search '+JSON.stringify({url,total,search,filtered,reload,empty:true,errors}));
  }
  await ctx.close();
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
