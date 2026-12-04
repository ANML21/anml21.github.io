/* Only explicitly enabled papers are synced. Manual fields always win. */
'use strict';
const fs=require('node:fs/promises');
const assert=require('node:assert/strict');
const fields=['title','authors','journal','status','year','date','citation','publisher','url','impact'];
const ranks={submitted:0,revised:1,accepted:2,'in press':3,published:4};
const norm=value=>String(value??'');
const doi=value=>norm(value).trim().replace(/^https?:\/\/(?:dx\.)?doi\.org\//i,'').replace(/^doi:\s*/i,'').toLowerCase();
const valid=value=>/^10\.\d{4,9}\/[^\s<>]+$/.test(value);

function validDateParts(value){
 const parts=value?.['date-parts']?.[0];
 if(!Array.isArray(parts)||parts.length<1)return null;
 const [year,month,day]=parts;
 if(!Number.isInteger(year)||year<1900||year>2199)return null;
 if(parts.length>1&&(!Number.isInteger(month)||month<1||month>12))return null;
 if(parts.length>2&&(!Number.isInteger(day)||day<1||day>new Date(Date.UTC(year,month,0)).getUTCDate()))return null;
 return parts.slice(0,3);
}
function cleanMetadata(value){
 return String(value??'').replace(/<\/?[^>]+>/g,'').replace(/&amp;/g,'&').trim();
}
function authorInitials(given){
 return String(given??'').trim().split(/\s+/).filter(Boolean).map(word=>
  word.split(/[-‐‑–]/).filter(Boolean).map(part=>part[0].toUpperCase()+'.').join('-')
 ).join(' ');
}
function doiUrl(doi){
 return 'https://doi.org/'+doi.split('/').map(encodeURIComponent).join('/');
}
function metadata(m){
 const print=validDateParts(m['published-print']),online=validDateParts(m['published-online']),published=validDateParts(m.published);
 const parts=print||online||published||validDateParts(m.issued);
 const shortJournal=cleanMetadata(m['short-container-title']?.[0]),fullJournal=cleanMetadata(m['container-title']?.[0]);
 const volume=cleanMetadata(m.volume),issue=cleanMetadata(m.issue),page=cleanMetadata(m.page).replace(/^pp?(?:\.\s*|\s+)(?=\d)/i,'')||cleanMetadata(m['article-number']);
 let authors='';
 if(Array.isArray(m.author))authors=m.author.map(a=>a&&(
  cleanMetadata(a.name)||[authorInitials(a.given),cleanMetadata(a.family)].filter(Boolean).join(' ')
 )).filter(Boolean).join(', ');
 return {
  title:cleanMetadata(m.title?.[0]),authors,journal:shortJournal||fullJournal,publisher:cleanMetadata(m.publisher),
  year:parts?.[0],
  date:parts?.length>1?parts.map((n,i)=>i?String(n).padStart(2,'0'):String(n)).join('-'):'',
  citation:[volume+(issue?'('+issue+')':''),page].filter(Boolean).join(', '),
  status:print||(volume&&page&&(online||published))?'published':online||published?'in press':'',
  url:doiUrl(m.DOI),completeCitation:Boolean(volume&&page),journalNames:[shortJournal,fullJournal].filter(Boolean),
 };
}
const journalKey=value=>String(value??'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,'');
function archiveImpact(records,journal,year,aliases,selected){
 const names=new Set(aliases.map(journalKey).filter(Boolean)),matches=new Map();
 if(!names.has(journalKey(journal))||!year)return '';
 for(const record of records){
  if(record.num===selected||String(record.year)!==String(year)||!names.has(journalKey(record.journal)))continue;
  // Use imported and manually maintained values as references, not values filled by a previous lookup.
  if(record.doi&&!record.legacyId&&!record.doiSync?.locked?.includes('impact'))continue;
  const value=String(record.impact??'').trim();
  if(/^\d+(?:\.\d+)?$/.test(value)&&!matches.has(Number(value)))matches.set(Number(value),value);
 }
 return matches.size===1?matches.values().next().value:'';
}

function applyMetadata(record,m,records=[]){
 const sync=record.doiSync;
 if(sync?.enabled!==true||!valid(doi(record.doi))||doi(m.DOI)!==doi(record.doi)||m.type!=='journal-article')return false;
 const locked=new Set(Array.isArray(sync.locked)?sync.locked:fields);
 const last=sync.last&&typeof sync.last==='object'?{...sync.last}:{};
 const meta=metadata(m),previousJournal=journalKey(record.journal),previousYear=norm(record.year);
 let changed=false;
 for(const k of fields){
  if(locked.has(k))continue;
  if(norm(last[k])!==norm(record[k])){
   locked.add(k);
   changed=true;
   continue;
  }
  const contextChanged=k==='impact'&&(previousJournal!==journalKey(record.journal)||previousYear!==norm(record.year));
  const next=k==='impact'&&(!record.impact||contextChanged)
   ?archiveImpact(records,record.journal,record.year,meta.journalNames,record.num):meta[k];
  if(contextChanged&&!next&&record.impact){
   delete record.impact;
   last.impact='';
   changed=true;
   continue;
  }
  if(next===undefined||next===''||norm(next)===norm(record[k]))continue;
  if(k==='status'&&ranks[next]<=(ranks[record.status]??-1))continue;
  if(k==='citation'&&record.citation&&!meta.completeCitation)continue;
  if(k==='date'&&record.date&&next.length<record.date.length)continue;
  record[k]=last[k]=next;
  changed=true;
  if(k==='date')record.dateLabel=next.replace(/-/g,'.');
  if(k==='title')delete record.titleRuns;
  if(k==='url'){
   record.directLink=true;
   delete record.linkKind;
  }
 }
 if(changed){
  sync.locked=fields.filter(k=>locked.has(k));
  sync.last=last;
 }
 return changed;
}

async function main(){
 const file='data/papers.json';
 const validateANMLData=require('./validate-data.cjs');
 const records=validateANMLData(file,await fs.readFile(file,'utf8'));
 let changed=0,failed=0;
 const active=records.filter(p=>p.doiSync?.enabled===true&&valid(doi(p.doi)));
 for(const record of active){
  try{
   const res=await fetch('https://api.crossref.org/works/'+encodeURIComponent(doi(record.doi)),{
    headers:{'User-Agent':'ANML21 DOI sync (https://github.com/ANML21/anml21.github.io)'},
    signal:AbortSignal.timeout(20000),
   });
   if(!res.ok)throw Error('HTTP '+res.status);
   const m=(await res.json()).message;
   if(!m||doi(m.DOI)!==doi(record.doi)||m.type!=='journal-article')throw Error('DOI mismatch or non-journal record');
   if(applyMetadata(record,m,records)){changed++;console.log('Updated #'+record.num)}
  }catch(e){
   failed++;
   console.warn('Skipped #'+record.num+': '+e.message);
  }
  await new Promise(resolve=>setTimeout(resolve,400));
 }
 if(changed){validateANMLData(file,JSON.stringify(records));await fs.writeFile(file,'[\n'+records.map(r=>JSON.stringify(r)).join(',\n')+'\n]\n');}
 console.log('Enabled: '+active.length+'; updated: '+changed+'; skipped: '+failed);
}

function test(){
 const m={
  DOI:'10.1234/test',type:'journal-article','published-print':{'date-parts':[[2027,1,2]]},
  title:['New title'],author:[{given:'A B',family:'Lee'},{given:'Xiu-Jing',family:'Kim'}],
  'short-container-title':['Test J.'],'container-title':['Test Journal'],publisher:'New publisher',
  volume:'12',issue:'1',page:'123-130',
 };
 const archive=[{num:9,year:2027,journal:'Test J',impact:'17.6'}];
 const base={
  num:1,doi:m.DOI,year:2026,date:'2026-11-05',citation:'',status:'in press',
  title:'Manual title',authors:'Manual authors†',publisher:'Manual publisher',
  doiSync:{enabled:true,locked:['date','publisher'],last:{
   year:2026,date:'2026-11-05',citation:'',status:'in press',publisher:'Manual publisher',
  }},
 };
 const p=structuredClone(base);
 assert.equal(applyMetadata(p,m,archive),true);
 assert.equal(p.year,2027);
 assert.equal(p.date,base.date);
 assert.equal(p.citation,'12(1), 123-130');
 assert.equal(p.status,'published');
 assert.equal(p.title,base.title);
 assert.equal(p.authors,base.authors);
 assert.equal(p.publisher,base.publisher);
 assert.equal(p.journal,'Test J.');
 assert.equal(p.impact,'17.6');
 assert.equal(p.url,'https://doi.org/10.1234/test');
 assert.equal(p.directLink,true);
 assert.ok(p.doiSync.locked.includes('authors'));
 assert.equal(applyMetadata(p,m,archive),false);
 assert.equal(applyMetadata(p,{DOI:m.DOI,type:m.type,'published-online':{'date-parts':[[2027]]}}),false);

 const manual=structuredClone(base);
 manual.citation='MANUAL';
 manual.doiSync.locked.push('impact');
 applyMetadata(manual,m,archive);
 assert.equal(manual.citation,'MANUAL');
 assert.ok(manual.doiSync.locked.includes('citation'));
 assert.equal(manual.impact,undefined);

 const unlocked=structuredClone(p);
 unlocked.titleRuns=[{text:unlocked.title,tags:['i']}];
 unlocked.doiSync.locked=[];
 for(const k of ['title','authors','publisher'])unlocked.doiSync.last[k]=unlocked[k];
 assert.equal(applyMetadata(unlocked,m,archive),true);
 assert.equal(unlocked.title,'New title');
 assert.equal(unlocked.titleRuns,undefined);
 assert.equal(unlocked.authors,'A. B. Lee, X.-J. Kim');
 assert.equal(unlocked.publisher,'New publisher');
 assert.equal(unlocked.dateLabel,'2027.01.02');
 assert.equal(archiveImpact([...archive,{num:10,year:2027,journal:'Test Journal',impact:'18.0'}],'Test J.',2027,['Test J.','Test Journal'],1),'');
 assert.equal(archiveImpact(archive,'Test J.',2026,['Test J.'],1),'');
 const nextYear={...m,'published-print':{'date-parts':[[2028,1,2]]}};
 assert.equal(applyMetadata(unlocked,nextYear,archive),true);
 assert.equal(unlocked.impact,undefined);
 assert.equal(unlocked.doiSync.last.impact,'');
 assert.equal(applyMetadata({...base,doiSync:undefined},m),false);
 assert.equal(applyMetadata({...base,doiSync:{enabled:false}},m),false);
 console.log('DOI sync tests passed');
}
if(require.main===module){
 if(process.argv.includes('--test'))test();
 else main().catch(error=>{console.error(error);process.exitCode=1});
}
module.exports={metadata,applyMetadata,test};
