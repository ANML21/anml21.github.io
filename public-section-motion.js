
(()=>{
 'use strict';
 const topicTargets='.research-topic-detail > .research-field-image,.research-topic-detail > .research-topic-subsection,.research-topic-detail > .research-topic-publications';
 const contentBlockTargets='.professor-page .professor-profile,.professor-page #professor-section-5,.professor-page .professor-summary-group,.professor-page .professor-section > .section-accordion > summary,.facilities-page .facility-section > .section-accordion > summary,.facilities-page .facility-model-heading,.lecture-page .lecture-level-title,.seminar-content .weekly-next,.seminar-content .weekly-upcoming > h2,.seminar-content .weekly-history > summary';
 const blockTargets=topicTargets+','+contentBlockTargets;
 const targets=[
  blockTargets,
  '.detail-hero .wrap > *','.research-tabs','#research-panel-leader .research-leader-heading','#research-panel-leader .defect-approach',
  '#research-panel-leader .research-topic-heading','#research-panel-general .research-general-heading','#research-panel-general .lab-framework',
  '#detail-content .research-field-block','.intro-editorial-lead','.intro-campus-figure','.intro-editorial-chapter','.intro-editorial-next',
  '.lecture-card','.gallery-grid > *','.album-card','.detail-content > .detail-note',
  '.detail-content > h2','.facility-card','.member-card','.seminar-card'
 ];
 const groups=['.intro-editorial-chapters','.research-field-list','.lecture-grid','.gallery-grid','.album-grid'];
 const reveal=window.ANMLStartScrollReveal?.({
  targets,groups,blockTargets,accordion:true,
  exclude:'.archive-records,.paper-year-group,.paper-item,.archive-entry,.news-year,.record-pagination'
 });
 if(!reveal)return;
 const {reduce,scan,isRevealUnit,clearReveal,showImmediately,skipEntrance,skipsEntrance,unitsWithin}=reveal;
 // Release only records in the opening viewport, not the entire expanded group.
 document.addEventListener('anml-accordion-opening',e=>{
  const details=e.target;
  if(!(details instanceof Element))return;
  for(const el of details.querySelectorAll('[data-scroll-reveal]:not(.is-visible)')){
   if(el.closest('[hidden],[aria-hidden="true"]')||!el.getClientRects().length)continue;
   const rect=el.getBoundingClientRect();
   if(rect.bottom>0&&rect.top<window.innerHeight){
    showImmediately(el);
   }
  }
 });
 document.addEventListener('toggle',e=>{if(e.target instanceof Element&&e.target.matches('details[open]'))scan(e.target)},true);
 // Keyboard navigation must not focus a still-hidden content block.
 document.addEventListener('focusin',e=>{
  const el=e.target instanceof Element?e.target.closest(blockTargets):null;
  if(el&&el.hasAttribute('data-scroll-reveal'))showImmediately(el);
 });
 // One initial viewport entrance, independent of subsequent scroll reveals.
 // The top bar, title, side navigation and below-fold archive policy stay unchanged.
 let entranceDone=false;
 function initialContentEntrance(){
  if(entranceDone)return;
  entranceDone=true;
  const main=document.getElementById('detail-content');
  if(!main||main.querySelector('.research-topic-detail')||reduce?.matches||typeof Element.prototype.animate!=='function'||location.hash||window.scrollY>8||performance.getEntriesByType('navigation')[0]?.type==='back_forward')return;
  const viewport=window.innerHeight, candidates=[];
  const skip='.accordion-controls,.paper-controls,.news-controls,.news-category-tabs,.record-pagination,nav,.gallery-scroll-room,.alumni-table thead,.weekly-schedule thead,script,style,[aria-hidden="true"],[hidden]';
  const split='.archive-records,.paper-list,.paper-year-group,.news-year,.section-accordion,.section-accordion-body,.album-grid,.gallery-grid,.member-grid,.facility-grid,.facility-model-group,.facility-model-grid,.lecture-level,.intro-editorial-chapters,.research-field-list,.lecture-grid,.professor-summary-grid,.alumni-table-wrap,.alumni-table,.alumni-table tbody,.weekly-table-wrap,.weekly-schedule,.weekly-schedule tbody,[role="tabpanel"]';
  const records='.paper-item,.archive-entry,.album-card,.member-card,.facility-card,.research-field-block,.intro-editorial-chapter,.lecture-card,.news-record,.alumni-table tbody tr,.weekly-schedule tbody tr,'+contentBlockTargets;
  function visible(el){if(el.closest('[hidden],[aria-hidden="true"]')||!el.getClientRects().length)return false;const r=el.getBoundingClientRect();return r.height>0&&r.bottom>0&&r.top<viewport}
  function collect(el){
   if(el.matches(skip)||!visible(el))return;
   if(el.matches('.news-record:not(.archive-entry)'))return; // News already in the first viewport stays visible; avoid overlapping the year disclosure effect.
   if(el.matches(records)){candidates.push(el);return}
   if(el.matches('details:not([open])')){const summary=el.querySelector(':scope > summary');if(summary&&visible(summary))candidates.push(summary);return}
   if(isRevealUnit(el)&&!el.matches(split)){candidates.push(el);return}
   if(el.matches(split)||el.querySelector(records)||unitsWithin(el).length){
    // A semantic section with only text should still enter as one unit.
    if(el.matches('.intro-editorial-lead,.intro-campus-figure,.research-leader-heading,.research-general-heading,.defect-approach,.lab-framework')){candidates.push(el);return}
    for(const child of el.children)collect(child);
    return;
   }
   candidates.push(el);
  }
  [...main.children].forEach(collect);
  const running=new Set();
  candidates.forEach((el,index)=>{
   skipEntrance(el);
   if(el.contains(document.activeElement))return;
   // A previously registered scroll reveal must not run concurrently with the initial entrance.
   if(el.hasAttribute('data-scroll-reveal')){
    clearReveal(el);return;
   }
   // Initial entrance owns this block; no independent animation within it.
   unitsWithin(el).forEach(child=>{
    skipEntrance(child);
    if(child.hasAttribute('data-scroll-reveal'))clearReveal(child);
   });
   const animation=el.animate([{opacity:0,translate:'0 10px'},{opacity:1,translate:'0 0'}],{duration:420,delay:Math.min(index*60,180),easing:'cubic-bezier(.22,.61,.36,1)',fill:'backwards'});
   running.add(animation);
   animation.onfinish=animation.oncancel=()=>running.delete(animation);
   el.addEventListener('focusin',()=>animation.cancel(),{once:true});
  });
  reduce?.addEventListener?.('change',()=>{if(reduce.matches)for(const animation of running)animation.cancel()},{once:true});
 }
 document.addEventListener('anml-detail-rendered',initialContentEntrance,{once:true});
 if(window.ANMLDetailRendered)initialContentEntrance();
 // Research outputs, news and roster/schedule tables: animate complete records, not huge parent groups.
 // Use one pending/entered state for every record type; never hide an already visible record.
 function setupOutputRecordReveal(){
  const key=window.ANMLPageContext?.key;
  if(!['paper','leader-paper','patent','leader-patent','international-conference','local-conference','book','news','alumni','seminar'].includes(key))return;
  const main=document.getElementById('detail-content');
  if(!main)return;
  const recordSelector=key==='alumni'?'.alumni-table tbody tr':key==='seminar'?'.weekly-schedule tbody tr':key==='news'?'.news-archive .news-record':key==='paper'||key==='leader-paper'?'.paper-list .paper-item':'.archive-records .archive-entry';
   const records=[...main.querySelectorAll(recordSelector)];
   const pending=new Set();
   const available=el=>!el.closest('[hidden],details:not([open]),[aria-hidden="true"]')&&el.getClientRects().length>0;
   let frame=0;
   const observer=new IntersectionObserver(()=>schedule(),{threshold:0,rootMargin:'0px 0px -4% 0px'});
   function show(el,animate,index=0){
    if(!pending.delete(el))return;
    observer.unobserve(el);
    if(animate&&!reduce?.matches&&!el.contains(document.activeElement)){
     el.style.setProperty('--paper-scroll-delay',Math.min(index*60,180)+'ms');
     el.classList.add('paper-scroll-entered');
    }
    el.classList.remove('paper-scroll-pending');
   }
   function check(){
    frame=0;
    const edge=window.innerHeight*.96;let index=0;
    for(const el of pending){
     if(!el.isConnected||!main.contains(el)){show(el,false);continue}
     if(!available(el))continue;
     const r=el.getBoundingClientRect();
     if(r.bottom<=0)show(el,false);
     else if(el.closest('details[data-accordion-motion]')&&r.top<window.innerHeight)show(el,false);
     else if(r.top<edge)show(el,true,index++);
    }
   }
   function schedule(){if(!frame)frame=requestAnimationFrame(check)}
   const seen=new WeakSet();
   function observeRecord(el){
    if(seen.has(el))return;seen.add(el);
    const r=el.getBoundingClientRect();
    if(reduce?.matches||skipsEntrance(el)||(available(el)&&r.top<window.innerHeight))return;
    pending.add(el);el.classList.add('paper-scroll-pending');observer.observe(el);
   }
   for(const el of records)observeRecord(el);
   new MutationObserver(changes=>{
    for(const change of changes)for(const node of change.addedNodes){
     if(!(node instanceof Element))continue;
     if(node.matches(recordSelector))observeRecord(node);
     node.querySelectorAll(recordSelector).forEach(observeRecord);
    }
    schedule();
   }).observe(main,{childList:true,subtree:true});
   // Scroll and disclosure events also check geometry, including late-loading cover images.
   window.addEventListener('scroll',schedule,{passive:true});
   window.addEventListener('resize',schedule,{passive:true});
   main.addEventListener('anml-accordion-opening',e=>{
    const details=e.target;
    if(!(details instanceof Element))return;
    for(const el of pending){
     if(!details.contains(el)||!available(el))continue;
     const r=el.getBoundingClientRect();
     if(r.bottom>0&&r.top<window.innerHeight)show(el,false);
    }
    schedule();
   });
   main.addEventListener('toggle',schedule,true);
   main.addEventListener('load',schedule,true);
   main.addEventListener('input',schedule);
   main.addEventListener('change',schedule);
   main.addEventListener('focusin',e=>{const el=e.target.closest(recordSelector);if(el)show(el,false)});
   reduce?.addEventListener?.('change',()=>{if(reduce.matches)for(const el of pending)show(el,false)});
   schedule();
 }
 document.addEventListener('anml-detail-rendered',setupOutputRecordReveal,{once:true});
 if(window.ANMLDetailRendered)setupOutputRecordReveal();
})();


(()=>{
  const main=document.getElementById('detail-content');
  if(!main||!window.CSS?.highlights||typeof Highlight!=='function')return;
  const targets={'paper-search':'.paper-item','archive-search':'.archive-entry','news-search':'.news-record','gallery-search':'.album-card','alumni-search':'tbody tr'};
  const inputSelector=Object.keys(targets).map(id=>'#'+id).join(',');
  const highlightName='anml-search-match';
  const blockSelector='h1,h2,h3,h4,h5,h6,p,div,li,td,th,small,summary,figcaption,article,section';
  function normalized(parts,id){
    let value='',map=[];
    for(const node of parts){
      let offset=0;
      for(const character of node.data){
        const end=offset+character.length;
        const s=(id==='archive-search'||id==='news-search'?character:character.normalize('NFKC')).toLowerCase();
        for(let i=0;i<s.length;i++){value+=s[i];map.push({node,start:offset,end})}
        offset=end;
      }
    }
    if(id==='paper-search'){
      const replace=(pattern,keep)=>{
        let out='',next=[],last=0;
        for(const m of value.matchAll(pattern)){
          out+=value.slice(last,m.index);next.push(...map.slice(last,m.index));
          for(const [character,start,end] of keep(m)){out+=character;next.push({first:map[m.index+start],last:map[m.index+end]})}
          last=m.index+m[0].length;
        }
        out+=value.slice(last);next.push(...map.slice(last));value=out;map=next;
      };
      replace(/\s+/g,m=>[[' ',0,m[0].length-1]]);
      replace(/\.\s*-/g,m=>[['.',0,0],['-',m[0].length-1,m[0].length-1]]);
    }
    return {value,map};
  }
  const first=p=>p.first?first(p.first):p;
  const last=p=>p.last?last(p.last):p;
  function refresh(){
    const input=main.querySelector(inputSelector);
    const id=input?.id;
    let q=input?.value.trim()||'';
    if(!q){CSS.highlights.delete(highlightName);return}
    q=(id==='archive-search'||id==='news-search'?q:q.normalize('NFKC')).toLowerCase();
    if(id==='paper-search')q=q.replace(/\s+/g,' ').replace(/\.\s*-/g,'.-');
    const ranges=[];
    for(const root of main.querySelectorAll(targets[id])){
      if(root.closest('[hidden]'))continue;
      const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
      let parts=[],block=null;
      function scan(){
        if(!parts.length)return;
        const {value,map}=normalized(parts,id);
        for(let at=value.indexOf(q);at!==-1;at=value.indexOf(q,at+q.length)){
          const start=first(map[at]),end=last(map[at+q.length-1]);
          const range=document.createRange();
          range.setStart(start.node,start.start);range.setEnd(end.node,end.end);ranges.push(range);
        }
        parts=[];
      }
      for(let node=walker.nextNode();node;node=walker.nextNode()){
        const parent=node.parentElement;
        if(parent.closest('[hidden],script,style,button,.alumni-mobile-label')){scan();block=null;continue}
        const next=parent.closest(blockSelector)||root;
        if(block!==next){scan();block=next}
        parts.push(node);
      }
      scan();
    }
    if(ranges.length)CSS.highlights.set(highlightName,new Highlight(...ranges));
    else CSS.highlights.delete(highlightName);
  }
  let pending=false;
  function schedule(){
    if(pending)return;
    pending=true;requestAnimationFrame(()=>{pending=false;refresh()});
  }
  main.addEventListener('input',event=>{if(event.target.matches(inputSelector))schedule()});
  main.addEventListener('change',schedule);
  new MutationObserver(schedule).observe(main,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['hidden']});
  schedule();
})();
