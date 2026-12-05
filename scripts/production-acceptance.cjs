// One-off, read-only production acceptance checks. No credentials, POST or deployment.
const fs=require('node:fs'),{createHash}=require('node:crypto'),{chromium}=require('playwright');
const site='https://anml21.github.io',worker='https://anml21-auth.mseanml21.workers.dev';
const hash=b=>createHash('sha256').update(b).digest('hex');
const out=(type,data)=>console.log('OAT '+type+' '+JSON.stringify(data));
const expected='anml-auth-v19-resumable-scan';
const paths=['index.html','section.html','admin.html','site-content.js','seo.js','editor-navigation.js','content.js','robots.txt','sitemap.xml','data/papers.json','data/professor.json','data/news.json','data/gallery.json'];
async function get(url){const r=await fetch(url,{signal:AbortSignal.timeout(18000),headers:{'Cache-Control':'no-cache'},redirect:'follow'});return {status:r.status,url:r.url,headers:r.headers,body:Buffer.from(await r.arrayBuffer())}}
async function pool(items,n,fn){let i=0;await Promise.all(Array.from({length:n},async()=>{while(i<items.length){const item=items[i++];try{await fn(item)}catch(e){out('error',{item,message:String(e.message).slice(0,400)})}}}))}
(async()=>{
 let available=false;
 await pool(paths,4,async p=>{const r=await get(site+'/'+p);if(p==='index.html'&&r.status===200)available=true;out('file',{path:p,status:r.status,match:hash(r.body)===hash(fs.readFileSync(p))})});
 await pool(['/version','/session','/admin.html','/api/data-manifest','/api/maintenance/history?head='+'a'.repeat(40)+'&path=data%2Fpapers.json&page=1'],2,async p=>{
 const r=await get(worker+p);let version;if(p==='/version')version=r.body.toString().slice(0,150);
 out('worker',{path:p,status:r.status,version,versionMatch:p==='/version'?r.body.toString().includes(expected):undefined,csp:!!r.headers.get('content-security-policy'),noStore:(r.headers.get('cache-control')||'').includes('no-store'),frame:r.headers.get('x-frame-options')});
 });
 const urls=[...fs.readFileSync('sitemap.xml','utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1].replaceAll('&amp;','&'));
 await pool(urls,4,async u=>{const r=await get(u),s=r.body.toString();const canonical=s.match(/<link\b[^>]*rel=["']canonical["'][^>]*href=["']([^"']+)["']/i)?.[1];out('seo',{path:new URL(u).pathname,status:r.status,canonical,match:canonical===u,title:s.match(/<title>([^<]+)<\/title>/i)?.[1],description:!!s.match(/<meta\b[^>]*name=["']description["']/i),unbuilt:s.includes('{% include_relative')})});
 if(!available){out('skip',{reason:'Public index was not reachable; live browser checks skipped'});return}
 const browser=await chromium.launch({headless:true});
 try{
  const scenarios=urls.flatMap(url=>[1440,390].map(width=>({url,width})));
  for(const url of [site+'/',site+'/section-professor.html',site+'/section-research-materials.html',site+'/section-paper.html',site+'/section-gallery.html',site+'/section-lecture.html'])scenarios.push({url,width:820});
  await pool(scenarios,3,async({url,width})=>{
    const ctx=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'});
    // Only first-party GET/HEAD, no authentication or data mutation.
    await ctx.route('**/*',r=>{const q=r.request();return new URL(q.url()).origin===site&&['GET','HEAD'].includes(q.method())?r.continue():r.abort()});
    const p=await ctx.newPage();p.setDefaultTimeout(12000);
    const errors=[],failed=[];
    p.on('pageerror',e=>errors.push(String(e.message).slice(0,150)));
    p.on('response',r=>{if(r.status()>=400&&new URL(r.url()).origin===site)failed.push({path:new URL(r.url()).pathname,status:r.status()})});
    try{
     const res=await p.goto(url,{waitUntil:'domcontentloaded',timeout:22000});
     const home=new URL(url).pathname==='/';
     try{await p.waitForFunction(home?()=>!!document.querySelector('#recent-publications article')||!!document.querySelector('#recent-publications [role=status]'):()=>window.ANMLDetailRendered===true)}catch{}
     await p.evaluate(()=>document.fonts.ready).catch(()=>{});
     const result=await p.evaluate(home=>({title:document.title,h1:document.querySelector('h1')?.textContent?.trim(),scrollWidth:document.documentElement.scrollWidth,viewport:innerWidth,rendered:home?!!document.querySelector('#recent-publications article'):window.ANMLDetailRendered===true,bodyLength:document.querySelector(home?'main':'#detail-content')?.innerText?.length||0,brokenImages:[...document.images].filter(i=>i.complete&&i.naturalWidth===0&&i.currentSrc&&new URL(i.currentSrc,location.href).origin===location.origin).map(i=>new URL(i.currentSrc,location.href).pathname).slice(0,10)}),home);
     out('page',{path:new URL(url).pathname,width,status:res?.status(),...result,errors:errors.slice(0,5),failed:failed.slice(0,5)});
    }catch(e){out('page',{path:new URL(url).pathname,width,error:String(e.message).slice(0,400)})}finally{await ctx.close()}
  });
  const ctx=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:'block'});
  await ctx.route('**/*',r=>new URL(r.request().url()).origin===site&&['GET','HEAD'].includes(r.request().method())?r.continue():r.abort());
  const p=await ctx.newPage();p.setDefaultTimeout(12000);
  const check=async(name,fn)=>{try{await fn();out('interaction',{name,pass:true})}catch(e){out('interaction',{name,pass:false,error:String(e.message).slice(0,350)})}};
  const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
  await check('menu keyboard',async()=>{await p.goto(site+'/');const menu=p.locator('header.top .menu');await menu.click();await p.keyboard.press('Tab');await p.waitForFunction(()=>{const n=document.getElementById('nav-links'),a=document.activeElement,t=[...n.children].find(c=>c.contains(a));return n.contains(a)&&t&&getComputedStyle(t).opacity==='1'});await p.keyboard.press('Shift+Tab');assert(await menu.evaluate(e=>e===document.activeElement),'Shift+Tab focus');await p.keyboard.press('Escape');assert(await menu.getAttribute('aria-expanded')==='false','Escape did not close')});
  await check('research legacy and language switch',async()=>{await p.goto(site+'/section.html?view=research&tab=general&topic=materials');await p.waitForFunction(()=>window.ANMLDetailRendered===true);assert((await p.locator('#detail-title').textContent()).includes('Functional Nanomaterials'),'English title');await p.locator('[data-language="ko"]').first().click();await p.waitForFunction(()=>document.getElementById('detail-title').textContent.includes('기능성 나노소재'));await p.reload();await p.waitForFunction(()=>window.ANMLDetailRendered===true&&document.documentElement.lang==='ko');assert((await p.locator('#detail-title').textContent()).includes('기능성 나노소재'),'Korean refresh');await p.locator('[data-language="en"]').first().click()});
  await check('gallery English titles',async()=>{await p.goto(site+'/section-gallery.html');await p.waitForFunction(()=>window.ANMLDetailRendered===true);assert((await p.locator('#detail-content').textContent()).includes('November 2026'),'English gallery title absent')});
  await check('paper search',async()=>{await p.goto(site+'/section-paper.html');await p.locator('#paper-search').fill('J. Lee');await p.waitForFunction(()=>document.querySelector('.paper-item mark'));assert(await p.locator('.paper-item').count()>0,'No results')});
  await check('four lecture cards',async()=>{await p.goto(site+'/section-lecture.html');await p.waitForFunction(()=>document.querySelectorAll('.lecture-card').length===4)});
  await ctx.close();
 }finally{await browser.close()}
})().catch(e=>{out('fatal',{message:String(e.message)});process.exitCode=1});
