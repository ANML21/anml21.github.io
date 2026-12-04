const fs=require('node:fs/promises');
const papers=JSON.parse(await fs.readFile('data/papers.json','utf8'));
const urls=new Map();
for(const p of papers){if(typeof p.url==='string'&&/^https?:\/\//i.test(p.url)){const list=urls.get(p.url)||[];list.push(p.num);urls.set(p.url,list)}}
const results=[];
async function probe(url){
 try{
  let r=await fetch(url,{method:'HEAD',redirect:'follow',signal:AbortSignal.timeout(12000)});
  if([400,403,405,501].includes(r.status)){await r.body?.cancel();r=await fetch(url,{method:'GET',headers:{Range:'bytes=0-1023'},redirect:'follow',signal:AbortSignal.timeout(12000)})}
  const result={status:r.status,finalURL:r.url,classification:r.ok?'reachable':[401,403,429,451].includes(r.status)?'restricted_or_rate_limited':[404,410].includes(r.status)?'not_found':'review'};
  await r.body?.cancel();return result;
 }catch(e){return {classification:'unverified',error:String(e.cause?.code||e.name)}}
}
const queue=[...urls];
async function work(){while(queue.length){const [url,numbers]=queue.shift(),candidate=url.replace(/^http:/i,'https:');const secure=await probe(candidate);const original=candidate===url?secure:secure.classification==='reachable'?null:await probe(url);results.push({numbers,url,candidate,secure,original});await new Promise(r=>setTimeout(r,500))}}
await Promise.all(Array.from({length:3},work));
results.sort((a,b)=>a.numbers[0]-b.numbers[0]);
await fs.writeFile('link-audit.json',JSON.stringify(results,null,2)+'\n');
console.log('Checked '+results.length+' distinct URLs; results in link-audit.json. Restricted access is not proof of a broken link. Review article identity before changing URLs.');
