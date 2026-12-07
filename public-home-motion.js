
(()=>{
 const targets=[
  '.hero-copy > .eyebrow','.hero-copy > .hero-main-title','.hero-copy > .hero-intro','.hero-copy > .hero-actions',
  '.home-research-integrated > .wrap > .editorial-kicker','.home-research-integrated .research-mission','.home-research-integrated .research-integrated-areas > .section-head','.research-editorial-list > *',
  '.home-featured .section-head','.featured-grid > *',
  '.home-updates-section #news > .editorial-kicker','.home-updates-section #news > .section-head','#recent-news > *',
  '.home-updates-section #publications > .editorial-kicker','.home-updates-section #publications > .section-head','#recent-publications > *',
  '.home-impact .section-head','.impact-grid > *','.home-people .section-head','.people-summary','.home-gallery-preview'
 ];
 const groups=['.hero-copy','.research-editorial-list','.featured-grid','#recent-news','#recent-publications','.impact-grid','.people-editorial'];
 window.ANMLStartScrollReveal?.({targets,groups});
})();


(()=>{
 const hero=document.querySelector('#home > .hero'),header=document.querySelector('header.top'),cue=hero?.querySelector('.hero-scroll-cue');
 if(!hero||!header||!cue)return;
 const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
 function measure(){hero.style.setProperty('--hero-header-height',Math.ceil(header.getBoundingClientRect().height)+'px')}
 measure();
 if('ResizeObserver' in window)new ResizeObserver(measure).observe(header);
 window.addEventListener('resize',measure,{passive:true});
 let frame=0;
 function update(){frame=0;if(reduced.matches){hero.style.removeProperty('--hero-depth');return}const rect=hero.getBoundingClientRect();const scroll=Math.max(0,Math.min(rect.height,header.getBoundingClientRect().bottom-rect.top));hero.style.setProperty('--hero-depth',Math.min(72,scroll*.12).toFixed(1)+'px')}
 function request(){if(!frame)frame=requestAnimationFrame(update)}
 window.addEventListener('scroll',request,{passive:true});window.addEventListener('resize',request,{passive:true});reduced.addEventListener?.('change',request);request();
 cue.addEventListener('click',e=>{
  const target=[...hero.parentElement.children].find(el=>el!==hero&&el.tagName==='SECTION'&&!el.hidden);
  if(!target)return;e.preventDefault();target.scrollIntoView({behavior:reduced.matches?'instant':'smooth',block:'start'});
 });
})();
