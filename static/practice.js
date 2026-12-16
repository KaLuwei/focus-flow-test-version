'use strict';
const Practice=(()=>{
const base=`body{margin:0;padding:26px;color:#202845;background:#fff;font:16px/1.6 system-ui,sans-serif}
h1,h2,p{margin:0 0 14px}a{color:#5543bd}button,input{font:inherit;border-radius:8px;padding:8px 14px;border:1px solid #b4b8d0}button{cursor:pointer;background:#eeecff;color:#372975}article,li{background:#eff3ff;padding:16px;border-radius:12px}small{letter-spacing:.12em;color:#6857be;font-weight:700}`;
const mountain='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 300" width="720" height="300"><rect width="720" height="300" fill="#c8e6eb"/><circle cx="518" cy="100" r="56" fill="#ffa755"/><path d="M0 245L255 36 605 300H0Z" fill="#5263ad"/><path d="M100 300L433 128 720 240V300Z" fill="#25366b"/></svg>');
const catalog={};
function task(id,goal,tab,html,css,js,checks,solution){
 catalog[id]={goal,tab,code:{html,css,js},checks,solution};
}
const cards='<section>\n  <article>01　品牌</article>\n  <article>02　介面</article>\n  <article>03　插畫</article>\n</section>';
const menu='<button aria-expanded="false">作品分類</button>\n<nav hidden>海報 · 網站 · 攝影</nav>';
const hero='<article>\n  <small>FIELD NOTES　/　01</small>\n  <h1>沿著海岸散步</h1>\n  <p>在潮汐之間，記錄一座城市的顏色。</p>\n</article>';
const btn='<button>探索作品</button>';
task('tables','替兩個欄名加上 scope，讓表格資料有對應標題。','html','<table><tr><td>月份</td><td>銷量</td></tr><tr><td>六月</td><td>32</td></tr></table>','','',['使用表格','兩個欄標題','保留資料列'],'<table><tr><th scope="col">月份</th><th scope="col">銷量</th></tr><tr><td>六月</td><td>32</td></tr></table>');
task('feedback','將具體的修正提示與輸入欄位連結，並設置狀態區。','html','<label>電子郵件<input></label><p>請輸入含 @ 的地址。</p>','','',['保留輸入欄位','提示已與欄位連結','加入狀態回饋區'],'<label>電子郵件<input aria-describedby="hint"></label><p id="hint">請輸入含 @ 的地址。</p><p role="status"></p>');
task('semantic','把作品集首頁改成有主標題、導覽與主要內容的網頁。','html',
'<div>沐光設計</div>\n<div>精選作品</div>\n<article id="work">海岸攝影集</article>','','',
['只有一個非空白的 h1','nav 內的連結指向 #work','main 包住作品區塊'],
'<h1>沐光設計</h1>\n<nav><a href="#work">精選作品</a></nav>\n<main><article id="work">海岸攝影集</article></main>');
task('forms','讓訪客點選標籤就能輸入信箱，並阻止空白或格式錯誤的內容。','html',
'<form>\n  <p>電子信箱</p>\n  <input id="mail">\n  <button>訂閱</button>\n</form>','label{display:block;margin-bottom:8px}','','信箱欄有對應的標籤|使用 email 欄位|空白時無法送出'.split('|'),
'<form>\n  <label for="mail">電子信箱</label>\n  <input id="mail" type="email" required>\n  <button>訂閱</button>\n</form>');
task('box','讓卡片連同內距與邊框剛好填滿容器。','css',hero,'article { width:100%; padding:0; }','',
['採用 border-box','內距至少 16px','加上可見邊框且寬度不溢出'],'article {\n  width:100%; box-sizing:border-box;\n  padding:24px; border:2px solid #6552b8;\n}');
task('tokens','用同一個 --brand 變數控制標題與按鈕配色。','css','<h1>海岸日誌</h1>\n'+btn,'h1 {color:#473197}\nbutton {background:#225599;color:white}','','設定根元素的 --brand|標題文字與按鈕背景使用同色|兩處均使用 var(--brand)'.split('|'),':root{--brand:#5942b2}\nh1{color:var(--brand)}\nbutton{background:var(--brand);color:white}');
task('flex','讓導覽列兩端對齊，文字和按鈕垂直置中。','css','<nav>\n  <b>沐光設計</b>\n  <button>聯絡我</button>\n</nav>','nav { padding:16px; background:#eef5ff }','',['使用 Flexbox','交叉軸置中','兩端對齊'],'nav {\n  display:flex; align-items:center;\n  justify-content:space-between;\n  padding:16px; background:#eef5ff;\n}');
task('grid','把三張作品卡排成等寬三欄，留下 16px 的間隔。','css',cards,'section { display:block; }','',['使用 Grid','三欄等寬','列與欄間距均為 16px'],'section {\n  display:grid;\n  grid-template-columns:repeat(3,1fr);\n  gap:16px;\n}');
task('breakpoint','先做手機單欄，寬度達 48rem 時改成三欄。切換預覽尺寸看看。','css',cards,'section { display:grid; gap:12px; }','',['使用 Grid','有 48rem 或 768px 的最小寬度斷點','目前尺寸下欄數正確'],'section { display:grid; gap:12px; }\n@media (min-width:48rem) {\n  section {grid-template-columns:repeat(3,1fr)}\n}');
task('responsiveimg','讓山景照在窄螢幕縮小並維持比例。','css','<img alt="夕陽下的山稜" src="'+mountain+'">','img { height:200px; }','',['最大寬度為 100%','高度設為 auto','圖片不溢出且保持原始比例'],'img { max-width:100%; height:auto; object-fit:cover; }');
task('typeface','拉開標題與內文的字級差，並讓段落更容易閱讀。','css',hero,'h1 {font-size:18px}\np {font-size:14px;line-height:1.2}','','標題至少是內文的 1.5 倍|內文至少 16px|行高至少 1.5 倍'.split('|'),'h1 {font-size:32px}\np {font-size:18px;line-height:1.7}');
task('hierarchy','為主要行動使用深色底與白色文字，次要按鈕保留透明底與外框。','css','<button class="primary">送出作品</button>\n<button class="secondary">稍後再說</button>','button { margin:4px; }','',['主按鈕底色與次按鈕不同','主按鈕白字並有足夠對比','次按鈕透明且有外框'],'.primary { background:#45339a; color:white; }\n.secondary { background:transparent; border:1px solid #45339a; }');
task('events','按一下展開選單，再按一下收合，同步更新 aria-expanded。','js',menu,'nav {padding:16px;background:#f4f1fc}',"const btn = document.querySelector('button');\nconst nav = document.querySelector('nav');\n// 在這裡加入 click 事件",['第一次點擊會展開','展開時更新 aria-expanded','第二次點擊會收合並更新狀態'],`const btn=document.querySelector('button');
const nav=document.querySelector('nav');
btn.addEventListener('click',()=>{
  nav.hidden=!nav.hidden;
  btn.setAttribute('aria-expanded',String(!nav.hidden));
});`);
task('filter','輸入「海」只留下符合的作品。查無資料時顯示提示，清空後恢復全部。','js','<input aria-label="搜尋作品" placeholder="搜尋作品">\n<ul><li>海岸</li><li>山林</li></ul>\n<p hidden>找不到作品</p>','li{margin:6px}',"const q=document.querySelector('input');\n// 監聽 input 事件",['「海」只找到海岸','沒有結果時顯示提示','清空後顯示全部並隱藏提示'],`const q=document.querySelector('input');
const items=[...document.querySelectorAll('li')];
q.addEventListener('input',()=>{
  items.forEach(x=>x.hidden=!x.textContent.includes(q.value));
  document.querySelector('p').hidden=items.some(x=>!x.hidden);
});`);
task('keyboard','用原生按鈕取代 div，並讓鍵盤焦點清楚可見。先改 HTML，再改 CSS。','html','<div>探索作品</div>','/* 加上 :focus-visible 樣式 */','',['原生按鈕可聚焦','按鈕有可讀名稱','提供 focus-visible 外框'],'<button>探索作品</button>\n<style>\nbutton:focus-visible { outline:3px solid #5745bf; outline-offset:4px; }\n</style>');
task('alttext','第一張圖描述山景，第二張只是裝飾。分別設定合適的 alt。','html','<img src="'+mountain+'">\n<img src="'+mountain+'">','img{width:70%;display:block}img+img{width:48px;margin-top:12px;border-radius:50%}','','保留兩張圖|山景圖有描述|裝飾圖使用空白 alt 屬性'.split('|'),'<img alt="橘色夕陽落在藍色山稜後方" src="'+mountain+'">\n<img alt="" src="'+mountain+'">');
task('easing','滑鼠移上按鈕時向上移動 4px，用 0.25 秒平順過渡。','css',btn,'button:hover { background:#dcd4ff; }','',['過渡屬性包含 transform','時間為 0.25 秒','hover 套用 translateY(-4px)'],'button { transition:transform .25s ease-out; }\nbutton:hover { transform:translateY(-4px); }');
task('keyframes','製作淡入動畫，並為偏好減少動態效果的人停用動畫。','css',hero,'article {opacity:1}','',['定義從透明到不透明的影格','卡片套用動畫','減少動態時停用動畫'],'@keyframes fade {\n  from {opacity:0} to {opacity:1}\n}\narticle {animation:fade .8s ease-out}\n@media (prefers-reduced-motion:reduce) {\n  article {animation:none}\n}');
// Executed inside the opaque-origin preview only. Results are guidance, never grades.
function inspect(id){
 const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)],style=s=>getComputedStyle(q(s)),size=s=>parseFloat(style(s).fontSize);
 const css=all('style').slice(1).map(s=>s.textContent).join('').replace(/\/\*[\s\S]*?\*\//g,'').replace(/\s/g,'').toLowerCase();
 const visible=x=>!!x&&getComputedStyle(x).display!=='none'&&!x.hidden;
 const fits=el=>{
   const r=el.getBoundingClientRect(),box=el.parentElement.getBoundingClientRect(),p=getComputedStyle(el.parentElement);
   return r.left>=box.left+parseFloat(p.paddingLeft)-1 && r.right<=box.right-parseFloat(p.paddingRight)+1;
 };
 const cols=()=>style('section').gridTemplateColumns.split(' ');
 const contrast=color=>{
   const rgb=(color.match(/[\d.]+/g)||[]).slice(0,3).map(x=>x/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);
   return 1.05/(rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722+.05);
 };
 let b=q('button'),a=q('article'),i=q('input'),n=q('nav'),imgs=all('img');
 switch(id){
 case 'tables':return [q('table'),all('th[scope="col"]').length>=2,all('td').length>=2];
 case 'feedback':return [i,!!document.getElementById(i?.getAttribute('aria-describedby')),q('[role="status"]')];
 case 'semantic':return [all('h1').length===1&&q('h1').textContent.trim(),q('nav a[href="#work"]'),q('main #work')];
 case 'forms':return [i?.labels?.length&&i.labels[0].textContent.trim(),i?.type==='email',i?.required&&!i.disabled];
 case 'box':return [style('article').boxSizing==='border-box',parseFloat(style('article').paddingLeft)>=16,parseFloat(style('article').borderLeftWidth)>0&&fits(a)];
 case 'tokens':return [style('html').getPropertyValue('--brand').trim(),style('h1').color===style('button').backgroundColor,(css.match(/var\(--brand\)/g)||[]).length>=2];
 case 'flex':return [style('nav').display==='flex',style('nav').alignItems==='center',style('nav').justifyContent==='space-between'];
 case 'grid':return [style('section').display==='grid',cols().length===3&&cols().every(x=>Math.abs(parseFloat(x)-parseFloat(cols()[0]))<=1.1),style('section').gap==='16px'];
 case 'breakpoint':return [style('section').display==='grid',/min-width:(48rem|768px)/.test(css),cols().length===(matchMedia('(min-width:48rem)').matches?3:1)];
 case 'responsiveimg':return [style('img').maxWidth==='100%',css.includes('height:auto'),fits(imgs[0])&&imgs[0].naturalWidth>0&&Math.abs(imgs[0].height-imgs[0].width*imgs[0].naturalHeight/imgs[0].naturalWidth)<=1.1];
 case 'typeface':return [size('h1')>=size('p')*1.5,size('p')>=16,parseFloat(style('p').lineHeight)>=size('p')*1.5];
 case 'hierarchy':{const p=style('.primary'),s=style('.secondary');return [p.backgroundColor!==s.backgroundColor,p.color==='rgb(255, 255, 255)'&&contrast(p.backgroundColor)>=4.5&&!p.backgroundColor.endsWith(', 0)'),s.backgroundColor==='rgba(0, 0, 0, 0)'&&parseFloat(s.borderWidth)>0]}
 case 'events':{b.click();const open=visible(n),aria=b.getAttribute('aria-expanded')==='true';b.click();return [open,aria,!visible(n)&&b.getAttribute('aria-expanded')==='false']}
 case 'filter':{const query=v=>{i.value=v;i.dispatchEvent(new Event('input',{bubbles:true}));return all('li').filter(visible).map(x=>x.textContent).join('')};return [query('海')==='海岸',query('zzz')===''&&visible(q('p')),query('')==='海岸山林'&&!visible(q('p'))]}
 case 'keyboard':return [b&&b.tabIndex>=0&&!b.disabled,b?.textContent.trim()||b?.getAttribute('aria-label'),/:focus-visible\{[^}]*outline:[1-9]/.test(css)];
 case 'alttext':return [imgs.length===2,imgs[0]?.alt.trim(),imgs[1]?.getAttribute('alt')===''];
 case 'easing':return [style('button').transitionProperty.includes('transform'),style('button').transitionDuration==='0.25s',/:hover\{[^}]*translatey\(-4px\)/.test(css)];
 case 'keyframes':return [/@keyframes.*opacity:0.*opacity:1/.test(css),/article\{[^}]*animation:/.test(css),/prefers-reduced-motion:reduce.*animation:none/.test(css)];
 }
}
function boot(id,key,check){
 const send=data=>parent.postMessage({key,...data},'*');
 addEventListener('error',e=>send({error:e.message||'程式執行失敗'}));
 addEventListener('submit',e=>e.preventDefault());
 addEventListener('load',()=>{
   if(!check)return;
   const perform=()=>{try{send({results:inspect(id).map(Boolean)})}
   catch(e){send({error:'找不到指定的元素，請核對標籤與選擇器。'})}};
   let tries=0;const settle=()=>{if(innerWidth<100&&tries++<12)setTimeout(settle,45);else perform()};setTimeout(settle,65);
 });
}
function doc(code,setup=''){
 const end='</scr'+'ipt>';
 return '<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
 `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:; connect-src 'none'; base-uri 'none'; form-action 'none'; frame-src 'none'; object-src 'none'">`+
 '<style>'+base+'</style><style>'+code.css+'</style><body><script>'+setup+end+code.html+'<script>'+code.js.replace(/<\/script/gi,'<\\/script')+end+'</body></html>';
}
function mount(root,id,opts={}){
 const t=catalog[id], locked=!!opts.locked, teacher=!!opts.teacher;
 let tab=t.tab,code={...(opts.initial||t.code)},key='',dirty=false,delay,autosave,busy=null,version=0,active=true,width=0,started=false;
 const el=s=>root.querySelector(s),buttons=(map)=>Object.entries(map).map(([k,v])=>'<button type="button" data-p="'+k+'">'+v+'</button>').join('');
 root.classList.add('fflab');
 root.innerHTML=`<div class="labgoal"><div><small>實作任務</small><strong></strong></div><div class="labtools">${buttons({run:'執行預覽',check:'檢查作品'})}</div></div>
 <div class="labpair"><div class="labpane labdark"><div class="labtools">${buttons({html:'HTML',css:'CSS',js:'JavaScript'})}</div><textarea maxlength="30000" autocapitalize="off" spellcheck="false" autocorrect="off"></textarea></div>
 <div class="labpane"><div class="labtools previewtools"><b>預覽</b>${buttons({fit:'適應',mobile:'手機',desktop:'桌機'})}</div><div class="labcanvas"><iframe sandbox="allow-scripts" referrerpolicy="no-referrer" title="作品預覽"></iframe></div></div></div>
 <div class="labcoach"><div class="labtools">${buttons({coach:'實作提示',diff:'比對起始碼',stopRun:'停止預覽'})}</div><pre class="coachOut" aria-live="polite"></pre></div>
 <div class="laberror"  role="alert"></div>
 <div class="labcheck"><b>自我檢查</b><span></span><ul></ul></div>
 <div class="labfoot"><div class="labtools">${locked?'':buttons({reset:'還原起始碼',save:'儲存草稿'})}${teacher?'':buttons({download:'匯出 HTML'})}${opts.submit&&!locked?buttons({submit:'繳交作品'}):''}</div><small role="status"></small></div>
 ${locked?'':'<details><summary>查看參考寫法</summary><pre></pre><button type="button" data-p="apply">套用參考寫法</button> <small>可對照目前的寫法，手動修改後再檢查。</small></details>'}`;
 const editor=el('textarea'),frame=el('iframe'),state=el('[role=status]'),err=el('.laberror'),canvas=el('.labcanvas');
 const mark=(a,v)=>a.forEach(k=>el('[data-p='+k+']').setAttribute('aria-pressed',String(k===v)));
 el('strong').textContent=t.goal;editor.readOnly=locked;
 if(!locked)el('details pre').textContent=t.solution;let coachLevel=0,results=null;
 function switchTab(k){tab=k;editor.value=code[k];editor.setAttribute('aria-label',k+' 程式碼');mark(['html','css','js'],k)}
 function report(r){
   results=r;
   if(r&&opts.onCheck)opts.onCheck(r.every(Boolean));
   el('.labcheck span').textContent=r?r.filter(Boolean).length+' / 3 達成':'僅供練習';
   el('ul').innerHTML=t.checks.map((s,j)=>'<li class="'+(r?r[j]?'pass':'retry':'')+'">'+(r?r[j]?'符合　':'待調整　':'')+s+'</li>').join('');
 }
 function resize(){
   const w=canvas.clientWidth||1, scale=width?Math.min(1,w/width):1;
   frame.style.width=(width||w)+'px';frame.style.height=Math.ceil(canvas.clientHeight/scale)+'px';
   frame.style.transform='scale('+scale+')';
 }
 function run(check=false){
   clearTimeout(delay);started=true;err.textContent='';report(null);
   resize();key=Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-');
   frame.srcdoc=doc(code,inspect.toString()+'\n('+boot.toString()+')('+JSON.stringify(id)+',"'+key+'",'+check+')');
   resize();
 }
 function receive(e){
   if(e.source!==frame.contentWindow||!e.data||e.data.key!==key)return;
   if(e.data.error)err.textContent=String(e.data.error).slice(0,220);
   if(Array.isArray(e.data.results)&&e.data.results.length===3)report(e.data.results);
 }
 async function flush(){
   clearTimeout(autosave);
   if(busy)await busy;
   if(!dirty||!active)return;
   const current=version;
   busy=Promise.resolve().then(()=>opts.save({...code})).then(()=>{
     if(current===version){dirty=false;state.textContent='草稿已儲存'}
   }).catch(e=>{state.textContent='儲存失敗 · '+e.message;throw e}).finally(()=>busy=null);
   await busy;
 }
 function changed(){
   opts.onEdit?.();coachLevel=0;dirty=true;version++;state.textContent='尚未儲存';report(null);
   clearTimeout(delay);clearTimeout(autosave);
   delay=setTimeout(()=>run(),550);autosave=setTimeout(()=>flush().catch(()=>{}),1100);
 }
 editor.oninput=()=>{if(!locked){code[tab]=editor.value;changed()}};
 root.onclick=async e=>{
   const k=e.target.dataset.p;if(!k)return;
   if(['html','css','js'].includes(k))return switchTab(k);
   if(['fit','mobile','desktop'].includes(k)){
     width={fit:0,mobile:375,desktop:1024}[k];mark(['fit','mobile','desktop'],k);resize();report(null);return;
   }
   if(k==='stopRun'){frame.removeAttribute('srcdoc');frame.src='about:blank';key='';clearTimeout(delay);state.textContent='預覽已停止';return}
   if(k==='diff'){const orig=t.code[tab].split('\n'),current=code[tab].split('\n');let start=0,end=0;while(start<Math.min(orig.length,current.length)&&orig[start]===current[start])start++;while(end<Math.min(orig.length,current.length)-start&&orig[orig.length-1-end]===current[current.length-1-end])end++;const lines=[...orig.slice(start,orig.length-end).map(s=>'− '+s),...current.slice(start,current.length-end).map(s=>'+ '+s)];el('.coachOut').textContent=lines.length?'從第 '+(start+1)+' 行開始\n'+lines.join('\n'):'這個編輯區與起始碼相同。';return}
   if(k==='coach'){const q=globalThis.ffChallenges?.find(q=>q.video===id),bad=results?.indexOf(false)??-1;coachLevel=coachLevel%3+1;const error=err.textContent.trim();const texts=[error?'先處理預覽錯誤：'+error:bad>=0?'先檢查：'+t.checks[bad]:'本題目標：'+t.goal,q?.hint||t.checks[Math.max(0,bad)],q?.example||t.solution.split('\n')[0]];el('.coachOut').textContent='提示 '+coachLevel+' / 3　'+texts[coachLevel-1]+(q?'\n教材：'+q.title+' · 00:'+String(q.start).padStart(2,'0'):'');return}
   if(k==='run'||k==='check')return run(k==='check');
   if(k==='download'){
     const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([doc(code)],{type:'text/html;charset=utf-8'}));a.download='FocusFlow-'+id+'.html';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);return;
   }
   if(locked)return;
   if(k==='apply'&&confirm('將本題指定的編輯區改成參考寫法？')){code[t.tab]=t.solution;switchTab(t.tab);changed();editor.focus();return}
   if(k==='reset'&&confirm('將此題三個編輯區還原為起始碼？')){code={...t.code};switchTab(t.tab);changed();return}
   if(k==='save'){if(!dirty){dirty=true;version++}await flush().catch(()=>{});return}
   if(k==='submit'&&confirm('確定繳交目前版本？送出後需等老師退回才能修改。')){
     e.target.disabled=true;editor.readOnly=true;
     try{await flush();await opts.submit({...code})}catch(ex){state.textContent=ex.message}
     finally{e.target.disabled=false;editor.readOnly=false}
   }
 };
 const obs=new ResizeObserver(resize);obs.observe(canvas);addEventListener('message',receive);
 switchTab(tab);mark(['fit','mobile','desktop'],'fit');report(null);
 if(!teacher)run();else frame.srcdoc='<p style="font:16px system-ui;padding:20px;color:#565477">請先檢閱程式碼，再按「執行預覽」或「檢查作品」。</p>';
 return {flush,getCode:()=>({...code}),get dirty(){return dirty},stop(){active=false;clearTimeout(delay);clearTimeout(autosave);obs.disconnect();removeEventListener('message',receive);root.onclick=null}};
}
return {has:id=>Object.hasOwnProperty.call(catalog,id),mount,catalog};
})();
