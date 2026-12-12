// Public, credential-free decision gate. Compare with the deployed release,
// not just the last commit: missed/declined releases must not disappear.
const assert=require('node:assert/strict'),fs=require('node:fs');
const {execFileSync}=require('node:child_process');
const {expectedWorkerBuild,assertLiveWorkerVersion,testWorkerVersion}=require('./worker-version.cjs');
const shaPattern=/^[0-9a-f]{40}$/;
const liveData=new Set(['data/papers.json','data/patents.json','data/international-conferences.json','data/local-conferences.json','data/books.json','data/members.json','data/professor.json','data/news.json','data/gallery.json','data/seminars.json']);
function kind(path){
 if(path==='auth-worker.js')return 'worker';
 if(path==='scholar-metrics.json'||liveData.has(path)||/\.(?:jpe?g|png|webp|gif|svg|ico|avif)$/i.test(path))return 'live';
 if(/^(?:\.github\/|docs\/|scripts\/|admin-src\/)/.test(path)||/\.md$/i.test(path))return 'maintenance';
 // Runtime HTML, JS/CSS, fonts, pinned JSON and other public assets.
 // Unknown files are conservative: require review rather than silently skip.
 return 'release';
}
function decision(paths){
 const kinds=paths.map(kind);
 return kinds.includes('worker')?'manual-worker':kinds.includes('release')?'promote':'skip';
}
function selfTest(){
 testWorkerVersion();
 assert.equal(decision(['data/papers.json','covers/gallery-1.webp','README.md']),'skip');
 assert.equal(decision(['.github/workflows/promote-worker.yml','scripts/worker-release-diff.cjs','admin-src/js/17-visual-preview.js']),'skip');
 assert.equal(decision(['admin-code/admin-app.js','data/news.json']),'promote');
 assert.equal(decision(['index.html','public-home-base.css','fonts/font.woff2']),'promote');
 assert.equal(decision(['scholar-metrics.json']),'skip'); // Live read-only citation snapshot.
 assert.equal(decision(['scholar-metrics.json','admin-code/admin-app.js']),'promote');
 assert.equal(decision(['auth-worker.js','editor-navigation.js']),'manual-worker');
 assert.equal(decision(['unknown-runtime-file']),'promote');
 assert.equal(decision([]),'skip');
 console.log('Release diff: live content, maintenance, pinned runtime and Worker-source change cases passed.');
}
async function main(){
 const sha=process.env.CANDIDATE_SHA;
 assert(shaPattern.test(sha||'')&&process.env.GITHUB_REF==='refs/heads/main');
 assert.equal(execFileSync('git',['rev-parse','HEAD']).toString().trim(),sha);
 const build=expectedWorkerBuild();
 const versions=await Promise.all(['anml21-preview','anml21-auth'].map(async name=>{
  const response=await fetch('https://'+name+'.mseanml21.workers.dev/version',{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)});
  if(!response.ok)throw Error('Cannot read '+name+' live version');
  const v=await response.json();
  return assertLiveWorkerVersion(v,name,build).codeRelease;
 }));
 assert.equal(versions[0],versions[1],'Live Worker release mismatch; reconcile manually');
 const old=versions[0];
 execFileSync('git',['merge-base','--is-ancestor',old,sha]);
 const paths=execFileSync('git',['diff','--name-only','--no-renames','-z',old,sha],{maxBuffer:16*1024*1024}).toString().split('\0').filter(Boolean);
 const result=decision(paths);
 console.log('Live release '+old+'; candidate '+sha+'; '+paths.length+' changed path(s); decision '+result);
 if(result==='manual-worker')throw Error('Worker source changed. Manual compatible Worker deployment required; automatic SHA promotion refused.');
 fs.appendFileSync(process.env.GITHUB_OUTPUT,'needed='+(result==='promote')+'\n');
 if(result==='skip')console.log('No pinned runtime changes. No approval request and no Cloudflare API access.');
}
if(process.argv.includes('--test'))selfTest();else main().catch(e=>{console.error(e.message);process.exitCode=1});
