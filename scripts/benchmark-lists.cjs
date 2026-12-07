// Read-only before/after benchmark. Every browser request is fulfilled from a
// checked-out source tree or a fixture; no production login, save or upload.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const {createHash,webcrypto}=require('node:crypto');
const {chromium}=require('playwright');
const base=process.env.ANML_PERF_BASE;
assert(/^[a-f0-9]{40}$/.test(base||''),'ANML_PERF_BASE must be a verified Git commit');
const root=process.cwd(),origin='http://localhost:4173',adminOrigin='https://anml21-auth.mseanml21.workers.dev';
const read=p=>fs.readFileSync(p);
// Resolve each variant's assets from its own tree, not a mixture of revisions.
// Keep live content fixtures identical to isolate code performance.
const beforePaths=new Set(execFileSync('git',['ls-tree','-r','--name-only','-z',base],{maxBuffer:16*1024*1024}).toString().split('\0').filter(Boolean));
const beforeFiles=new Map();
function beforeRead(p){
 if(!beforeFiles.has(p))beforeFiles.set(p,execFileSync('git',['show',base+':'+p],{maxBuffer:32*1024*1024}));
 return beforeFiles.get(p);
}
const head='a'.repeat(40);
const files=['content.js',...fs.readdirSync('data').filter(f=>f.endsWith('.json')).map(f=>'data/'+f)];
const fileMap=new Map(files.map(p=>{const bytes=read(p),sha=createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');return [p,{sha,size:bytes.length,content:bytes.toString('base64'),encoding:'base64'}]}));
const manifest={head,files:Object.fromEntries([...fileMap].map(([p,{sha,size}])=>[p,{sha,size}]))};
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.woff2':'font/woff2'};
const views=['paper','local-conference','international-conference','patent','news'];
const records={paper:'.paper-item','local-conference':'.archive-entry','international-conference':'.archive-entry',patent:'.archive-entry',news:'.news-record'};
const setups=[{name:'desktop',width:1440,height:900,cpu:1},{name:'mobile-emulation',width:390,height:844,cpu:4}];
const out={base,head:execFileSync('git',['rev-parse','HEAD']).toString().trim(),environment:'Isolated headless Chromium; local fixture assets; mobile viewport and 4x CPU slowdown, not a real mobile device; reduced motion; 3 repeated trials; no remote network timing.',samples:[]};
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  for(const setup of setups)for(let trial=0;trial<3;trial++)for(const variant of (trial%2?['after','before']:['before','after'])){
   const before=variant==='before';
   const exists=p=>before&&!fileMap.has(p)?beforePaths.has(p):fs.existsSync(p)&&fs.statSync(p).isFile();
   const source=p=>before&&!fileMap.has(p)?beforeRead(p):read(p);
   const worker=source('auth-worker.js').toString(),admin=source('admin.html').toString();
   const policyBlock=worker.match(/\/\* BEGIN ADMIN SCRIPT POLICY \*\/([\s\S]*?)\/\* END ADMIN SCRIPT POLICY \*\//)[1];
   const {adminScriptPolicy,prepareAdminDocument}=new Function('crypto','TextEncoder','btoa',policyBlock+'\nreturn {adminScriptPolicy,prepareAdminDocument:typeof prepareAdminDocument==="function"?prepareAdminDocument:null}')(webcrypto,TextEncoder,btoa);
   const release='c'.repeat(40),prefix='/admin-code/'+release+'/';
   const adminDoc=prepareAdminDocument?await prepareAdminDocument(admin,release):{body:admin,policy:await adminScriptPolicy(admin)};
   const context=await browser.newContext({viewport:{width:setup.width,height:setup.height},serviceWorkers:'block',reducedMotion:'reduce'});
   await context.route('**/*',async route=>{
    const req=route.request(),u=new URL(req.url());if(![origin,adminOrigin].includes(u.origin))return route.abort();
    const p=decodeURIComponent(u.pathname),json=(body,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(body)});
    if(req.method()!=='GET')return json({message:'All writes disabled'},403);
    if(p==='/session')return json({id:42,login:'fixture',role:'owner'});
    if(p==='/version')return json({version:'anml-auth-v26-retire-legacy'});
    if(p==='/api/data-manifest')return json(manifest);
    if(p==='/api/git/ref/heads/main')return json({object:{sha:head}});
    if(p.startsWith('/api/contents/')){const entry=fileMap.get(p.slice('/api/contents/'.length));return entry?json(entry):json({},404)}
    if(p.startsWith('/api/'))return json({},404);
    const rel=p==='/'?'index.html':p.startsWith(prefix)?'admin-code/'+p.slice(prefix.length):p.replace(/^\/admin-assets\//,'/').slice(1),target=path.resolve(root,rel);
    if(!target.startsWith(root+path.sep)||rel!==path.relative(root,target).split(path.sep).join('/')||!exists(rel))return route.fulfill({status:404,body:'Not found'});
    if(rel==='admin.html')return route.fulfill({body:adminDoc.body,contentType:'text/html; charset=utf-8',headers:{'Content-Security-Policy':adminDoc.policy}});
    return route.fulfill({body:source(rel),contentType:mime[path.extname(target)]||'application/octet-stream'});
   });
   const page=await context.newPage();page.setDefaultTimeout(30000);
   const cdp=await context.newCDPSession(page);await cdp.send('Emulation.setCPUThrottlingRate',{rate:setup.cpu});
   await page.addInitScript(()=>document.addEventListener('anml-detail-rendered',()=>{
    const renderMs=performance.now(),selector='.paper-item,.archive-entry,.news-record';
    window.fixturePerf={renderMs,nodes:document.getElementsByTagName('*').length,rows:document.querySelectorAll(selector).length};
   },{once:true}));
   for(const view of views){
    await page.goto(origin+'/section.html?view='+view+(view==='news'?'&category=lab':''),{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>!!window.fixturePerf);
    const data=await page.evaluate(()=>window.fixturePerf);
    out.samples.push({variant,setup:setup.name,trial,view,...data});
    assert(data.rows>0&&data.nodes>0);
    // The complete record set must still be available to printing and native find.
    await page.evaluate(()=>window.dispatchEvent(new Event('beforeprint')));
    assert((await page.locator(records[view]).count())>=data.rows);
   }
   await page.goto(adminOrigin+'/admin.html',{waitUntil:'domcontentloaded'});
   await page.locator('#workspace').waitFor({state:'visible'});
   for(const view of ['admin-paper','admin-local-conference']){
    if(view==='admin-paper')await page.locator('#tabPaper').click();
    else{await page.locator('#tabArchive').click();await page.locator('#archiveKind').selectOption('local')}
    const list=view==='admin-paper'?'list':'archiveList';
    await page.locator('#'+list+' .paper-row').first().waitFor();
    const data=await page.evaluate(id=>{
     const root=document.getElementById(id),rows=root.querySelectorAll('.paper-row'),first=rows[0];
     const count=rows.length,t=performance.now();rows[1].click();const selectMs=performance.now()-t;
     return {selectMs,nodes:root.getElementsByTagName('*').length,rows:count,reused:first===root.querySelector('.paper-row')};
    },list);
    out.samples.push({variant,setup:setup.name,trial,view,...data});
    assert(data.rows>1);
   }
   await context.close();
  }
 }finally{await browser.close()}
 const median=values=>values.slice().sort((a,b)=>a-b)[Math.floor(values.length/2)];
 out.summary=[];
 for(const setup of setups)for(const view of [...views,'admin-paper','admin-local-conference']){
  const row={setup:setup.name,view};
  for(const variant of ['before','after']){
   const samples=out.samples.filter(x=>x.setup===setup.name&&x.view===view&&x.variant===variant),field=view.startsWith('admin-')?'selectMs':'renderMs';
   row[variant]={ms:Number(median(samples.map(x=>x[field])).toFixed(1)),initialNodes:median(samples.map(x=>x.nodes)),initialRows:median(samples.map(x=>x.rows))};
   if(view.startsWith('admin-'))row[variant].reused=samples.every(x=>x.reused);
  }
  out.summary.push(row);
 }
 fs.writeFileSync('list-performance.json',JSON.stringify(out,null,2)+'\n');
 console.log(JSON.stringify(out.summary,null,2));
})().catch(e=>{console.error(e);process.exitCode=1});
