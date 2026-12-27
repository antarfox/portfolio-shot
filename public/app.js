if (new URLSearchParams(location.search).get("theme")==="bento") document.documentElement.classList.add("theme-bento");
const q=id=>document.getElementById(id);
const form=q('capture-form'),button=q('capture'),download=q('download'),status=q('status');
let token='',currentId=null,pollTimer;
function setStatus(state,text){status.dataset.state=state;q('status-text').textContent=text}
function clearOutput(){download.disabled=true;q('cover-file').hidden=true;q('warnings').hidden=true;for(const key of ['desktop','mobile']){q(key+'-file').hidden=true;q(key+'-preview').querySelector('img')?.remove();q(key+'-preview').querySelector('.empty').hidden=false}}
function render(job){
 if(!job)return;
 setStatus(job.status,job.status==='error'?job.error:job.stage);
 button.disabled=job.status==='working';
 if(job.status==='working'){clearTimeout(pollTimer);pollTimer=setTimeout(refresh,850);return}
 if(job.status==='error')return;
 currentId=job.id;
 for(const key of ['desktop','mobile']){
  const info=job.output[key],box=q(key+'-preview');box.querySelector('img')?.remove();box.querySelector('.empty').hidden=true;
  const img=document.createElement('img');img.alt=key+' full page screenshot';img.src=info.file;box.append(img);
  q(key+'-dim').textContent=info.width+' × '+info.height;
  q(key+'-file').href=info.file;q(key+'-file').hidden=false;
 }
 const warnings=['desktop','mobile'].flatMap(key=>job.output[key].warnings.map(w=>key+': '+w));
 const warning=q('warnings');warning.replaceChildren();warning.hidden=!warnings.length;
 for(const w of warnings){const p=document.createElement('p');p.textContent=w;warning.append(p)}
 q('cover-file').href=job.output.cover.file;q('cover-file').hidden=false;download.disabled=false;
}
async function refresh(){try{let res=await fetch('/api/status');render(await res.json())}catch{button.disabled=false;setStatus('error','Local service connection lost. Restart the app if needed.')}}
form.addEventListener('submit',async e=>{
 e.preventDefault();if(!token){setStatus('error','Local session not ready. Reload the page.');return}
 clearTimeout(pollTimer);button.disabled=true;clearOutput();setStatus('working','Starting capture…');
 try{
 const res=await fetch('/api/capture',{method:'POST',headers:{'Content-Type':'application/json','X-Portfolio-Token':token},body:JSON.stringify({url:q('url').value,scale:Number(q('scale').value),settle:Number(q('settle').value),reducedMotion:q('motion').checked,projectLabel:q('project-label').value,credit:q('credit').value})});
 const data=await res.json();
 if(!res.ok)throw new Error(data.error||'Capture could not start.');
 render(data);
 }catch(e){button.disabled=false;setStatus('error',e.message)}
});
download.addEventListener('click',()=>{if(currentId)location.href='/result/'+currentId+'/portfolio-kit.zip'});
try{const r=await fetch('/api/session');token=(await r.json()).token;await refresh()}catch{setStatus('error','Local service connection lost.')}

// Native inner scrolling while a capture can move; explicitly forward boundary wheels to the workspace.
// Never intercept modifier zoom or horizontal gestures. No input or URL leaves this page.
for (const surface of document.querySelectorAll('.u-preview__surface--scroll')) {
  surface.addEventListener('wheel', event => {
    if (event.ctrlKey || event.metaKey || !event.deltaY || Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return;
    const max = surface.scrollHeight - surface.clientHeight;
    const canScroll = event.deltaY < 0 ? surface.scrollTop > 1 : surface.scrollTop < max - 1;
    if (canScroll || !event.cancelable) return;
    const page = document.scrollingElement;
    if (!page || (event.deltaY < 0 ? page.scrollTop <= 1 : page.scrollTop >= page.scrollHeight - page.clientHeight - 1)) return;
    const multiplier = event.deltaMode === 1 ? parseFloat(getComputedStyle(document.documentElement).fontSize) : event.deltaMode === 2 ? page.clientHeight : 1;
    event.preventDefault();
    page.scrollTop += event.deltaY * multiplier;
  }, { passive: false });
}
