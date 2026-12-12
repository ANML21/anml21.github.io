// Exercise the full Worker against isolated, deterministic release fixtures.
const fs=require('node:fs'),assert=require('node:assert/strict');
const worker=fs.readFileSync('auth-worker.js','utf8');
const {expectedWorkerBuild}=require('./worker-version.cjs');
const source=worker+'\nlet fetch;\nexport function bindReleaseFixture(mock){fetch=mock}\nexport {seal};';
const admin='https://anml21-auth.mseanml21.workers.dev',preview='https://anml21-preview.mseanml21.workers.dev',site='https://anml21.github.io';
const approved='a'.repeat(40),main='b'.repeat(40);
const env={CODE_RELEASE_SHA:approved,PREVIEW_ISOLATION:'1',GITHUB_CLIENT_ID:'test-client',GITHUB_CLIENT_SECRET:'test-only-client-secret',SESSION_SECRET:'test-only-session-secret-at-least-32-characters'};
(async()=>{
 const instance=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
 const calls=[];let badLiveType=false,moduleFixture=false;
 let repoPermissions={admin:true};
 const json=data=>new Response(JSON.stringify(data),{headers:{'Content-Type':'application/json'}});
 instance.bindReleaseFixture(async(url,options={})=>{
  const u=new URL(url);calls.push(u.href);
  if(u.origin==='https://github.com'&&u.pathname==='/login/oauth/access_token')return json({access_token:'fixture-login-token',expires_in:3600});
  if(u.origin==='https://api.github.com'){
   if(u.pathname==='/user')return json({id:123,login:'fixture-owner'});
   if(u.pathname==='/repositories/1474254861')return json({id:1474254861,full_name:'ANML21/anml21.github.io',permissions:repoPermissions});
   if(u.pathname.endsWith('/git/ref/heads/main'))return json({object:{sha:main}});
   throw Error('Unexpected API route');
  }
  if(u.origin==='https://raw.githubusercontent.com'){
   const m=u.pathname.match(/^\/ANML21\/anml21\.github\.io\/([a-f0-9]{40})\/(.+)$/);assert(m);
   const [,sha,path]=m;assert([approved,main].includes(sha));assert.equal(new Headers(options.headers).has('Authorization'),false);assert.equal(options.redirect,'manual');
   if(path==='admin.html'&&moduleFixture)return new Response('<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="default-src \'none\'"><link rel="stylesheet" href="/admin-code/ui.css"></head><body><script type="module" src="/admin-code/core/main.mjs"></script></body></html>');
   if(path==='admin-code/core/main.mjs')return new Response('export const fixture=1;');
   if(path==='admin-code/ui.css')return new Response('body{color:green}');
   if(['admin.html','index.html','section.html','editor-navigation.js','site-footer.css','admin-code/bootstrap.js','admin-code/admin-app.js','admin-code/admin.css','public-home-render.js','public-home-stage.js','public-home-motion.js','public-section-route.js','public-section-render.js','public-section-motion.js','public-home-base.css','public-section-base.css','public-nav-drawer.css'].includes(path))return new Response(fs.readFileSync(path),{headers:{'Content-Type':'text/plain'}});
   return new Response('missing',{status:404});
  }
  if(u.origin===site){
   if(u.pathname==='/data/papers.json')return new Response(badLiveType?'<script>untrusted</script>':'[{"fixture":"live"}]',{headers:{'Content-Type':badLiveType?'text/html':'application/json'}});
   if(u.pathname==='/scholar-metrics.json')return new Response(badLiveType?'<script>untrusted</script>':fs.readFileSync('scholar-metrics.json','utf8'),{headers:{'Content-Type':badLiveType?'text/html':'application/json'}});
   if(u.pathname==='/covers/fixture.webp')return new Response('image-fixture',{headers:{'Content-Type':'image/webp'}});
   throw Error('Mutable source used for release code');
  }
  throw Error('Unexpected external request');
 });
 const session=await instance.seal({token:'fixture-token',login:'fixture-owner',exp:Date.now()+60000},env);
 const get=(url,settings=env,authenticated=false)=>instance.default.fetch(new Request(url,authenticated?{headers:{Cookie:'__Host-anml_session='+session}}:{}),settings);
 const login=await get(admin+'/login');assert.equal(login.status,303);
 const authorize=new URL(login.headers.get('Location'));assert.equal(authorize.origin,'https://github.com');assert.equal(authorize.pathname,'/login/oauth/authorize');assert.equal(authorize.searchParams.get('prompt'),'select_account');assert.equal(authorize.searchParams.get('code_challenge_method'),'S256');assert(authorize.searchParams.get('state'));assert(authorize.searchParams.get('code_challenge'));
 const flow=login.headers.get('Set-Cookie').split(';')[0];
 const callback=()=>instance.default.fetch(new Request(admin+'/callback?code=fixture-code&state='+encodeURIComponent(authorize.searchParams.get('state')),{headers:{Cookie:flow}}),env);
 repoPermissions={pull:true};const denied=await callback();assert.equal(denied.status,403);const deniedText=await denied.text();assert.match(deniedText,/href="\/login">다른 GitHub 계정으로 로그인/);assert.match(deniedText,/인증 계정: fixture-owner/);assert.match(deniedText,/Write 이상 권한이 없음/);assert(!deniedText.includes('fixture-login-token'));assert.equal(denied.headers.get('Set-Cookie'),null);
 repoPermissions=undefined;const missingPermission=await callback();assert.equal(missingPermission.status,403);assert.match(await missingPermission.text(),/저장소 권한 정보가 없음/);
 repoPermissions={admin:true};const allowed=await callback();assert.equal(allowed.status,303);assert.equal(allowed.headers.get('Location'),admin+'/admin.html');assert.match(allowed.headers.get('Set-Cookie'),/__Host-anml_session=/);
 let r=await get(admin+'/version');const authVersion=await r.json();assert.equal(authVersion.codeRelease,approved);assert.equal(authVersion.version,expectedWorkerBuild());
 r=await get(preview+'/version');const previewVersion=await r.json();assert.equal(previewVersion.codeMode,'pinned');assert.equal(previewVersion.version,expectedWorkerBuild());
 r=await get(admin+'/session',env,true);assert.equal(r.status,200);assert.equal((await r.json()).role,'owner');
 for(const permissions of [{push:true,pull:true},{maintain:true,push:true,pull:true}]){
  repoPermissions=permissions;
  r=await get(admin+'/session',env,true);assert.equal(r.status,200);assert.equal((await r.json()).role,'editor');
  assert.equal((await get(admin+'/api/maintenance/history',env,true)).status,403);
 }
 for(const permissions of [{pull:true},{triage:true,pull:true},undefined]){
  repoPermissions=permissions;
  assert.equal((await get(admin+'/session',{...env,EDITOR_GITHUB_IDS:'123'},true)).status,401);
  const blocked=await get(admin+'/admin.html',env,true);assert.equal(blocked.status,403);assert.match(await blocked.text(),/다른 GitHub 계정으로 로그인/);
 }
 repoPermissions={admin:true};
 r=await get(admin+'/admin.html',env,true);assert.equal(r.status,200);assert.equal(r.headers.get('X-ANML-Code-Release'),approved);const prepared=await r.text();for(const asset of ['bootstrap.js','admin-app.js','admin.css'])assert(prepared.includes('/admin-code/'+approved+'/'+asset));assert(!prepared.includes('http-equiv="Content-Security-Policy"'));
 for(const asset of ['bootstrap.js','admin-app.js','admin.css']){r=await get(admin+'/admin-code/'+approved+'/'+asset);assert.equal(r.status,200);assert.equal(await r.text(),fs.readFileSync('admin-code/'+asset,'utf8'));assert.match(r.headers.get('Content-Type'),asset.endsWith('.css')?/^text\/css/:/^text\/javascript/);}
 assert(!calls.some(x=>x.endsWith('/git/ref/heads/main')),'Pinned admin must not resolve mutable main');
 r=await get(preview+'/');assert.equal(r.status,200);assert.equal(r.headers.get('X-ANML-Code-Release'),approved);assert.match(r.headers.get('Content-Security-Policy'),/sha256-/);
 r=await get(preview+'/section.html?view=professor');assert.equal(r.status,200);assert.equal(await r.text(),fs.readFileSync('section.html','utf8'));
 assert(r.headers.get('Content-Security-Policy').includes(preview+'/public-section-render.js'));
 assert(!r.headers.get('Content-Security-Policy').includes(preview+'/public-home-render.js'));
 for(const asset of ['public-home-render.js','public-home-stage.js','public-home-motion.js','public-section-route.js','public-section-render.js','public-section-motion.js','public-home-base.css','public-section-base.css','public-nav-drawer.css']){
  r=await get(preview+'/'+asset+'?v=1');assert.equal(r.status,200);assert.equal(await r.text(),fs.readFileSync(asset,'utf8'));assert.match(r.headers.get('Content-Type'),asset.endsWith('.js')?/^text\/javascript/:/^text\/css/);
 }
 r=await get(preview+'/editor-navigation.js?v=13');assert.equal(r.status,200);assert.match(r.headers.get('Content-Type'),/^text\/javascript/);
 r=await get(preview+'/site-footer.css');assert.equal(r.status,200);assert.match(r.headers.get('Content-Type'),/^text\/css/);
 r=await get(admin+'/admin-navigation-source',env,true);assert.equal(r.status,200);assert.equal(await r.text(),fs.readFileSync('index.html','utf8'));assert.match(r.headers.get('Content-Type'),/^text\/plain/);
 r=await get(preview+'/data/papers.json');assert.equal(r.status,200);assert.deepEqual(await r.json(),[{fixture:'live'}]);assert.equal(r.headers.get('X-ANML-Code-Release'),null);
 r=await get(preview+'/scholar-metrics.json');assert.equal(r.status,200);assert.deepEqual(await r.json(),JSON.parse(fs.readFileSync('scholar-metrics.json','utf8')));assert.equal(r.headers.get('X-ANML-Code-Release'),null);assert.equal(r.headers.get('Cache-Control'),'no-cache');assert.match(r.headers.get('Content-Security-Policy'),/default-src 'none'/);
 assert(calls.includes(site+'/scholar-metrics.json'));assert(!calls.some(x=>x.startsWith('https://raw.githubusercontent.com/')&&x.endsWith('/scholar-metrics.json')));
 assert.equal((await get(admin+'/scholar-metrics.json')).status,404);
 assert.equal((await instance.default.fetch(new Request(preview+'/scholar-metrics.json',{method:'POST'}),env)).status,405);
 badLiveType=true;assert.notEqual((await get(preview+'/scholar-metrics.json')).status,200);badLiveType=false;
 r=await get(preview+'/covers/fixture.webp');assert.equal(r.status,200);assert.match(r.headers.get('Content-Type'),/^image\/webp/);
 badLiveType=true;r=await get(preview+'/data/papers.json');assert.notEqual(r.status,200);badLiveType=false;
 assert.equal((await get(preview+'/unknown.js')).status,502);
 for(const path of ['/admin.html','/session','/api/data-manifest','/admin-navigation-source'])assert.equal((await get(preview+path)).status,404);
 assert.equal((await get(admin+'/editor-navigation.js')).status,404);
 assert.equal((await get(preview+'/version',{...env,CODE_RELEASE_SHA:'main'})).status,503);
 assert.equal((await get(preview+'/',{...env,CODE_RELEASE_SHA:'main'})).status,503);
 const missing={...env,CODE_RELEASE_SHA:''};
 for(const origin of [admin,preview])assert.equal((await get(origin+'/version',missing)).status,503);
 for(const path of ['/','/section.html?view=professor','/public-home-render.js'])assert.equal((await get(preview+path,missing)).status,503);
 assert.equal((await get(admin+'/admin.html',missing,true)).status,503);
 assert.equal((await get(admin+'/admin-navigation-source',missing,true)).status,503);
 assert(!calls.some(x=>x.endsWith('/git/ref/heads/main')),'Missing release must never fall back to main');
 const noIsolationFlag={...env,PREVIEW_ISOLATION:''};
 assert.equal((await get(admin+'/site-content.js',noIsolationFlag)).status,404);
 const redirected=await get(admin+'/section.html?view=professor',noIsolationFlag);
 assert.equal(redirected.status,303);assert.equal(redirected.headers.get('Location'),preview+'/section.html?view=professor');
 assert.equal((await (await get(admin+'/version',noIsolationFlag)).json()).previewOrigin,preview);
 moduleFixture=true;
 r=await get(admin+'/admin.html',env,true);assert.equal(r.status,200);
 const modulePrefix='/admin-code/'+approved+'/';
 assert((await r.text()).includes(modulePrefix+'core/main.mjs'));
 assert(r.headers.get('Content-Security-Policy').includes(admin+modulePrefix));
 r=await get(admin+modulePrefix+'core/main.mjs');assert.equal(r.status,200);assert.match(r.headers.get('Content-Type'),/^text\/javascript/);assert.equal(await r.text(),'export const fixture=1;');
 r=await get(admin+modulePrefix+'ui.css');assert.equal(r.status,200);assert.match(r.headers.get('Content-Type'),/^text\/css/);
 for(const path of ['/admin-code/'+main+'/core/main.mjs',modulePrefix+'core/main.mjs?ref=main',modulePrefix+'data.json',modulePrefix+'%2fmain.js'])assert.equal((await get(admin+path)).status,404);
 assert.equal((await get(preview+modulePrefix+'core/main.mjs')).status,404);
 assert.equal((await get(admin+modulePrefix+'core/main.mjs',{...env,CODE_RELEASE_SHA:''})).status,503);
 assert.equal((await get(admin+'/admin.html',{...env,CODE_RELEASE_SHA:''},true)).status,503);
 console.log('Release: pinned admin/preview code, live data/images, MIME restrictions, isolation, invalid configuration and explicit rollback passed.');
})().catch(e=>{console.error(e);process.exitCode=1});
