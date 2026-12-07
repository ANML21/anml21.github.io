// Deterministic, dependency-free assembly of the administrator application.
// Source fragments are syntax-valid, ordered units sharing the original private scope.
// Run with --write after editing admin-src; default is a read-only drift check.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),read=p=>fs.readFileSync(path.join(root,p),'utf8');
const jsFiles=['01-core.js','02-data-and-storage.js','03-publications.js','04-professor.js','05-archive.js','06-news-members.js','07-seminars.js','08-lectures.js','09-site-pages.js','10-maintenance.js','11-gallery.js','12-homepage.js','13-labels-auth-navigation.js','14-editor-ux.js','15-draft-storage.js','16-batch-save-recovery.js','17-visual-preview.js'];
const cssFiles=['01-base.css','02-components.css','03-hierarchy-responsive.css','04-workflow-responsive.css'];
const prefix="\n(()=>{'use strict';\nif(location.origin!=='https://anml21-auth.mseanml21.workers.dev')return;\n",suffix="})();\n";
function assemble(){
 for(const [dir,names] of [['js',jsFiles],['css',cssFiles]]){
  assert.deepEqual(fs.readdirSync(path.join(root,'admin-src',dir)).sort(),[...names].sort(),'Unexpected or missing admin source: '+dir);
 }
 const js=jsFiles.map(n=>{const p='admin-src/js/'+n,s=read(p);assert(s.endsWith('\n'),p+' must end with a newline');new vm.Script(s,{filename:p});return s});
 const css=cssFiles.map(n=>{const p='admin-src/css/'+n,s=read(p);assert(s.endsWith('\n'),p+' must end with a newline');return s});
 const app=prefix+js.join('')+suffix;
 new vm.Script(app,{filename:'admin-code/admin-app.js'});
 new vm.Script(read('admin-code/bootstrap.js'),{filename:'admin-code/bootstrap.js'});
 return {'admin-code/admin-app.js':app,'admin-code/admin.css':css.join('')};
}
function build(write=false){
 for(const [file,content] of Object.entries(assemble())){
  if(write)fs.writeFileSync(path.join(root,file),content);
  else assert.equal(read(file),content,'Generated admin asset is stale: '+file+' — run node scripts/build-admin.cjs --write');
 }
 console.log('Admin source and generated assets match; '+jsFiles.length+' JS and '+cssFiles.length+' CSS source units.');
}
if(require.main===module)build(process.argv.includes('--write'));
module.exports={assemble,build,jsFiles,cssFiles};
