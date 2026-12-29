// Local guardrails for the repository's checked-in CI workflows.
const fs=require('node:fs'),assert=require('node:assert/strict');
const dir='.github/workflows';
const files=fs.readdirSync(dir).filter(f=>/\.ya?ml$/i.test(f));
assert(files.includes('validate-data.yml')&&files.includes('backup-drive.yml')&&files.includes('pages-build-deployment.yml'));
for(const file of files){
 const source=fs.readFileSync(dir+'/'+file,'utf8');
 assert(!/^\s*pull_request_target\s*:/m.test(source),file+' must not run untrusted PR code with target privileges');
 for(const line of source.split(/\r?\n/)){
  const m=line.match(/^\s*(?:-\s*)?uses:\s*(['"]?)([^'"\s#]+)\1(?:\s+#.*)?\s*$/);
  if(!/^\s*(?:-\s*)?uses\s*:/.test(line))continue;
  assert(m,file+' unrecognized action reference: '+line);
  if(file==='pages-build-deployment.yml'&&m[2]==='./.github/workflows/validate-data.yml')continue;
  if(file==='validate-data.yml'&&m[2]==='./.github/actions/build-routes'){
   const local=fs.readFileSync('.github/actions/build-routes/action.yml','utf8');
   assert.deepEqual(local.split('\n').filter(s=>s.includes('uses:')).map(s=>s.trim()),['- uses: actions/jekyll-build-pages@44a6e6beabd48582f863aeeb6cb2151cc1716697 # previously verified v1']);
   assert(source.includes("if: steps.reuse.outputs.ready != 'true'"),'Missing full build fallback');
   continue;
  }
  assert(/^[\w.-]+\/[\w.-]+(?:\/[\w./-]+)?@[0-9a-f]{40}$/.test(m[2]),file+' action must use a full commit SHA: '+m[2]);
 }
 // The three scheduled/main-only data writers intentionally retain the
 // minimum GitHub permissions required for content commits and dispatch.
 const writer=['audit-links.yml','scholar-metrics.yml','sync-doi.yml'].includes(file);
 const permissions=source.match(/^permissions:\s*\n((?:  [\w-]+:\s*(?:read|write|none)\s*\n)+)/m);
 assert(permissions,file+' must explicitly declare permissions');
 const pairs=Object.fromEntries([...permissions[1].matchAll(/^  ([\w-]+):\s*(read|write|none)\s*$/gm)].map(m=>[m[1],m[2]]));
 const deploy=file==='promote-worker.yml';
 assert.deepEqual(pairs,writer?{contents:'write'}:deploy?{contents:'read',actions:'read'}:{contents:'read'},file+' unexpected permissions');
 if(deploy){
  assert(/^  workflow_dispatch:/m.test(source)&&/^  workflow_run:/m.test(source)&&!/^  (?:pull_request|push|schedule):/m.test(source),'Only manual or completed validation may initiate deployment');
  assert(source.includes("workflows: ['Validate website data']")&&source.includes('types: [completed]')&&source.includes("github.event.workflow_run.conclusion == 'success'")&&source.includes('github.event.workflow_run.head_repository.full_name == github.repository')&&source.includes("github.event.workflow_run.head_branch == 'main'")&&source.includes("github.event.workflow_run.event == 'push'"),'Automatic release must originate from trusted main validation');
  assert(source.includes('ref: ${{ needs.gate.outputs.sha }}')&&source.includes("needs.gate.outputs.needed == 'true'")&&source.includes('node scripts/worker-release-diff.cjs'),'Only exact eligible SHA may enter approval');
  assert(!source.split('  release:')[0].includes('secrets.CLOUDFLARE_'),'Gate must not access deployment secrets');
  assert(source.includes('environment: worker-production')&&source.includes("github.ref == 'refs/heads/main'"),'Deployment must use protected main environment');
  assert(source.includes('needs: gate')&&source.includes('validate-data.yml/runs?head_sha='),'Deployment must require validation of exact commit');
  assert(source.includes('cancel-in-progress: false'),'Never cancel a deployment in progress');
 }else assert(!/secrets\.CLOUDFLARE_API_TOKEN/.test(source),'Cloudflare credential must be limited to deployment workflow');
 if(file==='backup-drive.yml'){
  assert(!/^  pull_request:/m.test(source)&&source.includes("github.ref == 'refs/heads/main'"),'Drive backup only runs on main');
  assert(source.includes('anml:ANML21-Backups-GitHub')&&!source.includes('root="anml:ANML21-Backups"'),'Do not touch the independent Apps Script backup');
  assert(source.includes('drive.file')&&source.includes('--drive-use-trash=true'),'Use restricted Drive credentials and trash');
  assert.equal((source.match(/python3 scripts\/retain-drive-backups\.py --config/g)||[]).length,2,'Check retention only after new or existing backup verification');
  assert(source.indexOf('verify_backup "$root/${marker%/*}"')<source.indexOf('python3 scripts/retain-drive-backups.py --config'),'Verify before retention');
  assert(source.lastIndexOf('[[ "$(rc cat "$dest/complete-$sha.txt")" == "$sha" ]]')<source.lastIndexOf('python3 scripts/retain-drive-backups.py --config'),'Confirm new completion marker before retention');
 }
 const pages=file==='pages-build-deployment.yml';
 assert(!/pages\/builds/.test(source),file+' must not request a legacy Pages build');
 if(pages){
  assert(!/^  pull_request:/m.test(source)&&source.includes('types: [anml-pages-content]'),'Only trusted main events may request publication');
  assert(source.includes('uses: ./.github/workflows/validate-data.yml')&&source.includes('pages_artifact: true'),'Pages must reuse full validation and its build');
  const publish=source.split('  deploy:')[1];
  assert(publish&&publish.includes('needs: validate')&&publish.includes("github.ref == 'refs/heads/main'")&&publish.includes('name: github-pages'),'Only a successful main validation may publish');
  assert(/^      pages: write$/m.test(publish)&&/^      id-token: write$/m.test(publish),'Only the deploy job needs Pages and OIDC permissions');
  assert(publish.includes('artifact_name: website-${{ github.sha }}')&&publish.indexOf('git/ref/heads/main')<publish.indexOf('uses: actions/deploy-pages@')&&publish.includes('[[ "$current" != "$GITHUB_SHA" ]]'),'Publish only the artifact for the verified main SHA');
 }
 if(writer){
  assert(!/^\s*pull_request\s*:/m.test(source),file+' must not write from pull requests');
  assert(/GH_TOKEN:\s*\$\{\{ github\.token \}\}/.test(source),file+' must scope authentication to the write step');
  assert(source.includes("credential.helper=!gh auth git-credential"),file+' must authenticate pushes explicitly');
  assert(source.indexOf('push origin HEAD:main')>=0&&source.indexOf('event_type=anml-pages-content')>source.indexOf('push origin HEAD:main'),file+' must request validated publication after writing');
 }
 if(/uses: actions\/checkout@/.test(source))assert(/^\s+persist-credentials:\s*false\s*$/m.test(source),file+' must not persist checkout credentials');
}
const pkg=JSON.parse(fs.readFileSync('scripts/package.json','utf8')),lock=JSON.parse(fs.readFileSync('scripts/package-lock.json','utf8'));
assert.equal(pkg.private,true);assert.equal(lock.lockfileVersion,3);
assert.deepEqual(lock.packages[''].devDependencies,pkg.devDependencies);
assert.deepEqual(Object.keys(pkg.devDependencies),['playwright']);
for(const [path,p] of Object.entries(lock.packages)){
 if(!path)continue;
 assert(/^\d+\.\d+\.\d+$/.test(p.version),path+' must be pinned');
 assert(/^https:\/\/registry\.npmjs\.org\//.test(p.resolved),path+' unexpected registry');
 assert(/^sha512-[A-Za-z0-9+/]{86}==$/.test(p.integrity),path+' missing integrity');
}
assert.equal(lock.packages['node_modules/playwright'].version,pkg.devDependencies.playwright);
assert.equal(lock.packages['node_modules/playwright-core'].version,pkg.devDependencies.playwright);
const validation=fs.readFileSync(dir+'/validate-data.yml','utf8');
assert(validation.includes('python3 scripts/retain-drive-backups.py --test'),'Retention test is required');
assert(/npm ci --prefix scripts --ignore-scripts/.test(validation),'Install only locked dependencies, without lifecycle scripts');
const pagesUpload=validation.indexOf('uses: actions/upload-pages-artifact@');
assert(pagesUpload>validation.indexOf('node scripts/check-browser.cjs')&&validation.includes('if: inputs.pages_artifact')&&validation.includes('name: website-${{ github.sha }}'),'Upload only the build that passed browser validation');
assert(!/\bnpx\b/.test(validation),'Do not resolve a browser CLI dynamically');
assert(!/^\s+paths(?:-ignore)?:/m.test(validation),'Run CI on every main push');
console.log('CI policy: '+files.length+' workflow(s), pinned actions, explicit least-privilege permissions and locked browser dependencies.');
