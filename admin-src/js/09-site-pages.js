let sitePageDraft=null,sitePageBaseline=null,sitePageImages=new Map(),siteFieldCounter=0;
function isSitePage(k){return ['introduction','research','facilities'].includes(k)}
function siteImageOK(s){return typeof s==='string'&&(!s||/^(?:covers\/)?[A-Za-z0-9_.-]+\.(?:png|jpe?g|webp)$/i.test(s))}
function validateSitePages(p){
 const validText=(o,keys)=>o&&keys.every(k=>typeof o[k]==='string'&&o[k].trim().length>0),validIntro=o=>validText(o,['en','ko','bodyEn','bodyKo']);
 if(!p||!validText(p.introduction?.lead,['en','ko'])||!Array.isArray(p.introduction.sections)||p.introduction.sections.some(r=>!validIntro(r)||(r.cards!==undefined&&(!Array.isArray(r.cards)||r.cards.some(c=>!validIntro(c))))))throw Error('연구실 소개의 한영 제목 및 본문을 확인하세요.');
 if(!validText(p.research?.overview,['en','ko'])||!Array.isArray(p.research.fields)||p.research.fields.some(r=>!validText(r,['en','ko','enText','koText'])||!siteImageOK(r.img)))throw Error('연구 분야의 한영 제목, 설명 및 이미지 경로를 확인하세요.');
 if(p.introduction.banner!==undefined&&(!siteImageOK(p.introduction.banner.img)||!['creditEn','creditKo'].every(k=>typeof (p.introduction.banner[k]??'')==='string')))throw Error('연구실 소개 배너의 이미지 및 출처를 확인하세요.');
 if(p.introduction.program!==undefined&&!validText(p.introduction.program,['name','period','en','ko','bodyEn','bodyKo']))throw Error('리더연구단 소개의 필수 문구를 확인하세요.');
 const leader=p.research.leader;if(leader!==undefined&&(!validText(leader.overview,['en','ko'])||!Array.isArray(leader.fields)||leader.fields.some(r=>!validText(r,['en','ko','enText','koText'])||!siteImageOK(r.img))))throw Error('리더연구과제의 한영 제목, 설명 및 이미지 경로를 확인하세요.');
 for(const row of [...p.research.fields,...(leader?.fields||[])]){if(row.overviewImg!==undefined&&!siteImageOK(row.overviewImg))throw Error('개요 전용 이미지 경로를 확인하세요.');if(row.detailSections!==undefined&&(!Array.isArray(row.detailSections)||row.detailSections.some(v=>!validIntro(v)||!Array.isArray(v.paperNums)||v.paperNums.some(n=>!Number.isSafeInteger(n)||n<1)||new Set(v.paperNums).size!==v.paperNums.length)))throw Error('연구 상세 소주제의 한영 제목·본문 및 논문 번호를 확인하세요.');}
 const ap=p.research.approach;if(ap!==undefined&&(!validText(ap,['en','ko'])||!['foundation','outcome','analysis'].every(k=>validText(ap[k],['en','ko']))||!Array.isArray(ap.strategies)||ap.strategies.length!==4||ap.strategies.some(x=>!validText(x,['en','ko']))||!Array.isArray(ap.applications)||ap.applications.length!==2||ap.applications.some(x=>!validText(x,['en','ko']))))throw Error('연구 체계의 한영 문구를 확인하세요.');
 const f=p.facilities;
 if(!f||!Array.isArray(f.equipment)||!Array.isArray(f.categories)||f.categories.length!==5||f.categories.some(c=>!validText(c,['en','ko'])||!Array.isArray(c.ids))||f.equipment.some(r=>!validText(r,['en','ko'])||!Number.isSafeInteger(r.id)||r.id<1||!Array.isArray(r.spec)||r.spec.some(x=>typeof x!=='string')||!siteImageOK(r.img)))throw Error('연구 시설의 장비명, 분류 및 사진 정보를 확인하세요.');
 const ids=f.equipment.map(r=>r.id),ordered=f.categories.flatMap(c=>c.ids);
 if(new Set(ids).size!==ids.length||ordered.length!==ids.length||new Set(ordered).size!==ordered.length||ordered.some(id=>!ids.includes(id)))throw Error('장비 분류 또는 번호가 중복되거나 누락되었습니다.');
 return p;
}
const labFrameworkCatalog=[['research.framework','상단 소제목','Research Framework','연구 체계'],['research.frameworkTitle','도식 제목','Materials Design, Applications & Mechanistic Understanding','소재 설계·응용·메커니즘 규명'],['research.frameworkDesign','상단 역할','MATERIALS DESIGN','소재 설계'],['research.frameworkAnalysis','하단 역할','MECHANISTIC UNDERSTANDING','메커니즘 규명']];
const researchOverviewCatalog=[['research.areas','주요 연구 분야 제목','Research Areas','주요 연구 분야'],['research.leaderThemes','주요 연구 주제 제목','Research Themes','주요 연구 주제']];
const researchContentLabelCatalog=[...labFrameworkCatalog,...researchOverviewCatalog];
function labFrameworkLabels(saved={}){return Object.fromEntries(researchContentLabelCatalog.map(([key,,en,ko])=>[key,{en:typeof saved?.[key]?.en==='string'&&saved[key].en.trim()?saved[key].en:en,ko:typeof saved?.[key]?.ko==='string'&&saved[key].ko.trim()?saved[key].ko:ko}]))}
const labFrameworkRoles=[['materials','Functional Nanomaterials','기능성 나노소재'],['storage','Energy Storage','에너지 저장 소재'],['photo','Photocatalysis','광촉매 소재'],['electro','Electrocatalysis','전기화학 촉매 소재'],['analysis','Advanced Characterization','첨단 소재 분석']];
function labFrameworkRows(){return labFrameworkRoles.map(([role,en,ko])=>({role,row:sitePageDraft.fields.find(f=>f.frameworkRole===role||(!f.frameworkRole&&(f.en===en||f.ko===ko)))}))}
function renderLabFrameworkAdmin(root){
 const x=siteDetails(root,'연구실 연구 체계 · 도식');bindVisualTarget(x.d,'research:general:framework');
 x.inner.append(el('p','hint','도식의 제목과 역할 문구를 편집합니다. 다섯 연구 분야 이름은 아래 연구 분야의 원본 제목과 자동 연동됩니다.'));
 const g=siteFields(x.inner);for(const [key,label] of labFrameworkCatalog){const row=sitePageDraft._frameworkLabels[key];for(const [lang,name] of [['ko','한글'],['en','영문']]){const input=siteInput(g,label+' ('+name+')',row[lang],v=>{row[lang]=v});input.dataset.adminRequired='1'}}
 const linked=el('section','home-feature-source');linked.append(el('h4','','연구 분야 이름 · 자동 연동'));x.inner.append(linked);
 for(const {role,row} of labFrameworkRows()){const line=el('div','home-config-row');if(!row){line.append(el('strong','','연결된 연구 분야 없음 · '+role));linked.append(line);continue}
 const label=el('strong','',''),update=()=>{label.textContent=plainInline(row.ko||row.en)+' / '+plainInline(row.en||row.ko)};update();linked.addEventListener('anml-refresh-framework',update);
 line.append(label,siteButton('연구 분야 제목 편집',()=>{const i=sitePageDraft.fields.indexOf(row),key='research:general:topic:'+(row.topicId||row.frameworkRole||'field-'+(i+1))+':list';const target=[...root.querySelectorAll('[data-visual-target]')].find(n=>n.dataset.visualTarget===key);if(target)openVisualAdminNode(target)}));linked.append(line)}
}
function sitePageChanged(){return sitePageBaseline!==null&&JSON.stringify(sitePageDraft)!==sitePageBaseline}
function clearSitePage(){lastPreviewEdit=null;$('researchEditorLocation').hidden=true;researchLocationTarget=null;sitePageDraft=null;sitePageBaseline=null;sitePageImages.clear();$('sitePageFields').replaceChildren();$('siteFacilityQuery').value='';$('siteFacilityCategory').replaceChildren()}
function loadSitePage(){lastPreviewEdit=null;if(!records)return;if(!records.professor.sitePages){notify('연구실 정보 데이터가 없습니다.','error');return}$('sitePageFields').replaceChildren();sitePageDraft=JSON.parse(JSON.stringify(records.professor.sitePages[module]));if(module==='research')sitePageDraft._frameworkLabels=labFrameworkLabels(records.professor.siteLabels);sitePageBaseline=JSON.stringify(sitePageDraft);sitePageImages.clear();$('sitePageHeading').textContent=moduleNames[module];$('sitePageHint').textContent=module==='introduction'?'한영 대표 문구, 소개 문단 및 하위 카드를 편집합니다.':module==='research'?'한영 요약·상세 설명, 상세 소주제 및 관련 논문, 연구 이미지와 출처를 편집합니다. 논문은 기존 논문 목록과 연결됩니다.':'장비명, 모델 및 사양, 사진, 분류를 편집합니다. 기존 5개 분류를 유지합니다.';$('siteFacilityTools').hidden=module!=='facilities';if(module==='facilities'){const sel=$('siteFacilityCategory');sel.replaceChildren();const all=el('option','','전체 분류');all.value='';sel.append(all);sitePageDraft.categories.forEach((c,i)=>{const o=el('option','',c.ko);o.value=String(i);sel.append(o)});$('siteFacilityQuery').value=''}renderSitePage()}
function sitePageStatus(){if(!isSitePage(module)||!sitePageDraft)return;$('sitePageDirty').textContent=sitePageChanged()?'저장되지 않은 변경사항':'';$('sitePageSave').disabled=busy||!sitePageChanged();$('stats').textContent=module==='introduction'?'소개 문단 '+sitePageDraft.sections.length+'개':module==='research'?'연구 분야 '+sitePageDraft.fields.length+'개':'장비 '+sitePageDraft.equipment.length+'개'}
function siteButton(label,fn,disabled=false){const b=el('button','',label);b.type='button';b.disabled=disabled;b.addEventListener('click',()=>{if(!busy)fn()});return b}
function siteFields(parent){const g=el('div','site-page-field-grid');if(!parent.closest('[data-admin-role="edit"],.admin-form-group,.pi-entry'))g.dataset.adminRole='edit';parent.append(g);return g}
function siteInput(g,label,value,set,area=false,full=false){const wrap=el('div',full?'full':'');const id='siteField-'+(++siteFieldCounter);const lab=el('label','',label);lab.htmlFor=id;const input=el(area?'textarea':'input');input.id=id;if(area)input.rows=5;else input.type='text';input.value=value??'';if(/^(제목|본문|소개|장비명|연구단 명칭|연구 기간|사업명|과제 주제|기반 전략|세부 전략|연구 목표|응용 분야|분석 전략)/.test(label)&&!label.includes('선택'))input.dataset.adminRequired='1';input.addEventListener('input',()=>{set(input.value);sitePageStatus()});wrap.append(lab,input);g.append(wrap);if(!/URL|파일 경로|연구 기간/.test(label))attachInlineEditor(input,area);return input}
function sitePair(parent,row,bodyEn,bodyKo){const g=siteFields(parent);siteInput(g,'제목 (한글)',row.ko,v=>row.ko=v);siteInput(g,'제목 (영문)',row.en,v=>row.en=v);if(bodyEn){siteInput(g,'본문 (한글)',row[bodyKo],v=>row[bodyKo]=v,true,true);siteInput(g,'본문 (영문)',row[bodyEn],v=>row[bodyEn]=v,true,true)}}
// Shared semantic panels: content editing, options, source and preview.
function adminRolePanel(parent,role,title,extraClass=''){
 const panel=el('section','admin-role-panel'+(extraClass?' '+extraClass:''));panel.dataset.adminRole=role;
 if(title)panel.append(el('h3','admin-role-heading',title));
 parent.append(panel);return panel;
}
function adminAccordionSummary(label){
 const summary=el('summary'),match=String(label).match(/^(.*?)\s*\((\d+\s*(?:개|건))\)$/);
 summary.append(el('span','admin-accordion-title',match?match[1]:label));
 if(match)summary.append(el('span','admin-accordion-count',match[2]));
 return summary
}
function accordionKey(d){
 const summary=d.querySelector(':scope > summary'),title=summary?.querySelector('.admin-accordion-title')?.textContent||summary?.textContent||'';
 const parent=d.parentElement?.closest('details');
 return (parent?accordionKey(parent)+' / ':'')+title.replace(/\s*\(\d+\s*(?:개|건)\)$/,'')
}
function captureAccordionState(root){return new Set([...root.querySelectorAll('details[open]')].map(accordionKey))}
function restoreAccordionState(root,opened){for(const d of root.querySelectorAll('details'))if(opened.has(accordionKey(d)))d.open=true}
function siteDetails(parent,label,open=false){const d=el('details');d.open=open;d.append(adminAccordionSummary(label));const inner=el('div','site-page-inner');d.append(inner);parent.append(d);return {d,inner}}
function siteOrder(parent,arr,index,redraw,remove){bindAdminReorder(parent.parentElement,arr,index,redraw);const row=el('div','site-page-entry-actions');for(const [label,delta] of [['↑',-1],['↓',1]])row.append(siteButton(label,()=>{[arr[index],arr[index+delta]]=[arr[index+delta],arr[index]];redraw()},index+delta<0||index+delta>=arr.length));row.append(siteButton('삭제',()=>{if(confirm('이 항목을 삭제할까요?')){if(remove)remove();else arr.splice(index,1);redraw()}}));parent.append(row)}
function siteNewIntro(){return {en:'',ko:'',bodyEn:'',bodyKo:''}}
function sitePhoto(parent,row,kind,onChanged=()=>{},options={}){
 const key=options.key||'img',heading=options.heading||'이미지',fallback=()=>options.fallbackKey?row[options.fallbackKey]||'':'';
 const box=el('div','site-page-photo'),preview=el('img','site-page-img'),link=el('a','','현재 이미지 열기 ↗'),file=el('input');preview.alt='이미지 미리보기';preview.loading='lazy';link.target='_blank';link.rel='noopener noreferrer';file.type='file';file.accept='image/*';file.setAttribute('aria-label','연구실 페이지 이미지 선택');
 const state=el('p','hint'),refresh=()=>{const selected=row[key]||'',path=selected||fallback(),pending=sitePageImages.get(path),safe=siteImageOK(path)&&path,src=pending?.data||(safe?path:'');preview.hidden=!src;if(src)preview.src=previewAsset(src);else preview.removeAttribute('src');link.hidden=!safe||!!pending;if(safe&&!pending)link.href=adminPublicOrigin()+'/'+path;state.textContent=options.fallbackKey?(selected?'개요 전용 이미지 사용 중':path?'상세 페이지 이미지 자동 사용 중':'표시할 이미지 없음'):(selected?'이미지 연결됨':'등록된 이미지 없음');};
 box.append(el('strong','',heading));
 if(options.photoGuide)box.append(el('p','hint',options.photoGuide));
 box.append(state,preview,link,el('p','hint',options.hint||'브라우저에서 읽을 수 있는 래스터 이미지 · 최대 15MB · WebP 자동 변환. 기존 파일은 삭제하지 않습니다.'),file,siteButton(options.fallbackKey?'개요 전용 이미지 해제 · 상세 이미지 사용':'이미지 제거',()=>{row[key]='';onChanged();file.value='';refresh();sitePageStatus()}));parent.append(box);refresh();box.addEventListener('anml-photo-refresh',refresh);
 file.addEventListener('change',async()=>{const f=file.files[0];if(!f||busy)return;setBusy(true);file.setAttribute('aria-busy','true');file.parentElement.querySelector('.site-photo-status')?.remove();const status=el('p','hint site-photo-status','WebP 변환 중… '+f.name);status.setAttribute('role','status');file.after(status);try{const data=await optimizeUpload(f,kind);const path='covers/'+kind+'-admin-'+crypto.randomUUID()+'.webp';sitePageImages.set(path,{path,data});row[key]=path;onChanged();refresh();status.textContent='WebP 준비 완료 · '+Math.ceil(imageByteLength(data)/1000)+'KB · 저장 버튼을 누르면 업로드됩니다.';notify('WebP 이미지 준비 완료 · '+Math.ceil(imageByteLength(data)/1000)+'KB','success')}catch(e){status.textContent='변환 실패: '+e.message;notify(e.message,'error')}finally{file.removeAttribute('aria-busy');file.value='';setBusy(false);sitePageStatus()}});
}
function researchTopicKey(tab,row,i){return 'research:'+tab+':topic:'+(row.topicId||row.frameworkRole||'field-'+(i+1))}
function researchLinkedTitle(row,i){return String(i+1).padStart(2,'0')+' · '+(plainInline(row.ko||row.en||'').trim()||'신규 연구 분야')}
function refreshResearchTopicLinks(root,row,i,tab){
 const key=researchTopicKey(tab,row,i);
 for(const d of root.querySelectorAll('details[data-visual-target]'))if(d.dataset.visualTarget===key||d.dataset.visualTarget===key+':list'){const h=d.querySelector(':scope > summary > .admin-accordion-title');if(h)h.textContent=researchLinkedTitle(row,i)}
 const linked=[...root.querySelectorAll('[data-research-linked-title]')].find(n=>n.dataset.researchLinkedTitle===key);if(linked)linked.textContent=(plainInline(row.ko||row.en||'').trim()||'제목 미입력')+' / '+(plainInline(row.en||row.ko||'').trim()||'제목 미입력');
 root.querySelector('.home-feature-source')?.dispatchEvent(new Event('anml-refresh-framework'));scheduleResearchLocation()
}
function renderResearchOverviewList(root,arr,tab,openRow){
 const group=siteDetails(root,tab==='leader'?'주요 연구 주제 · 개요 목록':'주요 연구 분야 · 개요 목록');
 bindVisualTarget(group.d,'research:'+tab+':overview-list');
 group.inner.append(el('p','hint','목록 카드의 제목·요약·이미지 및 표시 순서를 관리합니다. 제목은 메뉴, 도식, 상세 페이지에 함께 반영됩니다.'));
 const labelKey=tab==='leader'?'research.leaderThemes':'research.areas',label=sitePageDraft._frameworkLabels[labelKey],g=siteFields(group.inner);
 for(const [lang,name] of [['ko','한글'],['en','영문']])siteInput(g,'제목 · 목록 섹션 ('+name+')',label[lang],v=>label[lang]=v);
 for(const [i,r] of arr.entries()){
  const key=researchTopicKey(tab,r,i),x=siteDetails(group.inner,researchLinkedTitle(r,i),false);x.d.researchRow=r;x.d.dataset.researchTopic=String(i+1).padStart(2,'0');bindVisualTarget(x.d,key+':list');siteOrder(x.inner,arr,i,()=>renderSitePage());
  const fields=siteFields(x.inner);
  for(const [lang,name] of [['ko','한글'],['en','영문']])siteInput(fields,'제목 ('+name+')',r[lang],v=>{if(tab==='general'&&!r.frameworkRole){const role=labFrameworkRoles.find(([,en,ko])=>r.en===en||r.ko===ko);if(role)r.frameworkRole=role[0]}r[lang]=v;refreshResearchTopicLinks(root,r,i,tab)});
  siteInput(fields,'목록 요약 (한글)',r.summaryKo,v=>r.summaryKo=v,true,true);siteInput(fields,'목록 요약 (영문)',r.summaryEn,v=>r.summaryEn=v,true,true);
  sitePhoto(x.inner,r,'research',()=>{},{key:'overviewImg',heading:'개요 전용 이미지 (선택)',fallbackKey:tab==='leader'?'':'img',hint:'개요 목록 전용 · 5:4 또는 4:3의 단순한 모식도 권장 · WebP 자동 변환. '+(tab==='leader'?'미등록 시 이미지 없이 표시합니다. 상세 이미지는 유지됩니다.':'미등록 시 상세 이미지 사용.')});x.inner.lastElementChild.dataset.researchOverviewImage=key;
  x.inner.append(siteButton('상세 페이지 편집 ↗',()=>{const target=[...root.querySelectorAll('[data-visual-target]')].find(n=>n.dataset.visualTarget===key);if(target)openVisualAdminNode(target)}));
 }
 group.inner.append(siteButton('+ 연구 분야 추가',()=>{const r={ko:'',en:'',koText:'',enText:'',img:'',topicId:crypto.randomUUID(),summaryKo:'',summaryEn:'',paperNums:[]};arr.push(r);renderSitePage(r);const key=researchTopicKey(tab,r,arr.length-1)+':list';const target=[...root.querySelectorAll('[data-visual-target]')].find(n=>n.dataset.visualTarget===key);if(target)openVisualAdminNode(target)}));
}
function renderSitePage(openRow=null,openCard=null){
 if(!sitePageDraft)return;const root=$('sitePageFields'),opened=captureAccordionState(root);root.replaceChildren();siteFieldCounter=0;
 if(module==='introduction'){const lead=siteDetails(root,'대표 소개 문구');bindVisualTarget(lead.d,'introduction:lead');sitePair(lead.inner,sitePageDraft.lead);const bannerBlock=siteDetails(root,'소속 기관 사진 배너');bindVisualTarget(bannerBlock.d,'introduction:banner');const banner=sitePageDraft.banner||{img:'',creditEn:'',creditKo:''};sitePhoto(bannerBlock.inner,banner,'facility',()=>{sitePageDraft.banner=banner},{photoGuide:'권장 비율은 5:2 가로형(예시 2,000 × 800px)입니다. 화면 폭에 따라 사진의 위아래나 양옆이 잘릴 수 있습니다. 건물 등 중요한 부분을 중앙에 두고 저장 전 PC와 모바일 미리보기에서 확인하세요.'});const bg=siteFields(bannerBlock.inner);siteInput(bg,'사진 출처 (한글)',banner.creditKo,v=>{banner.creditKo=v;sitePageDraft.banner=banner},false,true);siteInput(bg,'사진 출처 (영문)',banner.creditEn,v=>{banner.creditEn=v;sitePageDraft.banner=banner},false,true);if(sitePageDraft.program){const p=sitePageDraft.program,x=siteDetails(root,'리더연구단 소개'),g=siteFields(x.inner);bindVisualTarget(x.d,'introduction:program');siteInput(g,'연구단 명칭 (영문 공통)',p.name,v=>p.name=v,false,true);siteInput(g,'연구 기간',p.period,v=>p.period=v);siteInput(g,'사업명 (한글)',p.ko,v=>p.ko=v);siteInput(g,'사업명 (영문)',p.en,v=>p.en=v);siteInput(g,'과제 주제 (한글)',p.bodyKo,v=>p.bodyKo=v,true,true);siteInput(g,'과제 주제 (영문)',p.bodyEn,v=>p.bodyEn=v,true,true)}const arr=sitePageDraft.sections;arr.forEach((r,i)=>{const x=siteDetails(root,String(i+1).padStart(2,'0')+' · '+(r.ko||r.en||'신규 문단'),openRow===r);x.d.editorLocationRow=r;bindVisualTarget(x.d,'introduction:section:'+i);siteOrder(x.inner,arr,i,()=>renderSitePage(r));sitePair(x.inner,r,'bodyEn','bodyKo');const cards=r.cards||[];x.inner.append(el('h3','site-page-subhead','하위 설명 카드'));cards.forEach((c,j)=>{const child=siteDetails(x.inner,(j+1)+' · '+(c.ko||c.en||'신규 카드'),openCard===c);child.d.editorLocationRow=c;bindVisualTarget(child.d,'introduction:section:'+i+':card:'+j);siteOrder(child.inner,cards,j,()=>renderSitePage(r,c));sitePair(child.inner,c,'bodyEn','bodyKo')});x.inner.append(siteButton('+ 하위 카드 추가',()=>{if(!r.cards)r.cards=[];const c=siteNewIntro();r.cards.push(c);renderSitePage(r,c)}))});root.append(siteButton('+ 소개 문단 추가',()=>{const r=siteNewIntro();arr.push(r);renderSitePage(r)}))}
 else if(module==='research'){
 const heading=label=>{const h=el('h3','site-page-subhead',label);h.dataset.researchGroup=label.replace(/ 탭$/,'');root.append(h)};
 const overview=(parent,data,label)=>{const x=siteDetails(parent,label);bindVisualTarget(x.d,'research:'+(data===sitePageDraft.leader?.overview?'leader':'general')+':overview');const g=siteFields(x.inner);siteInput(g,'소개 (한글)',data.ko,v=>data.ko=v,true,true);siteInput(g,'소개 (영문)',data.en,v=>data.en=v,true,true)};
 const fields=(parent,arr,label)=>{const tab=arr===sitePageDraft.leader?.fields?'leader':'general',group=siteDetails(parent,'상세 페이지 편집 · '+(tab==='leader'?'리더연구과제':'연구실 연구 분야'),!!openRow&&arr.includes(openRow));group.inner.append(el('p','hint','상세 본문, 소주제, 관련 논문, 상세 이미지를 편집합니다. 공통 제목과 목록 요약은 위 개요 목록에서 관리합니다.'));arr.forEach((r,i)=>{const x=siteDetails(group.inner,researchLinkedTitle(r,i),openRow===r);x.d.dataset.researchTopic=String(i+1).padStart(2,'0');x.d.researchRow=r;const visualKey=researchTopicKey(tab,r,i);bindVisualTarget(x.d,visualKey);const linked=el('section','home-feature-source');linked.append(el('h4','','공통 제목 · 개요 목록 연동'));const title=el('p','', (plainInline(r.ko||r.en||'').trim()||'제목 미입력')+' / '+(plainInline(r.en||r.ko||'').trim()||'제목 미입력'));title.dataset.researchLinkedTitle=visualKey;linked.append(title,siteButton('개요 목록 제목 편집 ↗',()=>{const target=[...root.querySelectorAll('[data-visual-target]')].find(n=>n.dataset.visualTarget===visualKey+':list');if(target)openVisualAdminNode(target)}));x.inner.append(linked);const detailFields=siteFields(x.inner);siteInput(detailFields,'본문 (한글)',r.koText,v=>r.koText=v,true,true);siteInput(detailFields,'본문 (영문)',r.enText,v=>r.enText=v,true,true);const available=(records.publications||[]).filter(p=>['published','in press'].includes(p.status));function paperPicker(parent,row,label){const panel=adminRolePanel(parent,'options',label);const pubArea=el('div');panel.append(pubArea);function drawPapers(){pubArea.replaceChildren();const ids=Array.isArray(row.paperNums)?row.paperNums:[];for(const n of ids){const p=available.find(p=>p.num===n),line=el('div','maintenance-action');line.append(el('span','',p?('#'+p.num+' · '+p.title+' · '+p.journal+' ('+p.year+')'):'#'+n+' · 논문 목록에서 찾을 수 없음'),siteButton('제거',()=>{row.paperNums=ids.filter(v=>v!==n);drawPapers();sitePageStatus()}));pubArea.append(line)}const search=el('input');search.type='search';search.placeholder='논문 제목·번호·저널 검색';const choices=el('select');const add=siteButton('논문 추가',()=>{const n=Number(choices.value);if(!available.some(p=>p.num===n)||ids.includes(n))return;row.paperNums=[...ids,n];drawPapers();sitePageStatus()});function filter(){const q=search.value.trim().toLowerCase();choices.replaceChildren();const matches=available.filter(p=>!ids.includes(p.num)&&[p.num,p.title,p.journal,p.year].join(' ').toLowerCase().includes(q)).sort((a,b)=>b.num-a.num).slice(0,80);for(const p of matches){const o=el('option','','#'+p.num+' · '+p.title+' ('+p.year+')');o.value=String(p.num);choices.append(o)}add.disabled=!matches.length}search.addEventListener('input',filter);pubArea.append(search,choices,add,el('p','hint','제목·저널·권·페이지·연도·원문 링크는 논문 목록에서 자동으로 가져옵니다.'));filter()}drawPapers()}const parts=Array.isArray(r.detailSections)?r.detailSections:[];x.inner.append(el('h3','site-page-subhead','상세 소개 소주제'));for(const [j,v] of parts.entries()){const detail=siteDetails(x.inner,String(i+1).padStart(2,'0')+'-'+String(j+1).padStart(2,'0')+' · '+(v.ko||v.en||'신규 소주제'),openCard===v);detail.d.dataset.researchSubtopic=String(i+1).padStart(2,'0')+'-'+String(j+1).padStart(2,'0');detail.d.researchRow=v;bindVisualTarget(detail.d,visualKey+':sub:'+j);siteOrder(detail.inner,parts,j,()=>renderSitePage(r,v));sitePair(detail.inner,v,'bodyEn','bodyKo');paperPicker(detail.inner,v,'이 소주제의 관련 논문')}x.inner.append(siteButton('+ 상세 소주제 추가',()=>{if(!Array.isArray(r.detailSections))r.detailSections=[];const v={en:'',ko:'',bodyEn:'',bodyKo:'',paperNums:[]};r.detailSections.push(v);renderSitePage(r,v)}));paperPicker(x.inner,r,parts.length?'추가 대표 논문 (선택)':'대표 논문');const imageGroup=el('section','admin-form-group');imageGroup.append(el('h3','','상세 페이지 이미지 설정'));x.inner.append(imageGroup);
 const updateOverview=()=>{const photo=[...root.querySelectorAll('[data-research-overview-image]')].find(n=>n.dataset.researchOverviewImage===visualKey);photo?.dispatchEvent(new Event('anml-photo-refresh'))};
 sitePhoto(imageGroup,r,'research',updateOverview,{heading:'상세 페이지 이미지'});
 const credits=siteFields(x.inner);siteInput(credits,'상세 이미지 출처 (한글, 선택)',r.figureCreditKo,v=>r.figureCreditKo=v,false,true);siteInput(credits,'상세 이미지 출처 (영문, 선택)',r.figureCreditEn,v=>r.figureCreditEn=v,false,true)})};
 heading('연구실 연구 분야 탭');overview(root,sitePageDraft.overview,'연구실 연구 분야 소개 문구');renderLabFrameworkAdmin(root);renderResearchOverviewList(root,sitePageDraft.fields,'general',openRow);fields(root,sitePageDraft.fields,'연구 분야');
 if(sitePageDraft.leader){heading('리더연구과제 탭');overview(root,sitePageDraft.leader.overview,'리더연구과제 소개 문구');
 if(sitePageDraft.approach){const p=sitePageDraft.approach,x=siteDetails(root,'리더연구과제 연구 체계');bindVisualTarget(x.d,'research:leader:framework');sitePair(x.inner,p);for(const [label,row] of [['기반 전략',p.foundation],...p.strategies.map((v,i)=>['세부 전략 '+(i+1),v]),['연구 목표',p.outcome],...p.applications.map((v,i)=>['응용 분야 '+(i+1),v]),['분석 전략',p.analysis]]){const g=siteFields(x.inner);siteInput(g,label+' (한글)',row.ko,v=>row.ko=v);siteInput(g,label+' (영문)',row.en,v=>row.en=v)}}
 renderResearchOverviewList(root,sitePageDraft.leader.fields,'leader',openRow);fields(root,sitePageDraft.leader.fields,'리더과제 연구 분야')}

 }
 else if(module==='facilities'){const f=sitePageDraft,q=normalize($('siteFacilityQuery').value),selected=$('siteFacilityCategory').value;let shown=0;for(const [i,c] of f.categories.entries()){if(selected!==''&&Number(selected)!==i)continue;const category=siteDetails(root,c.ko+' ('+c.ids.length+'개)'),group=category.inner;category.d.classList.add('site-facility-group');bindVisualTarget(category.d,'facilities:category:'+i);for(const [j,id] of c.ids.entries()){const r=f.equipment.find(e=>e.id===id);if(!r||(q&&!normalize([r.ko,r.en,...r.spec].join(' ')).includes(q)&&r!==openRow))continue;shown++;if(r===openRow)category.d.open=true;const x=siteDetails(group,(r.ko||r.en||'신규 장비')+(r.spec.length?' · '+r.spec[0]:''),r===openRow);x.d.editorLocationRow=r;bindVisualTarget(x.d,'facilities:item:'+r.id);siteOrder(x.inner,c.ids,j,()=>renderSitePage(r),()=>{c.ids.splice(j,1);f.equipment.splice(f.equipment.indexOf(r),1)});const g=siteFields(x.inner);siteInput(g,'장비명 (한글)',r.ko,v=>r.ko=v);siteInput(g,'장비명 (영문)',r.en,v=>r.en=v);siteInput(g,'모델 및 사양 (한 줄에 한 항목)',r.spec.join('\n'),v=>r.spec=v.split(/\r?\n/),true,true);const wrap=el('div','full'),lab=el('label','','장비 분류'),sel=el('select');lab.append(sel);f.categories.forEach((cat,k)=>{const op=el('option','',cat.ko);op.value=String(k);sel.append(op)});sel.value=String(i);sel.addEventListener('change',()=>{c.ids.splice(c.ids.indexOf(id),1);f.categories[Number(sel.value)].ids.push(id);$('siteFacilityCategory').value=sel.value;renderSitePage(r)});wrap.append(lab);g.append(wrap);sitePhoto(x.inner,r,'facility')}}if(!shown)root.append(el('p','hint','표시할 장비가 없습니다.'))}
 restoreAccordionState(root,opened);sitePageStatus();syncEditorLocation()
}
let researchLocationTarget=null,researchLocationFrame=0;
const editorLocationRoots={research:'sitePageFields',introduction:'sitePageFields',facilities:'sitePageFields',labels:'labelsFields',home:'homeFields',professor:'piSections',lectures:'lectureGroups'};
const recordLocationRoots={paper:['paperLayout','editor'],archive:['archiveLayout','archiveEditor'],news:['extraLayout','extraEditor'],members:['extraLayout','extraEditor'],alumni:['extraLayout','extraEditor'],gallery:['boardLayout','boardEditor'],seminars:['weeklyLayout','weeklyRows']};
function recordLocation(){
 const nodes=recordLocationRoots[module];if(!nodes)return null;
 const root=$(nodes[0]),editor=$(nodes[1]);
 const ready=editor&&!editor.hidden&&!editor.closest('[hidden]');
 const val=id=>$(id)?.value?.trim()||'';
 let current='편집할 항목을 선택하세요',target=root,key='';
 const parent=({paper:'연구 실적 / 논문',archive:'연구 실적 / '+archiveNames[archiveKind],members:'구성원 / '+(memberLabels[selectedMemberPublicCategory()]||'현재 구성원'),alumni:'구성원 / 졸업생',gallery:'게시판 / 갤러리',news:'게시판 / 공지 및 소식',seminars:'게시판 / 세미나 일정'})[module];
 if(module==='seminars'){
  target=editor;
  current=($('weeklyTerm').selectedOptions[0]?.textContent||'전체 학기')+' 일정';
 }else if(ready){
  target=editor;
  if(module==='paper'){current=(selected==='new'?'신규 논문':'논문 #'+selected)+' · '+(titleEditor.textContent.trim()||'제목 미입력');if(typeof selected==='number')key='paper:'+selected}
  else if(module==='archive')current=(archiveId===null?'신규 '+archiveNames[archiveKind]:archiveNames[archiveKind]+' #'+archiveDraft?.num)+' · '+(archiveDraft?.title||'제목 미입력');
  else if(module==='gallery')current=(boardSelected==='new'?'신규 앨범':'앨범')+' · '+(val('boardTitleKo')||val('boardTitleEn')||'제목 미입력');
  else if(module==='news')current=(extraSelected?.index<0?'신규 소식':'소식')+' · '+(val('newsKo')||val('newsEn')||'제목 미입력');
  else current=(extraSelected?.index<0?'신규 구성원':memberLabels[val('memberCategory')]||'구성원')+' · '+(val('memberKo')||val('memberEn')||'이름 미입력');
 }
 const title=module==='archive'?archiveNames[archiveKind]:module==='members'?(memberLabels[selectedMemberPublicCategory()]||'현재 구성원'):module==='news'?(newsCategoryLabels[val('newsCategory')]||'공지 및 소식'):module==='seminars'?current:({paper:'논문',alumni:'졸업생',gallery:'갤러리'})[module]||moduleNames[module];
 return {root,target,parent,current:title,key,detail:module==='seminars'||!ready?'':current};
}
function locationVisualKey(node){
 if(!node?.isConnected||node.closest('[hidden]'))return '';
 const key=node.closest('[data-visual-target]')?.dataset.visualTarget||'';
 return key.startsWith(module+':')?key:'';
}
function locationPublicURL(key=''){
 const u=new URL(actualPublicRoute()),url=new URL(u.pathname+u.search+u.hash,'https://anml21.github.io');
 const p=key.split(':');
 if(p[0]==='professor'){const n={education:1,career:2,awards:3,interests:4,stats:5,personal:6}[p[1]];if(n)url.hash='professor-section-'+n;else if(p[1]==='summary')url.hash=p[2]!==undefined?'professor-summary-'+(Number(p[2])+1):'professor-summary';}
 if(p[0]==='lectures'&&p[1]==='group')url.hash='lecture-'+p[2]+'-'+p[3];
 if(p[0]==='facilities'&&p[1]==='category')url.hash='facility-category-'+(Number(p[2])+1);
 if(p[0]==='facilities'&&p[1]==='item')url.hash='facility-item-'+p[2];
 return url.href;
}
let contextVisualKey='',contextJumpTarget=null,pointerJumpTarget=null;
function renderEditContext(parent,current,target,key='',detail=''){
 $('researchLocationParent').textContent=parent;$('researchLocationCurrent').textContent=current;$('researchLocationCurrent').title=current;
 researchLocationTarget=target;contextVisualKey=key;contextJumpTarget=target;
 const jump=$('researchLocationJump'),section=target?.tagName==='DETAILS';
 const jumpLabel=section?'분류 처음으로 ↑':'편집 처음으로 ↑';jump.querySelector('.admin-wide-label').textContent=jumpLabel;jump.setAttribute('aria-label',jumpLabel);
 jump.title=section?'현재 대분류 탭의 시작으로 이동':'현재 편집 영역의 시작으로 이동';
 const scope=$('researchLocationScope');
 scope.textContent=detail?'편집 항목: '+detail:key?'현재 배포된 내용 기준':'공개 목록/페이지 기준 · 미저장 내용 제외';
 scope.title=scope.textContent;
 $('researchLocationJump').disabled=!contextJumpTarget?.isConnected;
 $('researchLocationVisual').hidden=!key||busy;$('researchLocationVisual').disabled=busy;
 $('researchLocationPublic').href=locationPublicURL(key);
 refreshPublicLink();
}
function syncEditorLocation(){
 const bar=$('researchEditorLocation'),root=$(editorLocationRoots[module])||$(recordLocationRoots[module]?.[0]);
 if(!root){bar.hidden=true;researchLocationTarget=null;contextVisualKey='';contextJumpTarget=null;pointerJumpTarget=null;return}
 if(bar.parentElement!==root.parentElement||bar.nextElementSibling!==root)root.parentElement.insertBefore(bar,root);
 bar.hidden=false;scheduleResearchLocation();
}
function scheduleResearchLocation(){
 if(researchLocationFrame)return;
 researchLocationFrame=requestAnimationFrame(()=>{researchLocationFrame=0;updateResearchLocation()});
}
function primaryEditorSections(root){
 return Array.from(root.children).filter(node=>node.tagName==='DETAILS'&&!node.hidden&&node.getBoundingClientRect().height>0);
}
function primaryEditorTitle(node){
 return node.querySelector(':scope > summary > .admin-accordion-title')?.textContent?.trim()||node.querySelector(':scope > summary')?.textContent?.trim()||'편집 분류';
}
function primaryEditorSectionAt(root,line){
 const sections=primaryEditorSections(root);
 if(!sections.length)return null;
 const active=document.activeElement;
 const covering=sections.filter(node=>{const r=node.getBoundingClientRect();return r.top<=line&&r.bottom>=line});
 // Only when parallel top-level sections share the same vertical span (lectures)
 // prefer the active column, then the previous column. Never descend into rows.
 if(covering.length)return covering.find(n=>n.contains(active))||covering.find(n=>n===researchLocationTarget)||covering[0];
 // Keep the previous primary section across gaps; at the top use the first.
 const preceding=sections.filter(n=>n.getBoundingClientRect().top<=line);
 return preceding.length?preceding.reduce((best,n)=>n.getBoundingClientRect().top>best.getBoundingClientRect().top?n:best):sections[0];
}
function updateResearchLocation(){
 const bar=$('researchEditorLocation'),root=$(editorLocationRoots[module]),record=recordLocation();
 if(bar.hidden||$('workspace').hidden){researchLocationTarget=null;contextVisualKey='';contextJumpTarget=null;pointerJumpTarget=null;return}
 if(record){renderEditContext(record.parent,record.current,record.target,record.key,record.detail);return}
 if(!root){researchLocationTarget=null;contextVisualKey='';contextJumpTarget=null;pointerJumpTarget=null;return}
 const line=Math.max(bar.getBoundingClientRect().bottom+12,0);
 const section=primaryEditorSectionAt(root,line);
 let parent=moduleNames[module];
 if(module==='research'&&section){
  for(let n=section.previousElementSibling;n;n=n.previousElementSibling)if(n.dataset.researchGroup){parent+=' / '+n.dataset.researchGroup;break}
 }
 renderEditContext(parent,section?primaryEditorTitle(section):moduleNames[module],section||root,locationVisualKey(section));
}
function scrollToAdminItem(target){
 if(!target?.isConnected)return;
 const bar=$('researchEditorLocation'),hasBar=!bar.hidden&&bar.getBoundingClientRect().height>0;
 const stickyTop=hasBar?Math.max(0,parseFloat(getComputedStyle(bar).top)||0):0;
 const offset=hasBar?stickyTop+bar.getBoundingClientRect().height+10:18;
 window.scrollTo({top:Math.max(0,window.scrollY+target.getBoundingClientRect().top-offset),behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
}
// Capture the destination before clicking moves focus out of the edited row.
$('researchLocationJump').addEventListener('pointerdown',()=>{pointerJumpTarget=contextJumpTarget});
$('researchLocationJump').addEventListener('pointercancel',()=>{pointerJumpTarget=null});
$('researchLocationJump').addEventListener('click',event=>{
 const target=event.detail>0&&pointerJumpTarget?.isConnected?pointerJumpTarget:contextJumpTarget;
 pointerJumpTarget=null;
 if(target?.isConnected&&!target.closest('[hidden]'))scrollToAdminItem(target);
});
$('researchLocationVisual').addEventListener('click',()=>{if(contextVisualKey&&!busy)openVisualEditor(contextVisualKey,false)});
window.addEventListener('scroll',scheduleResearchLocation,{passive:true});
window.addEventListener('resize',scheduleResearchLocation,{passive:true});
$('workspace').addEventListener('toggle',scheduleResearchLocation,true);
$('workspace').addEventListener('input',scheduleResearchLocation);
$('workspace').addEventListener('focusin',scheduleResearchLocation);
if(typeof window.ResizeObserver==='function'){try{const observer=new ResizeObserver(scheduleResearchLocation);for(const id of new Set(Object.values(editorLocationRoots)))observer.observe($(id))}catch{}}
function addSiteFacility(){if(module!=='facilities'||busy||!sitePageDraft)return;const f=sitePageDraft,category=Number($('siteFacilityCategory').value||0),r={id:Math.max(0,...f.equipment.map(x=>x.id))+1,ko:'',en:'',spec:[],img:''};f.equipment.push(r);f.categories[category].ids.push(r.id);$('siteFacilityQuery').value='';$('siteFacilityCategory').value=String(category);renderSitePage(r)}
async function saveSitePage(preparation=null){const {prep,report}=savePreparationContext(preparation);if(busy||!isSitePage(module)||!sitePageChanged())return;const key=module,draft=JSON.parse(JSON.stringify(sitePageDraft)),frameworkLabels=key==='research'?draft._frameworkLabels:null;delete draft._frameworkLabels;if(key==='facilities')for(const r of draft.equipment)r.spec=r.spec.map(x=>x.trim()).filter(Boolean);const all={...records.professor.sitePages,[key]:draft};try{validateSitePages(all);if(frameworkLabels)for(const v of Object.values(frameworkLabels))for(const lang of ['ko','en']){v[lang]=String(v[lang]||'').trim();if(!plainInline(v[lang]).trim()||plainInline(v[lang]).length>240)throw Error('연구 체계의 한영 문구를 확인하세요. (1~240자)')}}catch(e){report(e.message,'error');return}if(!prep&&!confirm('변경 내용을 공개 홈페이지에 반영할까요?'))return;const used=new Set(key==='research'?[...draft.fields,...(draft.leader?.fields||[])].flatMap(r=>[r.img,r.overviewImg]):key==='facilities'?draft.equipment.map(r=>r.img):key==='introduction'?[draft.banner?.img]:[]);const images=[...sitePageImages.values()].filter(img=>used.has(img.path));if(!prep){publishBegin();publishJob.writing=true;setBusy(true);}let commit='';try{const latest=prep?prep.latest:await readLatest();assertAdminWriteScope(latest);latest.data.professor.sitePages[key]=draft;if(frameworkLabels){const original=JSON.parse(sitePageBaseline)._frameworkLabels||{};latest.data.professor.siteLabels={...latest.data.professor.siteLabels};for(const [k,v] of Object.entries(frameworkLabels))if(JSON.stringify(v)!==JSON.stringify(original[k]))latest.data.professor.siteLabels[k]=v}if(recordPreparedSave(prep,latest.data,images))return;commit=await commitData(latest.data,latest,'Update '+key+' page content',images);install(await readLatest());setBusy(false);loadSitePage();report('저장 완료. GitHub Pages 배포 후 반영됩니다.','success',commit)}catch(e){const message=commit?'커밋은 생성됐지만 재조회하지 못했습니다. 최신 데이터를 불러오세요. '+e.message:e.message;report(message,'error',commit)}finally{if(!prep)setBusy(false);sitePageStatus()}}
$('siteFacilityQuery').addEventListener('input',()=>renderSitePage());$('siteFacilityCategory').addEventListener('change',()=>renderSitePage());$('siteFacilityAdd').addEventListener('click',addSiteFacility);$('sitePageReset').addEventListener('click',()=>{if(!busy&&discardOK())loadSitePage()});$('sitePageSave').addEventListener('click',saveSitePage);
