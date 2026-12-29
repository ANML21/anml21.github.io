

function storageSize(n){return n>=1000000?(n/1000000).toFixed(2)+' MB':Math.ceil(n/1000)+' KB'}
function maintenanceSection(root,title){const s=el('section','maintenance-section');s.append(el('h3','',title));root.append(s);return s}
function maintenanceButton(parent,title,fn,cls=''){const b=el('button',cls,title);b.type='button';b.addEventListener('click',()=>{if(!busy)fn()});parent.append(b);return b}
function renderMaintenance(){
 for(const id of ['systemSummary','systemLargest','systemFigures','systemUnused'])$(id).replaceChildren();
 if(!maintenanceResult){$('stats').textContent='';return}
 const r=maintenanceResult;$('stats').textContent=r.count+'개 파일 · '+storageSize(r.total);
 const summary=$('systemSummary'),metrics=el('div','maintenance-summary');
 for(const [label,n] of [['전체 파일',r.total],['이미지',r.groups.images],['썸네일',r.groups.thumbnails],['JSON 데이터',r.groups.data],['기타',r.groups.other]]){const b=el('div','maintenance-metric');b.append(el('small','',label),el('strong','',storageSize(n)));metrics.append(b)}
 summary.append(metrics);const bar=el('div','maintenance-bar'),fill=el('div');fill.style.width=Math.min(100,r.total/1000000000*100)+'%';bar.append(fill);summary.append(bar,el('p','hint','GitHub Pages 배포 한도 1GB 대비 '+(r.total/10000000).toFixed(1)+'% · 현재 main 파일 기준. Git 이력 및 실제 트래픽은 포함하지 않습니다.'));
 const largest=maintenanceSection($('systemLargest'),'큰 이미지 파일'),table=el('table','maintenance-table');
 for(const x of r.largest){const row=el('tr');row.append(el('td','',x.path),el('td','',storageSize(x.size)));table.append(row)}largest.append(table);
 const legacy=r.legacy||[];
 if(legacy.length){
  const conversion=maintenanceSection($('systemFigures'),'기존 이미지 일괄 WebP 변환');
  conversion.append(el('p','hint','홈페이지 데이터에 실제 참조된 기존 JPG·PNG를 용도에 맞는 해상도·압축률로 WebP 변환합니다. 30장씩 저장하고 참조 경로를 자동 변경합니다. 원본은 유지하므로 아래 미사용 목록에서 확인 후 삭제하세요.'));
  conversion.append(el('p','','변환 대상 '+legacy.length+'개 · '+storageSize(legacy.reduce((n,x)=>n+x.size,0))));
  maintenanceButton(conversion,'기존 이미지 전체 WebP 변환',convertLegacyImages,'primary')
 }
 const unused=maintenanceSection($('systemUnused'),'미사용 이미지 후보');
 unused.append(el('p','hint','관리자 생성 이미지 중 전체 참조 검사에서 연결이 확인되지 않은 후보입니다. 원본·외부 직접 링크·수동 생성 이미지는 보호하거나 별도 확인해야 합니다. Git 이력은 유지됩니다.'));
 unused.append(el('p','hint','검사 파일 '+(r.scannedFiles??0)+'개 · 보호 이미지 '+(r.protectedCount??0)+'개'));
 if(!r.scanComplete){unused.append(el('p','hint','참조 검사가 완료된 후에만 삭제할 수 있습니다.'));return}
 if(!r.unused.length){unused.append(el('p','hint','삭제 후보가 없습니다.'));return}
 unused.append(el('p','','후보 '+r.unused.length+'개 · '+storageSize(r.unused.reduce((n,x)=>n+x.size,0))));
 const list=el('div','maintenance-image-grid'),selected=new Set(),actions=el('div','maintenance-action');
 const del=maintenanceButton(actions,'선택한 이미지 삭제 (0)',()=>deleteMaintenance([...selected]),'danger');del.disabled=true;
 function sync(){del.disabled=!selected.size;del.textContent='선택한 이미지 삭제 ('+selected.size+')'}
 for(const x of r.unused){
  const card=el('div','maintenance-image-card'),link=el('a','maintenance-image-preview'),img=el('img'),row=el('label','maintenance-select'),check=el('input');
  link.href=adminAsset(x.path);link.target='_blank';link.rel='noopener noreferrer';link.title='원본 이미지 열기';img.src=adminAsset(x.path);img.alt=x.path;img.loading='lazy';img.decoding='async';img.addEventListener('error',()=>{link.replaceChildren(el('span','hint','미리보기 실패 · 클릭하여 원본 열기'))});link.append(img);
  check.type='checkbox';check.addEventListener('change',()=>{if(check.checked)selected.add(x.path);else selected.delete(x.path);sync()});
  const label=el('span');label.append(el('strong','',storageSize(x.size)),el('small','maintenance-file-name',x.path));row.append(check,label);card.append(link,row);list.append(card)
 }
 maintenanceButton(actions,'전체 선택',()=>{selected.clear();const checks=[...list.querySelectorAll('input')];checks.forEach((c,i)=>{c.checked=true;selected.add(r.unused[i].path)});sync()});maintenanceButton(actions,'전체 선택 해제',()=>{selected.clear();list.querySelectorAll('input').forEach(c=>c.checked=false);sync()});unused.append(actions,list);
}
async function runMaintenanceScan(progress){
 let proof,head,previous=-1;
 for(let step=0;step<1000;step++){
  const r=await gh('/maintenance/scan','POST',proof?{proof}:{});
  if(!isCommitSHA(r.head)||typeof r.proof!=='string'||!r.proof||(head&&head!==r.head))throw Error('검사 응답의 버전이 일치하지 않습니다. 다시 검사하세요.');
  head=r.head;
  if(r.scanComplete===true)return r;
  if(r.scanComplete!==false||!Number.isSafeInteger(r.scannedFiles)||!Number.isSafeInteger(r.totalScanFiles)||r.scannedFiles<=previous||r.scannedFiles>=r.totalScanFiles)throw Error('검사 진행 정보를 확인할 수 없습니다. 다시 검사하세요.');
  proof=r.proof;previous=r.scannedFiles;
  progress?.(r.scannedFiles,r.totalScanFiles);
 }
 throw Error('검사 횟수 한도에 도달했습니다. 다시 검사하세요.');
}
async function scanMaintenance(){
 if(busy||batchRefresh||module!=='system'||sessionRole!=='owner')return;
 if(figureDraft.length&&!discardOK())return;
 figureDraft=[];setBusy(true,false);$('systemStatus').textContent='저장소와 이미지 참조 검사 중…';
 try{maintenanceResult=await runMaintenanceScan((done,total)=>{$('systemStatus').textContent='이미지 참조 검사 중… '+done+' / '+total+'개 파일'});renderMaintenance();$('systemStatus').textContent='검사 완료 · '+new Date().toLocaleString('ko-KR')}catch(e){maintenanceResult=null;renderMaintenance();$('systemStatus').textContent=e.message;notify(e.message,'error')}finally{setBusy(false)}
}
function replaceLegacyPaths(value,mapping){
 if(typeof value==='string')return mapping.get(value)||value;
 if(Array.isArray(value))return value.map(v=>replaceLegacyPaths(v,mapping));
 if(value&&typeof value==='object'){for(const key of Object.keys(value))value[key]=replaceLegacyPaths(value[key],mapping)}
 return value
}
let maintenanceTimer=null,maintenanceStart=0;
function maintenanceElapsed(){const seconds=Math.max(0,Math.floor((Date.now()-maintenanceStart)/1000));$('maintenanceProgressElapsed').textContent='경과 시간 '+Math.floor(seconds/60)+'분 '+seconds%60+'초'}
function maintenanceBegin(title,total){clearInterval(maintenanceTimer);maintenanceStart=Date.now();const p=$('maintenanceProgress');p.hidden=false;p.dataset.state='running';$('maintenanceProgressDismiss').hidden=true;$('maintenanceProgressTitle').textContent=title;maintenanceUpdate(0,total,'작업 시작');maintenanceElapsed();maintenanceTimer=setInterval(maintenanceElapsed,1000)}
function maintenanceUpdate(done,total,step){const percent=total?Math.min(100,Math.floor(done/total*100)):0;$('maintenanceProgressCount').textContent=done+' / '+total+'개 · '+percent+'%';$('maintenanceProgressBar').value=percent;$('maintenanceProgressStep').textContent=step}
function maintenanceEnd(done,total,error,step){clearInterval(maintenanceTimer);maintenanceTimer=null;maintenanceElapsed();const uncertain=!!batchRefresh?.direct;$('maintenanceProgress').dataset.state=uncertain?'running':error?'error':'done';maintenanceUpdate(done,total,uncertain?'저장 결과 확인 중 · 최신 데이터 불러오기로 확인하세요.':error?'중단: '+error+' · 최신 목록에서 재시도하세요.':step);$('maintenanceProgressDismiss').hidden=false}
$('maintenanceProgressDismiss').addEventListener('click',()=>{$('maintenanceProgress').hidden=true});
async function convertLegacyImages(){
 const queue=maintenanceResult?.legacy||[];
 if(busy||sessionRole!=='owner'||!queue.length)return;
 if(!confirm('기존 이미지 '+queue.length+'개를 WebP로 변환하고 홈페이지 참조를 갱신할까요? 30장씩 저장하며, 원본은 삭제하지 않습니다. 작업 중 탭을 닫지 마세요.'))return;
 setBusy(true);maintenanceBegin('WebP 이미지 변환 및 저장',queue.length);let expected=maintenanceResult.head,done=0,oldBytes=0,newBytes=0,lastCommit='',error='';
 try{
  for(let i=0;i<queue.length;i+=30){
   maintenanceUpdate(done,queue.length,'배치 '+(Math.floor(i/30)+1)+' / '+Math.ceil(queue.length/30)+' · 최신 데이터 확인 중');const latest=await readLatest();if(latest.head!==expected)throw Error('다른 관리자가 데이터를 변경했습니다. 다시 검사하세요.');
   const next=latest.data,mapping=new Map(),images=[];let prev=0,after=0;
   for(const f of queue.slice(i,i+30)){
    $('systemStatus').textContent='WebP 변환 중 '+(done+images.length+1)+' / '+queue.length+' · '+f.path;maintenanceUpdate(done,queue.length,'변환 중 '+(done+images.length+1)+' / '+queue.length+' · '+f.path);
    const response=await fetch(adminAsset(f.path),{cache:'no-store'});if(!response.ok)throw Error('원본 이미지 불러오기 실패: '+f.path);
    const blob=await response.blob(),data=await optimizeUpload(new File([blob],f.path,{type:blob.type}),f.kind);
    const prefix={gallery:'gallery-',cover:'paper-admin-',portrait:'member-admin-',facility:'facility-admin-',research:'research-admin-'}[f.kind];if(!prefix)throw Error('이미지 분류 오류');
    const path='covers/'+prefix+crypto.randomUUID()+'.webp';mapping.set(f.path,path);images.push({path,data});prev+=f.size;after+=imageByteLength(data);
   }
   replaceLegacyPaths(next,mapping);
   $('systemStatus').textContent='GitHub 저장 중 '+(done+images.length)+' / '+queue.length;
   lastCommit=await commitData(next,latest,'Convert '+images.length+' existing images to WebP',images,(stage,n,total)=>maintenanceUpdate(done,queue.length,stage==='commit'?'배치 '+(Math.floor(i/30)+1)+' · 홈페이지 참조 저장 중':('배치 '+(Math.floor(i/30)+1)+' · GitHub 업로드 '+n+' / '+total+'장'+(stage==='upload'?' · 다음 이미지 전송 중':''))));expected=lastCommit;done+=images.length;oldBytes+=prev;newBytes+=after;maintenanceUpdate(done,queue.length,'저장 완료 '+done+'장 · 최신 데이터 확인 중');
   install(await readLatest());
  }
  notify('WebP 변환 '+done+'개 완료 · '+storageSize(oldBytes)+' → '+storageSize(newBytes)+'. 원본은 미사용 이미지 목록에서 확인하세요.','success',lastCommit)
 }catch(e){error=e.message;notify('완료 '+done+'개 · 작업 중단: '+error,'error',lastCommit)}
 finally{maintenanceEnd(done,queue.length,error,'WebP 변환 및 저장 완료 · 원본은 미사용 목록에서 확인하세요.');setBusy(false);await scanMaintenance();if(batchRefresh?.direct)$('systemStatus').textContent='저장 결과 확인 중 · 최신 데이터 불러오기로 확인하세요.';else if(error)$('systemStatus').textContent='변환 완료 '+done+'개 · 중단: '+error;}
}
async function deleteMaintenance(paths){
 if(busy||sessionRole!=='owner'||!maintenanceResult||!paths.length)return;
 if(!maintenanceResult.scanComplete){notify('참조 검사를 완료한 후 삭제하세요.','error');return}
 if(figureDraft.length){notify('도식 변환을 저장 또는 취소한 후 삭제하세요.','error');return}
 if(!confirm('선택한 미사용 이미지 '+paths.length+'개를 현재 저장소에서 삭제할까요? 외부 직접 링크도 끊길 수 있습니다. Git 이력은 유지됩니다.'))return;
 setBusy(true);maintenanceBegin('미사용 이미지 삭제',paths.length);let commit='',deleted=0,error='';
 try{
  let head=maintenanceResult.head,proof=maintenanceResult.proof;
  for(let i=0;i<paths.length;i+=100){
   const batch=paths.slice(i,i+100);
   $('systemStatus').textContent='미사용 이미지 삭제 중 '+deleted+' / '+paths.length;maintenanceUpdate(deleted,paths.length,'배치 '+(Math.floor(i/100)+1)+' / '+Math.ceil(paths.length/100)+' · 참조 재검증 및 삭제 중');
   if(i>0){
    const rescanned=await runMaintenanceScan((done,total)=>{$('systemStatus').textContent='다음 삭제 배치 검사 중… '+done+' / '+total+'개 파일'});
    if(rescanned.head!==head)throw Error('저장소가 변경되었습니다. 다시 검사하세요.');
    if(!batch.every(path=>rescanned.unused.some(x=>x.path===path)))throw Error('일부 파일이 더 이상 삭제 후보가 아닙니다. 다시 검사하세요.');
    proof=rescanned.proof;
   }
   const result=await trackedDirectWrite('/maintenance/delete',{head,paths:batch,proof});
   if(!/^[a-f0-9]{40}$/.test(result.sha)||result.deleted!==batch.length)throw Error('삭제 결과를 확인할 수 없습니다. 다시 검사하세요.');
   commit=result.sha;head=commit;deleted+=result.deleted;maintenanceUpdate(deleted,paths.length,'삭제 저장 완료 '+deleted+'개');
  }
  install(await readLatest());notify(deleted+'개 이미지 삭제 완료.','success',commit)
 }catch(e){error=e.message;notify('삭제 확인 '+deleted+'개 · '+error,'error',commit)}
 finally{maintenanceEnd(deleted,paths.length,error,'미사용 이미지 삭제 완료');setBusy(false);await scanMaintenance();if(batchRefresh?.direct)$('systemStatus').textContent='저장 결과 확인 중 · 최신 데이터 불러오기로 확인하세요.';else if(error)$('systemStatus').textContent='삭제 확인 '+deleted+'개 · 중단: '+error+' · 최신 검사 결과를 확인하세요.';}
}
const historyFileLabels={
 publications:'논문',patent:'특허',international:'국제 학회',local:'국내 학회',book:'저서',
 members:'구성원·졸업생',professor:'PI·메인·메뉴·연구실 정보·강의',news:'공지·소식',gallery:'갤러리',seminars:'세미나 일정'
};
const historyDate=new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'});
const historySha=/^[a-f0-9]{40}$/;
const historyPageSize=15;
let fileHistory=null;

async function readHistoryFile(path,sha){
 if(!historySha.test(sha)||!Object.values(dataFiles).includes(path))throw Error('데이터 버전이 올바르지 않습니다.');
 const file=await gh('/contents/'+path+'?ref='+sha);
 if(file.encoding!=='base64'||typeof file.content!=='string')throw Error('이 버전의 데이터 파일을 읽을 수 없습니다.');
 return JSON.parse(decode(file.content));
}
function historyLink(sha,label){
 const link=el('a','',label);link.href='https://github.com/'+repo+'/commit/'+sha;link.target='_blank';link.rel='noopener noreferrer';return link;
}
function resetFileHistory(){
 fileHistory=null;
 $('historyStatus').textContent='';
 $('historyVersions').replaceChildren();
 $('historyMore').hidden=true;
 $('historyPreview').hidden=true;
 $('historyPreview').replaceChildren();
}
function syncHistoryPreviewButtons(){
 for(const button of $('historyVersions').querySelectorAll('button[data-history-sha]')){
  const expanded=fileHistory?.previewSha===button.dataset.historySha&&!$('historyPreview').hidden;
  button.textContent=expanded?'비교 접기':'비교 및 복원';
  button.setAttribute('aria-expanded',String(expanded));
 }
}
function closeFileHistoryPreview(returnFocus=false){
 const state=fileHistory;if(!state||busy)return;
 const active=state.previewSha;
 state.previewSha=null;
 const root=$('historyPreview');root.hidden=true;root.replaceChildren();
 syncHistoryPreviewButtons();
 $('historyStatus').textContent=state.rows.length+'개 버전 · 한국 시간 기준';
 if(returnFocus&&active){
  const button=[...$('historyVersions').querySelectorAll('button[data-history-sha]')].find(b=>b.dataset.historySha===active);
  button?.focus();
 }
}
function renderFileHistory(){
 const state=fileHistory,list=$('historyVersions');list.replaceChildren();
 state.rows.forEach((entry,index)=>{
  const row=el('div','history-version'),meta=el('div'),actions=el('div','row');
  const commit=entry.commit,message=String(commit?.message||'');
  const editor=message.match(/^Editor: ([A-Za-z0-9-]+) \(GitHub ID \d+\)$/m)?.[1]||entry.author?.login||commit?.author?.name||'';
  const date=new Date(commit?.committer?.date||commit?.author?.date);
  meta.append(el('strong','',message.split('\n')[0]||entry.sha.slice(0,7)),
   el('small','',[(Number.isNaN(+date)?'':historyDate.format(date)),editor,entry.sha.slice(0,7)].filter(Boolean).join(' · ')));
  if(index===0)actions.append(el('span','hint','현재 파일 버전'));
  else{
   const button=maintenanceButton(actions,'비교 및 복원',()=>previewFileHistory(entry),'primary');
   button.dataset.historySha=entry.sha;button.setAttribute('aria-controls','historyPreview');
  }
  actions.append(historyLink(entry.sha,'커밋 보기 ↗'));
  row.append(meta,actions);list.append(row);
 });
 $('historyMore').hidden=!state.more;syncHistoryPreviewButtons();
}
async function loadFileHistory(append=false){
 if(busy||module!=='system'||sessionRole!=='owner')return;
 if(!append)resetFileHistory();
 setBusy(true,false);$('historyStatus').textContent='GitHub 변경 이력 확인 중…';
 try{
  if(!append){
   const key=$('historyFile').value,head=(await gh('/git/ref/heads/main')).object?.sha;
   if(!Object.hasOwn(dataFiles,key)||!historySha.test(head))throw Error('최신 저장소 버전을 확인할 수 없습니다.');
   fileHistory={key,head,page:0,rows:[],more:false};
  }
  const state=fileHistory;
  const params=new URLSearchParams({head:state.head,path:dataFiles[state.key],page:String(state.page+1)});
  const rows=await gh('/maintenance/history?'+params);
  if(!Array.isArray(rows)||rows.some(row=>!historySha.test(row.sha)))throw Error('GitHub에서 올바른 이력을 받지 못했습니다.');
  const known=new Set(state.rows.map(row=>row.sha));
  state.rows.push(...rows.filter(row=>!known.has(row.sha)));state.page++;state.more=rows.length===historyPageSize;
  renderFileHistory();
  $('historyStatus').textContent=state.rows.length?state.rows.length+'개 버전 · 한국 시간 기준':'저장된 파일 이력이 없습니다.';
 }catch(error){$('historyStatus').textContent=error.message;notify(error.message,'error')}
 finally{setBusy(false)}
}
function historyRecordName(row){
 return String(row?.titleKo||row?.titleEn||row?.title||row?.ko||row?.en||row?.date||row?.code||'이름 없는 항목');
}
const historyPIFields=['name','position','affiliation','photo','tel','fax','email','scholar','cv','interests','stats','personal','piSummary','citationMetrics'];
function historyPIProfile(value){
 return Object.fromEntries(historyPIFields.filter(key=>Object.hasOwn(value,key)).map(key=>[key,value[key]]));
}
function historyRecords(key,value){
 const list=[];
 function rows(items,path,identify,labelOf=historyRecordName){
  if(!Array.isArray(items))throw Error('선택 버전의 데이터 구조가 현재 형식과 다릅니다.');
  items.forEach((item,index)=>list.push({id:JSON.stringify(identify(item)),path,index,value:item,label:labelOf(item)}));
 }
 function section(id,path,value,label){if(value!==undefined)list.push({id,path,index:null,value,label});}
 if(key==='professor'){
  const {lectures,sitePages,homepage,siteLabels}=value;
  section('profile',[],historyPIProfile(value),'PI 프로필');
  section('homepage',['homepage'],homepage,'메인 페이지 설정');
  section('siteLabels',['siteLabels'],siteLabels,'메뉴·제목 설정');
  if(lectures!==undefined)rows(lectures,['lectures'],r=>[r.level,r.semester,r.code||historyRecordName(r)]);
  for(const page of ['introduction','research','facilities'])section(page,['sitePages',page],sitePages?.[page],moduleNames[page].replace(/ 관리$/,''));
 }else if(key==='members'){
  for(const [group,label] of Object.entries(memberLabels)){
   rows(value[group],[group],r=>r.legacyId||[r.ko||r.en],r=>historyRecordName(r)+' · '+label);
  }
 }else{
  const identify={
   publications:r=>r.num,
   news:r=>r.legacyId||r.id||[r.date,r.ko||r.title],
   seminars:r=>r.date,
  }[key]||(r=>r.id??r.num);
  rows(value,[],identify,r=>r.num===undefined?historyRecordName(r):'#'+r.num+' '+historyRecordName(r));
 }
 return list;
}
function sameHistoryValue(a,b){return JSON.stringify(a)===JSON.stringify(b)}
function historyDifferences(key,current,historical){
 const index=list=>{
  const map=new Map();
  for(const item of list)map.set(item.id,map.has(item.id)?null:item);
  return map;
 };
 const now=index(historyRecords(key,current)),then=index(historyRecords(key,historical)),changes=[];
 let ambiguous=0;
 for(const id of new Set([...now.keys(),...then.keys()])){
  const before=now.get(id),after=then.get(id);
  if(before===null||after===null){ambiguous++;continue}
  if(sameHistoryValue(before?.value,after?.value)&&sameHistoryValue(before?.path,after?.path))continue;
  changes.push({before,after,label:after?.label||before.label,action:!after?'현재 항목 삭제':!before?'항목 복구':'이전 내용 적용'});
 }
 return {changes,ambiguous};
}
const historyFieldLabels={num:'번호',year:'연도',title:'제목',titleKo:'한글 제목',titleEn:'영문 제목',authors:'저자',journal:'학술지',status:'상태',date:'날짜',dateLabel:'표시 날짜',citation:'권·호·페이지',publisher:'출판사',url:'링크 주소',doi:'DOI',impact:'Impact Factor',sourceLinks:'원본 링크',originalDetailUrls:'기존 상세 페이지 주소',legacyId:'기존 항목 식별자',directLink:'직접 연결 여부',titleRuns:'제목 서식',text:'텍스트',tags:'서식',name:'이름',ko:'한글 이름·내용',en:'영문 이름·내용',position:'직함',affiliation:'소속',photo:'사진',image:'이미지',cover:'표지 이미지',tel:'전화',fax:'팩스',email:'이메일',scholar:'Google Scholar',cv:'주요 경력',interests:'연구 관심 분야',stats:'연구 지표',citationMetrics:'인용 지표 관리',mode:'갱신 방식',manual:'수동 입력값',source:'데이터 출처',citations:'총 피인용수',h_index:'h-index',i10_index:'i10-index',updated_at:'지표 확인일',personal:'개인 정보',piSummary:'교수 소개 요약',homepage:'메인 페이지',siteLabels:'메뉴·제목',sitePages:'페이지 설정',lectures:'강의',level:'과정',semester:'학기',code:'과목 코드',role:'직함·과정',nation:'국적',grade:'학기',history:'이력',destination:'현재 소속 및 진로',description:'설명',descriptionKo:'한글 설명',descriptionEn:'영문 설명',content:'내용',body:'본문',label:'표시 이름',order:'순서',id:'항목 식별자',enabled:'사용 여부',visible:'표시 여부',href:'링크 주소'};
function historyFieldName(key){return typeof key==='number'?'항목 '+(key+1):Object.hasOwn(historyFieldLabels,key)?historyFieldLabels[key]:'기타 설정 ('+key+')'}
function historyFieldPath(path,key){
 return path.map(k=>k==='url'&&key==='publications'?'논문 링크':historyFieldName(k)).join(' › ')||'항목 전체';
}
function historyFieldDifferences(before,after){
 const result=[],plain=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
 function visit(a,b,path,depth){
  if(sameHistoryValue(a,b))return;
  if((plain(a)||plain(b))&&(plain(a)||a===undefined)&&(plain(b)||b===undefined)&&depth<12){
   const left=a||{},right=b||{},keys=new Set([...Object.keys(left),...Object.keys(right)]),start=result.length;
   // The title and its formatting runs describe one visible field, not two.
   const richTitle=(typeof left.title==='string'||typeof right.title==='string')&&
    (typeof left.title==='string'||left.title===undefined)&&(typeof right.title==='string'||right.title===undefined);
   if(richTitle&&(!sameHistoryValue(left.title,right.title)||!sameHistoryValue(left.titleRuns,right.titleRuns))){
    result.push({path:[...path,'title'],before:left.title,after:right.title,
     beforeRuns:typeof left.title==='string'?normalizedTitleRuns(left):null,
     afterRuns:typeof right.title==='string'?normalizedTitleRuns(right):null,richTitle:true});
   }
   for(const k of keys){
    if(richTitle&&(k==='title'||k==='titleRuns'))continue;
    visit(Object.hasOwn(left,k)?left[k]:undefined,Object.hasOwn(right,k)?right[k]:undefined,[...path,k],depth+1);
   }
   if(start===result.length)result.push({path,before:a,after:b,orderOnly:plain(a)&&plain(b)});
  }else result.push({path,before:a,after:b});
 }
 visit(before,after,[],0);return result;
}
function historyReadableValue(value){
 if(value===undefined)return '이 버전에 없음';
 if(value===null)return '값 없음 (null)';
 if(value==='')return '빈 값';
 if(typeof value==='boolean')return value?'예 (true)':'아니요 (false)';
 if(typeof value==='string'||typeof value==='number')return String(value);
 if(Array.isArray(value))return value.length?value.map((v,i)=>(i+1)+'. '+historyReadableValue(v)).join('\n'):'비어 있는 목록';
 return Object.keys(value).length?Object.entries(value).map(([k,v])=>historyFieldName(k)+': '+historyReadableValue(v)).join('\n'):'비어 있는 설정';
}
// Compare visible Unicode code points and approved formatting, not raw HTML.
function historyTextTokens(value,runs){
 if(typeof value!=='string')return null;
 const source=runs||(/<\/?(?:sub|sup|i)>/.test(value)?inlineTokens(value):[{text:value,tags:[]}]);
 return source.flatMap(r=>{
  const tags=['sub','sup','i'].filter(t=>r.tags.includes(t)).join(',');
  return Array.from(r.text,ch=>({ch,tags}));
 });
}
function historyTextDiff(current,previous){
 const same=(a,b)=>a.ch===b.ch&&a.tags===b.tags;
 const left=new Uint8Array(current.length),right=new Uint8Array(previous.length);
 let prefix=0,suffix=0;
 while(prefix<current.length&&prefix<previous.length&&same(current[prefix],previous[prefix]))prefix++;
 while(suffix<current.length-prefix&&suffix<previous.length-prefix&&same(current[current.length-1-suffix],previous[previous.length-1-suffix]))suffix++;
 const n=current.length-prefix-suffix,m=previous.length-prefix-suffix;
 left.fill(1,prefix,prefix+n);right.fill(1,prefix,prefix+m);
 // Bound time and memory: for unusually large text highlight the changed middle.
 const coarse=n>0&&m>0&&(n+1)*(m+1)>300000;
 if(n&&m&&!coarse){
  const width=m+1,dp=new Uint32Array((n+1)*width);
  for(let i=n-1;i>=0;i--)for(let j=m-1;j>=0;j--){
   const k=i*width+j;
   dp[k]=same(current[prefix+i],previous[prefix+j])?1+dp[k+width+1]:Math.max(dp[k+width],dp[k+1]);
  }
  let i=0,j=0;
  while(i<n&&j<m){
   if(same(current[prefix+i],previous[prefix+j])){left[prefix+i++]=0;right[prefix+j++]=0}
   else if(dp[(i+1)*width+j]>=dp[i*width+j+1])i++;
   else j++;
  }
 }
 return {left,right,coarse};
}
function historyRenderText(target,tokens,marks,kind){
 let i=0;
 while(i<tokens.length){
  const start=i,tags=tokens[i].tags,changed=marks[i]===1;
  while(i<tokens.length&&tokens[i].tags===tags&&(marks[i]===1)===changed)i++;
  let parent=target;
  if(changed){
   const mark=el(kind==='current'?'ins':'del',kind==='current'?'history-added':'history-removed');
   parent.append(mark);parent=mark;
  }
  for(const tag of tags.split(','))if(['sub','sup','i'].includes(tag)){const node=el(tag);parent.append(node);parent=node}
  parent.append(document.createTextNode(tokens.slice(start,i).map(t=>t.ch).join('')));
 }
}
function historyValuePair(before,after,field={}){
 const pair=el('div','history-field-pair');
 const current=historyTextTokens(before,field.beforeRuns),previous=historyTextTokens(after,field.afterRuns);
 const canDiff=(current!==null||before===undefined)&&(previous!==null||after===undefined)&&(current!==null||previous!==null);
 const diff=canDiff?historyTextDiff(current||[],previous||[]):null;
 for(const [label,value,kind,tokens,marks] of [['현재 내용',before,'current',current,diff?.left],['복원할 이전 내용',after,'previous',previous,diff?.right]]){
  const box=el('div','history-value'),content=el('div','history-readable-value');
  box.dataset.kind=kind;
  if(diff&&tokens?.length)historyRenderText(content,tokens,marks,kind);
  else content.textContent=historyReadableValue(value);
  box.append(el('strong','history-value-label',label),content);pair.append(box);
 }
 if(diff?.coarse)pair.append(el('p','history-diff-note','긴 문장은 변경된 중간 구간 전체를 강조합니다.'));
 return pair;
}
function historyFieldCard(field,key){
 const box=el('div','history-field');box.append(el('h5','',historyFieldPath(field.path,key)));
 if(field.orderOnly)box.append(el('p','hint','값은 같지만 내부 데이터 순서가 다릅니다.'));
 if(field.richTitle&&field.before!==undefined&&field.after!==undefined){
  const a=historyTextTokens(field.before,field.beforeRuns),b=historyTextTokens(field.after,field.afterRuns);
  if(sameHistoryValue(a,b))box.append(el('p','history-diff-note','화면에 표시되는 제목은 동일합니다. 내부 서식 저장 방식만 다릅니다.'));
  else if(a.map(t=>t.ch).join('')===b.map(t=>t.ch).join(''))box.append(el('p','history-diff-note','문구는 같고 아래첨자·위첨자·기울임 등 서식만 변경되었습니다.'));
 }
 box.append(historyValuePair(field.before,field.after,field));return box;
}
function drawHistoryPreview(preview){
 const root=$('historyPreview');root.replaceChildren();root.hidden=false;
 const actions=el('div','maintenance-action');
 const heading=el('div','maintenance-action');
 heading.append(el('h4','',historyFileLabels[preview.key]+' · '+preview.sha.slice(0,7)+' 버전'));
 maintenanceButton(heading,'비교 창 닫기',()=>closeFileHistoryPreview(true));
 root.append(heading,el('p','hint','현재 버전 '+preview.head.slice(0,7)+'과 비교 · 항목 차이 '+preview.changes.length+'건'),actions);
 if(sameHistoryValue(preview.current,preview.historical)){
  root.append(el('p','hint','현재 파일과 내용이 같습니다.'));return;
 }
 const whole=el('details','history-full-restore');whole.append(el('summary','','파일 전체 복원 (모든 변경 사항 되돌리기)'),el('p','hint','개별 항목이 아니라 이 파일의 전체 내용을 선택한 버전으로 되돌립니다.'));maintenanceButton(whole,'파일 전체를 이 버전으로 복원',()=>restoreFileHistory(preview),'danger');actions.append(whole);
 if(preview.ambiguous)root.append(el('p','hint','식별자가 중복된 항목 '+preview.ambiguous+'건은 파일 단위로만 복원할 수 있습니다.'));
 if(!preview.changes.length)root.append(el('p','hint','항목 순서 또는 파일 구조에 차이가 있습니다.'));
 const legend=el('p','history-diff-legend');
 legend.append(el('span','history-added','추가된 내용'),document.createTextNode(' · '),el('span','history-removed','삭제된 내용'),document.createTextNode(' · 현재 버전을 기준으로 비교합니다. 복원하면 이전 내용이 적용됩니다.'));
 if(preview.changes.length)root.append(legend);
 const list=el('div','history-changes');
 for(const change of preview.changes){
  const detail=el('details','history-change'),fields=historyFieldDifferences(change.before?.value,change.after?.value);
  const moved=!!(change.before&&change.after&&!sameHistoryValue(change.before.path,change.after.path));
  const summary=change.before&&change.after?(fields.length+'개 변경'+(moved?' · 분류 이동':'')):change.action;
  detail.append(adminAccordionSummary(summary+' · '+change.label));
  const body=el('div','history-change-body');
  if(moved){const row=el('div','history-field');row.append(el('h5','','분류·위치 변경'),historyValuePair(change.before.path.join(' / ')||'기본 위치',change.after.path.join(' / ')||'기본 위치'));body.append(row)}
  for(const field of fields)body.append(historyFieldCard(field,preview.key));
  if(change.before&&change.after)body.append(el('p','hint','위에 표시된 변경 사항 외의 내용은 동일합니다. 전체 항목을 이전 버전으로 복원합니다.'));
  const raw=el('details','history-raw'),comparison=el('div','history-compare');raw.append(el('summary','','전체 데이터 비교 (기술 정보)'),comparison);
  for(const [label,entry] of [['현재',change.before],['선택 버전',change.after]]){
   const box=el('div');box.append(el('strong','',label),el('pre','',entry?JSON.stringify(entry.value,null,2):'이 버전에 항목 없음'));comparison.append(box);
  }
  body.append(raw);detail.append(body);
  maintenanceButton(detail,change.action,()=>restoreFileHistory(preview,change),change.after?'primary':'danger');
  list.append(detail);
 }
 root.append(list);
}
async function previewFileHistory(entry){
 const state=fileHistory;
 if(busy||module!=='system'||sessionRole!=='owner'||!state?.rows.includes(entry))return;
 if(state.previewSha===entry.sha&&!$('historyPreview').hidden){closeFileHistoryPreview();return}
 const {key,head}=state,path=dataFiles[key];
 state.previewSha=null;const root=$('historyPreview');root.hidden=true;root.replaceChildren();syncHistoryPreviewButtons();
 setBusy(true,false);$('historyStatus').textContent='데이터 버전 비교 중…';
 try{
  const [current,historical]=await Promise.all([readHistoryFile(path,head),readHistoryFile(path,entry.sha)]);
  drawHistoryPreview({key,head,sha:entry.sha,current,historical,...historyDifferences(key,current,historical)});
  state.previewSha=entry.sha;syncHistoryPreviewButtons();
  $('historyStatus').textContent='복원할 항목 또는 파일 전체를 선택하세요.';
 }catch(error){$('historyStatus').textContent=error.message;notify(error.message,'error')}
 finally{setBusy(false)}
}
function applyHistoryItem(current,change,value){
 const {before,after}=change,result=structuredClone(current);
 if((after||before).index===null){
  const path=(after||before).path;
  if(!path.length){for(const key of historyPIFields)if(!Object.hasOwn(value,key))delete result[key];return Object.assign(result,historyPIProfile(value))}
  const target=path.slice(0,-1).reduce((obj,key)=>obj[key],result),key=path.at(-1);
  if(after)target[key]=value;else delete target[key];
  return result;
 }
 const getRows=item=>item.path.reduce((obj,key)=>obj[key],result);
 if(before&&after&&sameHistoryValue(before.path,after.path))getRows(before)[before.index]=value;
 else{
  if(before)getRows(before).splice(before.index,1);
  if(after)getRows(after).splice(after.index,0,value);
 }
 return result;
}
function historyImages(value){
 const refs=new Set();
 const add=path=>{if(typeof path==='string'&&/^(?:covers\/)?[A-Za-z0-9_.-]+\.(?:jpe?g|png|webp)$/i.test(path))refs.add(path)};
 function scan(item){
  if(Array.isArray(item)){item.forEach(scan);return}
  if(!item||typeof item!=='object')return;
  for(const [field,child] of Object.entries(item)){
   if(['img','overviewImg','image','photo','cover','thumbnail'].includes(field))add(child);
   else if(field==='images'&&Array.isArray(child))child.forEach(add);
   else scan(child);
  }
 }
 scan(value);return refs;
}
async function restoreHistoryImages(preview,current,value){
 const refs=historyImages(value);
 if(!refs.size)return {value,images:[]};
 const [now,then]=await Promise.all([preview.head,preview.sha].map(async sha=>new Map(await gh('/maintenance/history-tree?ref='+sha))));
 const previous=historyImages(current),images=[],mapping=new Map();
 for(const path of refs){
  const old=then.get(path),live=now.get(path);
  if(!old){
   if(!live&&!previous.has(path))throw Error('선택 버전에서 이미지 파일을 찾을 수 없습니다. '+path);
   continue;
  }
  if(live===old)continue;
  const to=live?'covers/restored-'+crypto.randomUUID()+'.'+path.split('.').at(-1).toLowerCase():path;
  if(to!==path)mapping.set(path,to);
  images.push({from:path,to});
 }
 return {value:mapping.size?replaceLegacyPaths(value,mapping):value,images};
}
function validateHistoryRestore(key,value){
 function unique(values,label){if(new Set(values).size!==values.length)throw Error(label+'이 중복됩니다. 파일 단위 복원을 검토해 주세요.')}
 if(key==='professor'&&(!value.sitePages||!Array.isArray(value.lectures)))throw Error('이 버전은 현재 파일 형식보다 오래되었습니다. 비교 화면에서 PI 프로필 등 개별 항목을 복원해 주세요.');
 if(key==='publications')unique(value.map(p=>normalizeDoi(p.doi)).filter(Boolean),'논문 DOI');
 if(['patent','international','local','book'].includes(key)){
  unique(value.map(r=>r.id),'실적 식별자');unique(value.map(r=>r.num),'실적 번호');
 }
 if(key==='seminars')unique(value.map(r=>r.date),'세미나 날짜');
 if(key==='gallery')unique(value.map(r=>r.id),'갤러리 식별자');
}
async function restoreFileHistory(preview,change=null){
 if(busy||module!=='system'||sessionRole!=='owner'||fileHistory?.head!==preview.head||!discardOK())return;
 const path=dataFiles[preview.key],label=change?change.label:historyFileLabels[preview.key]+' 파일 전체';
 setBusy(true);$('historyStatus').textContent='최신 버전 및 연결 이미지 확인 중…';
 let saved='';
 try{
  const latest=await readLatest();
  if(latest.head!==preview.head){
   resetFileHistory();
   throw Error('비교 후 GitHub에 새 변경이 저장되었습니다. 이력을 다시 불러오고 다시 비교해 주세요.');
  }
  const current=latest.data[preview.key],target=change?change.after?.value:preview.historical;
  const next={...latest.data,[preview.key]:change?applyHistoryItem(current,change,target):target};
  validateReferenceChanges(latest.data,next);
  const {value,images}=await restoreHistoryImages(preview,change?change.before?.value:current,target);
  next[preview.key]=change?applyHistoryItem(current,change,value):value;
  validateReferenceChanges(latest.data,next);
  validateData(next);validateHistoryRestore(preview.key,next[preview.key]);validateANMLData(path,encodeData(next[preview.key]));
  const action=change?.action||'파일 전체 복원';
  const message=action+' · '+label+'\n\n현재 '+preview.head.slice(0,7)+' → 선택 버전 '+preview.sha.slice(0,7)
   +(images.length?'\n이전 이미지 '+images.length+'개를 함께 복구합니다.':'')
   +'\n복원 직전 버전은 GitHub 변경 이력에 남습니다. 공개 홈페이지에 반영할까요?';
  if(!confirm(message)){$('historyStatus').textContent='복원을 취소했습니다.';return}
  $('historyStatus').textContent='GitHub에 복원 커밋 저장 중…';
  const result=await trackedDirectWrite('/maintenance/restore',{
   head:preview.head,source:preview.sha,path,content:encodeData(next[preview.key]),images,label:change?.label
  });
  saved=result.sha;
  if(!historySha.test(saved)||result.previous!==preview.head)throw Error('복원 결과를 확인할 수 없습니다. 최신 데이터를 다시 불러오세요.');
  resetFileHistory();maintenanceResult=null;renderMaintenance();
  $('systemStatus').textContent='복원 후 저장소 검사 결과를 다시 불러올 수 있습니다.';
  const status=$('historyStatus');
  status.append(document.createTextNode('복원 완료 · '),historyLink(preview.head,'복원 직전 버전 ↗'),document.createTextNode(' · '),historyLink(saved,'복원 커밋 ↗'));
  install(await readLatest());
  notify('복원 완료. GitHub Pages 배포 후 공개 홈페이지에 반영됩니다.','success',saved);
 }catch(error){
  notify(error.message,'error',saved);
  $('historyStatus').textContent=batchRefresh?.direct?'저장 결과 확인 중 · 최신 데이터 불러오기로 확인하세요.':saved?'복원은 저장되었습니다. 최신 데이터를 다시 불러오세요.':error.message;
 }finally{setBusy(false)}
}
for(const [key,label] of Object.entries(historyFileLabels)){
 const option=el('option','',label+' · '+dataFiles[key].split('/').at(-1));option.value=key;$('historyFile').append(option);
}
$('historyFile').addEventListener('change',resetFileHistory);
$('historyLoad').addEventListener('click',()=>loadFileHistory());
$('historyMore').addEventListener('click',()=>loadFileHistory(true));
$('systemScan').addEventListener('click',scanMaintenance);

// Read-only operations diagnostics. No credentials, arbitrary URLs or response bodies are exported.
const opsRepo='https://github.com/ANML21/anml21.github.io',opsApi='https://api.github.com/repos/ANML21/anml21.github.io';
const opsLinks={site:'https://anml21.github.io/',auth:'https://anml21-auth.mseanml21.workers.dev/version',preview:'https://anml21-preview.mseanml21.workers.dev/version',actions:opsRepo+'/actions',drive:'https://drive.google.com/',script:'https://script.google.com/'};
let opsSnapshot=null,opsRunning=false;
const opsDefs=[
 ['자동 코드·데이터 검사',/^validate website data$/i,true],
 ['공개 홈페이지 배포',/^publish verified github pages$/i,true],
 ['관리자 코드 승인·배포',/^promote approved worker release$/i,false],
 ['논문 DOI 자동 갱신',/doi/i,false],
 ['OpenAlex 지표 자동 갱신',/openalex/i,false],
 ['주 백업 (GitHub Actions)',/^backup website to google drive$/i,false]
];
// UTC schedules mirror the repository cron configuration; see browser regression tests.
const opsSchedules={
 '논문 DOI 자동 갱신':{hour:20,minute:23,day:null,grace:6,label:'매일 05:23 KST'},
 'OpenAlex 지표 자동 갱신':{hour:0,minute:17,day:null,grace:6,label:'매일 09:17 KST'},
 '주 백업 (GitHub Actions)':{hour:18,minute:15,day:6,grace:12,label:'매주 일요일 03:15 KST',since:Date.parse('2026-12-10T05:05:35Z')}
};
const opsFailed=new Set(['failure','timed_out','action_required','startup_failure']);
const opsKnownJobs=new Set(['validate','validate / validate','deploy','gate','release','sync','update','backup']);
const opsKnownSteps=new Set([
 'Set up job','Complete job','Check backup configuration','Install rclone','Back up and verify','Report backup failure',
 'Require successful validation of this exact main commit','Recheck approved commit after approval','Inspect or promote both pinned Workers',
 'Verify the artifact is still the latest main commit','Deploy the verified Pages artifact',
 'Validate shared data contract','Test manual priority rules','Fetch Crossref metadata','Validate updated data','Save only changed publication records',
 'Fetch and validate OpenAlex metrics','Save metrics only','Verify a disposable backup snapshot','Build static route pages with GitHub Pages Jekyll','Upload the verified Pages artifact',
 'Run node scripts/check-ci-policy.cjs','Run node scripts/promote-worker.cjs --test','Run node scripts/worker-release-diff.cjs --test','Run node scripts/build-admin.cjs',
 'Run node scripts/check-site.cjs','Run node scripts/validate-data.cjs','Run node scripts/sync-doi.cjs --test','Run python3 scripts/sync-openalex.py --test','Run node scripts/audit-links.mjs --test',
 'Run python3 scripts/retain-drive-backups.py --test','Run node scripts/check-maintenance.cjs','Run node scripts/check-release.cjs','Run node scripts/check-data-integrity.cjs',
 'Run node scripts/check-static-seo.cjs','Run npm ci --prefix scripts --ignore-scripts --no-audit --no-fund','Run node scripts/node_modules/playwright/cli.js install --with-deps chromium','Run node scripts/check-browser.cjs'
]);
const opsSha=v=>typeof v==='string'&&/^[a-f0-9]{40}$/.test(v)?v:'';
const opsDate=v=>typeof v==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z$/.test(v)&&Number.isFinite(Date.parse(v))?v:'';
function opsRow(label,state,detail,link,action){return {label,state,detail,link,action}}
function opsRun(label,run,head,exact,fallback){
 const link=Number.isSafeInteger(run?.id)&&run.id>0?opsRepo+'/actions/runs/'+run.id:fallback;
 if(!run)return opsRow(label,'미확인','조회된 실행 없음',link,'실행 기록과 설정을 확인하세요.');
 const date=opsDate(run.updated_at)||opsDate(run.created_at),sha=opsSha(run.head_sha);
 const suffix=(date?' · '+date:'')+(sha?' · '+sha.slice(0,12):'');
 if(['waiting','pending','requested','queued','in_progress'].includes(run.status)){
  return opsRow(label,'대기·진행', (run.status==='waiting'?'승인 또는 환경 대기 가능':'실행 대기 또는 진행 중')+suffix,link,'실행 상세에서 승인 요청 여부를 확인하세요.');
 }
 if(run.status!=='completed')return opsRow(label,'미확인','실행 상태를 확인할 수 없음'+suffix,link,'실행 상세를 확인하세요.');
 if(run.conclusion==='success'){
  if(exact&&(!head||sha!==head))return opsRow(label,'확인 필요','최근 실행은 성공했으나 현재 main과의 일치 미확인'+suffix,link,'최신 main의 검사·배포 결과를 확인하세요.');
  return opsRow(label,'실행 성공','최근 실행 성공'+suffix,link,'실제 서비스 접속·데이터 반영은 별도 확인하세요.');
 }
 if(['skipped','cancelled','neutral','stale'].includes(run.conclusion))return opsRow(label,'확인 필요','건너뜀 또는 종료됨'+suffix,link,'최신 실행으로 대체되었는지 상세 기록을 확인하세요.');
 if(['failure','timed_out','action_required','startup_failure'].includes(run.conclusion))return opsRow(label,'조치 필요','실행 실패 또는 조치 필요'+suffix,link,'상세 실행의 실패 단계와 로그를 확인하세요. 안전 검사를 우회하지 마세요.');
 return opsRow(label,'미확인','결과를 확인할 수 없음'+suffix,link,'실행 상세를 확인하세요.');
}
async function opsFetch(url,parse=true){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),12000);
 try{
  const own=url.startsWith('/');
  const r=await fetch(url,{signal:controller.signal,cache:'no-store',redirect:'error',credentials:own?'same-origin':'omit',headers:{Accept:'application/json'}});
  if(!r.ok)return {ok:false,status:r.status};
  return {ok:true,value:parse?await r.json():null};
 }catch{return {ok:false,status:0}}finally{clearTimeout(timer)}
}
function opsFailure(r){return r?.status===403||r?.status===429?'공개 API 접근 제한 또는 요청 한도':r?.status?'HTTP '+r.status:'네트워크 또는 응답 확인 불가'}
function opsRunTime(run){return opsDate(run?.created_at)||opsDate(run?.updated_at)}
function opsCompletionTime(run){return opsDate(run?.updated_at)||opsDate(run?.created_at)}
function opsSlotAt(ms,schedule){
 const d=new Date(ms);d.setUTCHours(schedule.hour,schedule.minute,0,0);
 if(schedule.day!==null)d.setUTCDate(d.getUTCDate()-((d.getUTCDay()-schedule.day+7)%7));
 const period=(schedule.day===null?1:7)*86400000;
 return d.getTime()>ms?d.getTime()-period:d.getTime();
}
function opsScheduleInfo(label,entries,now){
 const schedule=opsSchedules[label];if(!schedule)return null;
 const period=(schedule.day===null?1:7)*86400000;
 const due=opsSlotAt(now-schedule.grace*3600000,schedule);
 const next=opsSlotAt(now,schedule)+period;
 const latestScheduled=entries.find(r=>r.event==='schedule'&&opsRunTime(r));
 const seen=entries.some(r=>r.event==='schedule'&&Date.parse(opsRunTime(r))>=due);
 const active=!schedule.since||due>=schedule.since;
 const detail=schedule.label+' · 유예 '+schedule.grace+'시간 · 다음 예정 '+new Date(next).toISOString()+
  ' · 유예가 지난 최근 예정 '+(active?new Date(due).toISOString():'전환 이전으로 판단 제외')+
  ' · 최근 정기 실행 '+(latestScheduled?opsRunTime(latestScheduled):'최근 20건 내 확인되지 않음');
 return {detail,overdue:active&&!seen};
}
function opsJobFailures(jobs){
 if(!jobs?.ok||!Array.isArray(jobs.value?.jobs))return '실패 단계 조회 불가 ('+opsFailure(jobs)+') · 실행 상세에서 확인';
 const failures=[];
 jobs.value.jobs.forEach((j,i)=>{
  if(!opsFailed.has(j?.conclusion))return;
  const name=opsKnownJobs.has(j.name)?j.name:'작업 #'+(i+1)+' (이름 생략)';
  const steps=Array.isArray(j.steps)?j.steps.filter(st=>opsFailed.has(st?.conclusion)):[];
  const details=steps.slice(0,8).map((st,k)=>{
   const known=opsKnownSteps.has(st.name)?st.name:/^Run actions\/(checkout|setup-node)@[a-f0-9]{40}$/.test(st.name||'')?'GitHub Actions '+st.name.split('/')[1].split('@')[0]:'단계 #'+(Number.isSafeInteger(st.number)&&st.number>0?st.number:k+1)+' (이름 생략)';
   return known+' ('+st.conclusion+')';
  });
  failures.push(name+' ('+j.conclusion+')'+(details.length?' → '+details.join(', '):' · 세부 단계 미확인'));
 });
 return failures.length?failures.slice(0,8).join(' / '):'실패 단계 정보 없음 · 실행 상세에서 확인';
}
async function opsDeploymentRun(label,run,head,exact,fallback,release,jobs){
 const row=opsRun(label,run,head,exact,fallback);
 // A failed automatic preflight is historical if its target is already pinned.
 // Never infer Preview health or suppress a release job that actually ran.
 if(label!=='관리자 코드 승인·배포'||!release||opsSha(run?.head_sha)!==release||run?.event!=='workflow_run'||run.status!=='completed'||run.conclusion!=='failure'||!Number.isSafeInteger(run.id)||run.id<=0)return row;
 const entries=jobs?.value?.jobs;
 if(!jobs?.ok||!Array.isArray(entries)||jobs.value.total_count!==2||entries.length!==2)return row;
 const gate=entries.find(x=>x.name==='gate'),deploy=entries.find(x=>x.name==='release');
 if(gate?.status!=='completed'||gate.conclusion!=='failure'||deploy?.status!=='completed'||deploy.conclusion!=='skipped')return row;
 return opsRow(label,'적용 버전 확인','과거 자동 배포 사전 검사 실패 · 실제 배포 단계 미실행 · 현재 관리자 승인 버전은 해당 실행 대상과 일치 ('+release+')',row.link,'과거 실패 기록은 유지됩니다. 미리보기 버전 일치와 실제 기능은 별도로 확인할 수 있습니다.');
}
const opsPreviewNormal="두 링크에서 version(버전)과 codeRelease(승인 SHA)가 서로 같고 codeMode가 모두 pinned이면 배포 상태가 정상입니다.";
const opsPreviewRecovery=["GitHub Actions → Promote approved Worker release에서 진행 중인 배포나 승인 대기 요청을 먼저 확인하세요. 완료 후 두 버전을 다시 비교합니다.","계속 불일치하면 최신 main의 자동 검사 및 Pages 배포 성공을 확인하세요. 두 Worker의 SHA가 다르면 자동 배포가 차단되므로 수동 복구가 필요합니다. Cloudflare에서 이전 정상 버전·SHA를 기록하고, 동일한 호환 Worker 소스인지 확인한 뒤 Settings → Variables and Secrets → CODE_RELEASE_SHA를 동일한 검증 완료 SHA로 설정합니다.","version 자체가 다르면 해당 검증 SHA의 auth-worker.js 원본을 두 Worker에 먼저 호환 배포합니다. 기존 Secrets는 유지하고 CODE_RELEASE_SHA를 비우지 마세요. 두 버전 링크를 다시 확인합니다."];
// Pages calls the same validation workflow before deploying. Only an exact-main
// success can replace an older successful standalone validation; never hide a
// current failure or a running validation. No additional API request is needed.
function opsUsePagesValidation(rows){
 const check=rows.find(r=>r.label==='자동 코드·데이터 검사'),pages=rows.find(r=>r.label==='공개 홈페이지 배포');
 if(!check||!pages||check.state!=='확인 필요'||!check.detail.startsWith('최근 실행은 성공했으나 현재 main과의 일치 미확인')||pages.state!=='실행 성공')return rows;
 return rows.map(r=>r!==check?r:{...check,state:'실행 성공',detail:'최신 main 배포 검사 성공 (공개 홈페이지 배포 내부 검사)'+pages.detail.replace(/^최근 실행 성공/,''),link:pages.link,lastSuccess:pages.lastSuccess,action:'공개 홈페이지 배포 과정에서 변경 범위에 맞는 자동 검사를 통과했습니다. 별도의 검사 재실행은 필요하지 않습니다.'});
}
async function opsCollect(){
 const now=Date.now();
 const [version,session,ref,workflows]=await Promise.all([opsFetch('/version'),opsFetch('/session',false),opsFetch(opsApi+'/git/ref/heads/main'),opsFetch(opsApi+'/actions/workflows?per_page=100')]);
 const head=opsSha(ref.value?.object?.sha),release=opsSha(version.value?.codeRelease);
 const workerVersion=version.ok&&typeof version.value?.version==='string'&&/^anml-auth-v\d{1,4}(?:-[a-z0-9-]{1,80})?$/.test(version.value.version)?version.value.version:'미확인';
 const rows=[
  opsRow('공개 홈페이지','직접 확인','브라우저에서 실제 공개 페이지 열기',opsLinks.site,'페이지 표시와 최근 변경 반영을 확인하세요.'),
  opsRow('관리자 인증',session.ok?'응답 정상':session.status===401||session.status===403?'조치 필요':'미확인',session.ok?'현재 세션 응답 성공':opsFailure(session),opsLinks.auth,'필요 시 다시 로그인하세요. 저장·권한 회수 검증은 별도입니다.'),
  opsRow('Auth Worker 승인 버전',version.ok&&release&&version.value?.codeMode==='pinned'?'응답 정상':'미확인',release?'고정 버전 '+release:'승인 버전을 확인할 수 없음',opsLinks.auth,'버전 링크에서 codeMode와 codeRelease를 확인하세요.'),
  opsRow('Preview Worker','직접 확인','미리보기 버전은 직접 비교합니다.',opsLinks.preview,[opsPreviewNormal,'불일치 시 해결 방법: '+opsPreviewRecovery.join(' / '),'운영 승인 체크리스트: '+opsRepo+'/blob/main/README.md#v26-이후-운영-승인-체크리스트'].join(' ')),
  opsRow('GitHub 저장소',head?'응답 정상':'미확인',head?'현재 main '+head:opsFailure(ref),opsRepo,'저장소와 접근 상태를 확인하세요.')
 ];
 const available=Array.isArray(workflows.value?.workflows)?workflows.value.workflows:[];
 const runRows=await Promise.all(opsDefs.map(async ([label,pattern,exact])=>{
  const matches=available.filter(w=>typeof w?.name==='string'&&pattern.test(w.name)&&Number.isSafeInteger(w.id)&&w.id>0);
  if(matches.length!==1)return opsRow(label,'미확인',workflows.ok?'대상 워크플로를 유일하게 찾지 못함':opsFailure(workflows),opsLinks.actions,'GitHub 실행 기록에서 직접 확인하세요.');
  const id=matches[0].id;
  const runs=await opsFetch(opsApi+'/actions/workflows/'+id+'/runs?branch=main&per_page=20');
  if(!runs.ok||!Array.isArray(runs.value?.workflow_runs))return opsRow(label,'미확인',opsFailure(runs),opsLinks.actions,'GitHub 실행 기록에서 직접 확인하세요.');
  const entries=runs.value.workflow_runs.slice(0,20).filter(r=>r&&typeof r==='object'),run=entries[0];
  const failed=run?.status==='completed'&&opsFailed.has(run.conclusion);
  const jobs=failed&&Number.isSafeInteger(run.id)&&run.id>0?await opsFetch(opsApi+'/actions/runs/'+run.id+'/jobs?filter=latest&per_page=100'):null;
  const row=await opsDeploymentRun(label,run,head,exact,opsLinks.actions,version.ok&&version.value?.codeMode==='pinned'?release:'',jobs);
  const good=entries.filter(r=>r.status==='completed'&&r.conclusion==='success'&&opsCompletionTime(r)).sort((a,b)=>Date.parse(opsCompletionTime(b))-Date.parse(opsCompletionTime(a)))[0];
  row.lastSuccess=good?opsCompletionTime(good)+(Number.isSafeInteger(good.id)&&good.id>0?' · '+opsRepo+'/actions/runs/'+good.id:''):'최근 20건 내 확인되지 않음';
  if(failed)row.failure=opsJobFailures(jobs);
  const schedule=opsScheduleInfo(label,entries,now);
  if(schedule){
   row.schedule=schedule.detail;
   if(schedule.overdue){
    row.scheduleWarning='예정 시각과 유예 시간이 지났으나 최근 20건에서 해당 정기 실행 기록이 확인되지 않습니다. 수동 성공과 정기 실행은 별개입니다.';
    if(row.state==='실행 성공'){row.state='확인 필요';row.action='Actions에서 예약 실행 기록 및 활성화 여부를 확인하세요. 지연·조회 한도 가능성이 있으며 장애 확정은 아닙니다.'}
   }
  }
  return row;
 }));
 rows.push(...opsUsePagesValidation(runRows),opsRow('Drive 실제 파일·보조 백업','직접 확인','주 백업: ANML21-Backups-GitHub / 보조: ANML21-Backups (Apps Script)',opsLinks.drive,'필요할 때 실제 Drive 백업 파일과 Apps Script 실행 기록을 확인하세요. 주 백업: 주간·최근 12개 / 보조: 매월 1일 06~07시 KST·최근 3개. 보조 백업의 실행·실제 파일은 자동 조회하지 않습니다.'));
 return {checked:new Date(now).toISOString(),head,release,workerVersion,rows};
}
const opsFriendly={
 '공개 홈페이지':['공개 홈페이지 보기','홈페이지를 열어 최근 수정한 내용과 화면을 확인하세요.','홈페이지 열기'],
 '관리자 인증':['관리자 로그인','현재 로그인 상태를 확인합니다. 문제가 있으면 GitHub 계정을 확인하고 다시 로그인하세요.','인증 정보 보기'],
 'Auth Worker 승인 버전':['관리자 기능 적용 상태','관리자 기능에 적용된 승인 버전을 확인합니다.','버전 정보 보기'],
 'Preview Worker':['미리보기 상태','아래 두 링크를 열어 버전과 승인 SHA를 비교하세요.','미리보기 버전 보기'],
 'GitHub 저장소':['홈페이지 원본 연결','홈페이지 원본 저장소에서 정보를 읽어올 수 있는지 확인합니다.','원본 저장소 열기'],
 '자동 코드·데이터 검사':['홈페이지 오류 자동 검사','최근 수정한 홈페이지가 자동 검사를 통과했는지 확인합니다.','검사 결과 보기'],
 '공개 홈페이지 배포':['공개 홈페이지 반영','최근 수정 내용의 공개 홈페이지 배포 결과를 확인합니다.','반영 결과 보기'],
 '관리자 코드 승인·배포':['관리자 기능 변경 승인','관리자 기능 변경을 승인하거나 최근 승인 절차를 확인합니다.','승인·실행 화면 열기'],
 '논문 DOI 자동 갱신':['논문 정보 자동 갱신','논문 정보 자동 갱신의 최근 실행을 확인합니다.','갱신 결과 보기'],
 'OpenAlex 지표 자동 갱신':['인용 지표 자동 갱신','OpenAlex 인용 지표의 최근 갱신 실행을 확인합니다.','갱신 결과 보기'],
 '주 백업 (GitHub Actions)':['홈페이지·수정 이력 자동 백업','매주 일요일 03:15에 홈페이지 파일과 수정 이력을 Drive에 저장하고 복원 가능성을 검사합니다. 최근 검증된 복구 지점 12개를 보존합니다.','백업 실행 기록 보기'],
 'Drive 실제 파일·보조 백업':['Google Drive 백업 파일','ANML21-Backups-GitHub(주 백업)와 ANML21-Backups(Apps Script)의 실제 파일을 필요할 때 확인하세요.','Google Drive 열기']
};
function opsGroup(r){
 if(r.state==='조치 필요'||r.state==='대기·진행'||r.state==='확인 필요')return 'action';
 if(r.state==='직접 확인')return 'periodic';
 if(r.state==='미확인')return 'check';
 return 'ok';
}
function opsUserStatus(r){
 if(r.state==='적용 버전 확인')return '관리자 버전 적용 확인';
 if(r.state==='응답 정상')return '응답 확인';
 if(r.state==='실행 성공')return r.label==='관리자 코드 승인·배포'?'최근 절차 완료':'최근 실행 성공';
 if(r.state==='대기·진행')return r.detail.startsWith('승인 또는')?'승인 대기 가능':'진행 중';
 if(r.state==='조치 필요')return '오류 확인 필요';
 if(r.state==='확인 필요')return '결과 확인 필요';
 if(r.state==='직접 확인')return '수시 점검';
 return '자동 확인 불가';
}
function opsCard(r){
 const [name,description,linkLabel]=opsFriendly[r.label]||[r.label,r.action,'관련 화면 열기'];
 const card=el('div','ops-item');card.dataset.group=opsGroup(r);
 const head=el('div','ops-item-head'),label=el('strong','',name),status=el('span','ops-state',opsUserStatus(r));head.append(label,status);
 const link=el('a','ops-link',linkLabel+' ↗');link.href=r.link;link.target='_blank';link.rel='noopener noreferrer';
 let action=description;
 if(r.state==='적용 버전 확인')action='이전 자동 배포는 시작 전에 중단됐지만 해당 관리자 버전은 이미 적용되어 있습니다. 이전 실패 기록을 다시 실행할 필요는 없습니다. 미리보기 상태는 별도 점검 항목입니다.';
 else if(r.state==='대기·진행')action=r.detail.startsWith('승인 또는')?'승인 요청이 있을 수 있습니다. 실행 화면에서 Review deployments 버튼을 확인하세요.':'작업이 진행 중입니다. 잠시 후 다시 확인하세요.';
 else if(r.state==='조치 필요')action=r.label==='관리자 인증'?'현재 로그인 권한을 확인하고 다시 로그인하세요.':r.label==='주 백업 (GitHub Actions)'?'자동 백업이 완료되지 않았습니다. 실행 기록에서 Drive 인증 또는 검증 오류를 확인하세요. 실패가 지속되면 보조 백업의 주간 실행을 임시 복구할 수 있습니다.':'최근 실행에 문제가 있습니다. 아래 실행 화면을 확인하거나 AI 상담용 정보를 복사하세요.';
 else if(r.state==='확인 필요')action=r.scheduleWarning?'정기 실행 기록을 확인하세요. 예정 시각과 유예 시간이 지났지만 최근 기록에서 찾을 수 없습니다. 장애가 확정된 것은 아닙니다.':'최근 실행이 현재 수정본과 다르거나 종료되었습니다. 최신 실행 결과를 확인하세요.';
 else if(r.state==='미확인')action='자동으로 확인하지 못했습니다. 관련 화면에서 직접 확인하세요. 이것만으로 장애라고 판단하지 않습니다.';
 const detail=el('details','ops-detail');detail.append(el('summary','','기술 정보 및 상세 안내'),el('p','',r.detail));
 if(r.lastSuccess)detail.append(el('p','','최근 성공: '+r.lastSuccess));
 if(r.failure)detail.append(el('p','','실패 단계: '+r.failure));
 if(r.schedule)detail.append(el('p','','실행 주기: '+r.schedule));
 if(r.scheduleWarning)detail.append(el('p','',r.scheduleWarning));
 if(r.label==='Preview Worker'){
  detail.append(el('p','',opsPreviewNormal),el('strong','','불일치 시 해결 방법'));
  const steps=el('ol');for(const text of opsPreviewRecovery)steps.append(el('li','',text));detail.append(steps);
  const recoveryLinks=el('p');for(const [label,url] of [['관리자 코드 승인·배포',opsRepo+'/actions/workflows/promote-worker.yml'],['Cloudflare', 'https://dash.cloudflare.com/'],['운영 승인 체크리스트',opsRepo+'/blob/main/README.md#v26-이후-운영-승인-체크리스트']]){if(recoveryLinks.childElementCount)recoveryLinks.append(document.createTextNode(' · '));const a=el('a','ops-link',label+' ↗');a.href=url;a.target='_blank';a.rel='noopener noreferrer';recoveryLinks.append(a)}detail.append(recoveryLinks);
  const authLink=el('a','ops-link','관리자 버전 보기 ↗');authLink.href=opsLinks.auth;authLink.target='_blank';authLink.rel='noopener noreferrer';
  const links=el('div','ops-preview-links');links.append(authLink,document.createTextNode(' · '),link);
  card.append(head,el('p','ops-description',action),links,detail);
 }else{detail.append(el('p','',r.action));card.append(head,el('p','ops-description',action),link,detail)}
 return card;
}
function opsRender(s){
 const root=$('opsRows');root.replaceChildren();
 const groups={action:[],check:[],ok:[],periodic:[]};for(const r of s.rows)groups[opsGroup(r)].push(r);
 const count=groups.action.length,manual=groups.check.length;
 const msg=$('opsMessage');msg.dataset.state=count||manual?'action':'ok';msg.textContent=count?'확인할 일이 '+count+'개 있습니다. 아래 항목부터 확인하세요.':manual?'즉시 조치할 문제는 확인되지 않았습니다. 자동 조회가 완료되지 않은 항목이 있습니다.':'자동 확인 결과에서 우선 조치가 필요한 항목은 없습니다.';
 msg.append(el('small','', '마지막 확인: '+new Date(s.checked).toLocaleString('ko-KR')+' · 전체 서비스 정상 보장은 아닙니다.'));
 const metrics=el('div','ops-metrics');
 for(const [n,v,key] of [['확인·조치',count,'action'],['자동 조회 불가',manual,'check'],['응답·실행 확인',groups.ok.length,'ok']]){const box=el('div','ops-metric');box.dataset.group=key;box.append(el('strong','',String(v)),el('span','',n));metrics.append(box)}
 root.append(metrics);
 if(count){const action=el('section','ops-group');action.append(el('h4','','먼저 확인할 일'));for(const r of groups.action)action.append(opsCard(r));root.append(action)}
 for(const [key,title,desc] of [['check','자동 조회가 안 된 항목','조회 제한 또는 응답 문제입니다. 실패로 판정된 것은 아닙니다.'],['ok','확인된 항목','최근 응답 또는 실행이 확인되었습니다.'],['periodic','가끔 확인하면 좋은 항목','평소에는 확인하지 않아도 됩니다. 필요할 때 홈페이지, 미리보기, 실제 백업을 점검하세요. 이미지 참조 검사는 아래 필요시 유지보수에서만 실행합니다. 위 조치 건수에는 포함되지 않습니다.']]){
  if(!groups[key].length)continue;const section=el('details','ops-group ops-fold');section.append(el('summary','',title+' ('+groups[key].length+')'),el('p','hint',desc));for(const r of groups[key])section.append(opsCard(r));root.append(section);
 }
}
function opsText(s){
 const docs=opsRepo+'/blob/main/';
 return [
  'ANML21 운영 진단 (읽기 전용) · v2','조회 시각(UTC): '+s.checked,
  'main: '+(s.head||'미확인'),'Auth 승인 SHA: '+(s.release||'미확인'),'Auth Worker 버전: '+s.workerVersion,
  '','[시스템 구성]','GitHub main: 홈페이지 코드와 데이터 원본. GitHub Pages: 공개 서비스. GitHub Actions: 검사·배포·자동 갱신·주 백업.',
  'Cloudflare Auth Worker: GitHub OAuth 로그인, 권한, 저장 API 및 관리자 화면. Preview Worker: 격리된 미리보기. 두 승인 SHA는 별도 확인.',
  '연구실 공용 Google Drive: 주 백업(검증된 ZIP+Git bundle, 주 1회·12개) 및 독립 실행 방식의 Apps Script 보조 ZIP(월 1회·3개). 같은 계정 장애에는 동시에 취약.',
  '총괄 관리자: GitHub Admin / 일반 편집자: Write 또는 Maintain / Read·Triage: 편집 불가. 일반 콘텐츠 저장과 Worker 승인 배포는 별개.',
  '','[운영·복구 문서]','비전문가용 인수인계: '+docs+'docs/operations-handover.md','운영 규정·복원 절차: '+docs+'README.md','백업 및 인증 복구: '+docs+'docs/primary-drive-backup.md','GitHub Actions: '+opsLinks.actions,'Cloudflare: https://dash.cloudflare.com/','Apps Script: '+opsLinks.script,
  '','[조회 결과]','최근 실행·성공 시각은 UTC입니다. 최근 20건 기준이며 원본 로그·인증 정보·임의 응답 본문은 포함하지 않습니다. 공개 화면·미리보기·Drive 실제 파일 및 보조 백업은 별도 확인.',
  ...s.rows.flatMap(r=>[r.label+' | '+r.state+' | '+r.detail+' | '+r.link+' | '+r.action,...(r.lastSuccess?['  최근 성공: '+r.lastSuccess]:[]),...(r.failure?['  실패 단계: '+r.failure]:[]),...(r.schedule?['  실행 주기: '+r.schedule]:[]),...(r.scheduleWarning?['  일정 확인: '+r.scheduleWarning]:[])]),
  '','[AI 상담 요청]','사용자는 프로그래밍 전문 지식이 없는 연구실 홈페이지 관리자입니다. 위 상태 및 실제 증상에 근거해 다음 원칙으로 진단해 주세요.',
  '1. 먼저 정상 기능, 현재 조치 필요, 직접 확인, 자동 조회 불가를 구분하세요. 과거 오류·일시적 지연·현재 지속 장애를 구분하고 조회 불가를 장애로 단정하지 마세요.',
  '2. 제공된 저장소, 운영 문서, 실행 링크 및 실패 단계에서 실제 원인을 확인하세요. 접근 불가 또는 근거 부족이면 추정과 확인된 사실을 구분하고 필요한 정보와 확인 방법을 안내하세요.',
  '3. 조치는 접속 링크, 화면·버튼 이름, 순서, 예상 결과를 포함해 한 단계씩 설명하세요. 필요한 경우에만 별도 브랜치와 PR을 만들고 자동 검사 후 병합·승인하세요.',
  '4. 기존 안전장치와 기능을 유지하세요. 운영 main 직접 변경, 강제 push, 운영 데이터 덮어쓰기, 비밀키 노출, 보안검사 우회, 불필요한 재구축 금지.',
  '5. 실제 문제가 없다면 수정이나 재배포를 권장하지 마세요. 인증 정보·비밀번호·전체 설정 파일을 요청하지 마세요.',
  '','추가 증상(필요 시 사용자가 입력): 어떤 화면에서 어떤 동작을 했고 무엇이 발생했는지, 오류 문구 및 시각.'
 ].join('\n');
}
async function opsRefresh(){
 if(opsRunning||sessionRole!=='owner')return;
 opsRunning=true;opsSnapshot=null;$('opsRefresh').disabled=true;$('opsCopy').disabled=true;$('opsRows').replaceChildren();$('opsDiagnostic').value='';$('opsDiagnostic').hidden=$('opsDiagnosticLabel').hidden=true;$('opsMessage').dataset.state='';$('opsMessage').textContent='운영 상태 확인 중…';
 try{const s=await opsCollect();if(sessionRole!=='owner')return;opsSnapshot=s;opsRender(s);$('opsCopy').disabled=false}
 catch{$('opsMessage').textContent='조회 실패. GitHub 실행 기록에서 직접 확인하세요.'}
 finally{opsRunning=false;$('opsRefresh').disabled=false}
}
$('opsRefresh').addEventListener('click',opsRefresh);
$('opsCopy').addEventListener('click',async()=>{
 if(sessionRole!=='owner'||!opsSnapshot)return;
 const value=opsText(opsSnapshot);
 try{await navigator.clipboard.writeText(value);notify('AI 상담용 진단 정보 복사 완료 · 인증 정보 및 원본 로그 제외','success')}
 catch{const field=$('opsDiagnostic');field.value=value;field.hidden=$('opsDiagnosticLabel').hidden=false;field.focus();field.select();notify('자동 복사가 제한되었습니다. 선택된 내용을 직접 복사하세요.')}
});

