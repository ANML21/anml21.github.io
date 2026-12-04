import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import validate from './validate-data.cjs';
const file='data/papers.json';
const allowed=new Set(['pubs.rsc.org','onlinelibrary.wiley.com','pubs.acs.org','www.sciencedirect.com','esl.ecsdl.org','aip.scitation.org','downloads.hindawi.com','www.tandfonline.com','www.worldscientific.com','psroc.org','doi.org']);
const norm=s=>String(s??'').normalize('NFKC').toLowerCase().replace(/&amp;/g,'&').replace(/<[^>]*>/g,'').replace(/[^\p{L}\p{N}]+/gu,'');
const same=(a,b)=>norm(a).length>=20&&norm(a)===norm(b);
function doiFrom(url){return decodeURIComponent(new URL(url).pathname).match(/(?:^|\/)(10\.\d{4,9}\/[^?#]+?)(?:\/(?:abstract|full|pdf|epdf|fulltext))?$/i)?.[1]?.replace(/\/$/,'')||''}
function meta(html,name){for(const m of html.matchAll(/<meta\b[^>]*>/gi)){const a={};for(const x of m[0].matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g))a[x[1].toLowerCase()]=x[2]??x[3]??x[4];if(String(a.name||a.property||'').toLowerCase()===name)return a.content||''}return ''}
const request=(url,opts={})=>fetch(url,{signal:AbortSignal.timeout(15000),headers:{'User-Agent':'ANML21 publication maintenance (https://anml21.github.io/)'},...opts});
async function readHead(r){if(!r.body)return '';const reader=r.body.getReader(),decoder=new TextDecoder();let html='',size=0;try{while(size<768000){const {done,value}=await reader.read();if(done)break;size+=value.length;html+=decoder.decode(value,{stream:true});if(/<\/head\s*>/i.test(html))break}return html}finally{await reader.cancel().catch(()=>{})}}
async function inspect(p){
 const original=p.url,result={num:p.num,original,candidate:original.replace(/^http:/i,'https:'),decision:'keep',reason:'not_verified'};
 try{
  const u=new URL(original);if(!allowed.has(u.hostname)||u.username||u.password||u.port||p.doiSync){result.reason='manual_or_unrecognized_source';return result}
  try{const r=await request(result.candidate);result.status=r.status;result.finalURL=r.url;
   if(r.ok&&new URL(r.url).protocol==='https:'&&allowed.has(new URL(r.url).hostname)){const html=await readHead(r),title=meta(html,'citation_title')||meta(html,'dc.title')||meta(html,'og:title');if(same(title,p.title))return {...result,decision:'upgrade',reason:'publisher_title_exact_match',replacement:result.candidate}}
   else await r.body?.cancel();
  }catch(e){result.probeError=String(e.cause?.code||e.name)}
  const doi=doiFrom(original);if(doi){const r=await request('https://api.crossref.org/works/'+encodeURIComponent(doi));if(!r.ok){await r.body?.cancel();return result}const m=(await r.json()).message;
   if(String(m?.DOI||'').toLowerCase()!==doi.toLowerCase()||!same(m?.title?.[0],p.title))return result;
   const canonical='https://doi.org/'+doi,res=await request(canonical,{method:'HEAD',redirect:'manual'}),loc=res.headers.get('location'),target=loc?new URL(loc,canonical):null;await res.body?.cancel();
   if(res.status>=300&&res.status<400&&target?.protocol==='https:'&&allowed.has(target.hostname))return {...result,decision:'upgrade',reason:'crossref_exact_title_and_verified_doi_redirect',replacement:canonical,doi}
  }
 }catch(e){result.error=String(e.cause?.code||e.name)}
 return result;
}
async function main(){
 const original=await fs.readFile(file,'utf8'),papers=validate(file,original),queue=papers.filter(p=>typeof p.url==='string'&&/^http:\/\//i.test(p.url)),results=[];
 async function work(){while(queue.length){results.push(await inspect(queue.shift()));await new Promise(r=>setTimeout(r,600))}}
 await Promise.all(Array.from({length:3},work));results.sort((a,b)=>a.num-b.num);
 const upgrades=new Map(results.filter(r=>r.decision==='upgrade').map(r=>[r.num,r]));let replaced=0;
 const next=original.split('\n').map(line=>{if(!line.trim().startsWith('{'))return line;const row=JSON.parse(line.trim().replace(/,$/,'')),change=upgrades.get(row.num);if(!change)return line;assert.equal(row.url,change.original);const before='"url":'+JSON.stringify(change.original),after='"url":'+JSON.stringify(change.replacement);assert.equal(line.split(before).length,2);replaced++;return line.replace(before,()=>after)}).join('\n');
 assert.equal(replaced,upgrades.size);const checked=validate(file,next);assert.equal(checked.length,papers.length);
 for(let i=0;i<papers.length;i++){const a=papers[i],change=upgrades.get(a.num);assert.deepEqual(checked[i],{...a,...(change?{url:change.replacement}:{})})}
 await fs.writeFile('link-audit.json',JSON.stringify({checked:results.length,verifiedUpgrades:replaced,unchanged:results.length-replaced,results},null,2)+'\n');
 if(process.argv.includes('--apply')&&replaced)await fs.writeFile(file,next);
 console.log(JSON.stringify({checked:results.length,verifiedUpgrades:replaced,unchanged:results.length-replaced}));
}
if(process.argv.includes('--test')){
 assert(same('A study of TiO₂ nanosheets','A study of TiO2 nanosheets'));
 assert(!same('A study of TiO2 nanosheets','A study of TiO3 nanosheets'));
 assert.equal(doiFrom('http://pubs.acs.org/doi/abs/10.1021/acsami.7b13224'),'10.1021/acsami.7b13224');
 assert.equal(doiFrom('http://onlinelibrary.wiley.com/doi/10.1002/adfm.201707106/full'),'10.1002/adfm.201707106');
 assert.equal(meta('<meta content="Test title" name="citation_title">','citation_title'),'Test title');
 console.log('Verification tests passed');
}else await main();
