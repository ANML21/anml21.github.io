// Public domain is a build-time setting, not a mutable browser/Worker trust source.
// Default: check only. --write updates explicit slots, then rebuilds admin assets.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),read=p=>fs.readFileSync(path.join(root,p),'utf8');
const config=JSON.parse(read('scripts/public-domain.json'));
const origin=config.publicOrigin, u=new URL(origin);
assert(u.protocol==='https:'&&u.origin===origin&&u.hostname.includes('.')&&/^[a-z0-9.-]+$/.test(u.hostname)&&!u.port,'Use a bare HTTPS origin without a slash, port, credentials or path');
assert(!u.hostname.endsWith('.workers.dev')&&u.hostname!=='github.com'&&u.hostname!=='api.github.com','Public origin must not be an admin, preview or API origin');
const host='([a-z0-9.-]+)';
const slot=(prefix,suffix,count=1)=>[new RegExp('('+prefix+')'+host+'(?='+suffix+')','g'),count];
const url=(prefix,suffix,count=1)=>slot('(?:'+prefix+')https://',suffix,count);
const analytics=slot("location\\.hostname==='","'",1);
const shareImage=url('content="','/covers/anml21-share-symbol\\.png"',2);
const routes=fs.readdirSync(root).filter(p=>/^section-[a-z0-9-]+\.html$/.test(p));
const specs={
 'index.html':[url('<link rel="canonical" href="','/"'),shareImage,analytics],
 'section.html':[shareImage,analytics],
 '_includes/route-page.html':[url('href="|content="','\\{\\{ page\\.url \\}\\}',2)],
 'seo.js':[url("const root='","/';")],
 'robots.txt':[url('Sitemap: ','/sitemap\\.xml')],
 'sitemap.xml':[url('<loc>','/[^<]*</loc>',routes.length+1)],
 'admin.html':[
  url('script-src ','/admin-code/bootstrap\\.js'),
  url("style-src 'unsafe-inline' ",'/admin-code/admin\\.css'),
  url('<a href="','/" target="_blank" rel="noopener noreferrer">연구실 홈페이지'),
  url('id="publishOpen" href="','/"'),
  url('id="adminPublicLink" href="','/"'),
  url('id="researchLocationPublic" href="','/"')
 ],
 'admin-src/js/01-core.js':[
  url("u\\.pathname\\+u\\.search\\+u\\.hash,'","'\\)\\.href"),
  url("catch\\{return '","/'\\}\\}"),
  url("context\\.route\\.startsWith\\('","/'\\)")
 ],
 'admin-src/js/06-news-members.js':[url("\\$\\('extraPhotoLink'\\)\\.href='","/'\\+photo")],
 'admin-src/js/09-site-pages.js':[url("u\\.pathname\\+u\\.search\\+u\\.hash,'","'\\)")],
 'admin-src/js/10-maintenance.js':[url("opsLinks=\\{site:'","/'")],
 'admin-src/js/17-visual-preview.js':[
  url("let visualSite='","';"),
  url("workerVersion>=13\\?location\\.origin:'","'\\)"),
  url("const u=new URL\\('","/'\\)"),
  url("event\\.origin!=='","'\\|\\|event\\.source!==rememberLegacyWindow")
 ],
 'auth-worker.js':[url("const SITE = '","';")],
 'scripts/check-release.cjs':[url("site='","';")],
 'scripts/check-static-seo.cjs':[url("const root='","/';")],
 'scripts/check-browser.cjs':[
  url("getAttribute\\('href'\\),'","/section-(?:professor|research-materials|research)\\.html'\\)",3),
  url("getAttribute\\('href'\\),'","/section\\.html\\?view=gallery'\\)")
 ],
 'scripts/audit-links.mjs':[url('ANML21 publication maintenance \\(','/\\)')],
 'docs/operations-handover.md':[url('\\[공개 홈페이지\\]\\(','/\\)')]
};
function rewrite(file,source,target){
 for(const [regex,count] of specs[file]){
  let seen=0;
  source=source.replace(regex,(_,prefix)=>{seen++;return prefix+target});
  assert.equal(seen,count,'Public domain slot count changed in '+file+' ('+regex+') — review the scope before proceeding');
 }
 return source;
}
function prepare(target){
 const output=new Map();
 for(const file of Object.keys(specs)){
  const before=read(file),after=rewrite(file,before,target);
  // Exercise a future origin without touching the repository or making network requests.
  const dummy='migration-test.invalid';
  assert.equal(rewrite(file,rewrite(file,after,dummy),target),after,'Domain slot round-trip failed: '+file);
  output.set(file,{before,after});
 }
 return output;
}
const files=prepare(u.hostname);
if(process.argv.includes('--write')){
 // Bump the shared SEO cache key only if its generated URL changes.
 if(files.get('seo.js').before!==files.get('seo.js').after){
  for(const file of ['index.html','section.html']){
   const item=files.get(file);
   let count=0;
   item.after=item.after.replace(/seo\.js\?v=(\d+)/g,(_,v)=>{count++;return 'seo.js?v='+(Number(v)+1)});
   assert.equal(count,1,'SEO asset version missing: '+file);
  }
 }
 // All slots have been validated before any write. Run on a clean feature branch.
 for(const [file,{before,after}] of files)if(before!==after)fs.writeFileSync(path.join(root,file),after);
 require('./build-admin.cjs').build(true);
}else{
 for(const [file,{before,after}] of files)assert.equal(before,after,'Public domain configuration mismatch: '+file+' — run node scripts/public-domain.cjs --write and review the diff');
}
console.log('Public domain: '+origin+'; '+files.size+' managed source files; slot checks and migration round-trip passed.');
