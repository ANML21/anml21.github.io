const homeSectionNames={research:'연구단 및 연구 분야',featured:'대표 연구 성과',updates:'공지·소식 / 최근 논문',impact:'연구 실적 지표',people:'구성원 및 갤러리'};
const homeDefaultOrder=Object.keys(homeSectionNames);
let homeDraft=null,homeBaseline='',homeImages=new Map(),homeGalleryAlbum='',homeGalleryImage='';
const homeNewsKey=r=>String(r.id||r.legacyId||'');
const homePapers=()=>records.publications.filter(p=>['published','in press'].includes(p.status)).sort((a,b)=>b.num-a.num);
const homeNews=()=>records.news.slice().sort((a,b)=>String(b.date).localeCompare(String(a.date)));
const homeAlbums=()=>records.gallery.slice().sort((a,b)=>String(b.date).localeCompare(String(a.date)));
function clearHome(){homeDraft=null;homeBaseline='';homeImages.clear();homeGalleryAlbum='';homeGalleryImage='';$('homeFields').replaceChildren()}
const homeHeroDefaults={"eyebrowEn":"YONSEI UNIVERSITY","eyebrowKo":"연세대학교","titleEn":"Advanced Nano-energy Materials Laboratory 21","titleKo":"나노에너지신소재연구실","introEn":"Our research focuses on the design of functional nanomaterials through precise control of their atomic and electronic structures. By understanding structure–property relationships, we develop advanced materials for energy storage and conversion.","introKo":"원자 및 전자구조의 정밀한 제어를 기반으로 기능성 나노소재를 설계합니다. 소재의 구조–물성 상관관계에 대한 이해를 바탕으로 에너지 저장 및 전환을 위한 차세대 소재를 개발합니다.","taglineEn":"Engineering materials at the atomic scale.","taglineKo":"원자 수준의 구조 제어로 에너지 소재를 설계합니다.","linkEn":"Explore our research","linkKo":"연구 분야 살펴보기","image":"covers/hero-defectronics.webp"},homeResearchDefaults={"kickerEn":"LEADING RESEARCH PROGRAM","kickerKo":"리더연구과제 수행 연구단","title":"Research Institute for Defectronics Energy Materials","titleKo":"디펙트로닉스 에너지소재 연구단","leadEn":"Investigating how lattice defects govern catalytic reactivity and selectivity.","leadKo":"격자결함이 촉매 반응성과 선택성을 결정하는 원리를 탐구합니다.","descriptionEn":"From the design of low-dimensional nanomaterials and the understanding of structure–property relationships to materials for energy storage and conversion.","descriptionKo":"저차원 나노소재의 설계와 구조–물성 상관관계 규명을 기반으로 에너지 저장 및 전환 소재를 개발합니다.","areas":[{"titleEn":"Energy Storage","titleKo":"에너지 저장 소재","descriptionEn":"Electrode and interfacial materials for rechargeable batteries and other electrochemical energy storage systems.","descriptionKo":"이차전지 및 전기화학 에너지 저장 시스템을 위한 전극·계면 소재를 연구합니다."},{"titleEn":"Energy Conversion","titleKo":"에너지 전환 소재","descriptionEn":"Photocatalytic and electrocatalytic materials for sustainable chemical transformations and energy conversion.","descriptionKo":"지속 가능한 화학 반응과 에너지 전환을 위한 광촉매 및 전기화학 촉매 소재를 연구합니다."},{"titleEn":"Functional Nanomaterials","titleKo":"기능성 나노소재","descriptionEn":"Two-dimensional nanosheets, hybrid materials, and structure–property relationships in functional nanostructures.","descriptionKo":"이차원 나노시트, 나노혼성체 및 기능성 나노구조체의 구조–물성 상관관계를 연구합니다."}]},homeFontGroups=[["display","페이지 대제목"],["heading","섹션 제목·주요 숫자"],["item","개별 항목 제목"],["body","본문·설명"],["meta","저자·서지정보·보조 정보"],["nav","메뉴·링크·버튼"]];
function homeTextDefaults(base,saved){return Object.fromEntries(Object.entries(base).filter(([,v])=>typeof v==='string').map(([k,v])=>[k,typeof saved?.[k]==='string'&&saved[k].trim()?saved[k]:v]))}
const homeFontBasePx={display:43.2,heading:28.8,item:18,body:17.1,meta:15.3,nav:14.4};
const homeFontLegacy={display:['display',49.68],heading:['heading',28.8],item:['item',15.84],body:['body',14.4],meta:['meta',14.4],nav:['link',14.4]};
const homeFontReferences={display:'상세 페이지 대제목 · 메인 배너 연동',heading:'PC 섹션 제목 · 교수 이름·연도·실적 숫자',item:'PC 논문·특허·학회·저서·카드·강의 제목',body:'PC 상세 페이지 본문 · 메인 설명',meta:'PC 저자·서지정보 · 날짜·직함·표·캡션',nav:'PC 상단·사이드 메뉴 · 이동 링크·검색·버튼'};
function homeContentDefaults(saved){const hero=homeTextDefaults(homeHeroDefaults,saved.hero),research=homeTextDefaults(homeResearchDefaults,saved.research);hero.image=safeCover(hero.image)||homeHeroDefaults.image;research.areas=(Array.isArray(saved.research?.areas)&&saved.research.areas.length?saved.research.areas:homeResearchDefaults.areas).slice(0,6).map(v=>homeTextDefaults({titleEn:'',titleKo:'',descriptionEn:'',descriptionKo:''},v));const fontSitePx=Object.fromEntries(homeFontGroups.map(([k])=>{const base=homeFontBasePx[k],px=saved.fontSitePx?.[k],[oldKey,oldBase]=homeFontLegacy[k],oldPx=saved.fontPx?.[oldKey],legacy=saved.font?.[oldKey];return [k,Number.isFinite(px)&&px>=8&&px<=100?px:Number.isFinite(oldPx)&&oldPx>=8&&oldPx<=100?Number((base*oldPx/oldBase).toFixed(4)):Number.isInteger(legacy)&&legacy>=85&&legacy<=115?Number((base*legacy/100).toFixed(4)):base]}));return {hero,research,fontSitePx}}
const homeLogoDefaults={lab:'anml21-logo-refined.svg',dem:'dem-logo-raleway.svg',symbol:'dem-logo-raleway.svg'};
function homeLogoSettings(saved){return Object.fromEntries(Object.keys(homeLogoDefaults).map(k=>[k,{img:safeCover(saved?.[k]?.img)||(k==='symbol'?safeCover(saved?.homeSymbol?.img):'')||''}]))}
function homeDefaults(saved={}){
 const order=[...new Set([...(Array.isArray(saved.order)?saved.order.filter(x=>homeDefaultOrder.includes(x)):[]),...homeDefaultOrder])];
 const list=(c={},isNews=false)=>{
  const count=Math.max(1,Math.min(6,Number.isInteger(c?.count)?c.count:3));
  const modes=isNews?['balanced','auto','highlight','lab','manual','pinned']:['auto','manual','pinned'];
  return {mode:modes.includes(c?.mode)?c.mode:isNews?'balanced':'auto',count,ids:Array.isArray(c?.ids)?[...new Set(c.ids.map(String))]:[],enabled:c?.enabled!==false,...(isNews?{highlightCount:Math.max(0,Math.min(count,Number.isInteger(c?.highlightCount)?c.highlightCount:1))}:{})}
 };
 return {version:1,...homeContentDefaults(saved),logos:homeLogoSettings(saved.logos),order,hidden:Array.isArray(saved.hidden)?saved.hidden.filter(x=>homeDefaultOrder.includes(x)):[],featured:Array.isArray(saved.featured)?saved.featured.slice(0,3).map(x=>({num:Number(x.num),image:x.image||'',titleEn:x.titleEn||'',titleKo:x.titleKo||'',noteEn:x.noteEn||'',noteKo:x.noteKo||'',show:homeFeatureVisibility(x.show)})):null,news:list(saved.news,true),recent:list(saved.recent),gallery:{enabled:saved.gallery?.enabled!==false,photos:Array.isArray(saved.gallery?.photos)?saved.gallery.photos.slice(0,10).map(r=>({albumId:String(r.albumId||''),image:r.image||''})):saved.gallery?.albumId?[{albumId:String(saved.gallery.albumId),image:saved.gallery.image||homeAlbums().find(a=>String(a.id)===String(saved.gallery.albumId))?.images?.[0]||''}]:[]}}
}
function homeSectionLabels(saved={}){return Object.fromEntries(siteLabelCatalog.filter(([group])=>group==='메인 페이지').map(([,key,en,ko])=>{const v=saved?.[key];return [key,{en:typeof v?.en==='string'&&v.en.trim()?v.en:en,ko:typeof v?.ko==='string'&&v.ko.trim()?v.ko:ko}]}))}
// Citation settings belong to the professor record, never to homepage JSON.
function homeSettingsDraft(p){const d={...homeDefaults(p.homepage||{}),sectionLabels:homeSectionLabels(p.siteLabels)};if(p.citationMetrics!==undefined)d.citationMetrics=draftCopy(p.citationMetrics);return d}
function renderHomeSectionLabels(parent,items){const section=adminRolePanel(parent,'edit','섹션 제목 및 문구','home-section-labels'),fields=el('div','fields');section.append(el('p','hint','이 메인페이지 섹션에 표시되는 한글·영문 제목을 편집합니다.'),fields);for(const [key,label] of items){const v=homeDraft.sectionLabels[key];for(const [lang,name] of [['ko','한글'],['en','영문']]){const input=homeInput(fields,label+' ('+name+')',v[lang],x=>v[lang]=x);input.dataset.adminRequired='1';input.maxLength=240}}}
function homeChanged(){return !!homeDraft&&JSON.stringify(homeDraft)!==homeBaseline}
function homeStatus(){if(module!=='home')return;$('homeDirty').textContent=homeChanged()?'저장되지 않은 변경사항':'';$('homeSave').disabled=busy||!homeChanged()}
function homeButton(text,fn,disabled=false){const b=el('button',/^(제거|삭제|전용 이미지 연결 해제)$/.test(text)?'admin-danger-action':'',text);b.type='button';b.disabled=disabled;b.addEventListener('click',()=>{if(!busy)fn()});return b}
function homeBlock(root,title,hint){const d=el('details','home-config-block'),b=el('div','admin-accordion-body');d.append(adminAccordionSummary(title),b);if(hint)b.append(el('p','hint',hint));root.append(d);const key=({'홈페이지 공통 로고':'logos','메인 배너':'hero','연구단 및 연구 분야':'research','전체 홈페이지 글자 크기 (px)':'font','섹션 표시 및 순서':'order','대표 연구 성과':'featured','공지 및 소식':'news','최근 논문':'recent','연구실 사진 슬라이드쇼':'gallery','구성원 및 갤러리':'gallery','연구 실적 지표':'impact'})[title];if(key)bindVisualTarget(d,'home:'+key);return b}
function homeCheck(parent,label,checked,fn){const l=el('label','home-config-inline'),input=el('input');input.type='checkbox';input.checked=checked;l.append(input,document.createTextNode(label));input.addEventListener('change',()=>{fn(input.checked);homeStatus()});parent.append(l);return input}
function homeSelect(parent,label,opts,value,fn){const w=el('div'),l=el('label','',label),sel=el('select');for(const [v,t] of opts){const o=el('option','',t);o.value=String(v);sel.append(o)}sel.value=String(value);if(sel.selectedIndex<0)sel.selectedIndex=0;l.append(sel);w.append(l);parent.append(w);sel.addEventListener('change',()=>fn(sel.value));return sel}
function homeInput(parent,label,value,fn,area=false){const w=el('div'),l=el('label','',label),input=el(area?'textarea':'input');input.value=value||'';if(!label.includes('선택')&&/^(대학명|연구실 명칭|연구 소개|연구단 유형|리더연구과제 핵심 소개|연구단 명칭|제목|설명)/.test(label))input.dataset.adminRequired='1';if(area)input.rows=2;l.append(input);w.append(l);parent.append(w);input.addEventListener('input',()=>{fn(input.value);homeStatus()});if(!/URL|파일 경로/.test(label))attachInlineEditor(input,area);return input}
function homeMove(arr,i,delta){const j=i+delta;if(j<0||j>=arr.length)return;[arr[i],arr[j]]=[arr[j],arr[i]];renderHome()}
function homeRow(parent,arr,i,title,remove=true){const row=el('div','home-config-row');row.append(el('strong','',title),homeButton('↑',()=>homeMove(arr,i,-1),i===0),homeButton('↓',()=>homeMove(arr,i,1),i===arr.length-1));if(remove)row.append(homeButton('제거',()=>{arr.splice(i,1);renderHome()}));parent.append(row);bindAdminReorder(parent.classList.contains('home-config-feature')?parent:row,arr,i,renderHome);return row}
function homePicker(parent,rows,key,label,onAdd,excluded=[],maxed=false){const w=el('div','home-config-pick'),q=el('input'),select=el('select');q.type='search';q.placeholder='제목·연도·저널 검색';q.setAttribute('aria-label','항목 검색');select.setAttribute('aria-label','상세 페이지 목록');const add=homeButton('+ 선택',()=>{if(select.value)onAdd(select.value)},maxed);function fill(){const term=normalize(q.value),current=select.value;select.replaceChildren();const placeholder=el('option','','목록에서 선택');placeholder.value='';select.append(placeholder);for(const r of rows){const id=String(key(r)),name=label(r);if(!id||excluded.map(String).includes(id)||!normalize(name).includes(term))continue;const o=el('option','',name);o.value=id;select.append(o)}if([...select.options].some(o=>o.value===current))select.value=current;add.disabled=maxed||!select.value}q.addEventListener('input',fill);select.addEventListener('change',()=>add.disabled=maxed||!select.value);w.append(q,select,add);parent.append(w);fill()}
const homeFeatureFields=[['title','논문 제목',true],['authors','저자',true],['journal','저널명',true],['impact','Impact Factor',true],['date','출판일',true],['publisher','출판사',false],['citation','권·호·페이지 / Article number',false],['note','핵심 성과 설명',true],['link','논문 보기 링크',true]];
function homeFeatureVisibility(saved){const show=Object.fromEntries(homeFeatureFields.map(([key,,def])=>[key,typeof saved?.[key]==='boolean'?saved[key]:def]));if(show.date&&saved?.dateYearOnly===true)show.dateYearOnly=true;return show}
function homePaperLabel(p){return '#'+p.num+' · '+p.year+' · '+p.journal+' · '+p.title}
/* BEGIN FEATURED PUBLICATION METADATA */
function featuredPublicationMetadata(p, options) {
 const enabled = key => typeof options?.[key] !== 'boolean' || options[key];
 const value = key => enabled(key) ? String(p[key] ?? '').trim() : '';
 const journal = value('journal');
 const impact = value('impact');
 let date = '';
 if (enabled('date')) {
  date = String(p.date || p.dateLabel || p.year || '').replace(/[-/]/g, '.').trim();
  if (options?.dateYearOnly === true) {
   date = date.match(/(?:^|\D)((?:19|20)\d{2})(?!\d)/)?.[1]
    || String(p.year ?? '').match(/^(?:19|20)\d{2}$/)?.[0] || '';
  }
 }
 const impactLabel = impact ? 'IF=' + impact : '';
 const journalLine = journal && impactLabel ? journal + ' (' + impactLabel + ')' : journal || impactLabel;
 return {journalLine, date};
}
/* END FEATURED PUBLICATION METADATA */
function homeFeatureLink(p){try{const u=new URL(p.url);if(['http:','https:'].includes(u.protocol))return u.href}catch{}return adminPublicOrigin()+'/section.html?view=paper#paper-'+p.num}
function homeFeatureSource(box,p){
 const panel=el('section','home-feature-source'),dl=el('dl');panel.append(el('h4','','원본 논문 정보 · 자동 연동'),dl);
 function add(label,value,render){const dd=el('dd');if(render)render(dd);else dd.textContent=String(value||'미등록');dl.append(el('dt','',label),dd)}
 add('논문 제목','',dd=>renderTitle(dd,p));add('저자',p.authors);add('저널명',p.journal);add('IF',p.impact);add('출판일',featuredPublicationMetadata(p).date);add('출판사',p.publisher);add('서지 정보',p.citation);add('원본 비고',p.note);
 add('논문 링크','',dd=>{const a=el('a','','원문 또는 논문 목록 열기 ↗');a.href=homeFeatureLink(p);a.target='_blank';a.rel='noopener noreferrer';dd.append(a)});
 panel.append(el('p','hint','논문 관리에서 수정한 원본 정보는 대표 연구 성과에도 자동으로 반영됩니다.'));box.append(panel)
}
function homeFeaturePreview(box,p,r,data){
 const panel=el('section','home-feature-preview'),head=el('div','row'),lang=el('select'),img=el('img','preview-image'),meta=el('div','preview-meta'),title=el('div','preview-title'),authors=el('div','preview-authors'),note=el('p','preview-note'),bib=el('div','preview-bibliography'),a=el('a','','논문 보기 ↗');
 for(const [v,label] of [['en','English'],['ko','한국어']]){const o=el('option','',label);o.value=v;lang.append(o)}lang.setAttribute('aria-label','미리보기 언어');head.append(el('h4','','메인페이지 표시 미리보기'),lang);img.alt='대표 연구 이미지';img.hidden=!data;if(data)img.src=previewAsset(data);

 let pos=0;const names=String(p.authors||'');for(const m of names.matchAll(/(?<![\p{L}\p{N}])(?:S\.?\s*[-‐‑‒–—−]?\s*J\.?\s*Hwang|Seong\s*[-‐‑‒–—−]?\s*Ju\s+Hwang|황\s*성\s*주)(?![\p{L}\p{N}])/giu)){authors.append(document.createTextNode(names.slice(pos,m.index)),el('strong','',m[0]));pos=m.index+m[0].length}authors.append(document.createTextNode(names.slice(pos)));authors.hidden=!names;
 a.href=homeFeatureLink(p);a.target='_blank';a.rel='noopener noreferrer';const copy=el('div','preview-copy');copy.append(meta,title,authors,bib,note,a);panel.append(head,img,copy);box.append(panel);
 const refresh=()=>{const show=homeFeatureVisibility(r.show),{journalLine,date}=featuredPublicationMetadata(p,show);
 meta.replaceChildren();if(journalLine)meta.append(el('span','',journalLine));if(date)meta.append(el('span','preview-date',date));meta.hidden=!meta.childElementCount;
 bib.replaceChildren();for(const key of ['publisher','citation'])if(show[key]&&String(p[key]??'').trim())bib.append(el('span','',String(p[key]).trim()));bib.hidden=!bib.childElementCount;
 title.hidden=!show.title;authors.hidden=!show.authors||!names;a.hidden=!show.link;copy.hidden=!homeFeatureFields.some(([key])=>show[key]);
 const ko=lang.value==='ko',custom=ko?(r.titleKo.trim()||r.titleEn.trim()):r.titleEn.trim();if(custom)renderInline(title,custom);else renderTitle(title,p);const en=r.noteEn.trim(),kr=r.noteKo.trim(),value=ko?(kr||en||p.note||''):(en||kr||p.note||'');note.hidden=!show.note||!value;renderInline(note,value);a.textContent=ko?'논문 보기 ↗':'Read publication ↗'};lang.addEventListener('change',refresh);refresh();return refresh
}
function homeNewsLabel(n){return (n.category==='highlight'?'[주요 소식] ':'[연구실 소식] ')+n.date+' · '+(n.ko||n.title)}
function homeAlbumLabel(a){return a.date+' · '+(a.titleKo||a.titleEn||'앨범')}
function loadHome(){lastPreviewEdit=null;if(!records)return;homeImages.clear();homeGalleryAlbum='';homeGalleryImage='';homeDraft=homeSettingsDraft(records.professor);homeBaseline=JSON.stringify(homeDraft);$('stats').textContent='메인 페이지 표시 설정';$('homeFields').replaceChildren();renderHome()}
async function prepareLogo(file){
 if(!file||file.size>15*1024*1024)throw Error('로고 원본은 15MB 이하로 선택하세요.');
 const svg=/\.svg$/i.test(file.name)||file.type==='image/svg+xml';
 if(!svg&&!/\.(?:png|jpe?g|webp)$/i.test(file.name)&&!/^image\/(?:png|jpeg|webp)$/.test(file.type))throw Error('SVG, PNG, JPG, WebP 파일을 선택하세요.');
 let bitmap;
 const url=svg?URL.createObjectURL(new Blob([file],{type:'image/svg+xml'})):'';
 try{
  if(svg){bitmap=new Image();bitmap.src=url;await bitmap.decode()}else bitmap=await createImageBitmap(file);
  const w=bitmap.naturalWidth||bitmap.width,h=bitmap.naturalHeight||bitmap.height;
  if(!w||!h)throw Error('이미지의 크기 정보를 확인할 수 없습니다.');
  const canvas=document.createElement('canvas');
  for(const max of [2400,2000,1600,1200]){
   const scale=Math.min(svg?Math.max(1,2400/Math.max(w,h)):1,max/Math.max(w,h));
   canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale));
   const ctx=canvas.getContext('2d');if(!ctx)throw Error('이미지 변환 실패');
   ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
   const data=canvas.toDataURL('image/png');
   if(data.startsWith('data:image/png;base64,')&&imageByteLength(data)<=6000000)return data;
  }
  throw Error('로고를 6MB 이하로 변환할 수 없습니다.');
 }finally{if(url)URL.revokeObjectURL(url);bitmap?.close?.()}
}
function renderHomeLogos(root){
 const b=homeBlock(root,'홈페이지 공통 로고','상단 로고와 리더연구과제 공통 심볼을 개별 관리합니다. 메인 01 및 연구실 소개는 동일한 심볼을 사용합니다. SVG, PNG, JPG, WebP 파일을 고해상도 PNG로 변환하여 저장합니다. 투명 배경을 유지합니다. 원본 SVG는 별도로 보관하세요.');
 const logos=homeDraft.logos;
 for(const [key,label,hint] of [['lab','연구실 로고 (상단 왼쪽)','기존 가로형 로고와 비슷한 비율을 권장합니다.'],['dem','연구단 로고 (상단 오른쪽)','기존 가로형 심볼+문구 조합을 권장합니다.'],['symbol','리더연구과제 공통 심볼 (메인 01 · 연구실 소개)','두 위치에 동시에 적용되며 상단 로고와 독립적입니다. 투명 배경 정사각형 심볼을 권장합니다.']]){
  const card=el('div','home-config-feature');card.dataset.editorLocation=label;card.dataset.adminRole='edit';card.append(el('h3','admin-role-heading',label),el('p','hint',hint));b.append(card);
  const explicit=logos[key].img,source=explicit;
  if(source){
   const preview=el('img','home-config-preview');preview.alt=label+' 미리보기';preview.src=homeImages.get(source)?.data||previewAsset(source);
   preview.style.background='#fff';preview.style.width=key==='symbol'?'80px':'260px';preview.style.height=key==='symbol'?'80px':'88px';
   card.append(preview,el('p','hint',homeImages.has(source)?'새 이미지 · 저장 대기 중':'현재 등록된 이미지'));
  }else{
   const link=el('a','','현재 기본 로고 보기');link.href=adminPublicOrigin()+'/'+homeLogoDefaults[key];link.target='_blank';link.rel='noopener noreferrer';card.append(el('p','hint','현재 기본 SVG 사용'),link);
  }
  const file=el('input');file.type='file';file.accept='.svg,.png,.jpg,.jpeg,.webp';file.setAttribute('aria-label',label+' 변경');
  const lab=el('label','','이미지 교체');lab.append(file);card.append(lab);
  file.addEventListener('change',async()=>{const f=file.files[0];if(!f||busy)return;setBusy(true);try{const data=await prepareLogo(f),path='covers/research-admin-'+crypto.randomUUID()+'.png';homeImages.set(path,{path,data});logos[key].img=path;notify('로고 PNG 준비 완료 · '+Math.ceil(imageByteLength(data)/1000)+'KB','success')}catch(e){notify(e.message,'error')}finally{setBusy(false);renderHome()}});
  card.append(homeButton('기본 로고 복원',()=>{logos[key].img='';renderHome()},!explicit));
 }
}
function renderHomeContent(root){
 const h=homeDraft.hero,b=homeBlock(root,'메인 배너','풀스크린 배너의 대학명, 연구실 영문 명칭 및 짧은 연구 소개를 편집합니다. 연구 분야와 논문 목록 버튼은 고정됩니다.');
 const heroCopy=adminRolePanel(b,'edit','배너 문구'),fields=el('div','fields');heroCopy.append(fields);
 for(const [key,label,area] of [['eyebrow','대학명',false],['title','연구실 명칭',false],['intro','연구 소개',true]]){if(key==='title'){homeInput(fields,'연구실 명칭 (영문 공통)',h.titleEn,v=>h.titleEn=v,false);continue}for(const [lang,langName] of [['Ko','한글'],['En','영문']])homeInput(fields,label+' ('+langName+')',h[key+lang],v=>h[key+lang]=v,area);}
 const heroImage=adminRolePanel(b,'edit','배경 이미지'),img=el('img','home-config-preview');img.alt='메인 배너 배경 미리보기';img.src=homeImages.get(h.image)?.data||previewAsset(h.image);heroImage.append(img);
 const file=el('input');file.type='file';file.accept='image/*';const lab=el('label','','배경 이미지 변경 (WebP 자동 변환)');lab.append(file);heroImage.append(lab);
 file.addEventListener('change',async()=>{const f=file.files[0];if(!f||busy)return;setBusy(true);try{const data=await optimizeUpload(f,'facility'),path='covers/research-admin-'+crypto.randomUUID()+'.webp';homeImages.set(path,{path,data});h.image=path;notify('배너 WebP 이미지 준비 완료','success')}catch(e){notify(e.message,'error')}finally{setBusy(false);renderHome()}});
 b.append(homeButton('배너 기본값 복원',()=>{if(confirm('배너 문구와 이미지를 기본값으로 되돌릴까요?')){homeDraft.hero={...homeHeroDefaults};renderHome()}}));
 const r=homeDraft.research,rb=homeBlock(root,'연구단 및 연구 분야','리더연구과제 연구단의 명칭·핵심 연구 목표와 연구 분야별 짧은 소개를 편집합니다. 상세 연구 페이지와 연구단 심볼은 변경하지 않습니다.'),rf=el('div','fields');renderHomeSectionLabels(rb,[['home.researchKicker','상단 소제목'],['home.research','연구 분야 제목'],['home.programLink','연구과제 소개 링크 문구']]);const researchCopy=adminRolePanel(rb,'edit','연구단 소개 문구');researchCopy.append(rf);
 for(const [key,label,area] of [['kicker','연구단 유형',false],['lead','리더연구과제 핵심 소개',true]])for(const [lang,langName] of [['Ko','한글'],['En','영문']])homeInput(rf,label+' ('+langName+')',r[key+lang],v=>r[key+lang]=v,area);
 homeInput(rf,'연구단 명칭 (한글)',r.titleKo,v=>r.titleKo=v);homeInput(rf,'연구단 명칭 (영문)',r.title,v=>r.title=v);
 r.areas.forEach((v,i)=>{const box=el('div','home-config-feature');box.dataset.editorLocation='연구 분야 '+(i+1);box.editorLocationRow=v;box.dataset.adminRole='edit';rb.append(box);homeRow(box,r.areas,i,'연구 분야 '+(i+1),r.areas.length>1);const f=el('div','fields');box.append(f);for(const [k,label,area] of [['titleKo','제목 (한글)',false],['titleEn','제목 (영문)',false],['descriptionKo','설명 (한글)',true],['descriptionEn','설명 (영문)',true]])homeInput(f,label,v[k],x=>v[k]=x,area)});
 rb.append(homeButton('+ 연구 분야 추가',()=>{if(r.areas.length<6){r.areas.push({titleKo:'',titleEn:'',descriptionKo:'',descriptionEn:''});renderHome()}},r.areas.length>=6),homeButton('연구 비전 기본값 복원',()=>{if(confirm('연구 비전과 분야를 기본값으로 되돌릴까요?')){homeDraft.research=JSON.parse(JSON.stringify(homeResearchDefaults));renderHome()}}));
 const fb=homeBlock(root,'전체 홈페이지 글자 크기 (px)','메인 및 모든 상세 페이지에 공통 적용합니다. 동일 위계는 동일한 PC px 값과 공통 모바일 규격을 사용합니다. 메인 배너 대제목(PC ×1.38, 모바일 ×1.15), 메인 배너 소개글(PC ×1.08), 메인 실적 숫자(×1.55), 아이콘·윗첨자·아래첨자는 예외입니다. 굵기·색상·자간은 유지됩니다.');
 const fontOptions=adminRolePanel(fb,'options','글자 크기 설정');
 for(const [key,label] of homeFontGroups){
  const row=el('div','home-config-row'),desc=el('div','home-grow');desc.append(el('strong','',label),el('p','hint',homeFontReferences[key]+' · 기본 '+homeFontBasePx[key]+' px (PC)'));row.append(desc);
  const input=el('input');input.type='number';input.min='8';input.max='100';input.step='any';input.style.width='90px';input.value=String(homeDraft.fontSitePx[key]);input.setAttribute('aria-label',label+' 글자 크기 (px)');
  const preview=el('span','','Aa 가나');preview.style.fontSize=homeDraft.fontSitePx[key]+'px';preview.style.overflowWrap='anywhere';
  input.addEventListener('input',()=>{const v=input.valueAsNumber;homeDraft.fontSitePx[key]=Number.isFinite(v)?v:null;if(Number.isFinite(v)&&v>=8&&v<=100)preview.style.fontSize=v+'px';homeStatus()});
  row.append(input,el('span','','px'),homeButton('초기화',()=>{homeDraft.fontSitePx[key]=homeFontBasePx[key];renderHome()}),preview);fontOptions.append(row);
 }
 fb.append(homeButton('글자 크기 전체 초기화',()=>{homeDraft.fontSitePx={...homeFontBasePx};renderHome()}));
}
function renderHome(){
 if(!homeDraft)return;const root=$('homeFields'),opened=captureAccordionState(root);root.replaceChildren();renderHomeLogos(root);renderHomeContent(root);
 const orderBlock=homeBlock(root,'섹션 표시 및 순서','메인 배너 위치는 고정입니다. 소식과 최근 논문은 한 섹션 안에서 각각 표시 여부를 설정합니다.');
 const orderOptions=adminRolePanel(orderBlock,'options','표시 여부 및 순서');homeDraft.order.forEach((key,i)=>{const row=homeRow(orderOptions,homeDraft.order,i,homeSectionNames[key],false);homeCheck(row,'표시',!homeDraft.hidden.includes(key),checked=>{homeDraft.hidden=homeDraft.hidden.filter(x=>x!==key);if(!checked)homeDraft.hidden.push(key)})});
 const feature=homeBlock(root,'대표 연구 성과','출판 완료 및 In press 논문 중 최대 3개를 선택합니다. 첫 번째 논문이 왼쪽 대표 영역에 표시됩니다. 논문 정보는 원본과 자동 연동되며, 제목·설명만 필요에 따라 별도 지정할 수 있습니다. 전용 연구 이미지는 표지 이미지와 별도로 저장됩니다.');
 renderHomeSectionLabels(feature,[['home.featureKicker','상단 소제목'],['home.feature','섹션 제목']]);
 if(homeDraft.featured===null){feature.append(el('p','hint','현재: 기존 자동 표시(표지 이미지 등록 논문). 직접 설정을 시작하면 전용 이미지로 변경할 수 있습니다.'),homeButton('직접 선택 시작',()=>{homeDraft.featured=[];renderHome()}))}
 else{
  const rows=homeDraft.featured;
  homePicker(feature,homePapers(),p=>p.num,homePaperLabel,id=>{rows.push({num:Number(id),image:'',titleEn:'',titleKo:'',noteEn:'',noteKo:'',show:homeFeatureVisibility()});renderHome()},rows.map(r=>r.num),rows.length>=3);
  if(!rows.length)feature.append(el('p','hint','선택한 대표 논문이 없습니다. 저장 시 대표 연구 성과 영역이 숨겨집니다.'));
  rows.forEach((r,i)=>{
   const p=homePapers().find(x=>x.num===r.num),box=el('div','home-config-feature'),slot=i===0?'대표 연구':'보조 연구 '+i;
   box.dataset.featureSlot=String(i);box.dataset.editorLocation=slot+(p?' · #'+p.num+' '+p.title:' · 원본 없음');feature.append(box);
   box.append(el('h3','home-feature-slot-heading',slot));
   homeRow(box,rows,i,p?homePaperLabel(p):'원본 없음 #'+r.num);
   if(!p)box.append(el('p','home-config-warning','원본 논문이 삭제되었거나 출판 상태가 변경되었습니다. 제거 후 다시 선택하세요.'));
   if(p)homeFeatureSource(box,p);
   const imageGroup=el('section','home-feature-image-group');imageGroup.append(el('h4','','메인 전용 연구 이미지'));box.append(imageGroup);
   const data=homeImages.get(r.image)?.data||safeCover(r.image);
   if(data){const img=el('img','home-config-preview');img.alt='메인 전용 연구 이미지 미리보기';img.src=previewAsset(data);imageGroup.append(img)}
   const file=el('input');file.type='file';file.accept='image/*';file.setAttribute('aria-label','메인 전용 연구 이미지');const lab=el('label','','이미지 업로드 *');lab.append(file);imageGroup.append(lab);
   file.addEventListener('change',async()=>{const f=file.files[0];if(!f||busy)return;setBusy(true);try{const data=await optimizeUpload(f,'facility'),path='covers/research-admin-'+crypto.randomUUID()+'.webp';homeImages.set(path,{path,data});r.image=path;notify('전용 WebP 이미지 준비 완료 · '+Math.ceil(imageByteLength(data)/1000)+'KB','success')}catch(e){notify(e.message,'error')}finally{setBusy(false);renderHome()}});
   if(r.image)imageGroup.append(homeButton('전용 이미지 연결 해제',()=>{r.image='';renderHome()}));else imageGroup.append(el('p','home-config-warning','전용 이미지를 업로드해야 저장할 수 있습니다.'));
   const overrides=el('details','home-feature-overrides'),fields=el('div','fields');overrides.open=!!(r.titleEn||r.titleKo||r.noteEn||r.noteKo);overrides.append(el('summary','','메인 전용 제목·성과 설명 설정 (선택)'),el('p','hint','비워 두면 원본 제목과 비고를 사용합니다. 한글 제목이 비어 있으면 영문 표시 제목 또는 원본 제목을 사용합니다. 설명을 한 언어만 작성하면 양쪽 언어에 표시됩니다.'),fields);box.append(overrides);
   const display=el('section','home-feature-display'),checks=el('div','home-feature-checks');display.append(el('h4','','메인페이지 표시 항목'),el('p','hint','정보별 표시 여부와 출판일 형식을 선택합니다. 원본 논문 정보와 전용 이미지에는 영향을 주지 않습니다.'),checks);box.insertBefore(display,overrides);
   r.show=homeFeatureVisibility(r.show);
   const refresh=p?homeFeaturePreview(box,p,r,data):()=>{};
   for(const [key,label] of homeFeatureFields){
    if(key==='date'){
     homeSelect(checks,'출판일',[['full','전체 날짜'],['year','연도만'],['hidden','숨김']],r.show.date?(r.show.dateYearOnly?'year':'full'):'hidden',mode=>{r.show.date=mode!=='hidden';if(mode==='year')r.show.dateYearOnly=true;else delete r.show.dateYearOnly;refresh();homeStatus()});
    }else homeCheck(checks,label,r.show[key],checked=>{r.show[key]=checked;refresh()});
   }
   for(const [key,label,area] of [['titleEn','표시 제목 (영문, 선택)',false],['titleKo','표시 제목 (한글, 선택)',false],['noteEn','핵심 성과 설명 (영문, 선택)',true],['noteKo','핵심 성과 설명 (한글, 선택)',true]])homeInput(fields,label,r[key],v=>{r[key]=v;refresh()},area);
   overrides.append(homeButton('별도 입력 초기화 · 원본 연동으로 복귀',()=>{for(const key of ['titleEn','titleKo','noteEn','noteKo'])r[key]='';renderHome()}));
  });
 }
 for(const [key,title,source,id,label] of [['news','공지 및 소식',homeNews(),homeNewsKey,homeNewsLabel],['recent','최근 논문',homePapers(),p=>p.num,homePaperLabel]]){
  const c=homeDraft[key],isNews=key==='news',b=homeBlock(root,title,isNews?'주요 소식과 연구실 소식의 비율, 최신순 또는 고정·직접 선택 방식을 설정합니다.':'자동 최신순 또는 상세 페이지 목록에서 직접 선택할 수 있습니다.');
  renderHomeSectionLabels(b,isNews?[['home.newsKicker','상단 소제목'],['home.news','섹션 제목']]:[['home.paperKicker','상단 소제목'],['home.paper','섹션 제목']]);
  const display=adminRolePanel(b,'options','표시 설정'),displayFields=el('div','admin-role-fields');display.append(displayFields);
  homeCheck(displayFields,'메인에 표시',c.enabled,v=>c.enabled=v);
  const modes=isNews?[['balanced','주요 소식과 연구실 소식 혼합'],['auto','전체 최신순 자동 표시'],['highlight','주요 소식만 자동 표시'],['lab','연구실 소식만 자동 표시'],['pinned','선택한 소식 고정 + 나머지 최신순'],['manual','직접 선택한 항목만 표시']]:[['auto','최신순 자동 표시'],['manual','직접 선택한 항목만 표시']];
  homeSelect(displayFields,'표시 방식',modes,c.mode,v=>{c.mode=v;renderHome()});
  if(c.mode!=='manual')homeSelect(displayFields,'표시 개수',Array.from({length:6},(_,i)=>[i+1,i+1+'개']),c.count,v=>{c.count=Number(v);if(isNews)c.highlightCount=Math.min(c.highlightCount,c.count);renderHome()});
  if(isNews&&c.mode==='balanced'){
   homeSelect(displayFields,'주요 소식 개수',Array.from({length:c.count+1},(_,i)=>[i,i+'건']),c.highlightCount,v=>{c.highlightCount=Number(v);renderHome()});
   displayFields.append(el('p','hint','주요 소식 '+c.highlightCount+'건 + 연구실 소식 '+(c.count-c.highlightCount)+'건 · 각 분류 최신순. 한 분류에 소식이 부족하면 다른 분류로 채웁니다.'));
  }
  if(c.mode==='manual'||c.mode==='pinned'){
   const selection=adminRolePanel(b,'options','표시 항목 선택 및 순서');
   homePicker(selection,source,id,label,v=>{c.ids.push(v);renderHome()},c.ids,c.ids.length>=6||(c.mode==='pinned'&&c.ids.length>=c.count));
   c.ids.forEach((v,i)=>{const r=source.find(x=>String(id(x))===v);homeRow(selection,c.ids,i,r?label(r):'원본 삭제 또는 상태 변경 · '+v)});
   if(!c.ids.length)selection.append(el('p','hint','선택된 항목이 없습니다.'));
  }
  if(c.enabled){
   const isHighlight=r=>r.category==='highlight',chosen=c.ids.map(v=>source.find(r=>String(id(r))===v)).filter(Boolean);
   let preview;
   if(c.mode==='manual')preview=chosen.slice(0,6);
   else if(c.mode==='pinned')preview=[...chosen,...source.filter(r=>!chosen.includes(r))].slice(0,c.count);
   else if(c.mode==='highlight')preview=source.filter(isHighlight).slice(0,c.count);
   else if(c.mode==='lab')preview=source.filter(r=>!isHighlight(r)).slice(0,c.count);
   else if(c.mode==='balanced'){const mix=[...source.filter(isHighlight).slice(0,c.highlightCount),...source.filter(r=>!isHighlight(r)).slice(0,c.count-c.highlightCount)];preview=[...mix,...source.filter(r=>!mix.includes(r))].slice(0,c.count)}
   else preview=source.slice(0,c.count);
   const result=adminRolePanel(b,'preview','표시 예정 '+(isNews?'소식':'논문'));
   result.append(el('p','hint','현재 데이터와 표시 설정을 기준으로 한 목록입니다.'));
   const ordered=el('ol','');for(const r of preview)ordered.append(el('li','',label(r)));result.append(ordered);
   if(!preview.length)result.append(el('p','hint','표시할 항목이 없습니다.'));
  }
 }
 const impact=homeBlock(root,'연구 실적 지표','메인페이지의 연구 실적 제목과 인용 지표를 관리합니다. 출판 논문 수는 등록 논문에서 자동 집계하며, 피인용수와 h-index 설정은 PI 관리와 공유합니다.');
 renderHomeSectionLabels(impact,[['home.impactKicker','상단 소제목'],['home.impact','섹션 제목']]);
 renderCitationMetricsEditor(impact,homeDraft,homeStatus,'home');
 const g=homeDraft.gallery,gb=homeBlock(root,'구성원 및 갤러리','구성원 영역 제목과 연구실 사진 슬라이드쇼를 관리합니다. 여러 앨범에서 최대 10장의 사진을 선택할 수 있습니다.');
 renderHomeSectionLabels(gb,[['home.peopleKicker','상단 소제목'],['home.people','섹션 제목']]);
 const galleryOptions=adminRolePanel(gb,'options','슬라이드 표시 및 사진 선택');
 homeCheck(galleryOptions,'갤러리 사진 표시',g.enabled,v=>g.enabled=v);
 const albums=homeAlbums(),photos=g.photos;
 const picker=el('div','home-gallery-picker');galleryOptions.append(picker);
 const albumSelect=homeSelect(picker,'앨범',[['','앨범 선택'],...albums.map(a=>[a.id,homeAlbumLabel(a)])],homeGalleryAlbum,v=>{homeGalleryAlbum=v;homeGalleryImage='';renderHome()});
 const album=albums.find(a=>String(a.id)===String(homeGalleryAlbum)),images=(album?.images||[]).filter(safeCover);
 const choices=images.filter(path=>!photos.some(r=>r.image===path));
 const available=choices.includes(homeGalleryImage)?homeGalleryImage:choices[0]||'';
 homeGalleryImage=available;
 if(album){
  homeSelect(picker,'사진',[['','사진 선택'],...choices.map(path=>[path,'사진 '+(images.indexOf(path)+1)])],available,v=>{homeGalleryImage=v;renderHome()});
  if(available){const img=el('img','home-config-preview');img.src=previewAsset(available);img.alt='선택할 사진';picker.append(img)}
  picker.append(homeButton('+ 슬라이드에 추가',()=>{if(!homeGalleryImage||photos.length>=10||photos.some(r=>r.image===homeGalleryImage))return;photos.push({albumId:String(album.id),image:homeGalleryImage});homeGalleryImage='';renderHome()},!available||photos.length>=10));
  if(!choices.length)picker.append(el('p','hint','이 앨범에서 추가 가능한 사진이 없습니다.'));
 }
 const galleryOrder=adminRolePanel(gb,'options','선택한 사진 및 순서');
 galleryOrder.append(el('p','hint',photos.length+' / 10장 선택됨 · 5초 간격 자동 전환'));
 if(!photos.length)galleryOrder.append(el('p','hint','선택한 사진이 없으면 기존 워크샵 사진을 유지합니다.'));
 photos.forEach((r,i)=>{
  const a=albums.find(x=>String(x.id)===String(r.albumId)),valid=a?.images?.includes(r.image)&&safeCover(r.image);
  const row=homeRow(galleryOrder,photos,i,(i+1)+' · '+(a?homeAlbumLabel(a):'삭제된 앨범')+(valid?' · 사진 '+(a.images.indexOf(r.image)+1):' · 원본 사진 없음'));
  if(valid){const img=el('img','home-gallery-thumb');img.src=previewAsset(r.image);img.alt='슬라이드 사진 '+(i+1);row.prepend(img)}else row.classList.add('home-config-warning');
 });
 restoreAccordionState(root,opened);homeStatus();syncEditorLocation()
}
async function saveHome(preparation=null){const {prep,report}=savePreparationContext(preparation);
 if(busy||module!=='home'||!homeChanged())return;
 const draft=JSON.parse(JSON.stringify(homeDraft));
 try{
  if(!validCitationMetricsSettings(draft.citationMetrics))throw Error('인용 지표 관리: 출처, 피인용수, h-index, 선택 i10-index 및 확인일을 확인하세요.');
  const checkText=(obj,keys,label)=>{for(const k of keys){obj[k]=String(obj[k]||'').trim();if(!obj[k])throw Error(label+'의 한글·영문 필수 문구를 입력하세요.');if(obj[k].length>1200)throw Error(label+' 문구는 1200자 이내로 입력하세요.')}};
  for(const [key,v] of Object.entries(draft.sectionLabels||{}))for(const lang of ['en','ko']){v[lang]=String(v[lang]||'').trim();if(!plainInline(v[lang]).trim()||plainInline(v[lang]).length>240)throw Error('메인페이지 섹션 제목을 확인하세요. (1~240자)')}
  checkText(draft.hero,Object.keys(homeHeroDefaults).filter(k=>k!=='image'),'메인 배너');
  if(!safeCover(draft.hero.image))throw Error('배너 이미지를 확인하세요.');
  checkText(draft.research,Object.keys(homeResearchDefaults).filter(k=>k!=='areas'&&!['descriptionEn','descriptionKo'].includes(k)),'연구 비전');
  if(!draft.research.areas.length||draft.research.areas.length>6)throw Error('연구 분야는 1~6개로 설정하세요.');
  for(const v of draft.research.areas)checkText(v,['titleKo','titleEn','descriptionKo','descriptionEn'],'연구 분야');
  for(const [key] of homeFontGroups)if(!Number.isFinite(draft.fontSitePx[key])||draft.fontSitePx[key]<8||draft.fontSitePx[key]>100)throw Error('글자 크기는 8~100px 범위에서 입력하세요.');

  if(Array.isArray(draft.featured))for(const r of draft.featured){if(!homePapers().some(p=>p.num===r.num))throw Error('대표 연구의 원본 논문을 다시 선택하세요.');if(!safeCover(r.image)||!r.image.startsWith('covers/research-admin-'))throw Error('선택한 대표 연구마다 메인 전용 이미지를 업로드하세요.');for(const k of ['titleEn','titleKo','noteEn','noteKo'])r[k]=r[k].trim();r.show=homeFeatureVisibility(r.show)}
  for(const [key,source,id] of [['news',homeNews(),homeNewsKey],['recent',homePapers(),p=>p.num]]){const c=draft[key];if(['manual','pinned'].includes(c.mode)&&c.ids.some(v=>!source.some(r=>String(id(r))===v)))throw Error('삭제되거나 상태가 변경된 '+(key==='news'?'소식':'논문')+' 선택을 제거하세요.');if(c.mode==='pinned'&&c.ids.length>c.count)throw Error('고정 소식 수가 표시 개수보다 많습니다.')}
  if(draft.gallery.photos.length>10||new Set(draft.gallery.photos.map(r=>r.image)).size!==draft.gallery.photos.length)throw Error('슬라이드 사진은 중복 없이 최대 10장 선택하세요.');for(const r of draft.gallery.photos){const album=homeAlbums().find(a=>String(a.id)===String(r.albumId));if(!album||!safeCover(r.image)||!album.images.includes(r.image))throw Error('삭제된 갤러리 사진을 제거하거나 다시 선택하세요.')}
 }catch(e){report(e.message,'error');return}
 if(!prep&&!confirm('메인 페이지 및 공통 로고 설정을 공개 홈페이지에 반영할까요?'))return;
 const used=new Set([draft.hero.image,...(draft.featured||[]).map(r=>r.image),...Object.values(draft.logos).map(r=>r.img)]),images=[...homeImages.values()].filter(x=>used.has(x.path));
 let commit='';if(!prep){publishBegin();publishJob.writing=true;setBusy(true);}
 try{
  const latest=prep?prep.latest:await readLatest();assertAdminWriteScope(latest);
  const sectionLabels=draft.sectionLabels;delete draft.sectionLabels;
  const baseline=JSON.parse(homeBaseline),original=baseline.sectionLabels||{};
  const citation=draft.citationMetrics;delete draft.citationMetrics;
  // Apply only an explicitly changed shared setting; never overwrite a newer PI edit.
  if(!draftEqual(citation,baseline.citationMetrics)){
   const current=latest.data.professor.citationMetrics;
   if(!draftEqual(current,baseline.citationMetrics)&&!draftEqual(current,citation))throw Error('다른 메뉴 또는 관리자가 인용 지표를 변경했습니다. 최신 데이터를 다시 불러오고 확인하세요.');
   if(citation===undefined)delete latest.data.professor.citationMetrics;else latest.data.professor.citationMetrics=citation;
  }
  latest.data.professor.siteLabels={...latest.data.professor.siteLabels};
  for(const [key,v] of Object.entries(sectionLabels||{}))if(JSON.stringify(v)!==JSON.stringify(original[key]))latest.data.professor.siteLabels[key]=v;
  latest.data.professor.homepage=draft;
  if(recordPreparedSave(prep,latest.data,images))return;commit=await commitData(latest.data,latest,'Update homepage display settings',images);
  install(await readLatest());setBusy(false);loadHome();report('메인 페이지 저장 완료.','success',commit)
 }catch(e){const msg=commit?'커밋은 생성됐지만 재조회하지 못했습니다. '+e.message:e.message;report(msg,'error',commit)}finally{if(!prep)setBusy(false);homeStatus()}
}
$('homeReset').addEventListener('click',()=>{if(!busy&&discardOK())loadHome()});
$('homeSave').addEventListener('click',saveHome);


