// Isolated Chromium smoke tests. Every request is fulfilled locally or aborted.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {createHash,webcrypto}=require('node:crypto');
const {chromium}=require('playwright');
const {expectedWorkerBuild}=require('./worker-version.cjs');
const currentWorkerBuild=expectedWorkerBuild();
const root=process.cwd(),origin='http://localhost:4173',adminOrigin='https://anml21-auth.mseanml21.workers.dev';
const previewOrigin='https://anml21-preview.mseanml21.workers.dev';
const read=p=>fs.readFileSync(p);
const admin=read('admin.html').toString(),worker=read('auth-worker.js').toString();
const block=worker.match(/\/\* BEGIN ADMIN SCRIPT POLICY \*\/([\s\S]*?)\/\* END ADMIN SCRIPT POLICY \*\//)[1];
const {prepareAdminDocument}=new Function('crypto','TextEncoder','btoa',block+'\nreturn {prepareAdminDocument}')(webcrypto,TextEncoder,btoa);
const publicBlock=worker.match(/\/\* BEGIN PUBLIC PROXY SCRIPT POLICY \*\/([\s\S]*?)\/\* END PUBLIC PROXY SCRIPT POLICY \*\//)[1];
const {publicProxyPolicy}=new Function('crypto','TextEncoder','btoa',publicBlock+'\nreturn {publicProxyPolicy}')(webcrypto,TextEncoder,btoa);
const head='a'.repeat(40),old='b'.repeat(40);
const files=['content.js',...fs.readdirSync('data').filter(f=>f.endsWith('.json')).map(f=>'data/'+f)];
const fileMap=new Map(files.map(p=>{const bytes=read(p),sha=createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');return [p,{sha,size:bytes.length,content:bytes.toString('base64'),encoding:'base64'}]}));
const manifest={head,files:Object.fromEntries([...fileMap].map(([p,{sha,size}])=>[p,{sha,size}]))};
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.woff2':'font/woff2'};
const img1='covers/detail.webp',img2='covers/overview.webp';
const historical=JSON.parse(read('data/professor.json').toString());
Object.assign(historical.sitePages.research.fields[0],{img:img1,overviewImg:img2});
const historyFixture={encoding:'base64',content:Buffer.from(JSON.stringify(historical)).toString('base64')};
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  const context=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:'block',reducedMotion:'no-preference'});
  const fixtureRelease='c'.repeat(40);
  const adminDocument=await prepareAdminDocument(admin,fixtureRelease);
  const moduleFixture=await prepareAdminDocument('<!doctype html><html><head><link rel="stylesheet" href="/admin-code/fixture.css"></head><body><div id="fixture">Approved module</div><script type="module" src="/admin-code/fixture.mjs"></script></body></html>',fixtureRelease);
  const fixturePrefix='/admin-code/'+fixtureRelease+'/';
  const workerHandler=(await import('data:text/javascript;base64,'+Buffer.from(worker).toString('base64'))).default;
  const isolatedEnv={PREVIEW_ISOLATION:'1'};
  for(const pathname of ['/admin.html','/session','/api/save','/api/write/commit','/api/data-manifest','/login','/edit-bridge','/admin-assets/example.jpg']){
   const denied=await workerHandler.fetch(new Request(previewOrigin+pathname),{});assert.equal(denied.status,404,pathname);assert.equal(denied.headers.get('Access-Control-Allow-Origin'),null);
  }
  assert.equal((await workerHandler.fetch(new Request(adminOrigin+'/site-content.js'),isolatedEnv)).status,404);
  const redirectedPublicDocument=await workerHandler.fetch(new Request(adminOrigin+'/section.html?view=professor'),isolatedEnv);assert.equal(redirectedPublicDocument.status,303);assert.equal(redirectedPublicDocument.headers.get('Location'),previewOrigin+'/section.html?view=professor');
  const previewPolicies=new Map(await Promise.all(['index.html','section.html'].map(async file=>[file,await publicProxyPolicy(read(file).toString(),previewOrigin)])));
  let isolatedMode=false;
  const publicPolicies=new Map(await Promise.all(['index.html','section.html'].map(async file=>[file,await publicProxyPolicy(read(file).toString(),adminOrigin)])));
  for(const csp of publicPolicies.values()){
   assert(csp.includes("script-src-attr 'none'"));
   assert(csp.includes(adminOrigin+'/site-content.js'));
   assert(!csp.split(';').find(x=>x.trim().startsWith('script-src ')).includes("'unsafe-inline'"));
  }
  await assert.rejects(()=>publicProxyPolicy(read('index.html').toString()+'<script src="/content.js"></script>',adminOrigin),/Unexpected public script source/);
  let failPath='',failAfterSave=false,dropSaveResponse=false,saveStatus=409,saveCalls=0,lastSaveBody=null,restoreBody=null,deployStatus='in_progress',deployCalls=0,uploadDelay=false,applyMockSaves=false;
  let savedHead='d'.repeat(40);const fixtureCommits=new Map(),fixtureDiffs=new Map();let applyMaintenanceRestore=false,restoreCalls=0,deleteCalls=0,unusedFixture=[],maintenanceScanCalls=0;
  let preparedWrites=false,prepareCalls=0,publishCalls=0,dropPrepare=false,dropPublishBefore=false,dropPublishAfter=false;
  const stagedSaves=new Map();
  function applyFixtureSave(body,sha){
   for(const f of body.files){
    const bytes=Buffer.from(f.content),blob=createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
    fileMap.set(f.path,{sha:blob,size:bytes.length,content:bytes.toString('base64'),encoding:'base64'});manifest.files[f.path]={sha:blob,size:bytes.length};
   }
   fixtureCommits.set(sha,{sha,message:body.message,parents:[{sha:body.head}]});
   manifest.head=sha;
  }
  let historicalPapers=null;
  await context.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url());
   if(u.origin!==origin&&u.origin!==adminOrigin&&u.origin!==previewOrigin)return route.abort();
   const p=decodeURIComponent(u.pathname);
   const json=(body,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(body)});
   if(p===failPath)return json({message:'Fixture outage'},503);
   if(u.origin===adminOrigin&&p==='/module-policy-fixture')return route.fulfill({contentType:'text/html',headers:{'Content-Security-Policy':moduleFixture.policy},body:moduleFixture.body});
   if(u.origin===adminOrigin&&p===fixturePrefix+'fixture.mjs')return route.fulfill({contentType:'text/javascript',body:"import {approved} from './dependency.mjs';window.approvedModule=approved"});
   if(u.origin===adminOrigin&&p===fixturePrefix+'dependency.mjs')return route.fulfill({contentType:'text/javascript',body:'export const approved=true;'});
   if(u.origin===adminOrigin&&p===fixturePrefix+'fixture.css')return route.fulfill({contentType:'text/css',body:'#fixture{color:rgb(1, 2, 3)}'});
   if(u.origin===adminOrigin&&p.startsWith(fixturePrefix)){
    const asset=p.slice(fixturePrefix.length);
    if(!['bootstrap.js','admin-app.js','admin.css'].includes(asset))return route.fulfill({status:404,body:'Not found'});
    return route.fulfill({path:'admin-code/'+asset,contentType:mime[path.extname(asset)]});
   }
   if(u.origin===previewOrigin&&(/^\/(?:admin(?:[\/.-]|$)|api(?:\/|$)|session(?:\/|$)|login(?:\/|$)|edit-bridge(?:\/|$))/i.test(p)))return route.fulfill({status:404,body:'Not found'});
   if(p==='/edit-bridge'&&isolatedMode){const res=await workerHandler.fetch(new Request(u.href),isolatedEnv);return route.fulfill({status:res.status,headers:Object.fromEntries(res.headers),body:await res.text()})}
   if(p==='/admin-navigation-source'&&isolatedMode)return route.fulfill({contentType:'text/plain',body:read('index.html')});
   if(p==='/session')return json({id:42,login:'fixture',role:'owner'});
   if(p==='/version')return json(isolatedMode?{version:currentWorkerBuild,previewOrigin}:{version:'anml-auth-v25-public-rendering'});
   if(p==='/api/data-manifest')return json({...manifest,writeProtocol:preparedWrites?'prepared-v1':undefined});
   if(p.startsWith('/api/contents/')){
    if(p==='/api/contents/data/professor.json'&&u.searchParams.get('ref')===old)return json(historyFixture);
    if(p==='/api/contents/data/papers.json'&&u.searchParams.get('ref')===old&&historicalPapers)return json({encoding:'base64',content:Buffer.from(JSON.stringify(historicalPapers)).toString('base64')});
    const file=fileMap.get(p.slice('/api/contents/'.length));return file?json(file):json({},404)
   }
   if(p==='/api/git/ref/heads/main')return json({object:{sha:manifest.head}});
   if(p.startsWith('/api/git/commits/')&&fixtureCommits.has(p.split('/').at(-1)))return json(fixtureCommits.get(p.split('/').at(-1)));
   if(p.startsWith('/api/compare/')&&fixtureDiffs.has(p.split('...').at(-1)))return json(fixtureDiffs.get(p.split('...').at(-1)));
   if(p==='/api/maintenance/scan'&&req.method()==='POST'){maintenanceScanCalls++;return json({head:manifest.head,proof:'fixture',treeSHA:'c'.repeat(40),scanComplete:true,scannedFiles:1,protectedCount:0,groups:{images:0,data:0,other:0,thumbnails:0},total:0,count:1,unused:unusedFixture,legacy:[],largest:[]});}
   if(p==='/api/maintenance/history')return json([manifest.head,old].map(sha=>({sha,commit:{message:'Fixture '+sha.slice(0,7),author:{name:'fixture',date:'2026-12-05T00:00:00Z'}}})));
   if(p==='/api/maintenance/restore'&&req.method()==='POST'){
    restoreCalls++;restoreBody=req.postDataJSON();
    if(!applyMaintenanceRestore)return json({message:'Fixture: no real restore'},409);
    const f=restoreBody,bytes=Buffer.from(f.content),sha=createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
    fileMap.set(f.path,{sha,size:bytes.length,content:bytes.toString('base64'),encoding:'base64'});manifest.files[f.path]={sha,size:bytes.length};
    fixtureCommits.set(savedHead,{sha:savedHead,message:'Restore '+f.path+' · '+f.label+' from '+f.source.slice(0,12),parents:[{sha:f.head}]});manifest.head=savedHead;
    if(dropSaveResponse){failPath='/api/git/ref/heads/main';return route.abort('failed')}
    return json({sha:savedHead,previous:f.head});
   }
   if(p==='/api/maintenance/delete'&&req.method()==='POST'){
    deleteCalls++;const b=req.postDataJSON();
    fixtureCommits.set(savedHead,{sha:savedHead,message:'Remove '+b.paths.length+' unreferenced image files',parents:[{sha:b.head}]});
    fixtureDiffs.set(savedHead,{total_commits:1,commits:[{sha:savedHead}],files:b.paths.map(filename=>({filename,status:'removed'}))});
    unusedFixture=unusedFixture.filter(f=>!b.paths.includes(f.path));manifest.head=savedHead;
    if(dropSaveResponse){failPath='/api/git/ref/heads/main';return route.abort('failed')}
    return json({sha:savedHead,deleted:b.paths.length});
   }
   if(p==='/api/upload'&&req.method()==='POST'){if(uploadDelay)await new Promise(r=>setTimeout(r,120));return json({receipt:'fixture-only'})}
   if(p==='/api/save'&&req.method()==='POST'){
    if(u.search==='?prepare=1'){
     assert(preparedWrites);
     prepareCalls++;
     if(dropPrepare)return route.abort('failed');
     const ticket='prepared-'+prepareCalls;
     stagedSaves.set(ticket,{body:req.postDataJSON(),sha:savedHead});
     return json({ticket,sha:savedHead});
    }
    saveCalls++;lastSaveBody=req.postDataJSON();
    if(saveStatus===200&&applyMockSaves){
     applyFixtureSave(lastSaveBody,savedHead);
     if(failAfterSave)failPath='/api/data-manifest';
     if(dropSaveResponse){failPath='/api/git/ref/heads/main';return route.abort('failed')}
    }
    return saveStatus===200?json({sha:savedHead}):json({message:'Fixture save rejection'},saveStatus);
   }
   if(p==='/api/write/commit'&&req.method()==='POST'){
    publishCalls++;
    if(dropPublishBefore)return route.abort('failed');
    const {body,sha}=stagedSaves.get(req.postDataJSON().ticket);
    if(manifest.head!==sha){
     assert.equal(manifest.head,body.head);
     saveCalls++;applyFixtureSave(body,sha);
    }
    if(dropPublishAfter){failPath='/api/git/ref/heads/main';return route.abort('failed')}
    return json({sha});
   }
   if(p==='/api/actions/runs'){deployCalls++;return json({workflow_runs:[{name:'pages build and deployment',head_sha:savedHead,status:deployStatus==='in_progress'?'in_progress':'completed',conclusion:deployStatus==='in_progress'?null:deployStatus,created_at:'2026-12-05T00:00:00Z',html_url:'https://github.com/ANML21/anml21.github.io/actions/runs/123'}]})}
   if(p==='/api/maintenance/history-tree')return json(u.searchParams.get('ref')===old?[[img1,'old1'],[img2,'old2']]:[[img2,'new2']]);
   if(p.startsWith('/api/'))return json({message:'Unexpected mock API'},404);
   if(req.method()!=='GET')return json({message:'No actual writes permitted'},403);
   const rel=p==='/'?'index.html':p.replace(/^\/admin-assets\//,'/').slice(1);
   const target=path.resolve(root,/^section-[a-z0-9-]+\.html$/.test(rel)?'_site/'+rel:rel);
   if(!target.startsWith(root+path.sep)||!fs.existsSync(target)||!fs.statSync(target).isFile())return route.fulfill({status:404,body:'Not found'});
   if(rel==='admin.html')return route.fulfill({contentType:'text/html',headers:{'Content-Security-Policy':adminDocument.policy},body:adminDocument.body});
   const headers=u.origin===adminOrigin&&publicPolicies.has(rel)?{'Content-Security-Policy':publicPolicies.get(rel)}:u.origin===previewOrigin&&previewPolicies.has(rel)?{'Content-Security-Policy':previewPolicies.get(rel)}:{};
   return route.fulfill({path:target,contentType:mime[path.extname(target)]||'application/octet-stream',headers});
  });
  // Audit every exposed section target and representative record for each module
  // against the exact visible destination and its computed highlight style.
  isolatedMode=true;
  const highlightAdmin=await context.newPage();
  await highlightAdmin.goto(adminOrigin+'/admin.html');
  await highlightAdmin.locator('#workspace').waitFor();
  await highlightAdmin.locator('#tabPI').click();
  const [highlightPublic]=await Promise.all([context.waitForEvent('page'),highlightAdmin.locator('#adminPublicLink').click()]);
  const routes=['','view=introduction','view=professor','view=research&tab=general','view=research&tab=leader','view=facilities','view=lecture',
   'view=paper','view=leader-paper','view=patent','view=leader-patent','view=international-conference','view=local-conference','view=book',
   'view=news','view=news&category=lab','view=gallery','view=research-professor','view=postdoc','view=student','view=researcher','view=alumni','view=seminar'];
  const research=JSON.parse(read('data/professor.json')).sitePages.research;
  for(const [tab,fields] of [['general',research.fields],['leader',research.leader.fields]])for(const [i,row] of fields.entries())routes.push('view=research&tab='+tab+'&topic='+encodeURIComponent(row.topicId||row.frameworkRole||'field-'+(i+1)));
  const sendTarget=key=>highlightPublic.evaluate(key=>new Promise(resolve=>{
   const request=crypto.randomUUID();
   const receive=e=>{if(e.origin==='https://anml21-auth.mseanml21.workers.dev'&&e.data?.type==='ANML_ADMIN_DIRECT_RESULT'&&e.data.request===request){clearTimeout(timer);window.removeEventListener('message',receive);resolve(e.data.ok)}};
   const timer=setTimeout(()=>{window.removeEventListener('message',receive);resolve(null)},8000);
   window.addEventListener('message',receive);
   window.opener.postMessage({type:'ANML_ADMIN_DIRECT_EDIT',target:key,request},'https://anml21-auth.mseanml21.workers.dev');
  }),key);
  const checked=new Set();
  for(const query of routes){
   await highlightPublic.goto(previewOrigin+(query?'/section.html?'+query+'&anml-admin-entry=1':'/?anml-admin-entry=1'));
   if(query)await highlightPublic.waitForFunction(()=>window.ANMLDetailRendered===true);
   await highlightPublic.locator('.anml-visual-toolbar').waitFor({state:'visible'});
   await highlightPublic.locator('[data-visual-target]').first().waitFor({state:'attached'});
   const keys=await highlightPublic.locator('[data-visual-target]').evaluateAll(nodes=>[...new Set(nodes.map(n=>n.dataset.visualTarget))]);
   const recordModules=new Set();
   for(const key of keys){
    const [m,kind,third]=key.split(':');
    const record=/^paper:\d+$/.test(key)||m==='archive'&&!!third||m==='members'&&third==='person'||m==='alumni'&&kind==='person'||['gallery','news','seminars'].includes(m)&&!!kind;
    if(record){const type=m+':'+(m==='members'||m==='archive'?kind:'');if(recordModules.has(type))continue;recordModules.add(type)}
    if(checked.has(key))continue;
    assert.equal(await sendTarget(key),true,key+' must open');
    const node=highlightAdmin.locator('#workspace .admin-visual-highlight');
    assert.equal(await node.count(),1,key+' must highlight exactly one destination');
    assert(await node.isVisible(),key+' highlight is hidden');
    const actual=await node.evaluate(n=>({target:n.dataset.visualTarget||n.dataset.previewEditTarget||n.id,color:getComputedStyle(n).backgroundColor,outline:getComputedStyle(n).outlineColor,width:getComputedStyle(n).outlineWidth,cell:n.tagName==='TR'?getComputedStyle(n.cells[0]).backgroundColor:''}));
    const pageRoots={home:'homeLayout',introduction:'sitePageLayout',research:'sitePageLayout',facilities:'sitePageLayout',professor:'piLayout',paper:'paperLayout',archive:'archiveLayout',members:'extraLayout',alumni:'extraLayout',news:'extraLayout',gallery:'boardLayout',seminars:'weeklyLayout',lectures:'lectureLayout'};
    const pageLevel=key===m||!third&&['archive','members'].includes(m);
    const expected=record?({paper:'editor',archive:'archiveEditor',members:'extraEditor',alumni:'extraEditor',news:'extraEditor',gallery:'boardEditor'})[m]||key:pageLevel?pageRoots[m]:key.replace(/:overview-list-body$/,':overview-list');
    assert.equal(actual.target,expected,key+' wrong destination');
    assert.equal(actual.color,'rgb(255, 244, 194)',key+' background');
    assert.equal(actual.outline,'rgb(217, 119, 6)',key+' outline');
    assert.equal(actual.width,'4px',key+' outline width');
    if(actual.cell)assert.equal(actual.cell,'rgb(255, 244, 194)',key+' table cell');
    checked.add(key);
   }
  }
  assert.equal(await sendTarget('professor:missing-target'),false,'An unknown position must not report success');
  for(let i=0;i<4;i++)assert(checked.has('professor:summary:'+i),'Missing PI slot '+i);
  assert.equal(saveCalls,0);
  console.log('Visual highlight: '+checked.size+' targets across '+routes.length+' routes; exact destinations, yellow styles and missing-target rejection passed.');
  await highlightPublic.close();await highlightAdmin.close();
  isolatedMode=false;
  if(process.env.ANML_HIGHLIGHT_ONLY==='1')return;
  const modulePage=await context.newPage();
  await modulePage.goto(adminOrigin+'/module-policy-fixture');
  await modulePage.waitForFunction(()=>window.approvedModule===true&&getComputedStyle(document.querySelector('#fixture')).color==='rgb(1, 2, 3)');
  const moduleDenials=await modulePage.evaluate(async()=>{
   const blocked=[];document.addEventListener('securitypolicyviolation',e=>blocked.push(e.blockedURI));
   const inline=document.createElement('script');inline.textContent='window.unapproved=true';document.head.append(inline);
   const external=document.createElement('script');external.src='/content.js';document.head.append(external);
   const button=document.createElement('button');button.setAttribute('onclick','window.unapproved=true');document.body.append(button);button.click();
   await new Promise(r=>setTimeout(r,500));return {executed:window.unapproved===true,blocked};
  });
  assert.equal(moduleDenials.executed,false);
  assert(moduleDenials.blocked.includes('inline'));
  assert(moduleDenials.blocked.some(x=>x.endsWith('/content.js')));
  await modulePage.close();
  const page=await context.newPage();
  page.setDefaultTimeout(20000);
  await page.goto(origin+'/');
  await page.waitForFunction(()=>document.querySelector('#recent-news article')&&document.querySelector('#recent-publications article'));
  // Approved H layout on the live, data-backed homepage.
  await page.waitForSelector('.featured-grid .featured-choice');
  const homeLayout=async tab=>tab.evaluate(()=>{
   const one=s=>document.querySelector(s),style=s=>getComputedStyle(one(s));
   const px=s=>parseFloat(style(s).fontSize);
   const cols=style('.featured-grid').gridTemplateColumns.split(' ').map(parseFloat);
   return {
    colors:['#research-institute','.home-impact','.impact-grid strong'].map((s,i)=>style(s)[i===2?'color':'backgroundColor']),
    sizes:['#research .section-head h3','.card-body h3','.card-body p','.featured-copy h3','.choice-title','#news .item h3','.recent-paper-authors','.impact-grid strong','.pi-info h3'].map(px),
    topics:[...document.querySelectorAll('.research-editorial-row')].map(a=>new URL(a.href).searchParams.get('topic')),
    cols,overflow:document.documentElement.scrollWidth-document.documentElement.clientWidth,
    photo:style('.pi-photo').display,hero:one('.hero-main-title').scrollWidth-one('.hero-main-title').clientWidth
   };
  });
  const hDesktop=await homeLayout(page);
  console.log('H desktop',JSON.stringify(hDesktop));
  assert.deepEqual(hDesktop.colors,['rgb(8, 40, 76)','rgb(6, 40, 77)','rgb(255, 255, 255)']);
  assert.deepEqual(hDesktop.sizes,[34,23,18,25,20,19,17,46,34]);
  assert.deepEqual(hDesktop.topics.slice(0,3),['storage','photo','materials']);
  assert.equal(hDesktop.cols.length,2);
  assert(Math.abs(hDesktop.cols[0]/hDesktop.cols[1]-9/11)<.01);
  assert.notEqual(hDesktop.photo,'none');
  assert(hDesktop.overflow<=1);
  const verifyHomeSpacing=async tab=>{
   const box=await tab.evaluate(()=>{
    const news=document.querySelector('#news'),recent=document.querySelector('#publications');
    return [getComputedStyle(news).paddingRight,getComputedStyle(recent).paddingLeft,
     getComputedStyle(news).backgroundColor,news.getBoundingClientRect().width,
     document.querySelector('.home-updates').getBoundingClientRect().width];
   });
   assert.deepEqual(box.slice(0,3),['0px','0px','rgb(255, 255, 255)']);
   return box;
  };
  await verifyHomeSpacing(page);
  const choices=page.locator('.featured-choice');
  for(let i=(await choices.count())-1;i>=0;i--){
   await choices.nth(i).click();
   assert.equal(await choices.nth(i).getAttribute('aria-pressed'),'true');
   assert.equal(await page.locator('.featured-paper:not([hidden])').count(),1);
   assert.equal(await page.locator('.featured-paper').nth(i).isVisible(),true);
  }
  await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
  // The old index column must not constrain titles or descriptions when numbers are hidden.
  const mobileResearch=await context.newPage();
  await mobileResearch.addInitScript(()=>localStorage.setItem('anml21-language','ko'));
  await mobileResearch.goto(origin+'/');
  await mobileResearch.waitForSelector('#recent-news article',{state:'attached'});
  for(const width of [320,360,390,430,768,820]){
   await mobileResearch.setViewportSize({width,height:844});
   const layout=await homeLayout(mobileResearch);
   console.log('H responsive',width,JSON.stringify(layout));
   assert.deepEqual(layout.colors,hDesktop.colors);
   assert(layout.overflow<=1 && layout.hero<=1);
   if(width<=760){
    const box=await verifyHomeSpacing(mobileResearch);
    assert(Math.abs(box[3]-box[4])<1);
    assert.equal(layout.cols.length,1);
    assert.deepEqual(layout.sizes.slice(0,7),[24,19,16,20,17,17,17]);
    assert.equal(layout.sizes[8],21);
   }
   const widths=await mobileResearch.locator('#home .research-integrated-areas .research-editorial-row').evaluateAll(rows=>rows.map(row=>[row.clientWidth,...Array.from(row.querySelectorAll('.card-body,h3,p'),el=>el.clientWidth)]));
   assert(widths.length>0 && widths.every(([row,...parts])=>row>width*.6 && parts.length>=3 && parts.every(w=>w>=row*.9)), 'Research width at '+width+'px: '+JSON.stringify(widths));
   console.log('Research width',width,JSON.stringify(widths));
  }
  await mobileResearch.evaluate(()=>localStorage.removeItem('anml21-language'));
  await mobileResearch.goto(origin+'/section.html?view=seminar');
  await mobileResearch.waitForSelector('.weekly-upcoming',{state:'attached'});
  for(const width of [1440,1152,390,320]){
   await mobileResearch.setViewportSize({width,height:844});
   const tables=await mobileResearch.locator('.weekly-table-wrap').evaluateAll(nodes=>nodes.filter(n=>n.clientWidth).map(n=>[getComputedStyle(n).overflowY,n.clientWidth,n.scrollWidth]));
   console.log('Seminar width',width,JSON.stringify(tables));
   assert(tables.every(([y,w,sw])=>y==='visible' && sw<=w+1),'Seminar table overflow at '+width+'px');
  }
  await mobileResearch.close();
  // Infinite gallery loop: boundary transitions cover exactly one photo in either direction.
  const gallery=page.locator('.home-gallery-preview'),galleryTrack=gallery.locator('.home-slide-track');
  await galleryTrack.waitFor();
  const photoDots=gallery.locator('.home-slide-dot'),photoCount=await photoDots.count();
  assert(photoCount>=3,'Expected multiple homepage gallery photos');
  assert.equal(await gallery.locator('.home-slide-copy').count(),2);
  assert.equal(await gallery.locator('.home-slide-copy[aria-hidden=true][tabindex="-1"]').count(),2);
  const position=()=>galleryTrack.evaluate(e=>Math.round(-new DOMMatrixReadOnly(getComputedStyle(e).transform).m41/e.clientWidth));
  const target=()=>galleryTrack.evaluate(e=>Number(e.style.transform.match(/-?([0-9]+)%/)?.[1])/100);
  const settled=async expected=>{await page.waitForFunction(expected=>{const e=document.querySelector('.home-slide-track');return Math.abs(-new DOMMatrixReadOnly(getComputedStyle(e).transform).m41/e.clientWidth-expected)<.01},expected);assert.equal(await position(),expected)};
  await photoDots.last().click();await settled(photoCount);
  await gallery.getByRole('button',{name:/Next photo|다음 사진/}).click();
  assert.equal(await target(),photoCount+1);
  assert.equal(await photoDots.first().getAttribute('aria-current'),'true');
  await settled(1);
  await gallery.getByRole('button',{name:/Previous photo|이전 사진/}).click();
  assert.equal(await target(),0);
  assert.equal(await photoDots.last().getAttribute('aria-current'),'true');
  await settled(photoCount);
  await page.keyboard.press('ArrowRight');await settled(1);
  await gallery.locator('.home-slideshow').evaluate(e=>{
   e.dispatchEvent(new TouchEvent('touchstart',{touches:[new Touch({identifier:1,target:e,clientX:40})]}));
   e.dispatchEvent(new TouchEvent('touchend',{changedTouches:[new Touch({identifier:1,target:e,clientX:140})]}));
  });
  await settled(photoCount);
  // Rapid repeated clicks remain in the valid logical range.
  const nextPhoto=gallery.getByRole('button',{name:/Next photo|다음 사진/});
  await nextPhoto.evaluate(e=>{e.click();e.click();e.click()});
  await settled(3);
  assert.equal(await photoDots.nth(2).getAttribute('aria-current'),'true');
  // Autoplay uses the same boundary transition and restarts after manual interaction.
  await photoDots.last().click();await settled(photoCount);
  await page.evaluate(()=>document.activeElement?.blur());
  await page.mouse.move(1,1);
  await page.waitForFunction(expected=>document.querySelector('.home-slide-track')?.style.transform==='translateX(-'+((expected+1)*100)+'%)',photoCount,{timeout:10000});
  assert.equal(await photoDots.first().getAttribute('aria-current'),'true');
  await settled(1);
  await page.emulateMedia({reducedMotion:'reduce'});
  await photoDots.last().click();await nextPhoto.click();await settled(1);
  await page.emulateMedia({reducedMotion:'no-preference'});
  console.log('Home gallery infinite loop: next/previous, keyboard, swipe, rapid input and reduced motion passed.');
  const menu=page.locator('header.top .menu');
  await menu.click();
  await page.keyboard.press('Tab');
  await page.waitForFunction(()=>{
   const nav=document.getElementById('nav-links'),active=document.activeElement;
   if(!nav.contains(active))return false;
   const top=[...nav.children].find(n=>n.contains(active)),rect=active.getBoundingClientRect();
   return !!top&&getComputedStyle(top).opacity==='1'&&rect.left>=0&&rect.right<=innerWidth;
  });
  await page.keyboard.press('Shift+Tab');
  assert(await menu.evaluate(e=>e===document.activeElement));
  await page.keyboard.press('Shift+Tab');
  assert(await page.evaluate(()=>document.getElementById('nav-links').contains(document.activeElement)));
  await page.keyboard.press('Escape');
  assert.equal(await menu.getAttribute('aria-expanded'),'false');
  assert(await menu.evaluate(e=>e===document.activeElement));
  failPath='/data/papers.json';await page.reload();
  await page.waitForFunction(()=>document.querySelector('#recent-news article')&&document.querySelector('#home-featured-papers [role=status]')&&document.querySelector('#recent-publications [role=status]'));
  assert.equal(await page.locator('#home-paper-count').textContent(),'—');
  failPath='/data/news.json';await page.reload();
  await page.waitForFunction(()=>document.querySelector('#recent-publications article')&&document.querySelector('#recent-news [role=status]'));
  failPath='/data/local-conferences.json';
  await page.goto(origin+'/section.html?view=professor');
  await page.waitForFunction(()=>document.querySelector('.professor-name')&&document.querySelector('.professor-stat-link[href*="local-conference"]')?.textContent==='—');
  failPath='';
  await page.setViewportSize({width:390,height:844});
  await page.goto(origin+'/section.html?view=lecture');
  await page.waitForFunction(()=>document.querySelectorAll('.lecture-card').length===4);
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.goto(origin+'/section.html?view=research&tab=general');
  await page.locator('#research-tab-leader').click();
  assert.equal(await page.locator('#research-tab-leader').getAttribute('aria-selected'),'true');
  await page.goBack();
  await page.waitForFunction(()=>document.getElementById('research-tab-general')?.getAttribute('aria-selected')==='true');
  await page.goto(origin+'/section-professor.html');
  await page.waitForFunction(()=>document.querySelector('.professor-name'));
  assert.equal(await page.title(),'Prof. Seong-Ju Hwang | ANML21 · Yonsei University');
  assert.equal(new URL(page.url()).pathname,'/section-professor.html');
  assert.equal(await page.locator('.professor-summary-group').count(),4);
  assert.equal(await page.locator('.professor-summary-grid .professor-interest-topic').count(),6);
  assert.equal(await page.locator('#professor-section-4 .professor-interest-topic').count(),6);
  assert.equal(await page.locator('.professor-summary-grid .professor-interest-topic dt').first().textContent(),'Functional Nanomaterials');
  await page.locator('[data-language="ko"]').click();
  assert.equal(await page.locator('.professor-summary-grid .professor-interest-topic dt').first().textContent(),'기능성 나노소재');
  await page.locator('[data-language="en"]').click();
  assert.equal(await page.locator('.professor-section details[open]').count(),0);
  assert.equal(await page.locator('#professor-section-2 .professor-cv-row').count(),38);
  assert.equal(await page.locator('#professor-section-3 .professor-cv-row').count(),29);
  assert.equal(await page.locator('.professor-summary-grid').evaluate(e=>getComputedStyle(e).gridTemplateColumns.split(' ').length),1);
  await page.setViewportSize({width:1440,height:900});
  assert.equal(await page.locator('.professor-summary-grid').evaluate(e=>getComputedStyle(e).gridTemplateColumns.split(' ').length),2);
  assert.equal(await page.locator('.professor-photo').getAttribute('src'),JSON.parse(read('data/professor.json')).photo);
  await page.setViewportSize({width:390,height:844});
  assert.equal(await page.locator('link[rel=canonical]').getAttribute('href'),'https://anml21.github.io/section-professor.html');
  await page.goto(origin+'/section-research-materials.html');
  await page.waitForFunction(()=>!document.documentElement.hasAttribute('data-research-topic-pending')&&document.getElementById('detail-title')?.textContent.includes('Functional Nanomaterials'));
  assert.equal(await page.locator('link[rel=canonical]').getAttribute('href'),'https://anml21.github.io/section-research-materials.html');
  await page.goto(origin+'/section-research-leader.html');
  await page.waitForFunction(()=>document.getElementById('research-tab-leader')?.getAttribute('aria-selected')==='true');
  await page.locator('#research-tab-general').click();
  assert.equal(await page.locator('link[rel=canonical]').getAttribute('href'),'https://anml21.github.io/section-research.html');
  await page.goBack();
  await page.waitForFunction(()=>document.getElementById('research-tab-leader')?.getAttribute('aria-selected')==='true');
  await page.goto(origin+'/section.html?view=news');
  await page.locator('.news-category-tab').first().waitFor();
  // Read the rendered colors, including hover and keyboard focus states.
  async function newsContrast(){
   const ratios=await page.locator('.news-category-count').evaluateAll(nodes=>{
    const rgb=s=>s.match(/[0-9.]+/g).slice(0,3).map(Number);
    const lum=c=>c.map(x=>{x/=255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4}).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0);
    return nodes.map(n=>{const style=getComputedStyle(n),tab=getComputedStyle(n.closest('button')),back=tab.backgroundColor;const a=lum(rgb(style.color)),b=lum(back==='rgba(0, 0, 0, 0)'?[255,255,255]:rgb(back));return {ratio:(Math.max(a,b)+.05)/(Math.min(a,b)+.05),opacity:style.opacity}});
   });assert.equal(ratios.length,2);for(const r of ratios){assert(r.ratio>=4.5,JSON.stringify(r));assert.equal(r.opacity,'1')}
  }
  for(const width of [320,390,1440]){
   await page.setViewportSize({width,height:844});
   for(const tab of await page.locator('.news-category-tab').all()){
    await tab.click();await newsContrast();await tab.hover();await newsContrast();await tab.focus();await newsContrast();
   }
  }
  await page.setViewportSize({width:390,height:844});
  // Fixed SEO titles remain the same before and after delayed data rendering.
  for(const [view,file,title] of [['professor','professor.json','황성주 교수'],['paper','papers.json','연구 논문']]){
   await page.evaluate(()=>localStorage.setItem('anml21-language','ko'));
   await page.route('**/data/'+file+'*',async route=>{await new Promise(r=>setTimeout(r,1000));await route.fallback()});
   for(const target of ['/section-'+view+'.html','/section.html?view='+view]){
    await page.goto(origin+target,{waitUntil:'domcontentloaded'});
    await page.waitForFunction(expected=>document.title===expected,title+' | ANML21 · 연세대학교');
    await page.waitForFunction(()=>window.ANMLDetailRendered===true);
    assert.equal(await page.title(),title+' | ANML21 · 연세대학교');
   }
   await page.unroute('**/data/'+file+'*');
  }
  await page.evaluate(()=>localStorage.setItem('anml21-language','en'));
  // Capture the initial DOM at the renderer boundary, before idle construction.
  await page.addInitScript(()=>document.addEventListener('anml-detail-rendered',()=>{window.fixtureInitialArchiveRows=document.querySelectorAll('.archive-entry').length},{once:true}));
  for(const [view,file] of [['local-conference','local-conferences.json'],['international-conference','international-conferences.json']]){
   const total=JSON.parse(read('data/'+file)).length;
   await page.goto(origin+'/section.html?view='+view);
   await page.waitForFunction(()=>window.ANMLDetailRendered===true);
   const initial=await page.evaluate(()=>window.fixtureInitialArchiveRows);
   assert(initial>0&&initial<total,view+' initial '+initial+' of '+total);
   await page.evaluate(()=>window.dispatchEvent(new Event('beforeprint')));
   assert.equal(await page.locator('.archive-entry').count(),total);
   const query=JSON.parse(read('data/'+file)).at(-1).title;
   await page.locator('#archive-search').fill(query);
   assert(await page.locator('.archive-entry:not([hidden])').count()>0);
   await page.locator('#archive-search').fill('');
  }
  // Capture the initial list count before idle callbacks, and verify a
  // direct link to an older paper still materializes its year immediately.
  await page.addInitScript(()=>document.addEventListener('anml-detail-rendered',()=>{window.fixtureInitialPaperRows=document.querySelectorAll('.paper-item').length;window.fixtureInitialNewsRows=document.querySelectorAll('.news-record').length},{once:true}));
  const allPapers=JSON.parse(read('data/papers.json'));
  await page.goto(origin+'/section.html?view=paper');
  await page.waitForFunction(()=>window.ANMLDetailRendered===true);
  const initialPapers=await page.evaluate(()=>window.fixtureInitialPaperRows);
  assert(initialPapers>0&&initialPapers<allPapers.length);
  const older=allPapers.filter(r=>r.status==='published').at(-1);
  await page.evaluate(n=>{location.hash='paper-'+n},older.num);
  await page.locator('#paper-'+older.num).waitFor({state:'visible'});
  await page.locator('#paper-search').fill(older.title);
  assert(await page.locator('#paper-'+older.num).isVisible());
  await page.locator('#paper-search').fill('');
  await page.evaluate(()=>window.dispatchEvent(new Event('beforeprint')));
  assert.equal(await page.locator('.paper-item').count(),allPapers.length);
  const allNews=JSON.parse(read('data/news.json'));
  await page.goto(origin+'/section.html?view=news&category=lab');
  await page.waitForFunction(()=>window.ANMLDetailRendered===true);
  const initialNews=await page.evaluate(()=>window.fixtureInitialNewsRows);
  assert(initialNews>0&&initialNews<allNews.length);
  await page.evaluate(()=>window.dispatchEvent(new Event('beforeprint')));
  assert.equal(await page.locator('.news-record').count(),allNews.length);
  await page.goto(origin+'/section-gallery.html');
  await page.waitForFunction(()=>document.getElementById('detail-content')?.textContent.includes('November 2026'));
  // Gallery: open, switch from a tall album, and reach the final row with
  // a deliberately interrupted native smooth scroll. Keep legacy and static routes working.
  async function albumAligned(index){
   await page.waitForFunction(i=>{
    const card=document.querySelectorAll('.album-grid .album-card')[i],header=document.querySelector('header.top');
    if(!card?.open||document.querySelectorAll('.album-grid .album-card[open]').length!==1||document.documentElement.classList.contains('gallery-aligning'))return false;
    const offset=['fixed','sticky'].includes(getComputedStyle(header).position)?header.getBoundingClientRect().height:0;
    return Math.abs(card.querySelector('summary small').getBoundingClientRect().top-offset-16)<=3;
   },index,{timeout:5000});
  }
  for(const width of [1440,390]){
   await page.setViewportSize({width,height:844});
   await page.goto(origin+(width===1440?'/section-gallery.html':'/section.html?view=gallery'));
   await page.waitForFunction(()=>window.ANMLDetailRendered===true&&document.querySelectorAll('.album-card').length===12);
   const cards=page.locator('.album-grid .album-card');
   await cards.nth(0).locator('summary').click();await albumAligned(0);
   const photoLinks=cards.nth(0).locator('.album-photos > a'),viewer=page.locator('#gallery-lightbox');
   const firstPhoto=photoLinks.first(),photoCount=await photoLinks.count();assert(photoCount>0);
   await firstPhoto.scrollIntoViewIfNeeded();
   const scrollBefore=await page.evaluate(()=>window.scrollY),tabCount=context.pages().length;
   await firstPhoto.click();await viewer.waitFor({state:'visible'});
   assert.equal(context.pages().length,tabCount,'Normal photo click must not open a tab');
   assert.equal(await viewer.locator('img').getAttribute('src'),await firstPhoto.locator('img').getAttribute('src'));
   assert.equal(await viewer.locator('.gallery-lightbox-count').textContent(),'1 / '+photoCount);
   assert.equal(await viewer.evaluate(el=>el.matches(':modal')),true);
   assert.equal(await page.locator('html').evaluate(el=>el.classList.contains('gallery-lightbox-open')),true);
   if(photoCount>1){await page.keyboard.press('ArrowRight');assert.equal(await viewer.locator('.gallery-lightbox-count').textContent(),'2 / '+photoCount);await viewer.locator('.gallery-lightbox-prev').click();assert.equal(await viewer.locator('.gallery-lightbox-count').textContent(),'1 / '+photoCount)}
   await page.keyboard.press('Escape');await viewer.waitFor({state:'hidden'});
   await page.waitForFunction(()=>!document.documentElement.classList.contains('gallery-lightbox-open'));
   assert.equal(await firstPhoto.evaluate(el=>el===document.activeElement),true);
   assert(Math.abs(await page.evaluate(()=>window.scrollY)-scrollBefore)<=3,'Closing photo viewer should preserve scroll');
   await firstPhoto.click();await viewer.waitFor({state:'visible'});await viewer.locator('.gallery-lightbox-close').click();await viewer.waitFor({state:'hidden'});
   await page.waitForFunction(()=>!document.documentElement.classList.contains('gallery-lightbox-open'));
   assert.equal(await cards.nth(0).evaluate(el=>el.open),true);
   await cards.nth(11).locator('summary').click();await albumAligned(11);
   await cards.nth(3).locator('summary').click();await albumAligned(3);
   // Simulate a smooth scroll that never moves (browser cancellation).
   await page.evaluate(()=>{
    const native=window.scrollTo.bind(window);
    window.scrollTo=opts=>{if(opts?.behavior==='smooth')return;native(opts)};
    window.__restoreGalleryScroll=()=>{window.scrollTo=native};
    const cards=document.querySelectorAll('.album-card');
    cards[1].querySelector('summary').click();
    cards[10].querySelector('summary').click();
   });
   await albumAligned(10);
   await page.evaluate(()=>window.__restoreGalleryScroll());
   // A later layout/focus change must not strand the viewport at the footer
   // after it has already reached the chosen heading once.
   await cards.nth(4).locator('summary').click();
   await page.evaluate(()=>new Promise(resolve=>setTimeout(()=>{
    const grid=document.querySelector('.album-grid');
    grid.querySelector('.album-card').style.marginTop='180px';
    window.scrollTo({top:document.scrollingElement.scrollHeight,behavior:'instant'});
    resolve();
   },850)));
   await albumAligned(4);
   await page.evaluate(()=>{document.querySelector('.album-card').style.removeProperty('margin-top')});
   await cards.nth(10).locator('summary').click();await albumAligned(10);
   await cards.nth(10).locator('summary').click();
   await page.waitForFunction(()=>!document.querySelector('.album-card[open]')&&document.querySelector('.gallery-scroll-room').getBoundingClientRect().height===0);
   await page.locator('#gallery-search').fill('ENGE2026');
   await page.waitForFunction(()=>document.querySelectorAll('.album-card').length===1);
   await page.locator('.album-card summary').focus();
   await page.keyboard.press('Enter');await albumAligned(0);
  }
  console.log('Gallery alignment: desktop/mobile, switching both directions, interrupted smooth scroll, rapid clicks, single result and keyboard passed.');
  await page.close();
  // Manual values bypass the automated snapshot on both public views.
  const manualPage=await context.newPage();
  const manualProfile=JSON.parse(read('data/professor.json').toString());
  manualProfile.citationMetrics={mode:'manual',manual:{source:'Scopus',citations:16000,h_index:65,i10_index:null,updated_at:'2026-12-11'}};
  let manualAutoReads=0;
  await manualPage.route('**/data/professor.json',route=>route.fulfill({contentType:'application/json',body:JSON.stringify(manualProfile)}));
  await manualPage.route('**/scholar-metrics.json',route=>{manualAutoReads++;return route.abort()});
  await manualPage.goto(origin+'/');
  await manualPage.waitForFunction(()=>document.getElementById('home-citations')?.textContent==='16,000');
  assert.equal(await manualPage.locator('#home-h-index').textContent(),'65');
  assert.match(await manualPage.locator('.home-impact .scholar-source').textContent(),/Scopus/);
  await manualPage.goto(origin+'/section.html?view=paper');
  await manualPage.waitForFunction(()=>document.querySelector('.paper-overview')?.textContent.includes('16,000'));
  assert.match(await manualPage.locator('.scholar-source').textContent(),/Scopus/);
  assert.equal(manualAutoReads,0);
  await manualPage.close();
  console.log('Public Chromium checks passed.');

  const editor=await context.newPage();editor.setDefaultTimeout(30000);
  editor.on('dialog',d=>d.accept());
  await editor.goto(adminOrigin+'/admin.html');
  try{await editor.locator('#workspace').waitFor({state:'visible'})}catch(e){console.error('Admin bootstrap:',await editor.locator('#authDetails').textContent().catch(()=>''));throw e}
  await editor.locator('#tabPI').click();
  const slot=editor.locator('[data-pi-summary-slot="0"]');
  await slot.waitFor({state:'visible'});
  const citationPanel=editor.locator('#piSections details').filter({hasText:'연구 실적 (자동 집계)'});
  await citationPanel.locator('summary').first().click();
  const citationMode=editor.getByLabel('인용 지표 갱신 방식',{exact:true});
  assert.equal(await citationMode.inputValue(),'auto');
  assert(await citationPanel.getByLabel('총 피인용수',{exact:true}).isDisabled());
  await citationMode.selectOption('manual');
  await citationPanel.getByLabel('총 피인용수',{exact:true}).fill('16000');
  await citationPanel.getByLabel('h-index',{exact:true}).fill('65');
  await citationPanel.getByLabel('i10-index (선택)',{exact:true}).fill('250');
  await citationPanel.getByLabel('지표 확인일',{exact:true}).fill('2026-12-11');
  await citationPanel.getByLabel('데이터 출처',{exact:true}).selectOption('Google Scholar');
  assert.match(await citationPanel.locator('[data-admin-role="preview"]').innerText(),/16,000.*h-index 65/);
  await citationMode.selectOption('auto');
  assert(await citationPanel.getByLabel('총 피인용수',{exact:true}).isDisabled());
  await editor.locator('#piReset').click();
  const selectedInterests=editor.locator('[data-pi-summary-id="interests"] .pi-interest-topic');
  assert.equal(await selectedInterests.count(),6);
  assert.equal(await selectedInterests.first().locator('dt').textContent(),'기능성 나노소재');
  const summaryInterestPreview=editor.locator('.pi-summary-preview .pi-interest-topic');
  assert.equal(await summaryInterestPreview.count(),6);
  assert.equal(await summaryInterestPreview.first().locator('dt').textContent(),'기능성 나노소재');
  await editor.getByLabel('요약 미리보기 언어',{exact:true}).selectOption('en');
  assert.equal(await summaryInterestPreview.first().locator('dt').textContent(),'Functional Nanomaterials');
  await editor.getByLabel('요약 미리보기 언어',{exact:true}).selectOption('ko');
  await slot.getByLabel('소주제 제목 (한글)',{exact:true}).fill('검수용 학력 및 경력');
  await slot.getByLabel('원본 항목 검색',{exact:true}).fill('연세대학교 정교수');
  await slot.getByRole('button',{name:'+ 항목 추가',exact:true}).click();
  assert.equal(await slot.locator('[data-pi-summary-id="career-28"]').count(),1);
  const moved=slot.locator('[data-pi-summary-id="career-28"]');
  await moved.getByLabel('이동 또는 복사 대상').selectOption('2');
  await moved.getByRole('button',{name:'이동',exact:true}).click();
  assert.equal(await editor.locator('[data-pi-summary-slot="2"] [data-pi-summary-id="career-28"]').count(),1);
  assert.equal(await slot.locator('[data-pi-summary-id="career-28"]').count(),0);
  assert((await editor.locator('.pi-summary-preview').textContent()).includes('검수용 학력 및 경력'));
  assert.equal(await editor.locator('.pi-summary-preview').locator('..').getAttribute('data-admin-role'),'preview');
  // Preview uses the actual public renderer with unsaved data, never a write.
  const previewWrites=saveCalls;
  const [preview]=await Promise.all([context.waitForEvent('page'),editor.locator('#adminRenderPreview').click()]);
  await preview.waitForFunction(()=>window.ANMLDetailRendered===true&&document.querySelector('.professor-summary-grid')&&document.getElementById('anml-draft-preview-status')?.textContent.includes('공개되지 않음'));
  await preview.setViewportSize({width:390,height:844});
  assert.equal(await preview.locator('.professor-summary-grid').evaluate(e=>getComputedStyle(e).gridTemplateColumns.split(' ').length),1);
  await preview.setViewportSize({width:1440,height:900});
  assert.equal(await preview.locator('.professor-summary-grid').evaluate(e=>getComputedStyle(e).gridTemplateColumns.split(' ').length),2);
  assert((await preview.locator('.professor-summary-grid').textContent()).includes('검수용 학력 및 경력')||await preview.locator('.professor-summary-grid [data-ko]').evaluateAll(nodes=>nodes.some(n=>n.dataset.ko?.includes('검수용 학력 및 경력'))));
  await preview.locator('#professor-summary-1[data-preview-located=true]').waitFor();
  assert.equal(saveCalls,previewWrites);
  const cleanPage=await context.newPage();await cleanPage.goto(adminOrigin+'/section.html?view=professor');
  await cleanPage.waitForFunction(()=>window.ANMLDetailRendered===true&&document.querySelector('.professor-summary-grid'));
  assert(!(await cleanPage.locator('.professor-summary-grid').textContent()).includes('검수용 학력 및 경력'));
  assert.equal(await cleanPage.locator('#anml-draft-preview-status').count(),0);
  const denied=await cleanPage.evaluate(async()=>{
   const violations=[];
   const listener=e=>{if(e.effectiveDirective.startsWith('script-src'))violations.push(e.blockedURI)};
   document.addEventListener('securitypolicyviolation',listener);
   const inline=document.createElement('script');inline.textContent='window.__anmlUnexpectedScript=true';document.head.append(inline);
   const external=document.createElement('script');external.src='/content.js';document.head.append(external);
   await new Promise(resolve=>setTimeout(resolve,500));
   document.removeEventListener('securitypolicyviolation',listener);
   return {executed:window.__anmlUnexpectedScript===true,violations};
  });
  assert.equal(denied.executed,false);
  assert(denied.violations.includes('inline'),'Unexpected inline script must be blocked');
  assert(denied.violations.some(uri=>uri.endsWith('/content.js')),'Unapproved same-origin script must be blocked');
  await cleanPage.close();await preview.close();
  const orphan=await context.newPage();await orphan.goto(adminOrigin+'/section.html?view=professor&anml-draft-preview=00000000-0000-4000-8000-000000000000');
  await orphan.waitForFunction(()=>document.getElementById('anml-draft-preview-status')?.textContent.includes('관리자 화면에서만'));
  assert.equal(await orphan.locator('#anml-draft-preview-cover').count(),1);await orphan.close();
  await editor.locator('#piReset').click();
  // Only the dark-blue direct-child accordion is the sticky heading.
  async function checkPrimaryContext(field,selector){
   const expected=await editor.locator(selector+' > summary > .admin-accordion-title').textContent();
   await field.scrollIntoViewIfNeeded();await field.focus();
   await editor.waitForFunction(({selector,expected})=>{
    const group=document.querySelector(selector),bar=document.getElementById('researchEditorLocation'),r=group.getBoundingClientRect(),line=bar.getBoundingClientRect().bottom+12;
    return r.top<=line&&r.bottom>=line&&document.getElementById('researchLocationCurrent').textContent===expected;
   },{selector,expected});
  }
  const summarySelector='#piSections > details[data-visual-target="professor:summary"]';
  const contextField=editor.locator('[data-pi-summary-slot="0"]').getByLabel('소주제 제목 (한글)',{exact:true});
  await contextField.scrollIntoViewIfNeeded();
  // Scroll the selected field beneath the sticky heading, if necessary.
  await contextField.evaluate(e=>window.scrollTo(0,Math.max(0,scrollY+e.getBoundingClientRect().top-170)));
  await checkPrimaryContext(contextField,summarySelector);
  assert((await editor.locator('#researchLocationPublic').getAttribute('href')).endsWith('#professor-summary'));
  const otherSlot=editor.locator('[data-pi-summary-slot="3"]').getByLabel('소주제 제목 (한글)',{exact:true});
  await checkPrimaryContext(otherSlot,summarySelector);
  // A jump from the fourth PI career record must return to the career group,
  // not to the previous record nor to whichever row gets focus after clicking.
  const career=editor.locator('#piSections > details[data-visual-target="professor:career"]');
  await career.locator('summary').click();
  const fourth=career.locator('.pi-entry').nth(3);
  await fourth.locator('input,textarea').first().scrollIntoViewIfNeeded();
  await fourth.locator('input,textarea').first().focus();
  await editor.waitForFunction(()=>document.getElementById('researchLocationCurrent').textContent==='주요 경력');
  const sixth=career.locator('.pi-entry').nth(5);
  await sixth.locator('input,textarea').first().scrollIntoViewIfNeeded();
  await sixth.locator('input,textarea').first().focus();
  await editor.waitForFunction(()=>document.getElementById('researchLocationCurrent').textContent==='주요 경력');
  assert.equal(await editor.locator('#researchLocationJump').getAttribute('aria-label'),'분류 처음으로 ↑');
  assert.equal(await editor.locator('#researchLocationJump').evaluate(n=>parseFloat(getComputedStyle(n).fontSize)),15);
  await editor.locator('#researchLocationJump').click();
  await editor.waitForFunction(()=>{
    const group=document.querySelector('#piSections > details[data-visual-target="professor:career"]'),bar=document.getElementById('researchEditorLocation');
    return group?.open&&Math.abs(group.getBoundingClientRect().top-bar.getBoundingClientRect().bottom-10)<6;
  });
  await editor.locator('#tabLectures').click();
  // The repository may have no registered courses: focus the group's add
  // button without creating a record or mutating the real data.
  const lectureGroup=editor.locator('#lectureGroups details[data-visual-target]').first();
  const lectureKey=await lectureGroup.getAttribute('data-visual-target');
  assert(lectureKey?.startsWith('lectures:group:'));
  if(!(await lectureGroup.evaluate(e=>e.open)))await lectureGroup.locator('summary').click();
  const addLecture=lectureGroup.getByRole('button',{name:'+ 강의 추가',exact:true});
  await addLecture.scrollIntoViewIfNeeded();await addLecture.focus();
  await editor.waitForFunction(key=>document.getElementById('researchLocationPublic').href.endsWith('#lecture-'+key.split(':').slice(2).join('-')),lectureKey);
  await editor.locator('#tabHome').click();
  const impactPanel=editor.locator('#homeFields > details[data-visual-target="home:impact"]');
  if(!(await impactPanel.evaluate(e=>e.open)))await impactPanel.locator(':scope > summary').click();
  const homeMetricMode=impactPanel.getByLabel('인용 지표 갱신 방식',{exact:true});
  assert.equal(await homeMetricMode.inputValue(),'auto');
  await homeMetricMode.selectOption('manual');
  await impactPanel.getByLabel('총 피인용수',{exact:true}).fill('16100');
  await impactPanel.getByLabel('h-index',{exact:true}).fill('66');
  await impactPanel.getByLabel('i10-index (선택)',{exact:true}).fill('');
  await impactPanel.getByLabel('지표 확인일',{exact:true}).fill('2026-12-11');
  await impactPanel.getByLabel('데이터 출처',{exact:true}).selectOption('Scopus');
  assert.match(await impactPanel.locator('[data-admin-role="preview"]').innerText(),/16,100.*h-index 66/);
  const metricWrites=saveCalls;
  const [metricPreview]=await Promise.all([context.waitForEvent('page'),editor.locator('#adminRenderPreview').click()]);
  await metricPreview.waitForFunction(()=>document.getElementById('home-citations')?.textContent==='16,100');
  const metricProfile=await metricPreview.evaluate(async()=>(await window.ANMLDraftPreviewReady)['data/professor.json']);
  assert.equal(metricProfile.citationMetrics.manual.citations,16100);
  assert.equal(metricProfile.citationMetrics.manual.source,'Scopus');
  assert(!Object.hasOwn(metricProfile.homepage,'citationMetrics'));
  assert.equal(saveCalls,metricWrites);
  await metricPreview.close();
  await editor.locator('#homeReset').click();
  await editor.waitForFunction(()=>document.getElementById('adminSaveBar').hidden);
  // Featured date modes must preserve old boolean visibility, affect only the
  // selected card, and agree in the inline and actual bilingual page previews.
  const featureGroup=editor.locator('#homeFields > details[data-visual-target="home:featured"]');
  if(!(await featureGroup.evaluate(e=>e.open)))await featureGroup.locator(':scope > summary').click();
  const featureCards=featureGroup.locator('[data-feature-slot]');
  const dateControls=featureCards.locator('.home-feature-checks select');
  assert.equal(await dateControls.count(),3);
  const originalModes=await dateControls.evaluateAll(nodes=>nodes.map(n=>n.value));
  const originalDates=await featureCards.evaluateAll(nodes=>nodes.map(n=>n.querySelector('.preview-date')?.textContent||''));
  await dateControls.nth(0).selectOption('year');
  const year=await featureCards.nth(0).locator('.preview-date').textContent();assert.match(year,/^(?:19|20)\d{2}$/);
  await dateControls.nth(1).selectOption('hidden');
  assert.equal(await featureCards.nth(1).locator('.preview-date').count(),0);
  await dateControls.nth(2).selectOption('full');
  const full=await featureCards.nth(2).locator('.preview-date').textContent();
  const beforeFeaturePreview=saveCalls;
  const [featurePreview]=await Promise.all([context.waitForEvent('page'),editor.locator('#adminRenderPreview').click()]);
  await featurePreview.waitForFunction(()=>document.querySelectorAll('#home-featured-papers .featured-paper').length===3);
  for(const lang of ['ko','en']){
   await featurePreview.evaluate(lang=>{localStorage.setItem('anml21-language',lang);document.documentElement.lang=lang},lang);
   const cards=featurePreview.locator('#home-featured-papers .featured-paper');
   assert.equal(await cards.nth(0).locator('.featured-date').textContent(),year);
   assert.equal(await cards.nth(1).locator('.featured-date').count(),0);
   assert.equal(await cards.nth(2).locator('.featured-date').textContent(),full);
  }
  const savedFeature=await featurePreview.evaluate(async()=>(await window.ANMLDraftPreviewReady)['data/professor.json'].homepage.featured);
  assert.equal(savedFeature[0].show.dateYearOnly,true);assert.equal(savedFeature[0].show.date,true);assert.equal(savedFeature[1].show.date,false);assert.equal(savedFeature[2].show.date,true);assert.equal(saveCalls,beforeFeaturePreview);
  await featurePreview.close();
  for(let i=0;i<originalModes.length;i++)await dateControls.nth(i).selectOption(originalModes[i]);
  assert.deepEqual(await featureCards.evaluateAll(nodes=>nodes.map(n=>n.querySelector('.preview-date')?.textContent||'')),originalDates);
  await editor.waitForFunction(()=>document.getElementById('adminSaveBar').hidden);
  console.log('Featured publication date: year-only, full date, hidden, legacy settings and page preview passed.');
  const homeGroup=editor.locator('#homeFields > details[data-visual-target="home:research"]');
  if(!(await homeGroup.evaluate(e=>e.open)))await homeGroup.locator(':scope > summary').click();
  const homeField=homeGroup.locator('.inline-rich-editor:visible,input:not([type=hidden]):visible,textarea:visible').last();
  await homeField.scrollIntoViewIfNeeded();
  await homeField.evaluate(e=>window.scrollTo(0,Math.max(0,scrollY+e.getBoundingClientRect().top-170)));
  await checkPrimaryContext(homeField,'#homeFields > details[data-visual-target="home:research"]');
  const newsGroup=editor.locator('#homeFields > details[data-visual-target="home:news"]');
  if(!(await newsGroup.evaluate(e=>e.open)))await newsGroup.locator(':scope > summary').click();
  const displayRole=newsGroup.locator('[data-admin-role="options"]').first();
  assert.equal(await displayRole.locator('select').count()>0,true);
  assert.equal(await displayRole.evaluate(n=>getComputedStyle(n).backgroundColor),'rgb(205, 228, 255)');
  assert.equal(await newsGroup.locator('.home-section-labels').evaluate(n=>getComputedStyle(n).backgroundColor),'rgb(215, 241, 223)');
  if(await newsGroup.locator('[data-admin-role="preview"]').count())assert.equal(await newsGroup.locator('[data-admin-role="preview"]').evaluate(n=>getComputedStyle(n).borderTopStyle),'dashed');
  assert.equal(await homeGroup.locator('label:visible').first().evaluate(n=>getComputedStyle(n).fontSize),'16px');
  // Card drag uses ordinary non-control content, not a six-dot handle.
  const orderBlock=editor.locator('#homeFields > details[data-visual-target="home:order"]');
  if(!(await orderBlock.evaluate(e=>e.open)))await orderBlock.locator(':scope > summary').click();
  const orderCards=orderBlock.locator('.home-config-row[data-reorder-card]');
  assert((await orderCards.count())>=2);
  const orderBefore=await orderCards.locator('strong').allTextContents();
  const secondTitle=orderCards.nth(1).locator('strong');
  await secondTitle.scrollIntoViewIfNeeded();
  await orderCards.first().scrollIntoViewIfNeeded();
  // Use the title as drag source and the first row's upper half as destination.
  await secondTitle.dragTo(orderCards.first(),{targetPosition:{x:12,y:3}});
  await editor.waitForFunction(expected=>document.querySelector('#homeFields [data-visual-target="home:order"] .home-config-row strong')?.textContent===expected,orderBefore[1]);
  assert.equal(await orderCards.nth(1).locator('strong').textContent(),orderBefore[0]);
  assert.equal(await editor.locator('.admin-reorder-source,.admin-reorder-before,.admin-reorder-after').count(),0);
  assert.equal(await editor.locator('#adminSaveBar').isVisible(),true);
  // The arrow buttons remain accessible and can undo the drag without saving.
  await orderCards.first().getByRole('button',{name:'아래로 이동',exact:true}).click();
  assert.deepEqual(await orderCards.locator('strong').allTextContents(),orderBefore);
  await editor.waitForFunction(()=>document.getElementById('adminSaveBar').hidden);
  // Floating controls apply only to the current module and never mutate a draft.
  const nav=editor.locator('#adminFloatingNav');
  await nav.waitFor({state:'visible'});
  assert.equal(await nav.evaluate(n=>getComputedStyle(n).position),'fixed');
  await editor.locator('#adminExpandAll').click();
  await editor.waitForFunction(()=>Array.from(document.querySelectorAll('#homeLayout details')).filter(n=>!n.closest('[hidden]')).every(n=>n.open));
  await editor.waitForFunction(()=>document.getElementById('adminExpandAll').disabled);
  assert.equal(await editor.locator('#adminSaveBar').isVisible(),false);
  await editor.locator('#adminScrollBottom').click();
  await editor.waitForFunction(()=>Math.abs(document.scrollingElement.scrollHeight-innerHeight-scrollY)<5);
  await editor.locator('#adminScrollTop').click();
  await editor.waitForFunction(()=>scrollY<5);
  await editor.locator('#adminCollapseAll').click();
  await editor.waitForFunction(()=>Array.from(document.querySelectorAll('#homeLayout details')).filter(n=>!n.closest('[hidden]')).every(n=>!n.open));
  await editor.waitForFunction(()=>document.getElementById('adminCollapseAll').disabled);
  await editor.setViewportSize({width:390,height:844});
  assert(await nav.evaluate(n=>{const r=n.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<100}));
  await editor.setViewportSize({width:1440,height:900});
  // The primary sticky heading must not override the last edited research topic.
  await editor.locator('#tabResearch').click();
  for(const [tab,topic] of [['general','materials'],['leader','lattice-defects']]){
   const sub=editor.locator('details[data-visual-target="research:'+tab+':topic:'+topic+':sub:0"]');
   await sub.evaluate(n=>{for(let p=n;p;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true});
   const body=sub.locator(':scope > .site-page-inner .inline-rich-editor').nth(2);
   const marker='Preview regression '+topic;
   await body.fill(marker);
   await editor.waitForFunction(()=>!document.getElementById('adminSaveBar').hidden);
   // Moving focus to the fixed toolbar must not change the destination.
   await editor.locator('#adminRenderPreview').focus();
   const [detailPreview]=await Promise.all([context.waitForEvent('page'),editor.locator('#adminRenderPreview').click()]);
   await detailPreview.waitForFunction(()=>window.ANMLDetailRendered===true);
   const url=new URL(detailPreview.url());
   assert.equal(url.searchParams.get('view'),'research');
   assert.equal(url.searchParams.get('tab'),tab);
   assert.equal(url.searchParams.get('topic'),topic);
   assert(await detailPreview.locator('.research-topic-subsection-body').evaluateAll(nodes=>nodes.some(n=>n.textContent.includes('Preview regression')||n.dataset.ko?.includes('Preview regression')||n.dataset.en?.includes('Preview regression'))));
   await detailPreview.locator('.research-topic-subsection[data-visual-sub="0"][data-preview-located=true]').waitFor();
   await detailPreview.close();
   await editor.locator('#sitePageReset').click();
  }
  // End-to-end routing for nested content, a paginated record, and a label.
  async function locatedPreview(selector,view,button='#adminRenderPreview'){
   const [p]=await Promise.all([context.waitForEvent('page'),editor.locator(button).click()]);
   await p.locator(selector+'[data-preview-located=true]').waitFor();
   assert.equal(new URL(p.url()).searchParams.get('view'),view);
   await p.close();
  }
  await editor.locator('#tabIntro').click();
  const intro=editor.locator('[data-visual-target="introduction:section:1:card:0"]');
  await intro.evaluate(n=>{for(let p=n;p;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true});
  await intro.locator('.inline-rich-editor').first().fill('Preview intro card');
  await locatedPreview('.intro-editorial-chapter:nth-child(2) .intro-application:first-child','introduction');
  await editor.locator('#sitePageReset').click();
  await editor.locator('#tabFacilities').click();
  const equipment=editor.locator('[data-visual-target^="facilities:item:"]').first();
  const equipmentKey=await equipment.getAttribute('data-visual-target');
  await equipment.evaluate(n=>{for(let p=n;p;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true});
  await equipment.locator('.inline-rich-editor').first().fill('Preview equipment');
  await locatedPreview('#facility-item-'+equipmentKey.split(':')[2],'facilities','#adminRenderPreviewMobile');
  await editor.locator('#sitePageReset').click();
  await editor.locator('#tabLabels').click();
  const label=editor.locator('[data-preview-edit-target="labels:pi.career"]');
  await label.evaluate(n=>{for(let p=n;p;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true});
  await label.locator('.inline-rich-editor').first().fill('Preview career title');
  await locatedPreview('#professor-section-2','professor');
  await editor.locator('#labelsReset').click();
  await editor.locator('#tabAlumni').click();
  await editor.locator('#extraList .paper-row').nth(25).click();
  await editor.locator('#memberKo').fill('Preview alumni');
  const [alumniPreview]=await Promise.all([context.waitForEvent('page'),editor.locator('#adminRenderPreview').click()]);
  await alumniPreview.locator('.alumni-table tr[data-preview-located=true]').waitFor();
  assert.equal(new URL(alumniPreview.url()).searchParams.get('page'),'2');
  await alumniPreview.close();
  await editor.locator('#extraReset').click();
  await editor.locator('#tabGallery').click();
  await editor.locator('#boardList .paper-row').nth(15).click();
  await editor.locator('#boardTitleKo').fill('Preview existing album');
  const [oldAlbumPreview]=await Promise.all([context.waitForEvent('page'),editor.locator('#adminRenderPreview').click()]);
  await oldAlbumPreview.locator('.album-card[open][data-preview-located=true]').waitFor();
  assert.equal(new URL(oldAlbumPreview.url()).searchParams.get('page'),'2');
  await oldAlbumPreview.close();
  await editor.locator('#boardReset').click();
  await editor.locator('#boardAdd').click();
  await editor.locator('#boardDate').fill('');
  await editor.locator('#boardTitleKo').fill('Fixture invalid');
  const invalidSaveCalls=saveCalls;
  await editor.locator('#adminSaveNow').click();
  await editor.locator('#adminSaveErrors').waitFor({state:'visible'});
  assert((await editor.locator('#adminSaveErrorsList li').count())>=2);
  await editor.waitForFunction(()=>document.activeElement.id==='boardDate');
  assert.equal(saveCalls,invalidSaveCalls);
  for(const width of [320,390]){
   await editor.setViewportSize({width,height:844});
   await editor.waitForFunction(()=>{const p=document.getElementById('adminSaveErrors').getBoundingClientRect(),s=document.getElementById('adminSaveBar').getBoundingClientRect();return p.bottom<=s.top-7});
   const photoError=editor.locator('#adminSaveErrorsList button').filter({hasText:'사진을 한 장 이상'});
   await photoError.click();
   await editor.waitForFunction(()=>{const input=document.getElementById('boardPhotos'),r=input.getBoundingClientRect(),p=document.getElementById('adminSaveErrors').getBoundingClientRect();return document.activeElement===input&&r.bottom<=p.top&&r.top>=0});
   await editor.locator('#adminSaveErrorsList button').filter({hasText:'날짜'}).focus();
   await editor.keyboard.press('Enter');
   await editor.waitForFunction(()=>{const input=document.getElementById('boardDate'),r=input.getBoundingClientRect(),p=document.getElementById('adminSaveErrors').getBoundingClientRect();return document.activeElement===input&&r.bottom<=p.top&&r.top>=0});
  }
  // Mobile fixed bars must remain compact even with every optional action.
  for(const width of [320,390,540,768]){
   await editor.setViewportSize({width,height:844});
   const geometry=await editor.evaluate(()=>{
    const bar=document.getElementById('adminSaveBar'),batch=document.getElementById('adminBatchOpen'),wasHidden=batch.hidden;batch.hidden=false;
    const nav=document.getElementById('adminFloatingNav'),location=document.getElementById('researchEditorLocation');
    const visible=n=>!n.hidden&&n.getClientRects().length>0;
    const controls=[...bar.querySelectorAll('button'),...nav.querySelectorAll('button'),...location.querySelectorAll('.research-location-actions button,.research-location-actions a')].filter(visible);
    const bad=controls.filter(n=>n.scrollWidth>n.clientWidth+1||n.getBoundingClientRect().height>48||n.getBoundingClientRect().left<0||n.getBoundingClientRect().right>innerWidth+1).map(n=>n.id);
    const result={bottom:bar.getBoundingClientRect().height,top:nav.getBoundingClientRect().height,context:visible(location)?location.getBoundingClientRect().height:0,bad};batch.hidden=wasHidden;return result;
   });
   assert(geometry.bottom<=150&&geometry.top<=64&&geometry.context<=95,width+' compact bars '+JSON.stringify(geometry));
   assert.deepEqual(geometry.bad,[],width+' clipped controls');
  }
  await editor.locator('#boardDate').fill('2026-12-05');
  await editor.waitForFunction(()=>!document.getElementById('adminSaveErrorsList').textContent.includes('날짜'));
  assert.equal(await editor.locator('#adminSaveErrorsList button').filter({hasText:'사진을 한 장 이상'}).count(),1);
  await editor.locator('#boardDate').fill('');
  await editor.setViewportSize({width:1440,height:900});
  await editor.locator('#adminSaveErrorsClose').click();
  await editor.locator('#adminReviewNow').click();
  await editor.locator('#adminReviewDialog').waitFor({state:'visible'});
  assert((await editor.locator('#adminReviewErrorList li').count())>=2);
  assert.equal(await editor.locator('#adminReviewContinue').isVisible(),false);
  assert((await editor.locator('#adminReviewWarningList').textContent()).includes('영문'));
  await editor.locator('#adminReviewErrorList button').first().click();
  assert.equal(await editor.locator('#adminReviewDialog').isVisible(),false);
  await editor.locator('#boardDate').fill('2026-12-05');
  await editor.locator('#boardTitleKo').fill('Fixture first tab');
  await editor.locator('#boardTitleEn').fill('Fixture first tab EN');
  await editor.waitForFunction(()=>document.getElementById('researchLocationCurrent').textContent==='갤러리'&&document.getElementById('researchLocationScope').textContent.includes('Fixture first tab'));
  assert((await editor.locator('#researchLocationPublic').getAttribute('href')).includes('view=gallery'));
  assert.equal(await editor.locator('#researchLocationVisual').isVisible(),false);
  const png=await editor.evaluate(()=>{const c=document.createElement('canvas');c.width=c.height=32;const ctx=c.getContext('2d');ctx.fillStyle='#123e60';ctx.fillRect(0,0,32,32);return c.toDataURL('image/png').split(',')[1]});
  await editor.locator('#boardPhotos').setInputFiles(Array.from({length:22},(_,i)=>({name:'fixture-'+i+'.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')})));
  await editor.waitForFunction(()=>document.querySelectorAll('.board-photo img').length===22);
  await editor.waitForFunction(()=>document.getElementById('adminSaveContext').textContent.includes('이미지 포함 임시 보관됨'));
  const [galleryPreview]=await Promise.all([context.waitForEvent('page'),editor.locator('#adminRenderPreview').click()]);
  await galleryPreview.waitForFunction(()=>window.ANMLDetailRendered===true&&document.querySelector('.album-card img[src^="data:image/webp"]'));
  assert((await galleryPreview.locator('.album-grid').textContent()).includes('Fixture first tab'));
  await galleryPreview.locator('.album-card[open][data-preview-located=true]').waitFor();
  assert.equal(await galleryPreview.locator('.album-card[open] .album-photos img').count(),22);
  await galleryPreview.close();

  await editor.locator('#adminReviewNow').click();
  assert.equal(await editor.locator('#adminReviewErrors').isVisible(),false);
  assert.equal(await editor.locator('#adminReviewContinue').isVisible(),true);
  await editor.locator('#adminReviewClose').click();
  const [other]=await Promise.all([context.waitForEvent('page'),editor.evaluate(()=>{window.open('/admin.html','_blank')})]);
  other.on('dialog',d=>d.accept());other.setDefaultTimeout(30000);
  await other.locator('#adminDraftRestore').waitFor({state:'visible'});
  await other.locator('#adminDraftRestore').click();
  assert.equal(await other.locator('#boardTitleKo').inputValue(),'Fixture first tab');
  assert.equal(await other.locator('.board-photo img').count(),22);
  await other.locator('#boardTitleKo').fill('Fixture second tab');
  async function durableDraft(page,predicate){
   for(let i=0;i<70;i++){
    const saved=await page.evaluate(async()=>{
     const pointer=JSON.parse(sessionStorage.getItem('anml21-admin-draft-v1:42')||'null');if(!pointer?.slot)return pointer;
     const record=await new Promise((resolve,reject)=>{const request=indexedDB.open('anml21-admin-draft-images-v1',1);request.onerror=()=>reject(request.error);request.onsuccess=()=>{const db=request.result,tx=db.transaction('drafts','readonly'),get=tx.objectStore('drafts').get(pointer.slot);get.onsuccess=()=>resolve(get.result);get.onerror=()=>reject(get.error);tx.oncomplete=()=>db.close()}});
     if(!record)return null;
     const urls=await Promise.all(record.images.map(blob=>new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(reader.error);reader.readAsDataURL(blob)})));
     return JSON.parse(record.json,(_key,value)=>value&&typeof value==='object'&&Object.hasOwn(value,'__anmlDraftImage')?urls[value.__anmlDraftImage]:value);
    });
    if(predicate(saved))return saved;
    await new Promise(resolve=>setTimeout(resolve,100));
   }
   throw Error('Expected draft snapshot was not durably stored');
  }
  await durableDraft(other,d=>d?.content?.values?.titleKo==='Fixture second tab'&&d.content.photos?.length===22);
  await other.reload();
  await other.locator('#adminDraftDiscard').click();
  await other.close();
  await editor.reload();
  await editor.locator('#adminDraftRestore').click();
  assert.equal(await editor.locator('#boardTitleKo').inputValue(),'Fixture first tab');
  assert.equal(await editor.locator('.board-photo img').count(),22);
  await editor.waitForFunction(()=>document.getElementById('adminSaveNow').disabled===false&&!document.getElementById('adminSaveBar').hidden);
  await editor.locator('#adminSaveNow').click();
  await editor.waitForFunction(()=>document.getElementById('adminRecoveryTitle').textContent.includes('저장 충돌'));
  assert.equal(await editor.locator('#boardTitleKo').inputValue(),'Fixture first tab');
  saveStatus=401;
  await editor.locator('#adminSaveNow').click();
  await editor.waitForFunction(()=>document.getElementById('adminRecoveryTitle').textContent==='로그인 만료');
  assert.equal(await editor.locator('#boardTitleKo').inputValue(),'Fixture first tab');
  assert.equal(saveCalls,2);
  await editor.locator('#deployProgress[data-phase="save-error"]').waitFor({state:'visible'});
  assert.equal(await editor.locator('#deployProgress .publish-steps li').nth(1).getAttribute('data-step-state'),'error');
  assert.equal(await editor.locator('#deployProgress .publish-steps li').nth(2).getAttribute('data-step-state'),'pending');
  assert.equal(await editor.locator('#publishOpen').isVisible(),false);
  assert.equal(deployCalls,0);
  await editor.locator('#adminRecheckSession').click();
  await editor.locator('#adminRecoveryActions').waitFor({state:'hidden'});
  // Real save handler with isolated mocked upload, commit and Pages API responses.
  saveStatus=200;uploadDelay=true;
  await editor.locator('#adminSaveNow').click();
  await editor.locator('#deployProgress[data-phase="saving"]').waitFor({state:'visible'});
  await editor.waitForFunction(()=>/^이미지 [0-9]+ \/ [0-9]+개 전송 완료$/.test(document.getElementById('publishImages').textContent));
  await editor.locator('#publishMinimize').click();
  assert.equal(await editor.locator('#publishBody').isVisible(),false);
  await editor.locator('#deployProgress[data-phase="deploy"]').waitFor({state:'visible'});
  await editor.locator('#publishMinimize').click();
  assert.equal(await editor.locator('#publishBody').isVisible(),true);
  assert.equal(await editor.locator('#deployProgress .publish-steps li').nth(1).getAttribute('data-step-state'),'done');
  assert.equal(await editor.locator('#publishOpen').isVisible(),false);
  assert((await editor.locator('#deployMessage').textContent()).includes('다른 항목'));
  await editor.locator('#tabPI').click();
  assert((await editor.locator('#publishSubject').textContent()).includes('갤러리'));
  await editor.waitForFunction(()=>!document.getElementById('deployRefresh').disabled);
  deployStatus='failure';
  await editor.locator('#deployRefresh').click();
  await editor.locator('#deployProgress[data-phase="deploy-warning"]').waitFor({state:'visible'});
  assert((await editor.locator('#deployMessage').textContent()).includes('다시 저장할 필요는 없습니다'));
  assert.equal(await editor.locator('#deployProgress .publish-steps li').nth(1).getAttribute('data-step-state'),'done');
  await editor.setViewportSize({width:390,height:844});
  assert(await editor.locator('#deployProgress').evaluate(e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth}));
  deployStatus='success';
  // Respect the actual UI's existing ten-second manual-query throttle.
  await editor.waitForTimeout(10100);
  await editor.locator('#deployRefresh').click();
  await editor.locator('#deployProgress[data-phase="done"]').waitFor({state:'visible'});
  assert.equal(await editor.locator('#publishOpen').getAttribute('href'),'https://anml21.github.io/section.html?view=gallery');
  assert.equal(await editor.locator('#publishBar').evaluate(e=>e.value),3);
  await editor.locator('#deployDismiss').click();
  assert.equal(await editor.locator('#deployProgress').isVisible(),false);
  await editor.setViewportSize({width:1440,height:900});
  console.log('Unified save UI: upload counts, save error, independent deploy warning, successful deployment, minimize and mobile layout passed.');
  await editor.locator('#tabSystem').click();
  await editor.locator('#historyFile').selectOption('professor');
  await editor.locator('#historyLoad').click();
  await editor.getByRole('button',{name:'비교 및 복원',exact:true}).click();
  await editor.locator('#historyPreview').waitFor({state:'visible'});
  const historyToggle=editor.getByRole('button',{name:'비교 접기',exact:true});
  assert.equal(await historyToggle.getAttribute('aria-expanded'),'true');
  await historyToggle.click();
  await editor.locator('#historyPreview').waitFor({state:'hidden'});
  assert.equal(await editor.getByRole('button',{name:'비교 및 복원',exact:true}).getAttribute('aria-expanded'),'false');
  await editor.getByRole('button',{name:'비교 및 복원',exact:true}).click();
  await editor.getByRole('button',{name:'비교 창 닫기',exact:true}).click();
  await editor.locator('#historyPreview').waitFor({state:'hidden'});
  assert.equal(await editor.getByRole('button',{name:'비교 및 복원',exact:true}).evaluate(b=>b===document.activeElement),true);
  await editor.getByRole('button',{name:'비교 및 복원',exact:true}).click();
  await editor.locator('#historyPreview .history-change summary').first().click();
  await editor.locator('#historyPreview .history-change').first().getByRole('button',{name:'이전 내용 적용',exact:true}).click();
  await editor.waitForFunction(()=>document.getElementById('historyStatus').textContent.includes('Fixture: no real restore'));
  assert(restoreBody,'Restore request was not captured');
  assert.equal(restoreBody.images.length,2);
  const restored=JSON.parse(restoreBody.content).sitePages.research.fields[0];
  assert.equal(restored.img,img1);
  assert.match(restored.overviewImg,/^covers\/restored-[a-f0-9-]+\.webp$/);
  // A second administrator tab exercises the entire multi-menu flow independently.
  const multi=await context.newPage();multi.on('dialog',d=>d.accept());multi.setDefaultTimeout(30000);
  await multi.goto(adminOrigin+'/admin.html');await multi.locator('#workspace').waitFor({state:'visible'});
  await multi.locator('#tabPI').click();
  await multi.locator('[data-pi-summary-slot="0"]').getByLabel('소주제 제목 (한글)',{exact:true}).fill('Batch PI title');
  await multi.locator('#tabIntro').click();
  const chapter=multi.locator('[data-visual-target="introduction:section:0"]');
  await chapter.evaluate(n=>{for(let p=n;p;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true});
  await chapter.locator('.inline-rich-editor').first().fill('Batch intro title');
  await multi.locator('#tabGallery').click();
  await multi.locator('#boardAdd').click();
  await multi.locator('#boardDate').fill('2026-12-05');
  await multi.locator('#boardTitleKo').fill('Batch album');
  await multi.locator('#boardTitleEn').fill('Batch album EN');
  await multi.locator('#boardPhotos').setInputFiles([{name:'batch.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')}]);
  await multi.waitForFunction(()=>document.querySelectorAll('.board-photo img').length===1);
  await multi.waitForFunction(()=>document.getElementById('adminSaveState').textContent.includes('3개 메뉴')&&document.getElementById('adminSaveContext').textContent.includes('이미지 포함 임시 보관됨'));
  const [batchPreview]=await Promise.all([context.waitForEvent('page'),multi.locator('#adminRenderPreview').click()]);
  await batchPreview.waitForFunction(()=>window.ANMLDetailRendered===true);
  const batchPreviewPI=await batchPreview.evaluate(async()=>{const files=await window.ANMLDraftPreviewReady;return files['data/professor.json']});
  assert.equal(batchPreviewPI.piSummary[0].titleKo,'Batch PI title');
  assert.equal(batchPreviewPI.sitePages.introduction.sections[0].ko,'Batch intro title');
  await batchPreview.close();
  await multi.reload();await multi.locator('#adminDraftRestore').click();
  await multi.waitForFunction(()=>document.getElementById('adminSaveState').textContent.includes('3개 메뉴'));
  assert.equal(await multi.locator('#boardTitleKo').inputValue(),'Batch album');
  await multi.locator('#boardDate').fill('');
  await multi.locator('#tabPI').click();
  assert.equal(await multi.locator('[data-pi-summary-slot="0"]').getByLabel('소주제 제목 (한글)',{exact:true}).inputValue(),'Batch PI title');
  await multi.locator('#adminBatchOpen').click();
  assert.equal(await multi.locator('#adminBatchRows .admin-batch-row input:checked').count(),3);
  const batchWrites=saveCalls;
  await multi.locator('#adminBatchSave').click();
  await multi.locator('#adminSaveErrors').waitFor({state:'visible'});
  await multi.waitForFunction(()=>document.activeElement.id==='boardDate');
  assert.equal(await multi.locator('#adminBatchDialog').isVisible(),false);
  assert.equal(saveCalls,batchWrites);
  await multi.locator('#boardDate').fill('2026-12-05');
  await multi.locator('#adminSaveErrors').waitFor({state:'hidden'});
  await multi.locator('#adminBatchOpen').click();
  saveStatus=409;
  await multi.locator('#adminBatchSave').click();
  await multi.waitForFunction(()=>document.getElementById('adminBatchIssues').textContent.includes('저장 실패'));
  assert.equal(saveCalls,batchWrites+1);
  assert.equal(await multi.locator('#adminBatchRows .admin-batch-row input:checked').count(),3);
  saveStatus=200;uploadDelay=false;
  await multi.locator('#adminBatchSave').click();
  await multi.locator('#adminBatchDialog').waitFor({state:'hidden'});
  assert.equal(saveCalls,batchWrites+2);
  assert.equal(lastSaveBody.files.length,2);
  const mergedProfessor=JSON.parse(lastSaveBody.files.find(f=>f.path==='data/professor.json').content);
  assert.equal(mergedProfessor.piSummary[0].titleKo,'Batch PI title');
  assert.equal(mergedProfessor.sitePages.introduction.sections[0].ko,'Batch intro title');
  assert(JSON.parse(lastSaveBody.files.find(f=>f.path==='data/gallery.json').content).some(x=>x.titleKo==='Batch album'));
  assert.equal(lastSaveBody.images.length,2);
  await multi.waitForFunction(()=>document.getElementById('adminSaveBar').hidden);
  await multi.close();
  console.log('Multi-menu drafts: combined preview, image recovery, same-file merge and one atomic save with conflict retry passed.');
  // Same-menu drafts, multiple new records, a partial save and a remaining draft rebase.
  applyMockSaves=true;
  const items=await context.newPage();items.on('dialog',d=>d.accept());items.setDefaultTimeout(30000);
  await items.goto(adminOrigin+'/admin.html');await items.locator('#workspace').waitFor({state:'visible'});await items.locator('#tabPaper').click();
  const existingKeys=await items.locator('#list .paper-row[data-draft-key]').evaluateAll(nodes=>nodes.slice(0,2).map(n=>n.dataset.draftKey));
  assert.equal(existingKeys.length,2);
  await items.evaluate(()=>{window.fixturePaperRow=document.querySelector('#list .paper-row[data-draft-key]')});
  await items.locator('#list .paper-row[data-draft-key]').nth(1).click();
  assert(await items.evaluate(()=>document.querySelector('#list .paper-row[data-draft-key]')===window.fixturePaperRow));
  const byKey=k=>items.locator('#list .paper-row[data-draft-key="'+k+'"]');
  await byKey(existingKeys[0]).click();await items.locator('#note').fill('Existing draft A');
  await byKey(existingKeys[1]).click();await items.locator('#note').fill('Existing draft B');
  await byKey(existingKeys[0]).click();assert.equal(await items.locator('#note').inputValue(),'Existing draft A');
  await items.waitForFunction(()=>document.querySelectorAll('#list .paper-row.admin-has-draft').length===2);
  await items.locator('#add').click();
  await items.locator('#titleEditor').fill('Fixture new paper A');await items.locator('#authors').fill('S.-J. Hwang');
  await items.locator('#coverFile').setInputFiles([{name:'cover-a.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')}]);
  await items.waitForFunction(()=>document.getElementById('coverPreview').src.startsWith('data:image/webp'));
  const coverA=await items.locator('#coverPreview').getAttribute('src');
  await items.locator('#add').click();
  await items.locator('#titleEditor').fill('Fixture new paper B');await items.locator('#authors').fill('S.-J. Hwang');
  const pngB=await items.evaluate(()=>{const c=document.createElement('canvas');c.width=c.height=32;const ctx=c.getContext('2d');ctx.fillStyle='#b45222';ctx.fillRect(0,0,32,32);return c.toDataURL('image/png').split(',')[1]});
  await items.locator('#coverFile').setInputFiles([{name:'cover-b.png',mimeType:'image/png',buffer:Buffer.from(pngB,'base64')}]);
  await items.waitForFunction(()=>document.getElementById('coverPreview').src.startsWith('data:image/webp'));
  const coverB=await items.locator('#coverPreview').getAttribute('src');
  assert.notEqual(coverA,coverB);
  await durableDraft(items,d=>d?.content.values.title==='Fixture new paper B'&&d.content.coverData===coverB&&d.parked?.length===3);
  await items.reload();await items.locator('#adminDraftRestore').click();
  assert.equal(await items.locator('#titleEditor').textContent(),'Fixture new paper B');
  await items.locator('#adminBatchOpen').click();
  assert.equal(await items.locator('#adminBatchRows .admin-batch-row input:checked').count(),4);
  // Only one selected record is committed, with the other three drafts retained.
  const group=items.locator('#adminBatchRows [data-batch-group="paper"]');
  await group.uncheck();
  await items.locator('#adminBatchRows .admin-batch-row input').first().check();
  const firstSelected=await items.locator('#adminBatchRows .admin-batch-row input:checked').inputValue();
  const recordWrites=saveCalls;
  await items.locator('#adminBatchSave').click();
  await items.locator('#adminBatchDialog').waitFor({state:'hidden'});
  assert.equal(saveCalls,recordWrites+1);
  assert.equal(lastSaveBody.files.length,1);
  assert.equal(lastSaveBody.files[0].path,'data/papers.json');
  await items.waitForFunction(()=>document.getElementById('adminSaveState').textContent.includes('3개 항목'));
  await items.locator('#adminBatchOpen').click();
  assert.equal(await items.locator('#adminBatchRows .admin-batch-row input:checked').count(),3);
  assert.equal(await items.locator('#adminBatchRows .admin-batch-row input').evaluateAll((nodes,k)=>nodes.some(n=>n.value===k),firstSelected),false);
  // A partial save may reopen a different remaining draft. Explicitly edit B.
  await items.locator('#adminBatchRows .admin-batch-row').filter({hasText:'Fixture new paper B'}).getByRole('button',{name:'편집 ↗'}).click();
  assert.equal(await items.locator('#titleEditor').textContent(),'Fixture new paper B');
  const [numberPreview]=await Promise.all([context.waitForEvent('page'),items.locator('#adminRenderPreview').click()]);
  await numberPreview.waitForFunction(()=>window.ANMLDetailRendered===true);
  const previewRows=await numberPreview.evaluate(async()=>{
   const rows=(await window.ANMLDraftPreviewReady)['data/papers.json'].filter(x=>x.title.startsWith('Fixture new paper '));
   return rows.map(x=>({title:x.title,num:x.num,cover:x.cover,asset:window.ANMLPreviewAsset(x.cover)}));
  });
  const previewA=previewRows.find(x=>x.title==='Fixture new paper A'),previewB=previewRows.find(x=>x.title==='Fixture new paper B');
  assert.equal(previewA.asset,coverA);assert.equal(previewB.asset,coverB);
  assert.equal(previewB.num,previewA.num+1);
  assert.equal(new URL(numberPreview.url()).hash,'#paper-'+previewB.num);
  assert.equal(await numberPreview.evaluate(()=>window.ANMLPreviewFocus),'paper:'+previewB.num);
  assert.equal(saveCalls,recordWrites+1);
  await numberPreview.close();
  await items.locator('#adminBatchOpen').click();
  await items.locator('#adminBatchSave').click();await items.locator('#adminBatchDialog').waitFor({state:'hidden'});
  assert.equal(saveCalls,recordWrites+2);
  const recordsSaved=JSON.parse(lastSaveBody.files.find(x=>x.path==='data/papers.json').content);
  assert(recordsSaved.some(x=>x.note==='Existing draft A'));assert(recordsSaved.some(x=>x.note==='Existing draft B'));
  const created=recordsSaved.filter(x=>x.title.startsWith('Fixture new paper '));
  assert.equal(created.length,2);assert.equal(new Set(created.map(x=>x.num)).size,2);
  for(const expected of previewRows){
   const saved=created.find(x=>x.title===expected.title);
   assert.equal(saved.num,expected.num);assert.equal(saved.cover,expected.cover);
  }
  assert.equal(lastSaveBody.images.length,2);
  console.log('Combined publication preview and batch save: ordered numbers, cover paths and active anchor match.');
  await items.waitForFunction(()=>document.getElementById('adminSaveBar').hidden);
  await items.close();
  const recovering=await context.newPage();recovering.on('dialog',d=>d.accept());
  await recovering.goto(adminOrigin+'/admin.html');await recovering.locator('#workspace').waitFor();
  await recovering.locator('#tabPaper').click();
  const recoveryRows=recovering.locator('#list .paper-row[data-draft-key]');
  await recoveryRows.nth(0).click();await recovering.locator('#note').fill('Already committed after refresh failure');
  await recoveryRows.nth(1).click();await recovering.locator('#note').fill('Resume after refresh failure');
  await recovering.locator('#adminBatchOpen').click();
  await recovering.locator('#adminBatchRows .admin-batch-row input').last().uncheck();
  const beforeRetry=saveCalls;failAfterSave=true;
  await recovering.locator('#adminBatchSave').click();
  await recovering.waitForFunction(()=>document.getElementById('notice').textContent.includes('최신 데이터를 다시 읽지 못했습니다'));
  const remaining=await durableDraft(recovering,d=>d?.content.values.note==='Resume after refresh failure');
  assert.equal(remaining.parked.length,0);
  assert.equal(saveCalls,beforeRetry+1);
  failAfterSave=false;failPath='';
  await recovering.locator('#reload').click();
  await recovering.waitForFunction(()=>document.getElementById('note').value==='Resume after refresh failure');
  assert.equal(saveCalls,beforeRetry+1);
  await recovering.locator('#tabPI').click();
  await recovering.locator('[data-pi-summary-slot="0"]').getByLabel('소주제 제목 (한글)',{exact:true}).fill('Independent PI recovery');
  const mixed=await durableDraft(recovering,d=>d?.content.data?.piSummary?.[0].titleKo==='Independent PI recovery'&&d.parked?.length===1);
  const fixtureFile='data/papers.json',rows=JSON.parse(Buffer.from(fileMap.get(fixtureFile).content,'base64'));
  rows.find(r=>r.num===mixed.parked[0].content.selected).note='Concurrent revision to the same paper';
  const bytes=Buffer.from(JSON.stringify(rows)),sha=createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
  fileMap.set(fixtureFile,{sha,size:bytes.length,content:bytes.toString('base64'),encoding:'base64'});manifest.files[fixtureFile]={sha,size:bytes.length};
  await recovering.reload();
  await recovering.locator('#adminDraftRestore').click();
  assert.equal(await recovering.locator('[data-pi-summary-slot="0"]').getByLabel('소주제 제목 (한글)',{exact:true}).inputValue(),'Independent PI recovery');
  await recovering.locator('#adminBatchOpen').click();
  assert.equal(await recovering.locator('#adminBatchRows input[data-draft-conflict]').isDisabled(),true);
  assert.equal(await recovering.locator('#adminBatchRows .admin-batch-row input:checked').count(),1);
  assert.equal(saveCalls,beforeRetry+1);
  console.log('Read-only refresh retry and partial restoration with an independent conflict passed.');
  // A commit reaches main, but the HTTP response itself is lost. Keep the
  // request identity and verify the exact commit without another POST.
  const uncertain=await context.newPage();uncertain.on('dialog',d=>d.accept());
  await uncertain.goto(adminOrigin+'/admin.html');await uncertain.locator('#workspace').waitFor();
  await uncertain.locator('#tabPaper').click();
  const uncertainRows=uncertain.locator('#list .paper-row[data-draft-key]');
  await uncertainRows.nth(0).click();await uncertain.locator('#note').fill('Fixture committed despite lost response');
  await uncertainRows.nth(1).click();await uncertain.locator('#note').fill('Fixture remaining after lost response');
  await uncertain.locator('#adminBatchOpen').click();
  await uncertain.locator('#adminBatchRows .admin-batch-row input').last().uncheck();
  const uncertainWrites=saveCalls;savedHead='e'.repeat(40);dropSaveResponse=true;
  await uncertain.locator('#adminBatchSave').click();
  await uncertain.waitForFunction(()=>document.getElementById('notice').textContent.includes('저장 결과 확인 중')&&!document.getElementById('reload').disabled);
  assert.equal(saveCalls,uncertainWrites+1);
  assert.equal(await uncertain.locator('#adminSaveNow').isDisabled(),true);
  dropSaveResponse=false;failPath='';
  await uncertain.locator('#reload').click();
  await uncertain.waitForFunction(()=>document.getElementById('note').value==='Fixture remaining after lost response');
  assert.equal(saveCalls,uncertainWrites+1);
  const remainingUncertain=await durableDraft(uncertain,d=>d?.content.values.note==='Fixture remaining after lost response'&&d.parked?.length===0);
  assert.equal(remainingUncertain.parked.length,0);
  await uncertain.locator('#adminSaveNow').click();
  await uncertain.waitForFunction(()=>document.getElementById('adminSaveBar').hidden);
  assert.equal(saveCalls,uncertainWrites+2);
  await uncertain.close();
  console.log('Lost write response, failed first lookup, read-only retry and remaining draft recovery passed.');
  // A browser refresh must retain the unresolved transaction, not silently
  // offer the already published record as a new editable draft.
  const interrupted=await context.newPage();interrupted.on('dialog',d=>d.accept());
  await interrupted.goto(adminOrigin+'/admin.html');await interrupted.locator('#workspace').waitFor();
  await interrupted.locator('#tabPaper').click();
  const interruptedRows=interrupted.locator('#list .paper-row[data-draft-key]');
  await interruptedRows.nth(0).click();await interrupted.locator('#note').fill('Fixture committed before browser reload');
  await interruptedRows.nth(1).click();await interrupted.locator('#note').fill('Fixture pending after browser reload');
  await interrupted.locator('#adminBatchOpen').click();
  await interrupted.locator('#adminBatchRows .admin-batch-row input').last().uncheck();
  const interruptedWrites=saveCalls;savedHead='f'.repeat(40);dropSaveResponse=true;
  await interrupted.locator('#adminBatchSave').click();
  await interrupted.waitForFunction(()=>document.getElementById('notice').textContent.includes('저장 결과 확인 중')&&!document.getElementById('reload').disabled);
  await interrupted.reload();await interrupted.locator('#workspace').waitFor();
  await interrupted.waitForFunction(()=>document.getElementById('adminDraftInfo').textContent.includes('저장 결과 확인 중'));
  assert.equal(await interrupted.locator('#adminDraftRestore').isDisabled(),true);
  assert.equal(await interrupted.locator('#adminDraftDiscard').isDisabled(),true);
  assert.equal(saveCalls,interruptedWrites+1);
  dropSaveResponse=false;failPath='';
  await interrupted.locator('#reload').click();
  await interrupted.locator('#adminDraftRestore').click();
  assert.equal(await interrupted.locator('#note').inputValue(),'Fixture pending after browser reload');
  assert.equal(saveCalls,interruptedWrites+1);
  await interrupted.locator('#adminSaveNow').click();
  await interrupted.waitForFunction(()=>document.getElementById('adminSaveBar').hidden);
  assert.equal(saveCalls,interruptedWrites+2);
  await interrupted.close();
  console.log('Unresolved write journal survives browser refresh and restores only the remaining draft.');
  const selection=await context.newPage();selection.on('dialog',d=>d.accept());
  await selection.goto(adminOrigin+'/admin.html');await selection.locator('#workspace').waitFor();
  await selection.locator('#tabPI').click();
  await selection.locator('[data-pi-summary-slot="0"]').getByLabel('소주제 제목 (한글)',{exact:true}).fill('Fixture PI to retain');
  await selection.locator('#tabIntro').click();
  const selectedChapter=selection.locator('[data-visual-target="introduction:section:0"]');
  await selectedChapter.evaluate(n=>{n.open=true});
  await selectedChapter.locator('.inline-rich-editor').first().fill('Fixture intro to publish');
  const beforeSelection=saveCalls;
  await selection.locator('#adminBatchOpen').click();
  await selection.locator('[data-batch-module="professor"]').uncheck();
  await selection.locator('#adminBatchSave').click();
  await selection.locator('#adminBatchDialog').waitFor({state:'hidden'});
  assert.equal(saveCalls,beforeSelection+1);
  let selectedProfessor=JSON.parse(lastSaveBody.files.find(f=>f.path==='data/professor.json').content);
  assert.equal(selectedProfessor.sitePages.introduction.sections[0].ko,'Fixture intro to publish');
  assert.notEqual(selectedProfessor.piSummary[0].titleKo,'Fixture PI to retain');
  await selection.locator('[data-pi-summary-slot="0"]').getByLabel('소주제 제목 (한글)',{exact:true}).waitFor();
  assert.equal(await selection.locator('[data-pi-summary-slot="0"]').getByLabel('소주제 제목 (한글)',{exact:true}).inputValue(),'Fixture PI to retain');
  await selection.locator('#adminSaveNow').click();
  await selection.waitForFunction(()=>document.getElementById('notice').textContent.includes('저장 완료'));
  selectedProfessor=JSON.parse(lastSaveBody.files.find(f=>f.path==='data/professor.json').content);
  assert.equal(selectedProfessor.sitePages.introduction.sections[0].ko,'Fixture intro to publish');
  assert.equal(selectedProfessor.piSummary[0].titleKo,'Fixture PI to retain');

  const featured=selectedProfessor.homepage.featured[0].num;
  historicalPapers=JSON.parse(Buffer.from(fileMap.get('data/papers.json').content,'base64')).filter(row=>row.num!==featured);
  const changedPaper=historicalPapers.find(row=>typeof row.url==='string'&&row.url.length>0);assert(changedPaper);const currentPaperUrl=changedPaper.url;changedPaper.url='https://example.org/history-link-fixture';
  const richPaper=historicalPapers.find(row=>row!==changedPaper&&row.titleRuns?.some(run=>run.tags.includes('sub')&&/[0-9]/.test(run.text)));assert(richPaper);
  delete richPaper.titleRuns;
  const textPaper=historicalPapers.find(row=>row!==changedPaper&&row!==richPaper&&typeof row.title==='string'&&row.title.length>10);assert(textPaper);
  textPaper.title='[OLD-FIXTURE] '+textPaper.title.slice(8);delete textPaper.titleRuns;
  const restoration=await context.newPage();
  await restoration.goto(adminOrigin+'/admin.html');await restoration.locator('#workspace').waitFor();
  await restoration.locator('#tabSystem').click();await restoration.locator('#historyFile').selectOption('publications');
  await restoration.locator('#historyLoad').click();await restoration.getByRole('button',{name:'비교 및 복원',exact:true}).last().click();
  const changedRecord=restoration.locator('#historyPreview .history-change').filter({has:restoration.locator('summary').filter({hasText:new RegExp('#'+changedPaper.num+' ')})});
  await changedRecord.locator('summary').first().click();
  assert.equal(await changedRecord.locator('.history-field').count(),1);
  assert.equal(await changedRecord.locator('.history-field h5').innerText(),'논문 링크');
  assert.deepEqual(await changedRecord.locator('.history-readable-value').allTextContents(),[currentPaperUrl,changedPaper.url]);
  assert.equal(await changedRecord.locator('.history-raw pre').first().isVisible(),false);
  assert(await changedRecord.locator('.history-added').count()>0);
  assert(await changedRecord.locator('.history-removed').count()>0);
  const richRecord=restoration.locator('#historyPreview .history-change').filter({has:restoration.locator('summary').filter({hasText:new RegExp('#'+richPaper.num+' ')})});
  await richRecord.locator('summary').first().click();
  assert.equal(await richRecord.locator('.history-field').count(),1);
  assert.equal(await richRecord.locator('.history-field h5').innerText(),'제목');
  assert(await richRecord.locator('.history-value[data-kind="current"] sub').count()>0);
  assert(!((await richRecord.locator('.history-field').innerText()).includes('텍스트:')));
  assert(await richRecord.locator('.history-added sub').count()>0);
  assert(await richRecord.locator('.history-removed').count()>0);
  assert.equal(await richRecord.locator('.history-raw pre').first().isVisible(),false);
  const textRecord=restoration.locator('#historyPreview .history-change').filter({has:restoration.locator('summary').filter({hasText:new RegExp('#'+textPaper.num+' ')})});
  await textRecord.locator('summary').first().click();
  assert(await textRecord.locator('.history-value[data-kind="current"] ins').count()>0);
  assert(await textRecord.locator('.history-value[data-kind="previous"] del').count()>0);
  assert(await textRecord.locator('.history-value[data-kind="previous"] del').first().evaluate(e=>getComputedStyle(e).textDecorationLine.includes('line-through')));
  assert.equal(await textRecord.locator('.history-field h5').innerText(),'제목');
  assert((await textRecord.locator('.history-value[data-kind="current"] .history-readable-value').textContent()).length>0);
  assert(await restoration.locator('.history-diff-legend').isVisible());
  await restoration.setViewportSize({width:390,height:844});
  assert.equal(await richRecord.locator('.history-field-pair').evaluate(e=>getComputedStyle(e).gridTemplateColumns.split(' ').length),1);
  await restoration.setViewportSize({width:1280,height:900});
  const previousRestore=restoreBody;
  await restoration.locator('#historyPreview .history-full-restore summary').click();
  await restoration.getByRole('button',{name:'파일 전체를 이 버전으로 복원',exact:true}).click();
  await restoration.waitForFunction(()=>document.getElementById('historyStatus').textContent.includes('복원하면 연결이 끊깁니다'));
  assert((await restoration.locator('#historyStatus').textContent()).includes('대표 연구 › 논문 #'+featured));
  assert.equal(restoreBody,previousRestore);

  const reference=await context.newPage();let allowDetach=false,referencePrompt='';
  reference.on('dialog',d=>{
   if(d.message().includes('아래 공개 연결이 끊깁니다')){referencePrompt=d.message();return allowDetach?d.accept():d.dismiss()}
   return d.accept();
  });
  await reference.goto(adminOrigin+'/admin.html');await reference.locator('#workspace').waitFor();
  await reference.locator('#tabPaper').click();
  await reference.locator('#list [data-draft-key="paper:'+featured+'"]').click();
  await reference.locator('#status').selectOption('submitted');
  const beforeDetach=saveCalls;
  await reference.locator('#adminSaveNow').click();
  await reference.waitForFunction(()=>document.getElementById('notice').textContent.includes('연결 해제와 저장을 취소'));
  assert(referencePrompt.includes('메인 페이지 › 대표 연구 › 논문 #'+featured));
  assert.equal(saveCalls,beforeDetach);
  assert.equal(await reference.locator('#status').inputValue(),'submitted');
  allowDetach=true;
  await reference.locator('#adminSaveNow').click();
  await reference.waitForFunction(()=>document.getElementById('notice').textContent.includes('저장 완료'));
  assert.equal(saveCalls,beforeDetach+1);
  assert.equal(JSON.parse(lastSaveBody.files.find(f=>f.path==='data/papers.json').content).find(row=>row.num===featured).status,'submitted');
  assert(!JSON.parse(lastSaveBody.files.find(f=>f.path==='data/professor.json').content).homepage.featured.some(row=>row.num===featured));
  console.log('Independent same-file partial save and confirmed reference detachment in one commit passed.');
  console.log('Individual record drafts: existing/new drafts, recovery, partial commit and unique record numbers passed.');
  // Direct new-record save and delete must reconcile without duplicate writes.
  const direct=await context.newPage();direct.on('dialog',d=>d.accept());await direct.goto(adminOrigin+'/admin.html');await direct.locator('#workspace').waitFor();
  await direct.locator('#tabPaper').click();await direct.locator('#add').click();
  await direct.locator('#titleEditor').fill('Fixture single lost response');await direct.locator('#authors').fill('S.-J. Hwang');
  const directWrites=saveCalls;savedHead='1'.repeat(40);dropSaveResponse=true;
  await direct.locator('#adminSaveNow').click();
  await direct.waitForFunction(()=>document.getElementById('notice').textContent.includes('저장 결과 확인 중')&&!document.getElementById('reload').disabled);
  assert.equal(await direct.locator('#adminSaveNow').isDisabled(),true);
  assert.equal(saveCalls,directWrites+1);
  await direct.reload();await direct.locator('#workspace').waitFor();
  await direct.waitForFunction(()=>document.getElementById('notice').textContent.includes('저장 결과 확인 중'));
  assert.equal(await direct.locator('#adminDraftRestore').isDisabled(),true);
  dropSaveResponse=false;failPath='';
  await direct.locator('#reload').click();
  await direct.waitForFunction(()=>document.getElementById('notice').textContent.includes('저장 결과 확인 완료'));
  assert.equal(saveCalls,directWrites+1);
  assert.equal(await direct.locator('#adminDraftRecovery').isVisible(),false);
  const committedRows=JSON.parse(Buffer.from(fileMap.get('data/papers.json').content,'base64'));
  const newDirect=committedRows.filter(p=>p.title==='Fixture single lost response');assert.equal(newDirect.length,1);
  await direct.locator('#list [data-draft-key="paper:'+newDirect[0].num+'"]').click();
  savedHead='2'.repeat(40);dropSaveResponse=true;
  await direct.locator('#delete').click();
  await direct.waitForFunction(()=>document.getElementById('notice').textContent.includes('저장 결과 확인 중')&&!document.getElementById('reload').disabled);
  dropSaveResponse=false;failPath='';await direct.locator('#reload').click();
  await direct.waitForFunction(()=>document.getElementById('notice').textContent.includes('저장 결과 확인 완료'));
  assert.equal(saveCalls,directWrites+2);assert(!JSON.parse(Buffer.from(fileMap.get('data/papers.json').content,'base64')).some(p=>p.num===newDirect[0].num));
  await direct.close();
  console.log('Single record insert, refresh recovery and deletion reconciled exactly once.');
  // Existing Worker restore label supplies the transaction marker. Delete
  // proves the exact removed paths in its single-child compare instead.
  const maint=await context.newPage();maint.on('dialog',d=>d.accept());await maint.goto(adminOrigin+'/admin.html');await maint.locator('#workspace').waitFor();
  const beforeOptionalScan=maintenanceScanCalls;
  await maint.locator('#tabSystem').click();
  assert.match(await maint.locator('#systemStatus').innerText(),/필요할 때만/);
  await maint.locator('#reload').click();
  await maint.waitForFunction(()=>document.getElementById('notice').textContent.includes('최신 데이터 로드 완료'));
  assert.equal(maintenanceScanCalls,beforeOptionalScan);
  const opsApi='https://api.github.com/repos/ANML21/anml21.github.io';
  const opsMain='a'.repeat(40),opsApproved='c'.repeat(40);
  let opsRequests=0,opsLive=opsApproved,opsDeployMode='waiting',opsBackupFail=false,opsScholarMode='normal',opsValidationMode='normal';
  const opsNow=Date.now(),opsRecent=new Date(opsNow).toISOString(),opsOld=new Date(opsNow-3*86400000).toISOString();
  for(const [file,cron] of [['sync-doi.yml','23 20 * * *'],['scholar-metrics.yml','17 0 * * *'],['backup-drive.yml','15 18 * * 6']])assert(read('.github/workflows/'+file).toString().includes("cron: '"+cron+"'"));
  await maint.route(adminOrigin+'/version',route=>route.fulfill({contentType:'application/json',body:JSON.stringify({version:currentWorkerBuild,codeRelease:opsLive,codeMode:'pinned',unexpected:'fixture-private-marker'})}));
  await maint.route(opsApi+'/**',async route=>{
   const req=route.request(),url=new URL(req.url());opsRequests++;
   assert.equal(req.method(),'GET');assert(!req.headers()['authorization']);assert(!req.headers()['cookie']);
   const names=['Validate website data','Publish verified GitHub Pages','Promote approved Worker release','Sync publication DOI metadata','Update OpenAlex metrics','Backup website to Google Drive'];
   let body;
   if(url.pathname.endsWith('/git/ref/heads/main'))body={object:{sha:opsMain}};
   else if(url.pathname.endsWith('/actions/workflows'))body={workflows:names.map((name,i)=>({name,id:i+1}))};
   else if(url.pathname.endsWith('/actions/runs/101/jobs'))body={total_count:1,jobs:[{name:'validate',status:'completed',conclusion:'failure',steps:[{name:'Run node scripts/validate-data.cjs',conclusion:'failure'}]}]};
   else if(url.pathname.endsWith('/actions/runs/103/jobs'))body={total_count:2,jobs:[{name:'gate',status:'completed',conclusion:opsDeployMode==='release-failed'?'success':'failure'},{name:'release',status:'completed',conclusion:opsDeployMode==='release-failed'?'failure':'skipped'}]};
   else if(url.pathname.endsWith('/actions/runs/104/jobs'))body={total_count:1,jobs:[{name:'sync',conclusion:'failure',steps:[{number:3,name:'Fetch Crossref metadata',conclusion:'failure'},{number:4,name:'fixture-private-marker',conclusion:'failure'}],unexpected:'fixture-private-marker'}]};
   else if(url.pathname.endsWith('/actions/runs/106/jobs'))body={total_count:1,jobs:[{name:'backup',conclusion:'failure',steps:[{number:2,name:'Back up and verify',conclusion:'failure'}]}]};
   else{
    const id=Number(url.pathname.match(/\/workflows\/(\d+)\/runs$/)?.[1]);
    assert(id>=1&&id<=6);
    const scheduled=id>=4,manual=id===5&&opsScholarMode==='manual',date=id===5&&opsScholarMode==='stale'?opsOld:opsRecent;
    body={workflow_runs:[{id:100+id,status:id===3&&opsDeployMode==='waiting'?'waiting':'completed',conclusion:id===1&&opsValidationMode==='failed'||id===4||id===3&&opsDeployMode!=='waiting'||id===6&&opsBackupFail?'failure':'success',event:scheduled?(manual?'workflow_dispatch':'schedule'):'workflow_run',head_sha:id===1&&opsValidationMode==='stale'||id===1&&opsValidationMode==='both-stale'||id===2&&(opsValidationMode==='normal'||opsValidationMode==='both-stale')?opsApproved:opsMain,created_at:date,updated_at:date,unexpected:'fixture-private-marker'},...(id===4||manual?[{id:200+id,status:'completed',conclusion:'success',event:'schedule',head_sha:opsMain,created_at:opsOld,updated_at:opsOld}]:[])]};
   }
   return route.fulfill({contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*'},body:JSON.stringify(body)});
  });
  await maint.locator('#opsRefresh').click();
  await maint.waitForFunction(()=>!document.getElementById('opsCopy').disabled);
  const opsStatus=await maint.locator('#opsRows').innerText();
  assert.match(opsStatus,/먼저 확인할 일/);
  assert.match(opsStatus,/공개 홈페이지 반영/);
  assert.match(opsStatus,/관리자 기능 변경 승인/);
  assert.match(opsStatus,/승인 대기 가능/);
  assert.match(opsStatus,/논문 정보 자동 갱신/);
  assert.match(opsStatus,/오류 확인 필요/);
  assert.match(await maint.locator('#opsMessage').innerText(),/확인할 일이 3개/);
  assert.equal(await maint.locator('#opsRows .ops-fold[open]').count(),0);
  assert.equal(await maint.locator('#opsRows .ops-detail[open]').count(),0);
  assert.equal(await maint.locator('#opsRows .ops-item[data-group="action"]').count(),3);
  assert(!opsStatus.includes(opsApproved));
  assert.equal(await maint.locator('#opsRows .ops-item[data-group="periodic"]').count(),3);
  assert.equal(await maint.locator('#opsRows .ops-item[data-group="check"]').count(),0);
  assert.match(await maint.locator('#opsRows .ops-metric[data-group="check"]').innerText(),/0/);
  const periodic=maint.locator('#opsRows .ops-fold').filter({has:maint.locator('summary').filter({hasText:'가끔 확인하면 좋은 항목'})});
  await periodic.locator('summary').first().click();
  assert.match(await periodic.innerText(),/Google Drive 백업 파일/);
  const previewCheck=periodic.locator('.ops-item').filter({hasText:'미리보기 상태'});
  assert.equal(await previewCheck.getByRole('link',{name:'관리자 버전 보기 ↗',exact:true}).getAttribute('href'),adminOrigin+'/version');
  assert.equal(await previewCheck.getByRole('link',{name:'미리보기 버전 보기 ↗',exact:true}).getAttribute('href'),previewOrigin+'/version');
  await previewCheck.locator('.ops-detail summary').click();
  const previewGuide=await previewCheck.innerText();
  for(const expected of ['version(버전)','codeRelease(승인 SHA)','codeMode','pinned','불일치 시 해결 방법','Promote approved Worker release','CODE_RELEASE_SHA','auth-worker.js','검증 완료 SHA'])assert(previewGuide.includes(expected),expected);
  assert(!previewGuide.includes('팝업 차단')&&!previewGuide.includes('저장 전 미리보기 열기'));
  await previewCheck.locator('.ops-detail summary').click();
  assert.equal(await maint.locator('#opsRows .ops-item').filter({hasText:'홈페이지·수정 이력 자동 백업'}).getAttribute('data-group'),'ok');
  assert.equal(opsRequests,9);
  assert.equal(maintenanceScanCalls,beforeOptionalScan);
  await maint.evaluate(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async()=>{throw Error('fixture clipboard denied')}}}));
  await maint.locator('#opsCopy').click();
  await maint.locator('#opsDiagnostic').waitFor();
  const opsDiagnostic=await maint.locator('#opsDiagnostic').inputValue();
  assert(opsDiagnostic.includes(opsApproved)&&opsDiagnostic.includes('https://github.com/ANML21/anml21.github.io/actions/runs/103'));
  assert(!opsDiagnostic.includes('fixture-private-marker')&&!opsDiagnostic.includes('login:')&&!opsDiagnostic.includes('token'));
  for(const expected of ['Auth Worker 버전: '+currentWorkerBuild,'docs/operations-handover.md','docs/primary-drive-backup.md','최근 성공: '+opsOld,'Fetch Crossref metadata (failure)','단계 #4 (이름 생략)','매일 05:23 KST','매일 09:17 KST','매주 일요일 03:15 KST','프로그래밍 전문 지식이 없는','실제 문제가 없다면'])assert(opsDiagnostic.includes(expected),expected);
  const opsDeployCard=maint.locator('#opsRows .ops-item').filter({hasText:'관리자 기능 변경 승인'});
  for(const [mode,live,expected] of [['gate-failed',opsMain,'ok'],['release-failed',opsMain,'action'],['gate-failed',opsApproved,'action']]){
   opsDeployMode=mode;opsLive=live;
   await maint.locator('#opsRefresh').click();await maint.waitForFunction(()=>!document.getElementById('opsCopy').disabled);
   assert.equal(await opsDeployCard.getAttribute('data-group'),expected);
   if(expected==='ok')assert.match(await opsDeployCard.textContent(),/관리자 버전 적용 확인/);
   else assert.match(await opsDeployCard.textContent(),/오류 확인 필요/);
  }
  const validationCard=maint.locator('#opsRows .ops-item').filter({hasText:'홈페이지 오류 자동 검사'});
  for(const [mode,group] of [['stale','ok'],['both-stale','action'],['failed','action']]){
   opsValidationMode=mode;await maint.locator('#opsRefresh').click();await maint.waitForFunction(()=>!document.getElementById('opsCopy').disabled);
   assert.equal(await validationCard.getAttribute('data-group'),group);
   if(mode==='stale'){
    assert.match(await validationCard.textContent(),/공개 홈페이지 배포 내부 검사/);
    assert.equal(await validationCard.locator('a.ops-link').getAttribute('href'), 'https://github.com/ANML21/anml21.github.io/actions/runs/102');
   }
   if(mode==='failed')assert.match(await validationCard.textContent(),/오류 확인 필요/);
  }
  opsValidationMode='normal';
  opsBackupFail=true;
  await maint.locator('#opsRefresh').click();await maint.waitForFunction(()=>!document.getElementById('opsCopy').disabled);
  const backupCard=maint.locator('#opsRows .ops-item').filter({hasText:'홈페이지·수정 이력 자동 백업'});
  assert.equal(await backupCard.getAttribute('data-group'),'action');assert.match(await backupCard.innerText(),/자동 백업이 완료되지 않았습니다/);
  const scholarCard=maint.locator('#opsRows .ops-item').filter({hasText:'인용 지표 자동 갱신'});
  for(const mode of ['stale','manual','normal']){
   opsScholarMode=mode;await maint.locator('#opsRefresh').click();await maint.waitForFunction(()=>!document.getElementById('opsCopy').disabled);
   assert.equal(await scholarCard.getAttribute('data-group'),mode==='normal'?'ok':'action');
   if(mode!=='normal')assert.match(await scholarCard.textContent(),/정기 실행 기록을 확인하세요/);
  }
  await maint.unroute(adminOrigin+'/version');await maint.unroute(opsApi+'/**');
  console.log('Read-only operations status, approval waiting, stale Pages, and safe diagnostic fallback passed.');
  await maint.locator('#historyFile').selectOption('professor');await maint.locator('#historyLoad').click();
  await maint.getByRole('button',{name:'비교 및 복원',exact:true}).last().click();
  await maint.locator('#historyPreview .history-change summary').first().click();
  assert(await maint.locator('#historyPreview .history-field').first().isVisible());
  assert.equal(await maint.locator('#historyPreview .history-raw[open]').count(),0);
  assert.equal(await maint.locator('#historyPreview .history-compare pre').first().isVisible(),false);
  assert((await maint.locator('#historyPreview .history-field-pair').first().innerText()).includes('복원할 이전 내용'));
  const beforeRestore=restoreCalls;savedHead='3'.repeat(40);applyMaintenanceRestore=true;dropSaveResponse=true;
  await maint.locator('#historyPreview .history-change').first().getByRole('button',{name:'이전 내용 적용',exact:true}).click();
  await maint.waitForFunction(()=>document.getElementById('notice').textContent.includes('저장 결과 확인 중')&&!document.getElementById('reload').disabled);
  assert.equal(restoreCalls,beforeRestore+1);assert.match(restoreBody.label,/^ANML write /);
  dropSaveResponse=false;failPath='';applyMaintenanceRestore=false;
  await maint.locator('#reload').click();await maint.waitForFunction(()=>document.getElementById('notice').textContent.includes('저장 결과 확인 완료'));
  assert.equal(restoreCalls,beforeRestore+1);
  await maint.waitForFunction(()=>!document.getElementById('systemScan').disabled);
  unusedFixture=[{path:'covers/paper-admin-fixture-unused.webp',size:123}];
  assert.equal(maintenanceScanCalls,beforeOptionalScan);
  await maint.locator('#systemScan').click();
  await maint.locator('#systemUnused input[type=checkbox]').check();
  assert.equal(maintenanceScanCalls,beforeOptionalScan+1);
  const beforeDelete=deleteCalls;savedHead='4'.repeat(40);dropSaveResponse=true;
  await maint.getByRole('button',{name:'선택한 이미지 삭제 (1)',exact:true}).click();
  await maint.waitForFunction(()=>document.getElementById('notice').textContent.includes('저장 결과 확인 중')&&!document.getElementById('reload').disabled);
  assert.equal(deleteCalls,beforeDelete+1);
  dropSaveResponse=false;failPath='';
  await maint.locator('#reload').click();await maint.waitForFunction(()=>document.getElementById('notice').textContent.includes('저장 결과 확인 완료'));
  assert.equal(deleteCalls,beforeDelete+1);assert.equal(unusedFixture.length,0);
  await maint.close();
  console.log('Maintenance restore and exact removed-path verification after lost responses passed.');
  preparedWrites=true;
  const interruptedSave=await context.newPage();
  interruptedSave.on('dialog',d=>d.accept());
  await interruptedSave.goto(adminOrigin+'/admin.html');
  await interruptedSave.locator('#workspace').waitFor();
  await interruptedSave.locator('#tabPaper').click();await interruptedSave.locator('#add').click();
  await interruptedSave.locator('#titleEditor').fill('Prepared write fixture');
  await interruptedSave.locator('#authors').fill('Fixture Author');
  const beforePreparedCommit=manifest.head,preparedSaveCalls=saveCalls;
  savedHead='5'.repeat(40);dropPrepare=true;
  await interruptedSave.locator('#adminSaveNow').click();
  await interruptedSave.waitForFunction(()=>document.getElementById('notice').textContent.includes('저장 준비 단계에서 중단')&&!document.getElementById('adminSaveNow').disabled);
  assert.equal(manifest.head,beforePreparedCommit);
  assert.equal(await interruptedSave.locator('#titleEditor').textContent(),'Prepared write fixture');
  assert.equal(await interruptedSave.locator('#adminSaveNow').isEnabled(),true);

  dropPrepare=false;dropPublishBefore=true;
  const firstPublish=publishCalls;
  await interruptedSave.locator('#adminSaveNow').click();
  await interruptedSave.waitForFunction(()=>document.getElementById('notice').textContent.includes('저장 결과 확인 중')&&!document.getElementById('reload').disabled);
  assert.equal(manifest.head,beforePreparedCommit);
  assert.equal(prepareCalls,2);
  assert.equal(publishCalls,firstPublish+1);
  await interruptedSave.reload();await interruptedSave.locator('#workspace').waitFor();
  await interruptedSave.locator('#reload').click();
  await interruptedSave.waitForFunction(()=>document.getElementById('notice').textContent.includes('저장 결과 확인 중')&&!document.getElementById('reload').disabled);
  assert.equal(publishCalls,firstPublish+1,'Latest data must remain read-only');
  dropPublishBefore=false;
  await interruptedSave.getByRole('button',{name:'결과 확인 후 같은 요청 재시도',exact:true}).click();
  await interruptedSave.waitForFunction(()=>document.getElementById('notice').textContent.includes('저장 결과 확인 완료'));
  assert.equal(publishCalls,firstPublish+2);
  assert.equal(prepareCalls,2,'Retry must publish the already prepared commit');
  assert.equal(saveCalls,preparedSaveCalls+1);

  await interruptedSave.locator('#add').click();
  await interruptedSave.locator('#titleEditor').fill('Prepared write with lost success response');
  await interruptedSave.locator('#authors').fill('Fixture Author');
  savedHead='6'.repeat(40);dropPublishAfter=true;
  await interruptedSave.locator('#adminSaveNow').click();
  await interruptedSave.waitForFunction(()=>document.getElementById('notice').textContent.includes('저장 결과 확인 중')&&!document.getElementById('reload').disabled);
  const publishedBeforeLookup=publishCalls;
  dropPublishAfter=false;failPath='';
  await interruptedSave.getByRole('button',{name:'결과 확인 후 같은 요청 재시도',exact:true}).click();
  await interruptedSave.waitForFunction(()=>document.getElementById('notice').textContent.includes('저장 결과 확인 완료'));
  assert.equal(publishCalls,publishedBeforeLookup,'An already published commit is confirmed without another POST');
  assert.equal(saveCalls,preparedSaveCalls+2);
  await interruptedSave.close();
  preparedWrites=false;
  console.log('Prepared saves: interrupted preparation, read-only reload and exact resume after refresh, and lost success without repeat publication passed.');

  for(const p of context.pages())await p.close();
  isolatedMode=true;
  const splitAdmin=await context.newPage();splitAdmin.on('dialog',d=>d.accept());await splitAdmin.goto(adminOrigin+'/admin.html');await splitAdmin.locator('#workspace').waitFor();
  await splitAdmin.locator('#tabPI').click();
  const splitTitle=splitAdmin.locator('[data-pi-summary-slot="0"]').getByLabel('소주제 제목 (한글)',{exact:true});
  await splitTitle.fill('Isolated preview draft fixture');
  const splitWrites=saveCalls;
  const [splitPreview]=await Promise.all([context.waitForEvent('page'),splitAdmin.locator('#adminRenderPreview').click()]);
  await splitPreview.waitForFunction(()=>window.ANMLDetailRendered===true&&document.getElementById('anml-draft-preview-status')?.textContent.includes('공개되지 않음'));
  assert.equal(new URL(splitPreview.url()).origin,previewOrigin);
  assert((await splitPreview.locator('.professor-summary-grid').textContent()).includes('Isolated preview draft fixture')||await splitPreview.locator('.professor-summary-grid [data-ko]').evaluateAll(nodes=>nodes.some(n=>n.dataset.ko?.includes('Isolated preview draft fixture'))));
  await splitPreview.setViewportSize({width:390,height:844});assert.equal(await splitPreview.locator('.professor-summary-grid').evaluate(e=>getComputedStyle(e).gridTemplateColumns.split(' ').length),1);
  await splitPreview.close();
  // A public view opened from an admin link retains a direct cross-origin
  // WindowProxy. Navigation must not create a bridge or reload the draft.
  const [linkedPage]=await Promise.all([context.waitForEvent('page'),splitAdmin.locator('#adminPublicLink').click()]);
  await linkedPage.getByRole('button',{name:'관리자 편집 시작',exact:true}).click();
  await linkedPage.locator('.anml-visual-toolbar').waitFor({state:'visible'});
  await linkedPage.getByRole('button',{name:'영역 선택',exact:true}).click();
  await linkedPage.locator('.professor-profile').click();
  const linkedPageCount=context.pages().length;
  await linkedPage.locator('.anml-visual-toolbar button').filter({hasText:/^(선택 영역 편집|이 페이지 편집)$/}).click();
  await linkedPage.waitForFunction(()=>document.querySelector('.anml-visual-mode')?.textContent.includes('관리자 탭의 편집 위치를 열었습니다.'));
  const banner=linkedPage.locator('.anml-edit-confirmation');
  await banner.waitFor({state:'visible'});
  assert((await banner.innerText()).includes('관리자 탭으로 직접 전환'));
  await linkedPage.setViewportSize({width:390,height:844});
  const bounds=await banner.boundingBox();assert(bounds&&bounds.x>=0&&bounds.x+bounds.width<=390&&bounds.y>=0&&bounds.y+bounds.height<=844);
  await banner.getByRole('button',{name:'편집 위치 안내 닫기'}).click();
  assert.equal(await banner.isVisible(),false);
  assert.equal(context.pages().length,linkedPageCount);
  assert.equal(await splitTitle.inputValue(),'Isolated preview draft fixture');
  assert.equal(saveCalls,splitWrites);
  await linkedPage.close();
  const selectPage=await context.newPage();await selectPage.goto(previewOrigin+'/section.html?view=professor&anml-admin-entry=1');
  await selectPage.locator('.anml-visual-toolbar').waitFor({state:'visible'});
  await selectPage.getByRole('button',{name:'영역 선택',exact:true}).click();await selectPage.locator('.professor-profile').click();
  await selectPage.locator('.anml-visual-toolbar button').filter({hasText:/^(선택 영역 편집|이 페이지 편집)$/}).click();
  await selectPage.waitForFunction(()=>/기존 관리자 탭에 편집 위치를 전달했습니다\.|관리자 탭의 편집 위치를 열었습니다\./.test(document.querySelector('.anml-visual-mode')?.textContent||''));
  assert.equal(await splitTitle.inputValue(),'Isolated preview draft fixture');assert.equal(saveCalls,splitWrites);
  await selectPage.locator('.anml-edit-confirmation').waitFor({state:'visible'});
  await selectPage.close();
  // Reuse the already connected administrator. The dashboard intentionally
  // hides its contextual public link, and another tab may have a pending draft.
  const recordAdmin=splitAdmin;
  await recordAdmin.locator('#piReset').click();
  const [recordPage]=await Promise.all([context.waitForEvent('page'),recordAdmin.locator('#adminPublicLink').click()]);
  let checkedRecords=0;
  for(const [query,selector,prefix,editor] of [
   ['view=patent','.archive-entry','archive:patent:','#archiveEditor'],
   ['view=international-conference','.archive-entry','archive:international:','#archiveEditor'],
   ['view=local-conference','.archive-entry','archive:local:','#archiveEditor'],
   ['view=book','.archive-entry','archive:book:','#archiveEditor'],
   ['view=news&category=lab','.news-record','news:','#extraEditor'],
   ['view=gallery','.album-card','gallery:','#boardEditor'],
   ['view=student','.member-card','members:student:person:','#extraEditor'],
   ['view=postdoc','.member-card','members:postdoc:person:','#extraEditor'],
   ['view=alumni','.alumni-table tbody tr','alumni:person:','#extraEditor'],
   ['view=seminar','.weekly-next[data-visual-target],.weekly-schedule tbody tr','seminars:','#weeklyRows']
  ]){
   await recordPage.goto(previewOrigin+'/section.html?'+query+'&anml-admin-entry=1');
   await recordPage.locator('.anml-visual-toolbar').waitFor({state:'visible'});
   await recordPage.waitForFunction(()=>window.ANMLDetailRendered===true);
   const item=recordPage.locator(selector).filter({visible:true}).first();
   assert(await item.count(),query+' expected a visible fixture record');
   const key=await item.getAttribute('data-visual-target');assert(key?.startsWith(prefix),query+' missing edit target');
   await recordPage.getByRole('button',{name:'영역 선택',exact:true}).click();
   await item.click();
   assert.equal(await recordPage.locator('.anml-visual-selected').getAttribute('data-visual-target'),key);
   await recordPage.getByRole('button',{name:'선택 영역 편집',exact:true}).click();
   await recordPage.waitForFunction(()=>/기존 관리자 탭에 편집 위치를 전달했습니다\.|관리자 탭의 편집 위치를 열었습니다\./.test(document.querySelector('.anml-visual-mode')?.textContent||''));
   await recordPage.locator('.anml-edit-confirmation').waitFor({state:'visible'});
   await recordAdmin.locator(editor).waitFor({state:'visible'});
   const parts=key.split(':');
   if(parts[0]==='archive'||parts[0]==='gallery'){
    const list=parts[0]==='archive'?'#archiveList':'#boardList';
    assert.equal(await recordAdmin.locator(list+' .paper-row.selected').getAttribute('data-draft-key'),key);
   }else if(parts[0]==='seminars'){
    await recordAdmin.locator('#weeklyRows tr[data-preview-edit-target="'+key+'"].admin-visual-highlight').waitFor();
   }else{
    const active=await recordAdmin.locator('#extraList .paper-row.selected').getAttribute('data-draft-key');
    const fields=active.split(':');
    if(parts[0]==='news'){
     const expected=JSON.parse(fileMap.get('data/news.json').content?Buffer.from(fileMap.get('data/news.json').content,'base64').toString():'[]').findIndex(r=>(r.id||r.legacyId)===parts[1]);
     assert(expected>=0);assert.equal(active,'news:news:'+expected);
    }else{
     const category=parts[0]==='alumni'?'alumni':parts[1],token=parts.at(-1);
     assert.equal(fields[0],parts[0]);assert.equal(fields[1],category);
     const data=JSON.parse(Buffer.from(fileMap.get('data/members.json').content,'base64').toString())[category][Number(fields[2])];
     let h=2166136261;for(const ch of JSON.stringify([String(data.en||'').trim(),String(data.ko||'').trim()])){h^=ch.charCodeAt(0);h=Math.imul(h,16777619)}
     assert.equal((h>>>0).toString(16).padStart(8,'0'),token);
    }
   }
   checkedRecords++;
   assert.equal(saveCalls,splitWrites);
  }
  assert.equal(checkedRecords,10);
  console.log('Visual editor: all ten populated record routes select and open the exact record without saving.');
  await context.close();
  console.log('Isolated origin: Worker route denial, draft preview, mobile layout and existing-tab bridge passed.');
  console.log('Chromium: keyboard focus, home and PI failure isolation, mobile lectures/research history, admin CSP, 22-image draft tab isolation, mock 409/401 and overview restore passed.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
