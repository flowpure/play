/* A04 — fit the approved native 240×360 shell; no game mutations. */
(() => {
  'use strict';
  const shell=document.getElementById('playRelicSurface'), sidebar=shell&&shell.parentElement;
  if(!shell||!sidebar)return;
  function fit(){
    const width=sidebar.clientWidth;
    if(!width)return;
    const mobile=matchMedia('(max-width:800px)').matches;
    const height=mobile?Math.max(360,Math.min(750,width*1.5)):sidebar.clientHeight;
    if(!height)return;
    const dpr=window.devicePixelRatio||1;
    const available=Math.min(width/240,height/360);
    const step=Math.floor(available*dpr+1e-6)/dpr;
    const scale=step>0?step:available;
    shell.style.width=(240*scale)+'px';
    shell.style.height=(360*scale)+'px';
    shell.style.setProperty('--u',scale+'px');
    shell.dataset.pixelScale=String(scale*dpr);
    shell.dataset.integerPixels=String(Math.abs(scale*dpr-Math.round(scale*dpr))<1e-6);
  }
  function sync(){
    const overview=document.getElementById('playDefaultOverview');
    shell.classList.toggle('is-detail',!!overview&&overview.hidden);
  }
  if(typeof ResizeObserver==='function')new ResizeObserver(fit).observe(sidebar);
  window.addEventListener('resize',fit,{passive:true});
  const overview=document.getElementById('playDefaultOverview');
  if(overview)new MutationObserver(sync).observe(overview,{attributes:true,attributeFilter:['hidden']});
  fit();sync();
})();
