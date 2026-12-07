
(()=>{
  'use strict';
  const stage=document.getElementById('field-stage'), canvas=document.getElementById('field-canvas'), button=document.getElementById('field-motion');
  if(!stage||!canvas||!button||stage.closest('[hidden]'))return;
  const ctx=canvas.getContext('2d',{alpha:true}); if(!ctx)return;
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
  const coarse=window.matchMedia('(pointer:coarse)');
  const TAU=Math.PI*2;
  const nu=coarse.matches?43:61,nv=coarse.matches?29:40,N=3*nu*nv;
  const base=new Float32Array(N*7);
  const bins=Array.from({length:20},()=>[]);
  const screen=new Float32Array(N*3);
  const palette=Array.from({length:20},(_,i)=>{const t=i/19;const a=t<.65?t/.65:(t-.65)/.35;const lo=t<.65?[61,111,146]:[123,201,207],hi=t<.65?[123,201,207]:[232,248,245];return 'rgba('+lo.map((v,j)=>Math.round(v+(hi[j]-v)*a)).join(',')+','+(.29+.64*t).toFixed(2)+')';});
  let k=0;
  for(let l=0;l<3;l++){
    const angle=[-.10,.07,-.045][l],ca=Math.cos(angle),sa=Math.sin(angle);
    const w=1.76*(1-.04*(2-l)),d=1.13*(1-.04*(2-l));
    for(let i=0;i<nu;i++){
      const u=i/(nu-1)*2-1;
      for(let j=0;j<nv;j++){
        const v=j/(nv-1)*2-1;
        const x=u*w*(.96+.045*Math.cos(2.6*v+.65*l))+.085*Math.sin(2.9*v+.7*l)*u*u;
        const y=v*d*(.96+.045*Math.sin(3.3*u+.4*l))+.09*Math.sin(3.7*u+.5*l)*v*v;
        const z=(l-1)*.79+.19*Math.sin(2.15*u+1.05*v+.5*l)+.10*Math.cos(2.8*v-1.1*u+.35*l)+.055*u*v;
        const phase=2.3*u+1.7*v+.55*l;
        base[k++]=x*ca-y*sa+[.04,-.09,.05][l];base[k++]=x*sa+y*ca+[-.02,.04,-.04][l];base[k++]=z;
        base[k++]=Math.cos(phase);base[k++]=Math.sin(phase);base[k++]=l; base[k++]=Math.max(Math.abs(u),Math.abs(v))**5;
      }
    }
  }
  let width=0,height=0,dpr=1,active=false,paused=reduced.matches,visible=true,frame=0,last=0,time=0,mx=0,my=0,tx=0,ty=0,inside=false,hover=0;
  let rect;
  function resize(){
    const r=stage.getBoundingClientRect();width=r.width;height=r.height;if(!width||!height)return;
    dpr=Math.min(window.devicePixelRatio||1,1.75);canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);rect=r;draw();
  }
  function draw(){
    if(!width||!height)return;
    ctx.clearRect(0,0,width,height);
    const scale=Math.min(width/4.45,height/3.85),centerX=width*.5,centerY=height*.5;
    const ax=.88+my*.12+.045*Math.sin(time*.33),ay=-.14+mx*.20+.055*Math.sin(time*.23),az=-.23+.035*Math.cos(time*.31);
    const cx=Math.cos(ax),sx=Math.sin(ax),cy=Math.cos(ay),sy=Math.sin(ay),cz=Math.cos(az),sz=Math.sin(az);
    const waveS=Math.sin(time*.65),waveC=Math.cos(time*.65);
    const pointerX=(mx+1)*width/2,pointerY=(my+1)*height/2,reach=width*.16,reach2=reach*reach;
    bins.forEach(b=>b.length=0);
    for(let i=0;i<N;i++){
      const p=i*7,x=base[p],y=base[p+1],layer=base[p+5],edge=base[p+6];
      const z=base[p+2]+.075*(base[p+3]*waveS+base[p+4]*waveC)+.035*(layer-1)*hover;
      const y1=y*cx-z*sx,z1=y*sx+z*cx,x2=x*cy+z1*sy,z2=-x*sy+z1*cy;
      const X=x2*cz-y1*sz,Y=x2*sz+y1*cz;
      const persp=7/(7-z2);
      let px=centerX+X*scale*persp,py=centerY-Y*scale*persp;
      let local=0;
      if(hover>.005){const dx=px-pointerX,dy=py-pointerY,d2=dx*dx+dy*dy;if(d2<reach2){local=(1-d2/reach2)**2*hover;const strength=local*8/(Math.sqrt(d2)+7);px+=dx*strength;py+=dy*strength;}}
      const depth=Math.max(0,Math.min(1,(z2+2.15)/4.3));
      const tone=Math.max(0,Math.min(19,Math.round((.09+.43*depth+.13*layer+.09*edge+.15*local)*19)));
      const radius=Math.max(.42,Math.min(1.8,scale*.009*(.77+.30*depth+.10*layer+.16*edge+.15*local)*persp));
      const q=i*3;screen[q]=px;screen[q+1]=py;screen[q+2]=radius;bins[tone].push(q);
    }
    for(let b=0;b<bins.length;b++){
      ctx.fillStyle=palette[b];ctx.beginPath();
      const items=bins[b];
      for(let j=0;j<items.length;j++){const q=items[j],x=screen[q],y=screen[q+1],r=screen[q+2];ctx.moveTo(x+r,y);ctx.arc(x,y,r,0,TAU);}
      ctx.fill();
    }
  }
  function tick(now){
    frame=0;if(!active)return;
    if(!last)last=now;
    const dt=now-last;
    if(dt>=1000/40){
      last=now;time+=Math.min(dt,60)/1000;
      mx+=(tx-mx)*.08;my+=(ty-my)*.08;hover+=((inside?1:0)-hover)*.075;
      draw();
    }
    frame=requestAnimationFrame(tick);
  }
  function sync(){
    const shouldRun=!paused&&!reduced.matches&&visible&&!document.hidden;
    button.setAttribute('aria-pressed',String(paused));button.setAttribute('aria-label',paused?'Resume artwork animation':'Pause artwork animation');button.title=paused?'Resume animation':'Pause animation';
    if(shouldRun&&!active){active=true;last=0;frame=requestAnimationFrame(tick);}
    else if(!shouldRun&&active){active=false;cancelAnimationFrame(frame);frame=0;}
  }
  stage.addEventListener('pointermove',e=>{if(e.pointerType==='touch'||paused||reduced.matches)return;rect=stage.getBoundingClientRect();tx=Math.max(-1,Math.min(1,2*(e.clientX-rect.left)/rect.width-1));ty=Math.max(-1,Math.min(1,2*(e.clientY-rect.top)/rect.height-1));inside=true;});
  stage.addEventListener('pointerleave',()=>{tx=ty=0;inside=false;});
  button.addEventListener('click',()=>{paused=!paused;sync();});
  reduced.addEventListener?.('change',()=>{paused=reduced.matches;mx=my=tx=ty=hover=0;inside=false;draw();sync();});
  document.addEventListener('visibilitychange',sync);
  if('ResizeObserver'in window)new ResizeObserver(resize).observe(stage);else window.addEventListener('resize',resize);
  if('IntersectionObserver'in window)new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;sync();},{threshold:.02}).observe(stage);
  resize();stage.dataset.fallback='false';sync();
})();
