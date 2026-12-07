const isBoard=k=>k==='gallery';
let boardSelected=null,boardBaseline=null,boardPhotos=[];
const boardFields={date:'boardDate',time:'boardTime',titleKo:'boardTitleKo',titleEn:'boardTitleEn',speaker:'boardSpeaker',affiliation:'boardAffiliation',venue:'boardVenue',descriptionKo:'boardDescriptionKo',descriptionEn:'boardDescriptionEn'};
const todaySeoul=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());

let weeklyDraft=[],weeklyBaseline=null,weeklyPeople=[];
const weeklySlots=['research1','research2','journal'];
function termOf(date){const y=Number(date.slice(0,4)),m=Number(date.slice(5,7));return m<3?(y-1)+'-fall':y+(m<9?'-spring':'-fall')}
function termLabel(term){const [y,t]=term.split('-');return y+'년 '+(t==='spring'?'봄학기':'가을학기')}
function dayISO(d){return d.toISOString().slice(0,10)}
function monday(d){return validNewsDate(d)&&d.length===10&&new Date(d+'T00:00:00Z').getUTCDay()===1}
function weeklyChanged(){return weeklyBaseline!==null&&JSON.stringify(weeklyDraft)!==weeklyBaseline}
function clearWeekly(){weeklyDraft=[];weeklyBaseline=null;weeklyPeople=[];$('weeklyRows').replaceChildren()}
function weeklyUpdate(){const dirty=weeklyChanged();$('weeklyDirty').textContent=dirty?'저장되지 않은 변경사항':'';$('weeklySave').disabled=busy||!dirty||weeklyDraft.some(duplicateWeeklyRow)||!!$('weeklyRows').querySelector('[aria-invalid="true"]');$('stats').textContent='전체 '+weeklyDraft.length+'주 · 휴회 '+weeklyDraft.filter(r=>r.status==='off').length+'주'}
function refreshWeeklyTerms(preferred){const select=$('weeklyTerm'),prev=preferred??select.value,terms=[...new Set(weeklyDraft.map(r=>termOf(r.date)))].sort().reverse();select.replaceChildren();const all=el('option','','전체 학기');all.value='';select.append(all);for(const t of terms){const op=el('option','',termLabel(t));op.value=t;select.append(op)}select.value=terms.includes(prev)?prev:''}
function weeklyName(p){return typeof p==='string'?p:p?.ko||p?.en||''}
function resolveWeeklyName(value){const v=value.trim();if(!v)return {ko:'',en:''};const key=weeklyNameKey(v),matches=weeklyPeople.filter(p=>[p.label,p.ko,p.en].some(n=>weeklyNameKey(n)===key));return matches.length===1?{ko:matches[0].ko||matches[0].en,en:matches[0].en||matches[0].ko}:null}

function weeklyNameKey(v){return String(v||'').normalize('NFKC').toLowerCase().replace(/[\s.\-‐‑–—·'’]+/g,'')}
function weeklyAliases(p){return [...new Set((typeof p==='string'?[p]:[p?.ko,p?.en]).map(weeklyNameKey).filter(Boolean))]}
function sameWeeklyPerson(a,b){const keys=weeklyAliases(a);return keys.length>0&&weeklyAliases(b).some(k=>keys.includes(k))}
function duplicateWeeklySlot(row,slot,person){return weeklySlots.find(k=>k!==slot&&sameWeeklyPerson(row[k],person))}
function duplicateWeeklyRow(row){return row.status!=='off'&&weeklySlots.some(k=>duplicateWeeklySlot(row,k,row[k]))}
function unregisteredWeeklySlot(row){return row.status!=='off'&&row.date>=todaySeoul()&&weeklySlots.find(k=>weeklyName(row[k])&&!weeklyPeople.some(p=>sameWeeklyPerson(p,row[k])))}

function loadWeekly(preferred){lastPreviewEdit=null;if(!records)return;weeklyDraft=JSON.parse(JSON.stringify(records.seminars)).sort((a,b)=>a.date.localeCompare(b.date));weeklyBaseline=JSON.stringify(weeklyDraft);weeklyPeople=['research-professor','postdoc','student','researcher'].flatMap(k=>records.members[k]||[]).filter(p=>p.ko||p.en).map(p=>({ko:p.ko||p.en,en:p.en||p.ko,label:p.ko&&p.en&&p.ko!==p.en?p.ko+' / '+p.en:p.ko||p.en}));const datalist=$('weeklyMembers');datalist.replaceChildren(...weeklyPeople.map(p=>{const o=el('option');o.value=p.label;return o}));const today=new Date(todaySeoul()+'T00:00:00Z');today.setUTCDate(today.getUTCDate()+(8-today.getUTCDay())%7);$('weeklyFrom').value=dayISO(today);const end=new Date(today);end.setUTCDate(end.getUTCDate()+49);$('weeklyTo').value=dayISO(end);const active=termOf(todaySeoul());refreshWeeklyTerms(preferred??'');renderWeekly()}

function blankWeekly(date){return {id:'weekly-'+date,date,research1:{ko:'',en:''},research2:{ko:'',en:''},journal:{ko:'',en:''},status:'scheduled'}}
function nextMonday(date){const d=new Date(date+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+7);return dayISO(d)}
function weeklyPayload(r){return Object.fromEntries(weeklySlots.map(k=>[k,r[k]||{ko:'',en:''}]))}
function hasWeeklyPayload(r){return weeklySlots.some(k=>!!weeklyName(r[k]))}
function changeWeeklyStatus(rows,date,status,today){
 const out=JSON.parse(JSON.stringify(rows)).sort((a,b)=>a.date.localeCompare(b.date)),row=out.find(r=>r.date===date);
 if(!row||row.status===status)return out;
 if(date<today){row.status=status;return out}
 const byDate=new Map(out.map(r=>[r.date,r])),future=out.filter(r=>r.date>=date&&r.status!=='off');
 const payloads=future.map(weeklyPayload);
 row.status=status;
 // All existing non-holiday dates from this week onward remain available;
 // a missing Monday is inserted if necessary to keep the weekly rotation.
 const end=out.at(-1).date;let i=0;
 for(let day=date;day<=end||i<payloads.length;day=nextMonday(day)){
  let target=byDate.get(day);
  if(target?.status==='off'){if(day===date)Object.assign(target,weeklyPayload(blankWeekly(day)));continue}
  if(!target&&i>=payloads.length)continue;
  if(!target){target=blankWeekly(day);target.autoExtended=true;byDate.set(day,target);out.push(target)}
  Object.assign(target,i<payloads.length?payloads[i++]:weeklyPayload(blankWeekly(day)));
 }
 // When a holiday is restored, discard only trailing automatically added
 // empty slots; never remove explicitly registered weeks.
 if(status==='scheduled'){
  out.sort((a,b)=>a.date.localeCompare(b.date));
  while(out.length){const tail=out.at(-1);if(tail.date<=date||tail.status==='off'||!tail.autoExtended||hasWeeklyPayload(tail))break;out.pop()}
 }
 return out.sort((a,b)=>a.date.localeCompare(b.date));
}
function setWeeklyStatus(r,status){
 if(busy||r.status===status)return;
 const past=r.date<todaySeoul();
 if(!confirm(past?'지난 일정의 상태만 변경할까요? 이미 지난 발표 순서는 이동하지 않습니다.':status==='off'?'휴회로 변경하고 이후 발표 순서를 한 주씩 순연할까요? 기존 휴회일은 건너뜁니다.':'휴회를 해제하고 이후 발표 순서를 앞당길까요?')){renderWeekly();return}
 weeklyDraft=changeWeeklyStatus(weeklyDraft,r.date,status,todaySeoul());refreshWeeklyTerms($('weeklyTerm').value);renderWeekly();
 notify(past?'지난 일정 상태 변경.':status==='off'?'발표 순서를 순연했습니다.':'휴회 해제 및 발표 순서 복원.','success');
}

function renderWeekly(){const body=$('weeklyRows'),term=$('weeklyTerm').value;body.replaceChildren();const rows=weeklyDraft.filter(r=>!term||termOf(r.date)===term);$('weeklyEmpty').hidden=!!rows.length;for(const r of rows){const tr=el('tr',r.status==='off'?'weekly-off':'');tr.dataset.previewEditTarget='seminars:'+r.date;tr.editorLocationRow=r;const td=el('td','weekly-date',r.date);tr.append(td);const inputs=[];for(const slot of weeklySlots){const cell=el('td',slot==='journal'?'weekly-journal-cell':'weekly-research-cell'),input=el('input');input.type='text';input.setAttribute('list','weeklyMembers');input.setAttribute('aria-label',r.date+' '+({research1:'연구발표 1',research2:'연구발표 2',journal:'논문소개'}[slot]));input.placeholder='발표자';input.value=weeklyName(r[slot]);input.disabled=r.status==='off';input.addEventListener('input',()=>{const candidate=resolveWeeklyName(input.value);if(!candidate){input.setCustomValidity('현재 구성원 목록에서 발표자를 선택하세요.');input.setAttribute('aria-invalid','true');weeklyUpdate();return}const duplicate=duplicateWeeklySlot(r,slot,candidate);if(duplicate){input.setCustomValidity('같은 주에 동일한 발표자를 중복 지정할 수 없습니다.');input.setAttribute('aria-invalid','true');weeklyUpdate();return}input.setCustomValidity('');input.removeAttribute('aria-invalid');r[slot]=candidate;weeklyUpdate()});input.addEventListener('change',()=>{const candidate=resolveWeeklyName(input.value);if(!candidate){notify('현재 구성원 목록에 없는 이름이거나 이름이 중복됩니다. 목록에서 선택하세요. 기존 값으로 복원합니다.','error')}else if(duplicateWeeklySlot(r,slot,candidate)){notify('같은 주에 동일한 발표자를 중복 지정할 수 없습니다. 기존 값으로 복원합니다.','error')}else{r[slot]=candidate}input.value=weeklyName(r[slot]);input.setCustomValidity('');input.removeAttribute('aria-invalid');weeklyUpdate()});inputs.push(input);cell.append(input);tr.append(cell)}const statusCell=el('td'),status=el('select');status.setAttribute('aria-label',r.date+' 상태');for(const [v,label] of [['scheduled','정상'],['off','휴회']]){const o=el('option','',label);o.value=v;status.append(o)}status.value=r.status==='off'?'off':'scheduled';status.addEventListener('change',()=>setWeeklyStatus(r,status.value));statusCell.append(status);const removeCell=el('td'),remove=el('button','','삭제');remove.type='button';remove.className='danger';remove.addEventListener('click',()=>{if(r.status==='off'){if(!confirm('이 주의 휴회 일정을 삭제할까요? 이미 이월된 발표 순서는 변경하지 않습니다.'))return}else if(hasWeeklyPayload(r)&&!confirm('이 주의 발표조를 삭제할까요? 이후 순서는 변경하지 않습니다.'))return;weeklyDraft=weeklyDraft.filter(x=>x!==r);refreshWeeklyTerms();renderWeekly()});removeCell.append(remove);tr.append(statusCell,removeCell);body.append(tr)}weeklyUpdate()}
function generateWeekly(){if(busy||!records)return;const from=$('weeklyFrom').value,to=$('weeklyTo').value;if(!validNewsDate(from)||!validNewsDate(to)||from.length!==10||to.length!==10||from>to){notify('시작일과 종료일을 확인하세요.','error');return}const first=new Date(from+'T00:00:00Z'),last=new Date(to+'T00:00:00Z');if(last-first>366*86400000){notify('한 번에 최대 1년 범위까지 생성할 수 있습니다.','error');return}const existing=new Set(weeklyDraft.map(r=>r.date));first.setUTCDate(first.getUTCDate()+(8-first.getUTCDay())%7);let n=0,lastTerm='';for(let day=first;day<=last;day.setUTCDate(day.getUTCDate()+7)){const date=dayISO(day);if(existing.has(date))continue;weeklyDraft.push(blankWeekly(date));lastTerm=termOf(date);n++}weeklyDraft.sort((a,b)=>a.date.localeCompare(b.date));refreshWeeklyTerms('');renderWeekly();notify(n?n+'주 일정 추가. 발표자를 지정한 뒤 저장하세요.':'추가할 월요일이 없습니다.',n?'success':'')}
async function saveWeekly(preparation=null){const {prep,report}=savePreparationContext(preparation);if(busy||module!=='seminars'||!weeklyChanged())return;if(weeklyDraft.some(r=>!monday(r.date))||new Set(weeklyDraft.map(r=>r.date)).size!==weeklyDraft.length){report('월요일 날짜 및 중복 여부를 확인하세요.','error');return}const duplicated=weeklyDraft.find(duplicateWeeklyRow);if(duplicated){report(duplicated.date+' · 한 주에 동일한 발표자를 중복 지정할 수 없습니다.','error');return}const invalid=weeklyDraft.find(unregisteredWeeklySlot);if(invalid){report(invalid.date+' · 현재 구성원에 등록되지 않은 발표자를 수정하세요.','error');return}if($('weeklyRows').querySelector('[aria-invalid="true"]')){report('발표자 입력값을 확인하세요.','error');return}if(!prep&&!confirm('변경된 세미나 일정표를 공개 홈페이지에 반영할까요?'))return;const preferred=$('weeklyTerm').value;if(!prep){publishBegin();publishJob.writing=true;setBusy(true);}let commit='';try{const latest=prep?prep.latest:await readLatest();assertAdminWriteScope(latest);const next=latest.data;next.seminars=JSON.parse(JSON.stringify(weeklyDraft));if(recordPreparedSave(prep,latest.data))return;commit=await commitData(next,latest,'Update weekly seminar schedule',null);install(await readLatest());setBusy(false);loadWeekly(preferred);report('세미나 일정 저장 완료.','success',commit)}catch(e){report(e.message,'error',commit)}finally{if(!prep)setBusy(false);weeklyUpdate()}}
$('weeklyGenerate').addEventListener('click',generateWeekly);$('weeklyTerm').addEventListener('change',renderWeekly);$('weeklyReset').addEventListener('click',()=>{if(discardOK())loadWeekly($('weeklyTerm').value)});$('weeklySave').addEventListener('click',saveWeekly);

