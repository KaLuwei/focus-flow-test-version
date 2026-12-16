'use strict';
const glyphs18={
 menu:'M3 6h18M3 12h18M3 18h18',theme:'M20 15a8.8 8.8 0 0 1-11-11A8.7 8.7 0 1 0 20 15Z',
 sun:'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2 M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
 bell:'M4 17h16l-2-3V9a6 6 0 1 0-12 0v5Zm6 3a2 2 0 0 0 4 0',report:'M12 3 1.8 20h20.4ZM12 9v5m0 2v1',
 user:'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21v-2c0-6 16-6 16 0v2',
 help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM9 9a3 3 0 1 1 5 2c-2 1-2 2-2 3m0 2v1'};
const glyph18=id=>`<svg aria-hidden="true" viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${glyphs18[id]}"/></svg>`;
const toolsList18=[['bell','通知'],['report','問題回報'],['user','個人資料'],['help','操作導覽']];
const util18=()=>toolsList18.map(([i,n])=>`<button class="ib" type="button" title="${n}" aria-label="${n}" data-act="${i==='help'?'tour':'nav'}" data-id="${n}">${glyph18(i)}</button>`).join('');
let collapsed18=matchMedia('(max-width:760px)').matches,scope18='已修';
function rail18(){
 const nav=document.querySelector('#nav'),toggle=document.querySelector('#rail18');
 document.body.classList.toggle('fold18',collapsed18);
 if(nav)nav.inert=collapsed18;
 if(toggle){toggle.innerHTML=glyph18('menu');toggle.setAttribute('aria-expanded',String(!collapsed18));toggle.setAttribute('aria-label',collapsed18?'展開導覽列':'收合導覽列');toggle.onclick=()=>{collapsed18=!collapsed18;rail18()}}
 for(const b of document.querySelectorAll('.themeToggle')){b.innerHTML=glyph18(document.documentElement.classList.contains('night')?'sun':'theme');b.title='切換明暗'}
}
addEventListener('DOMContentLoaded',rail18);
new MutationObserver(rail18).observe(document.documentElement,{attributes:true,attributeFilter:['class']});
async function overview18(){
 const result=await api('catalog'),all=result.items,owned=new Set(home.courses.map(k=>k.id));pathRows=(await api('roadmap')).items;
 const visible=(k,f)=>f==='互動'?pathRows.some(r=>r.course===k&&PlayLab.has(r.id)):owned.has(k)===(f==='已修');
 const filters=['已修','未修','互動'].map(f=>button(f+'課程（'+all.filter(x=>visible(x.id,f)).length+'）','courseFilter18',f,scope18===f?'primary':'')).join('');
 return heading('系統課程','查看修課進度，從待辦接續學習。')+pathMetrics(pathRows)+'<div class="actions filter18">'+filters+'</div><div class="course18">'+all.filter(k=>visible(k.id,scope18)).map(k=>{
 const items=pathRows.filter(r=>r.course===k.id);return card(k.title,'<p>'+E(k.description)+'</p>'+(owned.has(k.id)?'<small>影片完成 '+items.filter(r=>r.watched).length+' / '+items.length+'</small>'+items.map(r=>'<div class="unit18"><b>'+E(r.title)+'</b>'+button(PlayLab.has(r.id)?'進入課堂':r.watched?'重看':'繼續學習','pathFilm',pathRows.indexOf(r),'soft')+(r.practice?button(['pending','approved'].includes(r.status)?'查看作品':r.status==='returned'?'修改作品':'待辦實作','pathLab',pathRows.indexOf(r)):'')+'</div>').join(''):tag('未修課程')))}).join('')+'</div>';
}
async function pick18(){
 pathRows=(await api('roadmap')).items;
 const groups=home.courses.map(k=>{const tasks=pathRows.filter(r=>r.course===k.id&&r.practice&&!['approved','pending'].includes(r.status));return tasks.length?card(k.title,tasks.map(r=>'<div class="unit18"><b>'+E(r.title)+'</b>'+tag(labStatus[r.status])+button('開啟任務','pathLab',pathRows.indexOf(r),'soft')+'</div>').join('')):''});
 return heading('實作練習','選擇要做的任務。已送出與已通過的作品可回到系統課程查看。')+'<div class="course18">'+(groups.join('')||empty('目前沒有待做實作。'))+'</div>';
}


document.addEventListener('click',e=>{if(e.target.closest('#nav button')&&matchMedia('(max-width:760px)').matches){collapsed18=true;rail18()}});
