// Compare complete snapshots, including changes from superseded or failed runs.
const {execFileSync}=require('node:child_process');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const allowed=/^(?:data\/(?:papers|patents|international-conferences|local-conferences|books|members|professor|news|gallery|seminars)\.json|scholar-metrics\.json|covers\/[A-Za-z0-9_-]+\.(?:webp|jpe?g|png))$/;
function snapshot(result){
 assert.equal(result.truncated,false);
 const entries=new Map();
 for(const item of result.tree){
  if(item.type==='tree')continue;
  assert(item.type==='blob'&&item.path&&item.sha&&item.mode&&!entries.has(item.path));
  entries.set(item.path,item);
 }
 assert(entries.has('index.html'));
 return entries;
}
function contentOnly(base,current){
 const a=snapshot(base),b=snapshot(current);
 let changed=false;
 for(const path of new Set([...a.keys(),...b.keys()])){
  const old=a.get(path),next=b.get(path);
  if(old&&next&&old.mode===next.mode&&old.sha===next.sha)continue;
  if(!allowed.test(path)||next?.mode!=='100644'||(old&&old.mode!=='100644'))return false;
  changed=true;
 }
 return changed;
}
function outputs(run){
 return run ? ['run='+run.id,'sha='+run.head_sha,'fast=true',''].join('\n') : 'fast=false\n';
}
function test(){
 assert.deepEqual(outputs({id:42,head_sha:'abc'}).trim().split(/\n/),['run=42','sha=abc','fast=true']);
 assert.equal(outputs(false),'fast=false\n');
 const tree=(...names)=>({truncated:false,tree:['index.html',...names].map(path=>({type:'blob',path,mode:'100644',sha:'a'}))});
 const base=tree('data/papers.json');
 const next=tree('data/papers.json','covers/test.webp');
 next.tree[1].sha='b';
 assert(contentOnly(base,next));
 assert(contentOnly(tree(),tree('data/news.json')));
 assert(!contentOnly(base,base));
 assert(!contentOnly(next,base));
 for(const path of ['section.html','auth-worker.js','style.css','data/new.json','covers/a.svg','.github/workflows/x.yml'])
  assert(!contentOnly(base,tree('data/papers.json','data/news.json',path)));
 next.tree[1].mode='120000';
 assert(!contentOnly(base,next));
 assert.throws(()=>contentOnly(base,{...next,truncated:true}));
}
function api(path){
 return JSON.parse(execFileSync('gh',['api','repos/'+process.env.GITHUB_REPOSITORY+'/'+path],{encoding:'utf8',timeout:10000,maxBuffer:8*1024*1024,stdio:['ignore','pipe','pipe']}));
}
function choose(){
 const run=api('actions/workflows/pages-build-deployment.yml/runs?branch=main&status=success&per_page=1').workflow_runs[0];
 if(!run||run.head_branch!=='main'||run.conclusion!=='success'||!['push','repository_dispatch','workflow_dispatch'].includes(run.event))return false;
 const tree=sha=>{
  assert(/^[0-9a-f]{40}$/.test(sha));
  return api('git/trees/'+sha+'?recursive=1');
 };
 if(!contentOnly(tree(run.head_sha),tree(process.env.GITHUB_SHA)))return false;
 assert(Number.isSafeInteger(run.id));
 return run;
}
test();
if(require.main===module&&!process.argv.includes('--test')){
 let fast=false;
 try{fast=choose()}catch{console.log('Could not verify both snapshots. Using full validation.')}
 console.log(fast?'Content only: retain data, build, integrity and SEO checks.':'Full browser validation required.');
 fs.appendFileSync(process.env.GITHUB_OUTPUT,outputs(fast));
}
module.exports={contentOnly};
