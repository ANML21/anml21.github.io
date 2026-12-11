// Approved release promotion: preserve the current Worker code and all bindings.
// No dependencies. Never log response bodies or credentials.
const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const fs=require('node:fs');
const names=['anml21-preview','anml21-auth'];
const host=n=>'https://'+n+'.mseanml21.workers.dev';
const shaPattern=/^[0-9a-f]{40}$/;
const uuidPattern=/^[0-9a-f-]{36}$/i;
const build='anml-auth-v27-manual-metrics';
const check=(ok,message)=>{if(!ok)throw Error(message)};
function bindingsFor(v,sha){
 check(Array.isArray(v.bindings),'Missing binding inventory');
 const seen=new Set();
 const bindings=v.bindings.map(b=>{
  check(typeof b.name==='string'&&!seen.has(b.name),'Invalid binding inventory');seen.add(b.name);
  if(b.name==='CODE_RELEASE_SHA'){
   check(b.type==='plain_text'&&shaPattern.test(b.text),'Expected a pinned plain-text CODE_RELEASE_SHA');
   return {name:b.name,type:'plain_text',text:sha};
  }
  check(['plain_text','secret_text','json'].includes(b.type),'Unsupported binding type; manual review required');
  if(b.type==='secret_text')return {name:b.name,type:'inherit',version_id:v.id};
  if(b.type==='plain_text')return {name:b.name,type:b.type,text:b.text};
  return {name:b.name,type:b.type,json:b.json};
 });
 check(seen.has('CODE_RELEASE_SHA'),'Missing release binding');
 return bindings;
}
function makeVersion(v,sha,oldSource){
 check(uuidPattern.test(v.id),'Invalid active version ID');
 check(Array.isArray(v.modules)&&v.modules.length===1&&v.main_module===v.modules[0].name,'Unsupported module layout');
 check(v.modules[0].content_type==='application/javascript+module','Unexpected module type');
 const normalize=s=>s.replace(/\r\n/g,'\n').trim();
 check(normalize(Buffer.from(v.modules[0].content_base64,'base64').toString())===normalize(oldSource),'Deployed Worker code differs from approved repository source; review manually');
 check(!v.assets&&!v.migration_tag&&!v.migrations,'Unsupported assets or migrations; review manually');
 check(!v.exports||Object.values(v.exports).every(x=>x?.type==='function'||x?.type==='entrypoint'),'Unsupported Worker exports; review manually');
 const payload={main_module:v.main_module,modules:v.modules.map(({name,content_type,content_base64})=>({name,content_type,content_base64})),bindings:bindingsFor(v,sha),annotations:{'workers/message':'ANML21 approved release '+sha}};
 for(const k of ['compatibility_date','compatibility_flags','limits','placement','usage_model','cache_options','package_dependencies','exports'])if(v[k]!=null)payload[k]=v[k];
 check(typeof payload.compatibility_date==='string','Missing compatibility date');
 return payload;
}
function inventory(v){
 return v.bindings.map(b=>b.type==='secret_text'?{name:b.name,type:b.type}:b.type==='plain_text'?{name:b.name,type:b.type,text:b.text}:b.type==='json'?{name:b.name,type:b.type,json:b.json}:{name:b.name,type:b.type}).sort((a,b)=>a.name.localeCompare(b.name));
}
function verifyCandidate(old,next,sha){
 const expected=inventory(old).map(b=>b.name==='CODE_RELEASE_SHA'?{...b,text:sha}:b);
 check(JSON.stringify(expected)===JSON.stringify(inventory(next)),'Candidate binding inventory mismatch');
 check(next.main_module===old.main_module&&JSON.stringify(next.modules)===JSON.stringify(old.modules),'Candidate code mismatch');
 for(const k of ['compatibility_date','compatibility_flags','limits','placement','usage_model','cache_options','package_dependencies','exports'])check(JSON.stringify(next[k]??null)===JSON.stringify(old[k]??null),'Candidate version config mismatch: '+k);
}
function selfTest(){
 const id='11111111-1111-1111-1111-111111111111',old='a'.repeat(40),next='b'.repeat(40),code='export default {}';
 const v={id,main_module:'index.js',modules:[{name:'index.js',content_type:'application/javascript+module',content_base64:Buffer.from(code).toString('base64')}],compatibility_date:'2026-01-01',bindings:[{name:'CODE_RELEASE_SHA',type:'plain_text',text:old},{name:'SESSION_SECRET',type:'secret_text',text:'never-copy-this'},{name:'PREVIEW_ISOLATION',type:'plain_text',text:'1'}]};
 const p=makeVersion(v,next,code);
 assert.equal(p.bindings[0].text,next);assert.deepEqual(p.bindings[1],{name:'SESSION_SECRET',type:'inherit',version_id:id});assert.equal(p.bindings[2].text,'1');assert(!JSON.stringify(p).includes('never-copy-this'));
 verifyCandidate(v,{...v,bindings:v.bindings.map(b=>b.name==='CODE_RELEASE_SHA'?{...b,text:next}:b)},next);
 assert.throws(()=>makeVersion(v,next,'changed code'));assert.throws(()=>bindingsFor({...v,bindings:[...v.bindings,{name:'KV',type:'kv_namespace'}]},next));assert.throws(()=>verifyCandidate(v,{...v,bindings:[]},next));
 console.log('Worker release: preserve bindings, inherit secrets, refuse changed code and unsupported bindings; candidate checks passed.');
}
async function main(){
 const mode=process.env.RELEASE_MODE,sha=process.env.RELEASE_SHA||process.env.GITHUB_SHA,token=process.env.CLOUDFLARE_API_TOKEN,account=process.env.CLOUDFLARE_ACCOUNT_ID;
 check(['inspect','promote'].includes(mode)&&shaPattern.test(sha||''),'Invalid mode or commit');
 check(token&&/^[a-f0-9]{32}$/i.test(account||''),'Cloudflare credentials missing or account ID invalid');
 check(process.env.GITHUB_REF==='refs/heads/main','Release must run on main');
 check(execFileSync('git',['rev-parse','HEAD']).toString().trim()===sha,'Checkout differs from approved SHA');
 const root='https://api.cloudflare.com/client/v4/accounts/'+account+'/workers';
 async function api(path,method='GET',body){
  const r=await fetch(root+path,{method,redirect:'error',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(25000)});
  let json;try{json=await r.json()}catch{throw Error('Cloudflare response was not JSON: HTTP '+r.status)}
  check(r.ok&&json.success===true,'Cloudflare API '+method+' failed: HTTP '+r.status+'; codes '+(json.errors||[]).map(x=>Number(x.code)||0).join(','));
  return json.result;
 }
 async function publicVersion(n){
  const r=await fetch(host(n)+'/version',{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(12000)});
  check(r.ok,'Cannot read live /version for '+n);
  const v=await r.json();
  check(v.version===build&&v.codeMode==='pinned'&&shaPattern.test(v.codeRelease||''),'Incompatible live Worker: '+n);
  check(n==='anml21-preview'?v.mode==='preview':v.previewOrigin===host('anml21-preview'),'Incorrect origin mode: '+n);
  return v;
 }
 async function active(n){
  const result=await api('/scripts/'+n+'/deployments');
  const list=Array.isArray(result)?result:result?.deployments;
  check(Array.isArray(list)&&list.length,'No deployments for '+n);
  const d=list[0],vs=d.versions;
  check(Array.isArray(vs)&&vs.length===1&&vs[0].percentage===100&&uuidPattern.test(vs[0].version_id),'Not a single 100% deployment: '+n);
  return vs[0].version_id;
 }
 const version=(n,id)=>api('/workers/'+n+'/versions/'+id+'?include=modules,sourcemaps');
 const deploy=(n,id)=>api('/scripts/'+n+'/deployments','POST',{strategy:'percentage',versions:[{version_id:id,percentage:100}]});
 async function confirm(n,wanted,id){
  for(let i=0;i<8;i++){
   try{if((await publicVersion(n)).codeRelease===wanted&&await active(n)===id)return}catch{}
   await new Promise(r=>setTimeout(r,2500));
  }
  throw Error('Live version verification failed: '+n);
 }
 const plans=[];
 for(const n of names){
  const live=await publicVersion(n),id=await active(n),v=await version(n,id);
  check(v.id===id,'Version ID mismatch');
  check(v.bindings?.find(b=>b.name==='CODE_RELEASE_SHA')?.text===live.codeRelease,'API and public release disagree');
  const old=execFileSync('git',['show',live.codeRelease+':auth-worker.js'],{maxBuffer:4*1024*1024}).toString();
  check(old===fs.readFileSync('auth-worker.js','utf8'),'Worker source changed; deploy both Worker sources manually first');
  execFileSync('git',['merge-base','--is-ancestor',live.codeRelease,sha]);
  const payload=makeVersion(v,sha,old);
  if(n==='anml21-preview')check(v.bindings.every(b=>b.name==='CODE_RELEASE_SHA'||b.name==='PREVIEW_ISOLATION'),'Unexpected preview bindings; review manually');
  plans.push({n,live,id,v,payload});
 }
 check(plans[0].live.codeRelease===plans[1].live.codeRelease,'Workers have different releases; reconcile manually');
 const previous=plans[0].live.codeRelease;
 console.log('Both Workers: compatible pinned source and bindings; previous release '+previous+'; candidate '+sha);
 if(mode==='inspect'){console.log('Read-only inspection passed; no settings or versions changed.');return}
 if(previous===sha){console.log('Already on approved SHA.');return}
 // Stage and verify both versions before changing any live deployment.
 for(const p of plans){
  check(await active(p.n)===p.id,'Concurrent deployment detected: '+p.n);
  const result=await api('/workers/'+p.n+'/versions?deploy=false','POST',p.payload);
  check(uuidPattern.test(result?.id||''),'Missing candidate version ID');
  p.candidate=result.id;
  verifyCandidate(p.v,await version(p.n,p.candidate),sha);
  check(await active(p.n)===p.id,'Staging unexpectedly changed live deployment');
  console.log('Staged and verified '+p.n+' '+p.candidate);
 }
 const attempted=[];
 try{
  for(const p of plans){
   check(await active(p.n)===p.id,'Concurrent deployment detected: '+p.n);
   attempted.push(p);
   await deploy(p.n,p.candidate);
   await confirm(p.n,sha,p.candidate);
  }
  for(const p of plans)await confirm(p.n,sha,p.candidate);
  console.log('Both Workers pinned to '+sha);
 }catch(e){
  console.error('Promotion failed; checking and restoring attempted deployments.');
  let failed=false;
  for(const p of attempted.reverse()){
   try{
    const id=await active(p.n);
    if(id!==p.id){check(id===p.candidate,'Unexpected concurrent version; refusing overwrite');await deploy(p.n,p.id)}
    await confirm(p.n,previous,p.id);console.log('Restored '+p.n+' '+p.id);
   }catch{failed=true;console.error('MANUAL RECOVERY REQUIRED: '+p.n+' original version '+p.id)}
  }
  throw Error(failed?'Promotion failed; manual recovery required.':'Promotion failed; attempted deployments restored.');
 }
}
if(process.argv.includes('--test'))selfTest();else main().catch(e=>{console.error(e.message);process.exitCode=1});
