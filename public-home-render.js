
/* Prepare the hero independently of the publications/news fetch. */
window.ANMLHomeHeroReady=Promise.resolve(window.ANMLProfessorSettingsReady).then(p=>{
 const hero=p?.homepage?.hero||{};
 for(const [selector,key] of [['.hero .hero-university','eyebrow'],['.hero-main-title','title'],['.hero-intro','intro']])for(const [lang,suffix] of [['en','En'],['ko','Ko']]){
  const v=hero[key+suffix],node=document.querySelector(selector+' .hero-lang-'+lang);
  if(typeof v==='string'&&v.trim()&&v.trim().length<=1200&&node)renderInline(node,v.trim());
 }
 if(typeof hero.image==='string'&&/^covers\/[A-Za-z0-9_.-]+\.(webp|png|jpe?g)$/i.test(hero.image))document.getElementById('home').style.setProperty('--home-hero-image','url("'+window.ANMLPreviewAsset(hero.image)+'")');
 const name=document.querySelector('.hero-main-title .hero-lang-ko');
 if(name?.textContent==='나노에너지신소재연구실')name.replaceChildren('나노에너지',document.createElement('wbr'),'신소재연구실');
}).catch(()=>{});
Promise.allSettled([window.ANMLHomeHeroReady,window.ANMLTypographyReady,window.ANMLInitialFontsReady]).then(()=>window.ANMLHeroIntroStart?.());


(async()=>{try{await window.ANMLContentReady;
if(window.ANMLContent){
const papers=ANMLContent.publications||[],news=ANMLContent.news||[];
const papersFailed=ANMLContent.dataErrors.has('publications'),newsFailed=ANMLContent.dataErrors.has('news');
const eligible=p=>['published','in press'].includes(p.status);
const safeImage=v=>typeof v==='string'&&/^covers\/[A-Za-z0-9_.-]+\.(webp|png|jpe?g)$/i.test(v);
const make=(tag,cls='',value)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(value!==undefined)e.textContent=value;return e};
const bilingual=(tag,cls,en,ko)=>{const e=make(tag,cls);e.dataset.en=en;e.dataset.ko=ko||en;renderInline(e,document.documentElement.lang==='ko'?e.dataset.ko:en);return e};
function showLoadError(target,en,ko){
 const message=bilingual('p','editorial-loading',en,ko);message.setAttribute('role','status');
 const retry=bilingual('button','section-more','Try again','다시 시도');retry.type='button';retry.addEventListener('click',()=>location.reload());
 target.replaceChildren(message,retry);
}
const read=async(path)=>{
 const data=await window.ANMLReadPublishedJSON(path);
 if(path==='data/gallery.json'&&!Array.isArray(data))throw Error('Invalid gallery');
 return data;
};
const profile=await window.ANMLProfessorSettingsReady.catch(()=>null);
const homeConfig=profile?.homepage||{};
const portrait=document.querySelector('#people .pi-photo img');
if(portrait&&safeImage(profile?.photo))portrait.src=window.ANMLPreviewAsset(profile.photo);
const email=document.querySelector('#people .pi-info a[href^="mailto:"]');
if(email&&typeof profile?.email==='string'&&/^[^@\s?]+@[^@\s?]+$/.test(profile.email)){
 email.href='mailto:'+profile.email;email.textContent=profile.email;
}

// Editable homepage content. Static HTML remains the default if settings are absent.
const homeText=(v)=>typeof v==='string'&&v.trim()&&v.length<=1200?v.trim():null;
const textPair=(selector,en,ko)=>{const node=document.querySelector(selector);if(!node)return;const e=homeText(en),k=homeText(ko);if(e)node.dataset.en=e;if(k)node.dataset.ko=k;renderInline(node,document.documentElement.lang==='ko'?node.dataset.ko:node.dataset.en)};
const researchSettings=homeConfig.research||{};
for(const [selector,key] of [['.research-mission .institute-kicker','kicker'],['.research-mission-lead','lead']])textPair(selector,researchSettings[key+'En'],researchSettings[key+'Ko']);
textPair('.research-mission h2',researchSettings.title,researchSettings.titleKo);
if(Array.isArray(researchSettings.areas)&&researchSettings.areas.length>=1&&researchSettings.areas.length<=6&&researchSettings.areas.every(v=>v&&['titleEn','titleKo','descriptionEn','descriptionKo'].every(k=>homeText(v[k])))){
 const list=document.querySelector('.research-editorial-list');list.replaceChildren();
 researchSettings.areas.forEach((v,i)=>{const row=make('a','research-editorial-row'),n=make('span','research-index',String(i+1).padStart(2,'0')),copy=make('div','card-body'),title=bilingual('h3','',v.titleEn,v.titleKo),description=bilingual('p','',v.descriptionEn,v.descriptionKo);n.setAttribute('aria-hidden','true');const topic=['storage','photo','materials'][i];
 row.href='section.html?view=research&tab=general'+(topic?'&topic='+topic:'');
 copy.append(title,description);row.append(n,copy);list.append(row)})
}

const latestPapers=papers.filter(eligible).sort((a,b)=>b.num-a.num);
const latestNews=news.slice().sort((a,b)=>String(b.date).localeCompare(String(a.date)));
const unique=arr=>[...new Set(arr)];
const newsKey=r=>String(r.id||r.legacyId||'');
const count=c=>Math.max(1,Math.min(6,Number.isInteger(c?.count)?c.count:3));
function listFor(source,c,key){
 const ids=Array.isArray(c?.ids)?unique(c.ids.map(String)):[];
 const chosen=ids.map(id=>source.find(r=>String(key(r))===id)).filter(Boolean);
 if(c?.mode==='manual')return chosen.slice(0,6);
 if(c?.mode==='pinned')return [...chosen,...source.filter(r=>!ids.includes(String(key(r))))].slice(0,count(c));
 return source.slice(0,count(c))
}
function selectHomeNews(source,c={}){
 const mode=c?.mode||'balanced',n=count(c),isHighlight=r=>r.category==='highlight';
 if(mode==='highlight')return source.filter(isHighlight).slice(0,n);
 if(mode==='lab')return source.filter(r=>!isHighlight(r)).slice(0,n);
 if(mode!=='balanced')return listFor(source,c,newsKey);
 const h=Math.max(0,Math.min(n,Number.isInteger(c.highlightCount)?c.highlightCount:1));
 const chosen=[...source.filter(isHighlight).slice(0,h),...source.filter(r=>!isHighlight(r)).slice(0,n-h)];
 const remaining=source.filter(r=>!chosen.includes(r));
 return [...chosen,...remaining.slice(0,Math.max(0,n-chosen.length))].slice(0,n);
}
function paperLink(p,cls=''){const a=make('a',cls);a.href=typeof p.url==='string'&&/^https?:\/\//i.test(p.url)?p.url:'section.html?view=paper#paper-'+p.num;a.target='_blank';a.rel='noopener noreferrer';return a}
function homePaperAuthors(p,cls){
 const text=String(p.authors||'').trim();
 if(!text)return null;
 const authors=make('p',cls);
 const piName=/(?<![\p{L}\p{N}])(?:S\.?\s*[-‐‑‒–—−]?\s*J\.?\s*Hwang|Seong\s*[-‐‑‒–—−]?\s*Ju\s+Hwang|황\s*성\s*주)(?![\p{L}\p{N}])/giu;
 let offset=0;
 for(const match of text.matchAll(piName)){
  authors.append(text.slice(offset,match.index),make('strong','publication-pi-author',match[0]));
  offset=match.index+match[0].length;
 }
 authors.append(text.slice(offset));return authors
}
function renderList(target,rows,type){
 target.replaceChildren();
 for(const r of rows){const item=make('article','item'),h=make('h3');
 if(type==='paper'){const a=paperLink(r);ANMLContent.renderTitle(a,r);h.append(a);item.append(h);const authors=homePaperAuthors(r,'recent-paper-authors');if(authors)item.append(authors);const meta=make('small','recent-journal',[r.journal,r.year].filter(Boolean).join(' / '));meta.title=[r.citation,r.status==='in press'?'In press':'',ANMLContent.paperDate(r)].filter(Boolean).join(' · ');item.append(meta)}
 else{
  let articleUrl=null;
  if(typeof r.url==='string'&&r.url.trim()){try{const u=new URL(r.url);if(['https:','http:'].includes(u.protocol)&&!u.username&&!u.password)articleUrl=u.href}catch{}}
  if(articleUrl){const a=bilingual('a','home-news-title-link',r.title,r.ko||r.title);a.href=articleUrl;a.target='_blank';a.rel='noopener noreferrer';h.append(a)}
  else if(newsKey(r)){const a=bilingual('a','home-news-title-link',r.title,r.ko||r.title);a.href='section.html?view=news#notice-'+encodeURIComponent(newsKey(r));h.append(a)}
  else{h.dataset.en=r.title;h.dataset.ko=r.ko||r.title;renderInline(h,document.documentElement.lang==='ko'?h.dataset.ko:h.dataset.en);}
  const meta=make('div','home-news-meta');meta.append(make('small','',String(r.date).replace(/-/g,'.')));
  if(r.category==='highlight'){const label=make('span','home-news-highlight','Highlights');label.dataset.ko='주요 소식';meta.append(label)}
  item.append(meta,h)
 }
 target.append(item)}
}
const recent=listFor(latestPapers,homeConfig.recent,p=>p.num),notices=selectHomeNews(latestNews,homeConfig.news);
if(papersFailed)showLoadError(document.getElementById('recent-publications'),'Unable to load publications.','논문을 불러오지 못했습니다.');
else renderList(document.getElementById('recent-publications'),recent,'paper');
if(newsFailed)showLoadError(document.getElementById('recent-news'),'Unable to load news.','소식을 불러오지 못했습니다.');
else renderList(document.getElementById('recent-news'),notices,'news');
document.getElementById('home-paper-count').textContent=papersFailed?'—':papers.filter(p=>p.status==='published').length.toLocaleString('en-US');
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
function featuredMetadata(p, options) {
 const {journalLine, date} = featuredPublicationMetadata(p, options);
 const line = make('div', 'featured-journal');
 if (journalLine) line.append(make('span', 'featured-journal-name', journalLine));
 if (date) line.append(make('span', 'featured-date', date));
 return line.childElementCount ? line : null;
}
const target=document.getElementById('home-featured-papers');
const picks=Array.isArray(homeConfig.featured)?homeConfig.featured.slice(0,3).map(c=>({c,p:latestPapers.find(p=>p.num===c.num)})).filter(x=>x.p):latestPapers.filter(p=>safeImage(p.cover)).slice(0,3).map(p=>({p,c:{image:p.cover}}));
target.replaceChildren();
target.dataset.count=String(picks.length);
for(const {p,c} of picks){
 const card=make('article','featured-paper');
 if(safeImage(c.image)){
  const imageLink=paperLink(p,'featured-image'),img=make('img');
  imageLink.setAttribute('aria-label',p.title);img.alt='';img.loading='lazy';img.decoding='async';
  const classify=()=>{if(img.naturalWidth>0&&img.naturalHeight>0)card.classList.toggle('featured-wide-image',img.naturalWidth/img.naturalHeight>=1.3)};
  img.addEventListener('load',classify,{once:true});
  img.addEventListener('error',()=>{imageLink.hidden=true;card.classList.remove('featured-wide-image');card.classList.add('no-featured-image')},{once:true});
  img.src=window.ANMLPreviewAsset(c.image);imageLink.append(img);card.append(imageLink);
  if(img.complete&&img.naturalWidth>0)classify();
 }else card.classList.add('no-featured-image');
 const show=k=>typeof c.show?.[k]==='boolean'?c.show[k]:!['publisher','citation'].includes(k);
 const copy=make('div','featured-copy'),journal=featuredMetadata(p,c.show),title=make('h3'),titleLink=paperLink(p);
 const titleEn=String(c.titleEn||'').trim(),titleKo=String(c.titleKo||'').trim();
 if(titleEn||titleKo){const original=make('span');ANMLContent.renderTitle(original,p);const source=original.innerHTML;titleLink.dataset.en=titleEn||source;titleLink.dataset.ko=titleKo||titleEn||source;renderInline(titleLink,document.documentElement.lang==='ko'?titleLink.dataset.ko:titleLink.dataset.en)}else ANMLContent.renderTitle(titleLink,p);
 title.append(titleLink);if(journal)copy.append(journal);if(show('title'))copy.append(title);if(show('authors')){const authors=homePaperAuthors(p,'featured-authors');if(authors)copy.append(authors)}
 const bib=make('div','featured-bibliography');for(const key of ['publisher','citation'])if(show(key)&&String(p[key]??'').trim())bib.append(make('span','',String(p[key]).trim()));if(bib.childElementCount)copy.append(bib);
 const noteEn=String(c.noteEn||'').trim(),noteKo=String(c.noteKo||'').trim(),sourceNote=String(p.note||'').trim();
 if(show('note')&&(noteEn||noteKo||sourceNote))copy.append(bilingual('p','featured-note',noteEn||noteKo||sourceNote,noteKo||noteEn||sourceNote));
 if(show('link')){const more=paperLink(p,'featured-read');more.textContent='Read publication';more.dataset.ko='논문 원문 보기';copy.append(more)}if(copy.childElementCount)card.append(copy);else card.classList.add('featured-image-only');target.append(card)
}
if(papersFailed)showLoadError(target,'Unable to load research highlights.','대표 연구 성과를 불러오지 못했습니다.');
else if(!picks.length)document.getElementById('featured-research').hidden=true;
if(picks.length>1){
 const cards=Array.from(target.querySelectorAll('.featured-paper'));
 const choices=make('div','featured-choices');
 const buttons=cards.map((card,i)=>{
  const button=make('button','featured-choice');button.type='button';
  const journal=card.querySelector('.featured-journal'),title=card.querySelector('h3 a');
  if(journal)button.append(journal.cloneNode(true));
  const label=make('span','choice-title');
  if(title){label.append(...Array.from(title.childNodes,n=>n.cloneNode(true)));Object.assign(label.dataset,title.dataset)}
  else label.textContent=String(i+1);
  button.append(label);button.addEventListener('click',()=>select(i));choices.append(button);return button;
 });
 function select(index){cards.forEach((card,i)=>{card.hidden=i!==index;buttons[i].setAttribute('aria-pressed',String(index===i))})}
 target.classList.add('selectable');target.append(choices);select(0);
}
function mountHomeSlideshow(preview,slides){
 if(!preview||!slides.length)return;
 const caption=preview.querySelector('.gallery-preview-caption span'),old=preview.querySelector(':scope > a');
 const viewport=make('div','home-slideshow'),track=make('div','home-slide-track');viewport.setAttribute('role','region');window.ANMLAccessibleLabel(viewport,'Research group photographs','연구실 사진');viewport.append(track);
 const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
 const frames=slides.map((slide,i)=>{
  const frame=make('a','home-slide');frame.href='section.html?view=gallery'+(slide.id?'#album-'+encodeURIComponent(slide.id):'');frame.setAttribute('aria-label',slide.en||slide.ko||'Gallery');
  const img=make('img');img.src=window.ANMLPreviewAsset(slide.image);img.alt=slide.en||slide.ko||'';img.loading=i===0?'eager':'lazy';img.decoding='async';frame.append(img);track.append(frame);return frame
 });
 // Boundary copies make both directions continuous without traversing the intervening photos.
 const count=frames.length,loop=count>1;
 if(loop){
  const boundaryCopy=frame=>{const copy=frame.cloneNode(true);copy.classList.add('home-slide-copy');copy.setAttribute('aria-hidden','true');copy.tabIndex=-1;copy.removeAttribute('aria-label');copy.querySelector('img').alt='';copy.querySelector('img').loading='eager';return copy};
  track.prepend(boundaryCopy(frames[count-1]));track.append(boundaryCopy(frames[0]));
 }
 old?.replaceWith(viewport);
 let index=0,timer=null,paused=reduced.matches,hover=false,focused=false,pointer=null;
 let moving=false,settleTimer=null,position=loop?1:0;
 const realPosition=i=>i+(loop?1:0);
 function translate(p){position=p;track.style.transform='translateX(-'+(p*100)+'%)'}
 function jump(p){track.style.transition='none';translate(p);void track.offsetWidth;track.style.removeProperty('transition')}
 function settle(){clearTimeout(settleTimer);settleTimer=null;if(!moving)return;moving=false;if(position!==realPosition(index))jump(realPosition(index))}
 track.addEventListener('transitionend',e=>{if(e.target===track&&e.propertyName==='transform'&&moving)settle()});
 jump(position);
 const dots=[],controls=make('div','home-slide-dots');
 function setCaption(){if(!caption)return;const albumLink=caption.closest("a");if(albumLink)albumLink.href=frames[index].href;caption.dataset.en=slides[index].en||slides[index].ko||'Gallery';caption.dataset.ko=slides[index].ko||slides[index].en||'갤러리';caption.textContent=document.documentElement.lang==='ko'?caption.dataset.ko:caption.dataset.en}
 function show(i){
  const previous=index,next=((i%count)+count)%count;
  // If a new command interrupts a transition, start from the last logical photo.
  if(moving){settle();jump(realPosition(previous))}
  index=next;
  const target=realPosition(next),forward=loop&&previous===count-1&&next===0&&(i>previous||count>2),backward=loop&&previous===0&&next===count-1&&(i<previous||count>2);
  const adjacent=forward||backward||Math.abs(next-previous)===1;
  if(next!==previous&&adjacent&&!reduced.matches){
   moving=true;translate(forward?count+1:backward?0:target);
   // transitionend can be suppressed by hidden tabs or interrupted CSS animations.
   settleTimer=setTimeout(settle,700);
  }else jump(target);
  const hadSlideFocus=frames.includes(document.activeElement);
  frames.forEach((f,j)=>{f.tabIndex=j===index?0:-1;f.setAttribute('aria-hidden',String(j!==index))});
  dots.forEach((d,j)=>{d.classList.toggle('active',j===index);d.setAttribute('aria-current',String(j===index))});
  if(hadSlideFocus&&previous!==next)frames[index].focus({preventScroll:true});
  setCaption();
 }
 function restart(){clearInterval(timer);if(slides.length>1&&!paused&&!hover&&!focused&&!document.hidden)timer=setInterval(()=>show(index+1),5000)}
 function manual(i){show(i);restart()}
 function arrow(direction){const b=make('button','home-slide-arrow '+(direction<0?'prev':'next'));b.type='button';window.ANMLAccessibleLabel(b,direction<0?'Previous photo':'Next photo',direction<0?'이전 사진':'다음 사진');b.addEventListener('click',()=>manual(index+direction));return b}
 if(slides.length>1){
  viewport.append(arrow(-1),arrow(1));
  slides.forEach((_,i)=>{const dot=make('button','home-slide-dot');dot.type='button';window.ANMLAccessibleLabel(dot,'Photo '+(i+1),'사진 '+(i+1));dot.addEventListener('click',()=>manual(i));dots.push(dot);controls.append(dot)});
  const pause=make('button','home-slide-pause');pause.type='button';function pauseLabel(){pause.textContent=paused?'▶':'Ⅱ';window.ANMLAccessibleLabel(pause,paused?'Play slideshow':'Pause slideshow',paused?'슬라이드쇼 재생':'슬라이드쇼 정지',true)}pauseLabel();pause.addEventListener('click',()=>{paused=!paused;pauseLabel();restart()});controls.append(pause);(caption?.closest(".gallery-preview-caption")||preview).append(controls);
  preview.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse'){hover=true;restart()}});preview.addEventListener('pointerleave',e=>{if(e.pointerType==='mouse'){hover=false;restart()}});
  preview.addEventListener('focusin',()=>{focused=true;restart()});preview.addEventListener('focusout',e=>{if(!preview.contains(e.relatedTarget)){focused=false;restart()}});
  viewport.addEventListener('keydown',e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();manual(index+(e.key==='ArrowLeft'?-1:1))}});
  viewport.addEventListener('touchstart',e=>{pointer=e.touches[0]?.clientX??null},{passive:true});viewport.addEventListener('touchend',e=>{if(pointer!==null){const dx=(e.changedTouches[0]?.clientX??pointer)-pointer;if(Math.abs(dx)>45)manual(index+(dx<0?1:-1));pointer=null}},{passive:true});viewport.addEventListener('touchcancel',()=>{pointer=null},{passive:true});
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&moving){settle();jump(realPosition(index))}restart()});reduced.addEventListener?.('change',()=>{if(reduced.matches){if(moving){settle();jump(realPosition(index))}paused=true;pauseLabel()}restart()})
 }
 show(0);restart()
}
if(homeConfig.gallery){
 const preview=document.querySelector('.home-gallery-preview'),g=homeConfig.gallery;
 if(g.enabled===false){if(preview)preview.hidden=true}
 else{
  const requested=Array.isArray(g.photos)?g.photos.slice(0,10):g.albumId?[{albumId:g.albumId,image:g.image||''}]:[];
  if(requested.length){
   const albums=await read('data/gallery.json').catch(()=>null);
   if(albums){const slides=[],seen=new Set();
    for(const r of requested){const album=albums.find(a=>String(a.id)===String(r.albumId)),image=r.image?(album?.images?.includes(r.image)?r.image:''):album?.images?.[0];if(!safeImage(image)||seen.has(image))continue;seen.add(image);slides.push({image,id:album.id,en:album.titleEn||album.titleKo||'Gallery',ko:album.titleKo||album.titleEn||'갤러리'})}
    if(slides.length)mountHomeSlideshow(preview,slides);else if(preview)preview.hidden=true;
   }
  }
 }
}
const sections={research:document.querySelector('#home > #research'),featured:document.querySelector('#home > #featured-research'),updates:document.querySelector('#home > .home-updates-section'),impact:document.querySelector('#home > .home-impact'),people:document.querySelector('#home > #people')};
const defaults=['research','featured','updates','impact','people'];
const order=Array.isArray(homeConfig.order)?unique([...homeConfig.order.filter(k=>defaults.includes(k)),...defaults]):defaults;
const hidden=Array.isArray(homeConfig.hidden)?homeConfig.hidden:[];
for(const k of order){const section=sections[k];if(section){section.hidden=section.hidden||hidden.includes(k);document.getElementById('home').append(section)}}
const newsPanel=document.getElementById('news'),recentPanel=document.getElementById('publications');
newsPanel.hidden=homeConfig.news?.enabled===false||(!newsFailed&&!notices.length);recentPanel.hidden=homeConfig.recent?.enabled===false||(!papersFailed&&!recent.length);
const updates=document.querySelector('#home > .home-updates-section');if(newsPanel.hidden&&recentPanel.hidden)updates.hidden=true;
if(newsPanel.hidden!==recentPanel.hidden)updates.classList.add('single-update');
if(document.querySelector('.home-gallery-preview')?.hidden)document.querySelector('.people-editorial')?.classList.add('no-gallery');
window.ANMLReadImpactMetrics().then(d=>{if(!window.ANMLValidateImpactMetrics(d))throw Error('Invalid metrics');document.getElementById('home-citations').textContent=d.citations.toLocaleString('en-US');document.getElementById('home-h-index').textContent=d.h_index.toLocaleString('en-US');window.ANMLShowScholarSource(document.querySelector('#home .home-impact .wrap'),d)}).catch(()=>{document.getElementById('home-citations').title=document.getElementById('home-h-index').title='Citation metrics not available'});
}
}catch(error){console.error(error);for(const id of ['recent-publications','recent-news']){const e=document.getElementById(id);if(e){e.dataset.en='Unable to load records. Please refresh.';e.dataset.ko='자료를 불러오지 못했습니다. 새로고침해 주세요.';renderInline(e,document.documentElement.lang==='ko'?e.dataset.ko:e.dataset.en)}}}
window.ANMLApplySiteLabels?.();
window.ANMLFocusDraftPreview?.();

})();
