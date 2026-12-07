// Verify the rendered entry pages against their declared routes.
const fs=require('node:fs'),assert=require('node:assert/strict');
const read=file=>fs.readFileSync(file,'utf8');
const root='https://anml21.github.io/';
const routeFile=/^section-[a-z0-9-]+\.html$/;
const routeFiles=dir=>fs.readdirSync(dir).filter(file=>routeFile.test(file)).sort();
const routes=routeFiles('.');
assert.ok(routes.length,'No static entry page sources found');

const sitemap=read('_site/sitemap.xml');
const urls=[...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]);
assert.deepEqual(urls.sort(),[root,...routes.map(file=>root+file)].sort(),
 'Sitemap entries must match the homepage and every static entry page exactly once');
assert.deepEqual(routeFiles('_site'),routes,'Built entry pages must match the static entry page sources');

const entities={amp:'&',quot:'"',lt:'<',gt:'>',apos:"'",'#39':"'",'#x27':"'"};
const decode=value=>value.replace(/&(amp|quot|lt|gt|apos|#39|#x27);/g,(_,name)=>entities[name]);
function once(text,pattern,label){
 const matches=[...text.matchAll(pattern)];
 assert.equal(matches.length,1,label+' must occur exactly once');
 return matches[0][1];
}
const contentScript=once(read('section.html'),/<script\b[^>]*\bsrc="(site-content\.js\?v=\d+)"[^>]*>/g,'Section content script');
const queries=new Set(),titles=new Set(),descriptions=new Set();
for(const file of routes){
 const frontMatter=once(read(file),/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/g,file+' front matter');
 function field(name){
  const value=once(frontMatter,new RegExp('^'+name+':[ \\t]*(.+)$','gm'),file+' '+name).trim();
  return value.startsWith('"')?JSON.parse(value):value;
 }
 assert.equal(field('permalink'),'/'+file,file+' permalink');
 const query=field('route_query'),params=new URLSearchParams(query);
 assert.ok(params.get('view'),file+' missing view in route query');
 assert.equal(new Set(params.keys()).size,[...params.keys()].length,file+' duplicate route query key');
 params.sort();
 assert.ok(!queries.has(params.toString()),file+' duplicate default route query');
 queries.add(params.toString());

 const title=field('route_title'),description=field('route_desc');
 const fullTitle=title+' | ANML21 · Yonsei University';
 const fallbackKo=field('route_title_ko')+' — '+field('route_desc_ko');
 assert.ok(!titles.has(title),file+' duplicate title');
 assert.ok(!descriptions.has(description),file+' duplicate description');
 titles.add(title);
 descriptions.add(description);

 const html=read('_site/'+file),url=root+file;
 assert.ok(html.trimStart().startsWith('<!doctype html>'),file+' is not built HTML');
 assert.ok(!html.includes('{% include'),file+' has unrendered Liquid');
 function rendered(pattern,expected,label){
  assert.equal(decode(once(html,pattern,file+' '+label)),expected,file+' '+label);
 }
 rendered(/<link rel="canonical" href="([^"]+)">/g,url,'canonical');
 rendered(/<html\b[^>]*\bdata-anml-route="([^"]+)"[^>]*>/g,query,'rendered route query');
 rendered(/<title>([^<]+)<\/title>/g,fullTitle,'title');
 rendered(/<meta name="description" content="([^"]+)">/g,description,'description');
 rendered(/<meta property="og:title" content="([^"]+)">/g,fullTitle,'social title');
 rendered(/<meta property="og:description" content="([^"]+)">/g,description,'social description');
 rendered(/<meta property="og:url" content="([^"]+)">/g,url,'social URL');
 rendered(/<h1 id="detail-title">([^<]+)<\/h1>/g,title,'static heading');
 rendered(/<noscript><p>([^<]+)<\/p><p lang="ko">[^<]+<\/p>/g,description,'English fallback');
 rendered(/<noscript><p>[^<]+<\/p><p lang="ko">([^<]+)<\/p>/g,fallbackKo,'Korean fallback');
 rendered(/<script\b[^>]*\bsrc="(site-content\.js\?v=\d+)"[^>]*>/g,contentScript,'content script version');
}
console.log('Verified sitemap and built metadata for '+routes.length+' static entry pages.');
