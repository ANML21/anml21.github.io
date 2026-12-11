let piBaseline=null,piPhotoData='',piDraft=null;
const piLabels={education:'학력',career:'주요 경력',awards:'수상 및 영예'};
/* BEGIN PI SUMMARY MODEL */
function piSummaryCatalog(p){
 const rows=[];
 for(const kind of ['education','career','awards','personal']){
  const source=kind==='personal'?p.personal:p.cv?.[kind];
  (source||[]).forEach((row,i)=>rows.push({kind,id:row.piId||kind+'-'+(i+1),row}));
 }
 if(p.interests)rows.push({kind:'interests',id:'interests',row:p.interests});
 return rows;
}
function piSummaryDefault(p){
 const c=piSummaryCatalog(p),kind=k=>c.filter(x=>x.kind===k),career=kind('career'),awards=kind('awards');
 const main=career.filter(x=>/Post-doc\. Fellow, Department of Chemistry, Michigan State University|^Assistant Professor, Department of Applied Chemistry, Konkuk University|^Assistant, Associate, and Full Professor, Ewha|^Full Professor, Yonsei University/i.test(x.row.en||''));
 const honors=awards.filter(x=>/Underwood Distinguished Professor|Man Jung Han Academic Award|Minister for Science and ICT Award/i.test(x.row.en||''));
 return [
  {titleKo:'학력',titleEn:'Education',items:kind('education').slice().reverse().map(x=>x.id),showDate:true,showThesis:false},
  {titleKo:'주요 대학 경력',titleEn:'Academic Career',items:(main.length?main:career.slice(-4)).slice().reverse().map(x=>x.id),showDate:true,showThesis:false},
  {titleKo:'연구 관심 분야',titleEn:'Research Interests',items:kind('interests').map(x=>x.id),showDate:false,showThesis:false},
  {titleKo:'주요 수상 및 영예',titleEn:'Selected Honors & Awards',items:(honors.length?honors:awards.slice(-3)).slice().reverse().map(x=>x.id),showDate:true,showThesis:false}
 ];
}
function validatePISummary(p){
 const ids=piSummaryCatalog(p).map(x=>x.id);
 if(!ids.every(x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(x))||new Set(ids).size!==ids.length)throw Error('PI 원본 항목 식별자 오류');
 if(p.piSummary===undefined)return;
 if(!Array.isArray(p.piSummary)||p.piSummary.length!==4)throw Error('PI 요약 영역은 4개여야 합니다.');
 for(const g of p.piSummary)if(!g||!['titleKo','titleEn'].every(k=>typeof g[k]==='string'&&g[k].trim()&&g[k].length<=160)||!Array.isArray(g.items)||new Set(g.items).size!==g.items.length||!g.items.every(id=>ids.includes(id))||typeof g.showDate!=='boolean'||typeof g.showThesis!=='boolean')throw Error('PI 요약 제목 또는 표시 항목을 확인하세요.');
}
function piSummaryGroups(p){try{validatePISummary(p);if(p.piSummary)return p.piSummary}catch{}return piSummaryDefault(p)}
/* END PI SUMMARY MODEL */
const piGet=(o,path)=>path.split('.').reduce((v,k)=>v?.[k],o);
function piSet(o,path,value){const parts=path.split('.');const last=parts.pop();for(const k of parts)o=o[k];o[last]=value}
function piChanged(){return !!piDraft&&(JSON.stringify(piDraft)!==piBaseline||!!piPhotoData)}
function piStatus(){if(module!=='professor')return;piSummaryPreview?.();$('piDirty').textContent=piChanged()?'저장되지 않은 변경사항':'';$('piSave').disabled=!piChanged()||busy}
function piField(container,label,value,callback,opts={}){const wrap=el('div',opts.full?'full':'');const id='piField-'+(++piFieldNumber);const lab=el('label','',label);lab.htmlFor=id;const input=el(opts.area?'textarea':'input');input.id=id;if(opts.area)input.rows=opts.rows||3;else input.type=opts.type||'text';input.value=value??'';if(/^(이름|직함|소속 및 주소|기간 \/ 연도|영문 내용|한글 내용)/.test(label))input.dataset.adminRequired='1';if(opts.placeholder)input.placeholder=opts.placeholder;input.addEventListener('input',()=>{callback(input.value);piStatus()});wrap.append(lab,input);container.append(wrap);return input}
let piFieldNumber=0,piSummaryPreview=null,piSummaryRedraw=null;
function piSection(title,open=false){const details=el('details');details.open=open;details.append(adminAccordionSummary(title));const inner=el('div','pi-inner');details.append(inner);$('piSections').append(details);const key=Object.entries({'summary':'상단 요약 구성','profile':'기본 프로필 및 연락처','education':'학력','career':'주요 경력','awards':'수상 및 영예','interests':'연구 관심 분야','stats':'연구 실적','personal':'기타 관심사'}).find(([k,v])=>title===v||title.startsWith(v+' ('))?.[0];if(key)bindVisualTarget(details,'professor:'+key);return inner}
function piFields(parent){const div=el('div','fields');if(parent.classList.contains('pi-inner'))div.dataset.adminRole='edit';parent.append(div);return div}
function piBind(parent,label,path,opts={}){return piField(parent,label,piGet(piDraft,path),v=>piSet(piDraft,path,v),opts)}
function piBilingual(parent,label,path,area=false){piBind(parent,label+' (영문)',path+'.en',{area});piBind(parent,label+' (한글)',path+'.ko',{area})}
function piEntries(parent,arr,fields,makeNew){const list=el('div');parent.append(list);function draw(){list.replaceChildren();arr.forEach((row,index)=>{const box=el('div','pi-entry');box.dataset.editorLocation=String(index+1)+' · '+(row.date||row.ko||row.en||'신규 항목');box.editorLocationRow=row;const header=el('div','pi-entry-header');header.append(el('strong','','#'+(index+1)+' '+(row.date||row.en?.slice(0,36)||'신규 항목')));for(const [title,delta] of [['↑',-1],['↓',1]]){const btn=el('button','',title);btn.type='button';btn.disabled=index+delta<0||index+delta>=arr.length;btn.setAttribute('aria-label',delta<0?'위로 이동':'아래로 이동');btn.addEventListener('click',()=>{[arr[index],arr[index+delta]]=[arr[index+delta],arr[index]];draw();piStatus()});header.append(btn)}const remove=el('button','danger','삭제');remove.type='button';remove.addEventListener('click',()=>{if(confirm('이 항목을 삭제할까요?')){const id=row.piId;arr.splice(index,1);if(id)for(const g of piDraft.piSummary||[])g.items=g.items.filter(x=>x!==id);draw();piSummaryRedraw?.();piStatus()}});header.append(remove);box.append(header);const grid=piFields(box);for(const f of fields)piField(grid,f.label,row[f.key]||'',v=>{if(f.key==='thesis'&&!v)delete row.thesis;else row[f.key]=v},f);bindAdminReorder(box,arr,index,()=>{draw();piStatus()});list.append(box)})}const add=el('button','','+ 항목 추가');add.type='button';add.addEventListener('click',()=>{arr.push({...makeNew(),piId:'pi-'+crypto.randomUUID()});draw();piSummaryRedraw?.();piStatus();list.lastElementChild?.scrollIntoView({block:'nearest'})});parent.append(add);draw()}
// Use the same topic-pair rules as the public PI renderer.
function adminPIInterestContent(row,language='ko'){
 const parse=value=>String(value||'').split(/\r?\n|;/).map(s=>s.trim()).filter(Boolean).map(s=>{const i=s.indexOf(':');return i>0?[s.slice(0,i).trim(),s.slice(i+1).trim()]:null});
 const en=parse(row.en),ko=parse(row.ko);
 if(!en.length||en.length!==ko.length||[...en,...ko].some(pair=>!pair||!pair[0]||!pair[1]))return el('div','pi-interest-fallback',row[language]||row.ko||row.en||'미입력 항목');
 const list=el('dl','pi-interest-list');
 for(const [title,body] of (language==='en'?en:ko)){const group=el('div','pi-interest-topic');group.append(el('dt','',title),el('dd','',body));list.append(group)}
 return list;
}
function renderPISummary(parent){
 parent.append(el('p','hint','공개 PI 페이지의 2×2 요약 영역입니다. 한영 제목과 기존 원본 항목을 자유롭게 조합하세요. 요약에서 제외해도 원본은 삭제되지 않습니다.'));
 const slots=el('div','pi-summary-config'),controls=el('div','row'),preview=el('div','pi-summary-preview');
 const select=(label,opts)=>{const s=el('select');s.setAttribute('aria-label',label);for(const [v,t] of opts){const o=el('option','',t);o.value=v;s.append(o)}return s};
 const lang=select('요약 미리보기 언어',[['ko','한글'],['en','English']]),layout=select('요약 미리보기 화면',[['desktop','PC 2열'],['mobile','모바일 1열']]);
 controls.append(lang,layout);parent.append(slots);const previewPanel=adminRolePanel(parent,'preview','배치 미리보기');previewPanel.append(controls,preview);
 const groups=piDraft.piSummary,labels={education:'학력',career:'경력',awards:'수상',interests:'연구 관심 분야',personal:'기타 관심사'},positions=['좌측 상단','우측 상단','좌측 하단','우측 하단'];
 const catalog=()=>new Map(piSummaryCatalog(piDraft).map(x=>[x.id,x]));
 function btn(t,fn,label=t){const b=el('button','',t);b.type='button';b.setAttribute('aria-label',label);b.addEventListener('click',fn);return b}
 function update(){draw();piStatus()}
 function move(from,j,to,k=null,copy=false){
  const id=groups[from].items[j];if(!id)return;
  if(from===to){if(copy||k===null)return;groups[from].items.splice(j,1);groups[to].items.splice(Math.min(k-(k>j?1:0),groups[to].items.length),0,id)}
  else{if(groups[to].items.includes(id)){if(!copy)return;return}if(!copy)groups[from].items.splice(j,1);groups[to].items.splice(k===null?groups[to].items.length:k,0,id)}
  update();
 }
 function drawPreview(){
  const sources=catalog();preview.classList.toggle('pi-summary-mobile',layout.value==='mobile');
  const interests=sources.get('interests');
  if(interests)for(const node of slots.querySelectorAll('[data-pi-summary-id="interests"] .pi-summary-row-text'))node.replaceChildren(adminPIInterestContent(interests.row));
  preview.replaceChildren(...groups.map(g=>{const col=el('div','pi-summary-preview-group');col.append(el('strong','',lang.value==='ko'?g.titleKo:g.titleEn));for(const id of g.items){const x=sources.get(id);if(!x)continue;const r=x.row,entry=el('div','pi-summary-preview-item');if(g.showDate&&r.date)entry.append(el('small','',lang.value==='ko'?r.date.replace('Present','현재'):r.date));if(x.kind==='interests')entry.append(adminPIInterestContent(r,lang.value));else entry.append(el('div','',r[lang.value]||r.ko||r.en||'미입력 항목'));if(g.showThesis&&r.thesis)entry.append(el('small','',(lang.value==='ko'?'학위논문: ':'Thesis: ')+r.thesis));col.append(entry)}return col}));
 }
 function draw(){
  const sources=catalog();slots.replaceChildren();
  groups.forEach((g,i)=>{
   const box=el('section','pi-summary-slot');box.dataset.piSummarySlot=String(i);box.dataset.editorLocation='소주제 '+(i+1);box.editorLocationRow=g;box.dataset.visualTarget='professor:summary:'+i;
   const head=el('div','pi-summary-slot-head');head.append(el('strong','',positions[i]));
   for(const [t,delta] of [['←',-1],['→',1]]){const b=btn(t,()=>{[groups[i],groups[i+delta]]=[groups[i+delta],groups[i]];update()},'소주제 '+(delta<0?'앞':'뒤')+'으로 이동');b.disabled=i+delta<0||i+delta>3;head.append(b)}
   box.append(head);const titles=piFields(box);
   piField(titles,'소주제 제목 (한글)',g.titleKo,v=>{g.titleKo=v},{full:true}).maxLength=160;
   piField(titles,'소주제 제목 (영문)',g.titleEn,v=>{g.titleEn=v},{full:true}).maxLength=160;
   const flags=el('div','pi-summary-flags');for(const [key,title] of [['showDate','기간·연도 표시'],['showThesis','학위논문 제목 표시']]){const l=el('label'),c=el('input');c.type='checkbox';c.checked=g[key];c.addEventListener('change',()=>{g[key]=c.checked;piStatus()});l.append(c,document.createTextNode(title));flags.append(l)}box.append(flags);
   const list=el('div','pi-summary-selected');bindAdminReorderZone(list,g.items,update,slots);if(!g.items.length)list.append(el('p','hint','표시할 항목을 추가하세요.'));
   g.items.forEach((id,j)=>{
    const x=sources.get(id),r=x?.row||{},item=el('div','pi-summary-row');item.dataset.piSummaryId=id;
    const bar=el('div','pi-summary-row-head'),handle=el('span','admin-reorder-grip','⋮⋮');handle.setAttribute('aria-hidden','true');bar.append(handle,el('small','',labels[x?.kind]||'원본 없음'));
    for(const [t,delta] of [['↑',-1],['↓',1]]){const b=btn(t,()=>{[g.items[j],g.items[j+delta]]=[g.items[j+delta],g.items[j]];update()},delta<0?'항목 위로':'항목 아래로');b.disabled=j+delta<0||j+delta>=g.items.length;bar.append(b)}
    bar.append(btn('제외',()=>{g.items.splice(j,1);update()},'요약에서 제외'));
    const copy=el('div','pi-summary-row-text');
    if(x?.kind==='interests')copy.append(adminPIInterestContent(r));else copy.textContent=[r.date,r.ko||r.en||'원본 없음'].filter(Boolean).join(' · ');
    item.append(bar,copy);
    const actions=el('div','pi-summary-move'),dest=select('이동 또는 복사 대상',groups.map((target,k)=>[String(k),positions[k]+' · '+(target.titleKo||'제목 없음')]).filter(([k])=>Number(k)!==i));
    actions.append(dest,btn('이동',()=>move(i,j,Number(dest.value))),btn('복사',()=>move(i,j,Number(dest.value),null,true)));item.append(actions);
    bindAdminReorder(item,g.items,j,update,{family:slots});list.append(item);
   });box.append(list);
   const q=el('input');q.type='search';q.placeholder='원본 항목 검색 (한글·영문·연도)';q.setAttribute('aria-label','원본 항목 검색');const picker=select('추가할 원본 항목',[]);
   const add=btn('+ 항목 추가',()=>{if(picker.value&&!g.items.includes(picker.value)){g.items.push(picker.value);update()}});
   function options(){const term=q.value.trim().toLowerCase();picker.replaceChildren();for(const x of sources.values()){const r=x.row;if(g.items.includes(x.id)||![r.date,r.ko,r.en,labels[x.kind]].join(' ').toLowerCase().includes(term))continue;const op=el('option','',('['+labels[x.kind]+'] '+[r.date,r.ko||r.en||'신규 항목'].filter(Boolean).join(' · ')).slice(0,230));op.value=x.id;picker.append(op)}add.disabled=!picker.options.length;if(!picker.options.length){const op=el('option','','추가할 항목 없음');op.value='';picker.append(op)}}q.addEventListener('input',options);options();
   const addRow=el('div','pi-summary-add');addRow.append(q,picker,add);box.append(addRow);bindAdminReorder(box,groups,i,update,{grid:true});slots.append(box);
  });drawPreview();
 }
 piSummaryPreview=drawPreview;piSummaryRedraw=draw;lang.addEventListener('change',drawPreview);layout.addEventListener('change',drawPreview);
 parent.parentElement.addEventListener('toggle',()=>{if(parent.parentElement.open)draw()});draw();
}
function validPIPhoto(v){return !v||/^covers\/[A-Za-z0-9_.-]+\.(jpg|jpeg|png|webp)$/i.test(v)||validPIHttps(v)}
function validPIHttps(v){try{const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password}catch{return false}}
function loadPI(recovery=null){lastPreviewEdit=null;if(!records?.professor){notify('PI 데이터가 없습니다.','error');return}piDraft=JSON.parse(JSON.stringify(records.professor));function prepare(p){for(const x of piSummaryCatalog(p))if(x.kind!=='interests'&&!x.row.piId)x.row.piId=x.id;if(!p.piSummary)p.piSummary=piSummaryDefault(p);return p}
prepare(piDraft);piBaseline=JSON.stringify(piDraft);piPhotoData=recovery?.photo||'';if(recovery)piDraft=prepare(recovery.data);piFieldNumber=0;piSummaryPreview=null;piSummaryRedraw=null;$('piSections').replaceChildren();$('stats').textContent='학력 '+piDraft.cv.education.length+'건 · 경력 '+piDraft.cv.career.length+'건 · 수상 '+piDraft.cv.awards.length+'건';
renderPISummary(piSection('상단 요약 구성',true));
const profile=piSection('기본 프로필 및 연락처'),basic=piFields(profile);piBilingual(basic,'이름','name');piBilingual(basic,'직함','position');piBilingual(basic,'소속 및 주소','affiliation',true);piBind(basic,'전화번호','tel',{type:'tel'});piBind(basic,'팩스','fax',{type:'tel'});piBind(basic,'이메일','email',{type:'email'});piBind(basic,'Google Scholar URL','scholar',{type:'url'});
const photoBox=el('div','full');basic.append(photoBox);const photoInput=piField(photoBox,'프로필 사진 URL / 파일 경로',piDraft.photo,v=>{piDraft.photo=v;piPhotoData='';photoFile.value='';renderPhoto()});const preview=el('img','pi-photo-preview');preview.alt='PI 사진 미리보기';photoBox.append(preview);const photoFile=el('input');photoFile.type='file';photoFile.accept='image/*';photoFile.setAttribute('aria-label','PI 프로필 사진 선택');photoBox.append(photoFile,el('p','hint','새 사진은 긴 변 최대 900px, 200KB 이하 WebP로 변환합니다. 투명 배경은 흰색으로 처리됩니다. 기존 사진 파일은 삭제하지 않습니다.'));
const photoStatus=el('p','hint'),photoLink=el('a');photoLink.textContent='원본 사진 열기 ↗';photoLink.target='_blank';photoLink.rel='noopener noreferrer';photoBox.append(photoStatus,photoLink);
preview.referrerPolicy='no-referrer';
function renderPhoto(){
 const path=piDraft.photo.trim(),external=validPIHttps(path),approved=external&&new URL(path).origin==='https://yssmc.yonsei.ac.kr';
 const src=piPhotoData||(validPIPhoto(path)&&path?(path.startsWith('covers/')?adminAsset(path):approved?path:''):'');
 photoLink.hidden=!external||!!piPhotoData;if(external)photoLink.href=path;else photoLink.removeAttribute('href');
 photoStatus.textContent=!piPhotoData&&external&&!approved?'보안 정책상 이 외부 주소는 미리보기할 수 없습니다. 원본 링크로 확인하거나 이미지 파일을 업로드하세요.':'';
 preview.hidden=!src;if(src)preview.src=src;else preview.removeAttribute('src');
}
preview.addEventListener('error',()=>{if(preview.hidden)return;preview.hidden=true;photoStatus.textContent='사진 미리보기를 불러오지 못했습니다. 원본 주소 또는 이미지 파일을 확인하세요.'});
photoFile.addEventListener('change',async()=>{const file=photoFile.files[0];if(!file||busy)return;setBusy(true);try{piPhotoData=await optimizeUpload(file,'portrait');renderPhoto();notify('WebP 사진 준비 완료 · '+Math.ceil(imageByteLength(piPhotoData)/1000)+'KB','success')}catch(e){notify(e.message,'error')}finally{setBusy(false);piStatus()}});
renderPhoto();for(const [k,label] of Object.entries(piLabels)){const panel=piSection(label+' ('+piDraft.cv[k].length+'건)');piEntries(panel,piDraft.cv[k],[{key:'date',label:'기간 / 연도',full:true,placeholder:'2026-Present'},{key:'en',label:'영문 내용',area:true},{key:'ko',label:'한글 내용',area:true},...(k==='education'?[{key:'thesis',label:'학위논문 제목 (선택)',area:true,full:true}]:[])],()=>({date:'',en:'',ko:''}))}
const interestPanel=piSection('연구 관심 분야');interestPanel.append(el('p','hint','한 줄에 주제: 세부 내용 형식으로 입력하세요. 한글과 영문의 주제 수와 순서를 맞추면 홈페이지에 주제별로 표시됩니다. 기존 문단 형식도 사용할 수 있습니다.'));const interests=piFields(interestPanel);piBind(interests,'연구 관심 분야 (영문)','interests.en',{area:true,rows:10});piBind(interests,'연구 관심 분야 (한글)','interests.ko',{area:true,rows:10});
const statPanel=piSection('연구 실적 (자동 집계)');const statGrid=piFields(statPanel);for(const r of piDraft.stats){const entries=records[r.key];const linked=r.key==='paper'||Array.isArray(entries);const n=r.key==='paper'?records.publications.filter(x=>x.status==='published').length:linked?entries.length:r.value;const wrap=el('div','pi-entry');wrap.append(el('strong','',r.ko+' · '+n+'건'));if(r.key==='international'||r.key==='local')wrap.append(el('p','hint',linked?'초청 발표 '+entries.filter(x=>x.invited===true).length+'건':r.subko));wrap.append(el('p','hint',linked?'등록 목록 자동 집계':'목록 이전 전 · 기존 기록 수치 유지'));statGrid.append(wrap)}statPanel.append(el('p','hint','논문은 출판 완료 항목만 집계하며, 특허·학회는 등록 목록 기준으로 자동 집계합니다. Invited, Keynote, Plenary는 초청 발표에 포함됩니다.'));
const personal=piSection('기타 관심사');piEntries(personal,piDraft.personal,[{key:'en',label:'영문 내용',area:true},{key:'ko',label:'한글 내용',area:true}],()=>({en:'',ko:''}));piStatus();syncEditorLocation()}
function validatePI(d){validatePISummary(d);for(const k of ['name','position','affiliation'])if(!d[k].en.trim()||!d[k].ko.trim())throw Error('이름, 직함 및 소속의 한글·영문 내용을 입력하세요.');if(d.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email))throw Error('이메일 형식을 확인하세요.');if(d.scholar&&!validPIHttps(d.scholar))throw Error('Google Scholar 주소는 HTTPS URL이어야 합니다.');if(!piPhotoData&&!validPIPhoto(d.photo))throw Error('사진은 HTTPS 주소 또는 covers/ 이미지 경로를 사용하세요.');for(const [k,label] of Object.entries(piLabels))for(const r of d.cv[k])if(!r.date.trim()||!r.en.trim()||!r.ko.trim())throw Error(label+'의 모든 항목에 기간, 영문 및 한글 내용을 입력하세요.');for(const r of d.personal)if(!r.en.trim()||!r.ko.trim())throw Error('기타 관심사의 한글·영문 내용을 입력하세요.')}
async function savePI(preparation=null){const {prep,report}=savePreparationContext(preparation);if(busy||module!=='professor'||!piChanged())return;const draft=JSON.parse(JSON.stringify(piDraft));try{validatePI(draft)}catch(e){report(e.message,'error');return}if(!prep&&!confirm('PI 프로필 변경사항을 공개 홈페이지에 반영할까요?'))return;if(!prep){publishBegin();publishJob.writing=true;setBusy(true);}report('GitHub에 저장 중…');let committed='';try{const latest=prep?prep.latest:await readLatest();assertAdminWriteScope(latest);let img=null;if(piPhotoData){draft.photo='covers/pi-admin-'+crypto.randomUUID()+'.webp';img={path:draft.photo,data:piPhotoData}}if(JSON.stringify(historyPIProfile(latest.data.professor))!==JSON.stringify(historyPIProfile(records.professor)))throw Error('다른 관리자가 PI 정보를 변경했습니다. 최신 데이터를 다시 불러오세요.');Object.assign(latest.data.professor,historyPIProfile(draft));if(recordPreparedSave(prep,latest.data,img))return;committed=await commitData(latest.data,latest,'Update PI profile',img);install(await readLatest());loadPI();report('저장 완료. GitHub Pages 배포 후 반영됩니다.','success',committed)}catch(e){report(committed?'커밋은 생성됐지만 재조회하지 못했습니다. 최신 데이터를 불러오세요. '+e.message:e.message,'error',committed)}finally{if(!prep)setBusy(false);piStatus()}}
$('piReset').addEventListener('click',()=>{if(!busy&&discardOK())loadPI()});$('piSave').addEventListener('click',savePI);


