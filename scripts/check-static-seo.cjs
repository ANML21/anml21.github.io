// Verify rendered output, not only Liquid source files. No remote site or admin writes.
const fs=require('node:fs'),assert=require('node:assert/strict');
const sitemap=fs.readFileSync('_site/sitemap.xml','utf8');
const root='https://anml21.github.io/';
const urls=[...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]);
assert.equal(urls.length,30);
assert.equal(new Set(urls).size,30);
const titles=new Set(),descriptions=new Set();
for(const url of urls.filter(u=>u!==root)){
 const rel=url.slice(root.length);
 assert.match(rel,/^section-[a-z0-9-]+\.html$/);
 const html=fs.readFileSync('_site/'+rel,'utf8');
 assert(html.trimStart().startsWith('<!doctype html>'),rel+' is not built HTML');
 assert(!html.includes('{% include'),rel+' has unrendered Liquid');
 const canonical=[...html.matchAll(/<link rel="canonical" href="([^"]+)">/g)];
 assert.equal(canonical.length,1,rel+' canonical count');
 assert.equal(canonical[0][1],url);
 const title=html.match(/<title>([^<]+)<\/title>/)?.[1];
 const desc=html.match(/<meta name="description" content="([^"]+)">/)?.[1];
 assert(title&&desc,rel+' missing title or description');
 assert(!titles.has(title),rel+' duplicate title');
 assert(!descriptions.has(desc),rel+' duplicate description');
 titles.add(title);descriptions.add(desc);
 assert(html.includes('<meta property="og:url" content="'+url+'">'));
 assert(html.includes('data-anml-route="view='));
 assert(html.includes('<h1 id="detail-title">')&&html.includes('<noscript><p>'+desc+'</p>'));
 assert(html.includes('src="site-content.js?v=28"'));
}
console.log('All 29 static entry pages have unique metadata, canonical URLs and fallback content.');
