// Single source of truth: the checked-out Worker BUILD declaration.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
function workerBuildFromSource(source){
 const matches=[...source.matchAll(/^\s*const\s+BUILD\s*=\s*(['"])(anml-auth-v[1-9]\d*(?:-[a-z0-9]+)+)\1\s*;\s*$/gm)];
 const declarations=[...source.matchAll(/^\s*const\s+BUILD\b/gm)];
 if(matches.length!==1||declarations.length!==1)throw Error('Missing or ambiguous Worker BUILD declaration');
 return matches[0][2];
}
function expectedWorkerBuild(){return workerBuildFromSource(fs.readFileSync(path.resolve(__dirname,'../auth-worker.js'),'utf8'))}
function assertLiveWorkerVersion(v,name,expected){
 if(v?.version!==expected)throw Error('Unexpected live version for '+name+': expected '+expected+'. Deploy compatible Worker source on both Workers before automatic promotion.');
 if(v.codeMode!=='pinned'||!/^[0-9a-f]{40}$/.test(v.codeRelease||''))throw Error('Invalid pinned release for '+name);
 if(!(name==='anml21-preview'?v.mode==='preview':name==='anml21-auth'&&v.previewOrigin==='https://anml21-preview.mseanml21.workers.dev'))throw Error('Incorrect origin mode for '+name);
 return v;
}
function testWorkerVersion(){
 const source="const BUILD = 'anml-auth-v99-fixture';\n";
 const expected=workerBuildFromSource(source),sha='a'.repeat(40),v={version:expected,codeMode:'pinned',codeRelease:sha};
 assert.equal(expected,'anml-auth-v99-fixture');
 assert.equal(workerBuildFromSource(source.replace('v99','v100')),'anml-auth-v100-fixture');
 assert.throws(()=>workerBuildFromSource(''));
 assert.throws(()=>workerBuildFromSource(source+source));
 assert.throws(()=>workerBuildFromSource(source+"const BUILD = process.env.BUILD;"));
 assert.throws(()=>workerBuildFromSource("const BUILD = 'main';"));
 assert.equal(assertLiveWorkerVersion({...v,mode:'preview'},'anml21-preview',expected).codeRelease,sha);
 assert.equal(assertLiveWorkerVersion({...v,previewOrigin:'https://anml21-preview.mseanml21.workers.dev'},'anml21-auth',expected).codeRelease,sha);
 for(const patch of [{version:'anml-auth-v98-fixture'},{codeMode:'live'},{codeRelease:'main'},{mode:'auth'}])assert.throws(()=>assertLiveWorkerVersion({...v,mode:'preview',...patch},'anml21-preview',expected));
 assert.throws(()=>assertLiveWorkerVersion({...v,previewOrigin:'https://example.com'},'anml21-auth',expected));
 assert.match(expectedWorkerBuild(),/^anml-auth-v\d+-/);
 console.log('Worker BUILD extraction and strict live version checks passed.');
}
module.exports={workerBuildFromSource,expectedWorkerBuild,assertLiveWorkerVersion,testWorkerVersion};
