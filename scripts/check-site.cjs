const fs=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm'),cp=require('node:child_process'),os=require('node:os'),path=require('node:path');
const read=p=>fs.readFileSync(p,'utf8');
for(const p of ['site-content.js','seo.js','editor-navigation.js','back-to-top.js'])new vm.Script(read(p),{filename:p});
for(const p of ['index.html','section.html','admin.html']){
 const html=read(p),ids=new Set();
 // Check scripts as scripts, not function bodies, and confirm local scripts exist.
 for(const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)){
  const attrs=m[1],src=attrs.match(/\bsrc=["']([^"']+)["']/i)?.[1];
  if(src&&!/^https?:\/\//i.test(src))assert(fs.existsSync(src.split('?')[0]),p+' missing script '+src);
  if(!src&&!/\btype=["'](?:application\/ld\+json|module)["']/i.test(attrs)&&m[2].trim())new vm.Script(m[2],{filename:p});
 }
 // Inspect only the static markup outside scripts/styles.
 const markup=html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi,'');
 for(const m of markup.matchAll(/<[\w-]+\b[^>]*\sid=["']([^"']+)["']/g)){assert(!ids.has(m[1]),p+' duplicate static id '+m[1]);ids.add(m[1])}
}
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'anml-check-'));
try{const file=path.join(dir,'worker.mjs');fs.writeFileSync(file,read('auth-worker.js'));cp.execFileSync(process.execPath,['--check',file],{stdio:'inherit'})}finally{fs.rmSync(dir,{recursive:true,force:true})}
const home=read('index.html'),section=read('section.html'),admin=read('admin.html'),worker=read('auth-worker.js'),shared=read('site-content.js');
const source=(s,name)=>s.match(new RegExp('src="'+name.replace('.','\\.')+'\\?v=(\\d+)"'))?.[1];
for(const name of ['site-content.js','seo.js'])assert(source(home,name)&&source(home,name)===source(section,name),'Public script version mismatch: '+name);
for(const s of [home,section]){assert(s.includes('class="skip-link"'));assert(s.includes('id="nav-links"'));assert(s.includes('data-language="ko"'));assert(!s.includes('raw.githubusercontent.com/ANML21/anml21.github.io/main/'))}
assert(shared.includes('ANMLReadPublishedJSON'));assert(shared.includes('focusables()'));assert(section.includes('history.pushState'));
assert(admin.includes("gh('/data-manifest'"));assert(worker.includes("endpoint==='/data-manifest'"));assert(worker.includes('scan.scanComplete'));assert(worker.includes('managedDeletionPath'));
const {webcrypto,createHash}=require('node:crypto');
const block=worker.match(/\/\* BEGIN ADMIN SCRIPT POLICY \*\/([\s\S]*?)\/\* END ADMIN SCRIPT POLICY \*\//)?.[1];
assert(block,'Missing admin CSP policy');
const {adminScriptBodies,adminScriptPolicy}=new Function('crypto','TextEncoder','btoa',block+'\nreturn {adminScriptBodies,adminScriptPolicy}')(webcrypto,TextEncoder,btoa);
(async()=>{
 const scripts=adminScriptBodies(admin);
 assert.equal(scripts.length,2);
 const policy=await adminScriptPolicy(admin);
 const hashes=scripts.map(s=>"'sha256-"+createHash('sha256').update(s,'utf8').digest('base64')+"'");
 const directive=policy.split(';').find(s=>s.trim().startsWith('script-src ')).trim();
 assert.equal(directive,'script-src '+hashes.join(' '));
 assert(policy.includes("script-src-attr 'none'"));
 assert(policy.includes("frame-ancestors 'none'"));
 assert(!directive.includes('unsafe-inline')&&!directive.includes('unsafe-eval'));
 assert.equal(await adminScriptPolicy(admin.replace(/\n/g,'\r\n')),policy);
 assert.throws(()=>adminScriptBodies(admin+'<script>alert(1)</script>'));
 assert.throws(()=>adminScriptBodies(admin.replace('<script>','<script src="unknown.js">')));
 assert.throws(()=>adminScriptBodies(admin.replace('</body>','<img src=x onerror="alert(1)"></body>')));
 console.log('Public/admin syntax, assets, shared versions, safety invariants and CSP hash tests passed.');
})().catch(e=>{console.error(e);process.exitCode=1});
