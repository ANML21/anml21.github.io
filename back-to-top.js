(()=>{'use strict';
const button=document.createElement('button');button.type='button';button.className='anml-back-top';button.tabIndex=-1;button.setAttribute('aria-hidden','true');
button.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 11l7-7 7 7M12 4v16"/></svg>';
document.body.append(button);
const root=document.documentElement;
function label(){const text=root.lang==='ko'?'맨 위로':'Back to top';button.setAttribute('aria-label',text);button.title=text}
let visible=false,queued=false;
function sync(){queued=false;const show=window.scrollY>Math.max(400,window.innerHeight*.65);if(show!==visible){visible=show;button.classList.toggle('is-visible',show);button.tabIndex=show?0:-1;button.setAttribute('aria-hidden',String(!show));if(!show&&document.activeElement===button)button.blur()}}
function schedule(){if(!queued){queued=true;requestAnimationFrame(sync)}}
button.addEventListener('click',()=>window.scrollTo({top:0,behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'}));
window.addEventListener('scroll',schedule,{passive:true});window.addEventListener('resize',schedule);
new MutationObserver(label).observe(root,{attributes:true,attributeFilter:['lang']});
label();sync();
})();