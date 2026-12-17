'use strict';
const roles18={student:'學生 A',learner:'學生 B',teacher:'教師',admin:'管理員'};
const pages18=['系統課程','教學短片','實作練習','班級社群','學習工坊'];
let actor='',owner='student',pageName='',filter18='已修',courseFilter='',mode18='lesson';
const clean18=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function get18(k,defaultValue){try{return JSON.parse(localStorage.getItem('ff18.'+k))??defaultValue}catch{return defaultValue}}
function put18(k,value){try{localStorage.setItem('ff18.'+k,JSON.stringify(value));return true}catch{$('offlineView').insertAdjacentHTML('afterbegin','<p role="alert">此瀏覽器目前無法儲存紀錄。</p>');return false}}
function mine18(k){return owner==='learner'?['css', 'layout', 'rwd', 'motion', 'eventlab', 'branchlab', 'gridlab', 'easelab', 'keylab', 'scrolllab'].includes(k):!['discovery','perf'].includes(k)}
function name18(who){return get18('name.'+who,roles18[who])}
function chooseOwner(who){owner=who;key='focusflow.studio.18.'+who;rows=fresh();try{const data=localStorage.getItem(key)||(who==='student'&&(localStorage.getItem('focusflow.studio.17')||localStorage.getItem('focusflow.studio.8')));if(data)rows=validate(data)}catch{}loaded=-1;idx=lessons.findIndex(l=>mine18(l.course))}
async function closeDetail(){PlayLab.release();await ed?.flush();ed?.stop();ed=null;movie.pause();position();loaded=-1;movie.removeAttribute('src');movie.load();$('page').hidden=true}
function portal(){
 delete document.body.dataset.workspace;document.body.classList.add('entry');$('desk18').hidden=true;$('portal').hidden=false;$('portal').innerHTML='<div id="studioTop"><div><b>focus flow test version</b></div><button class="themeToggle" aria-label="切換明暗"></button></div>'+Studio.login('<section class="box rolePick"><h2>進入示範教室</h2><p>選擇帳號，直接進入工作區。</p>'+Object.entries(roles18).map(([id,n])=>`<button data-role="${id}" ${rights19(id).active?'':'disabled'}>${n}${rights19(id).active?'':'（已停用）'}</button>`).join('')+'</section>');
 $('portal').querySelector('.themeToggle').onclick=Studio.theme;rail18();
 $('portal').onclick=e=>{const b=e.target.closest('[data-role]');if(!b||!rights19(b.dataset.role).active)return;actor=b.dataset.role;activeTab19={};gradeFilter19='全部';chooseOwner(actor==='learner'?'learner':'student');filter18='已修';courseFilter='';teacher=actor==='teacher';$('portal').querySelector('video')?.pause();$('portal').replaceChildren();$('portal').hidden=true;document.body.classList.remove('entry');$('desk18').hidden=false;const initial=PlayLab.requested();
 if(initial && !teacher && actor!=='admin' && showClassLink(initial))return;
 go18(actor==='admin'?'AI 使用量':actor==='teacher'?'課程與教學':'系統課程')};
}
function deskNav(){
 document.body.dataset.workspace=actor==='admin'||actor==='teacher'?actor:'student';
 const list=actor==='admin'?adminMenu19:actor==='teacher'?teacherMenu19:pages18;
 $('nav').innerHTML='<div class="navWrap"><strong>'+roles18[actor]+'工作區</strong>'+list.map(n=>`<button data-p="${n}" class="${n===pageName?'on':''}">${n}</button>`).join('')+'</div>';
 $('phead').innerHTML=`<button class="ib" id="rail18" aria-controls="nav"></button><b class="brand">focus flow test version</b><span class="spacer"></span><button aria-label="切換明暗" class="themeToggle"></button><span class="iconBar18">${toolsList18.filter(([id])=>actor!=='admin'||id==='help').map(([id,n])=>`<button class="ib" data-p="${n}" aria-label="${n}" title="${n}">${glyph18(id)}</button>`).join('')}</span><button id="out18">登出</button>`;
 $('phead').querySelector('.themeToggle').onclick=Studio.theme;$('out18').onclick=async()=>{await closeDetail();PlayLab.setRoute(null,null);actor='';portal()};rail18();
}
const card18=(title,body)=>`<section class="box"><h2>${clean18(title)}</h2>${body}</section>`;
const selector18=(value,all=false)=>`<select id="pickCourse" aria-label="篩選課程">${all?'<option value="">全部已修課程</option>':''}${Object.entries(bundle.names).filter(([k])=>mine18(k)).map(([k,n])=>`<option value="${k}" ${value===k?'selected':''}>${clean18(n)}</option>`).join('')}</select>`;
const lessonAction=(i,n,m)=>`<button data-unit="${i}" data-mode="${m}">${n}</button>`;
function enrolledItems(){return lessons.map((l,i)=>({...l,i})).filter(l=>mine18(l.course))}
async function go18(name){
 if(actor&&!rights19(actor).active){await closeDetail();actor='';portal();return}
 if(actor==='admin'&&![...adminMenu19,'操作導覽'].includes(name))name='AI 使用量';
 if(name==='操作導覽'){Studio.showGuide(actor==='student'||actor==='learner');return}
 await closeDetail();PlayLab.setRoute(null,null);pageName=name;deskNav();const view=$('offlineView');view.hidden=false;view.innerHTML='';const items=enrolledItems(),names=bundle.names;
 const render=body=>view.innerHTML='<div class="heading"><h1>'+clean18(name)+'</h1></div>'+body;
 if(actor==='admin'||actor==='teacher'&&teacherMenu19.includes(name)&&name!=='班級社群'){staffLocal19(name);return}
 if(name==='系統課程'){
 const visible=(k,f)=>f==='互動'?items.some(l=>l.course===k&&PlayLab.has(l.id)):mine18(k)===(f==='已修');
 const buttons=['已修','未修','互動'].map(f=>`<button data-filter="${f}" class="${f===filter18?'main':''}">${f}課程（${Object.keys(names).filter(k=>visible(k,f)).length}）</button>`).join('');
 render('<div class="tabs18">'+buttons+'</div><div class="course18">'+Object.entries(names).filter(([k])=>visible(k,filter18)).map(([k,n])=>card18(n,'<p>'+clean18(desc19(k))+'</p>'+(mine18(k)?items.filter(l=>l.course===k).map(l=>`<div class="unit18"><b>${l.title}</b>${lessonAction(l.i,PlayLab.has(l.id)?'進入課堂':rows[l.i].watched?'重看教材':'繼續學習','lesson')}${Practice.has(l.id)?lessonAction(l.i,['pending','approved'].includes(status(rows[l.i]))?'查看作品':'待辦實作','lab'):''}</div>`).join(''):'<small>未修課程</small>'))).join('')+'</div>');
 }else if(name==='教學短片'){
 render(selector18(courseFilter,true)+'<div class="recaps18">'+items.filter(l=>!courseFilter||courseFilter===l.course).map(l=>`<article class="box"><small>${names[l.course]}</small><h2>${l.title}</h2><video controls playsinline preload="none" data-recap="${l.i}" aria-label="${l.title}短片" poster="${l.shortCover}"></video>${lessonAction(l.i,'回看教材','lesson')}</article>`).join('')+'</div>');
 view.querySelectorAll('[data-recap]').forEach(v=>{v.src=lessons[+v.dataset.recap].short;v.onplay=()=>view.querySelectorAll('video').forEach(other=>{if(other!==v)other.pause()})});
 }else if(name==='實作練習'||name==='作業批改'){
 const review=name==='作業批改';const pending=items.filter(l=>Practice.has(l.id)&&(review?rows[l.i].history.length:!['pending','approved'].includes(status(rows[l.i]))));
 render((review?'<label>學生 <select id="reviewOwner"><option value="student">學生 A</option><option value="learner">學生 B</option></select></label>':'')+'<div class="course18">'+Object.entries(names).map(([k,n])=>{const a=pending.filter(l=>l.course===k);return a.length?card18(n,a.map(l=>`<div class="unit18"><b>${l.title}</b><small>${statusName[status(rows[l.i])]}</small>${lessonAction(l.i,review?'查看繳交':'開啟任務','lab')}</div>`).join('')):''}).join('')+'</div>'+(!pending.length?'<p>目前沒有待處理的作品。</p>':''));
 if($('reviewOwner')){$('reviewOwner').value=owner;$('reviewOwner').onchange=e=>{chooseOwner(e.target.value);go18(name)}}
 }else if(name==='學習工坊'){
 const subset=items.filter(l=>!courseFilter||courseFilter===l.course);render(selector18(courseFilter,true)+'<div class="course18">'+Object.entries(names).map(([k,n])=>{const a=subset.filter(l=>l.course===k);return a.length?card18(n,a.map(l=>`<div class="unit18"><b>${bundle.quizzes[l.i].title}</b><small>${rows[l.i].answers?.at(-1)?.pass===false?'待訂正':''}</small>${lessonAction(l.i,'章節測驗','quiz')}</div>`).join('')):''}).join('')+'</div>');
 }else if(name==='班級社群'){
 const room=courseFilter&&mine18(courseFilter)?courseFilter:items[0].course;courseFilter=room;const messages=get18('chat.'+room,[]);
 render(selector18(room)+card18(names[room]+' 班級聊天室','<div class="chatlog18" role="log">'+(messages.map(m=>`<div class="bubble18 ${m.actor===actor?'mine':''}"><small>${clean18(name18(m.actor))} · ${new Date(m.at).toLocaleTimeString('zh-TW',{hour:'2-digit',minute:'2-digit'})}</small><p>${clean18(m.body)}</p></div>`).join('')||'<p>和同一台裝置上的示範帳號開始對話。</p>')+'</div><form class="compose18" id="sendChat"><input aria-label="訊息" required maxlength="1800" placeholder="寫給班上的同學…"><button>送出</button></form>'));
 const log=view.querySelector('.chatlog18');log.scrollTop=log.scrollHeight;if(!rights19(actor).chat){$('sendChat').querySelector('input').disabled=true;$('sendChat').querySelector('input').placeholder='此帳號目前僅可閱讀對話';$('sendChat').querySelector('button').disabled=true}$('sendChat').onsubmit=e=>{e.preventDefault();if(!rights19(actor).active||!rights19(actor).chat)return;const body=e.target.elements[0].value.trim();if(body&&put18('chat.'+room,[...get18('chat.'+room,[]),{body,actor,at:Date.now()}]))go18(name)};
 }else if(name==='個人資料'){
 render(card18('顯示名稱','<form id="profile18"><input aria-label="顯示名稱" maxlength="60" required><button>儲存</button></form><p role="status"></p>'));view.querySelector('input').value=name18(actor);
 $('profile18').onsubmit=e=>{e.preventDefault();const n=e.target.elements[0].value.trim();if(n&&put18('name.'+actor,n))view.querySelector('[role=status]').textContent='已儲存'};
 }else if(name==='問題回報'){
 const data=get18('cases',[]);render(card18('回報紀錄',(actor==='admin'?data:data.filter(r=>r.actor===actor)).map(r=>'<div class="unit18">'+clean18(r.body)+' · '+clean18(r.state)+(actor==='admin'&&r.state==='已送出'?'<button data-finish="'+r.id+'">標為已處理</button>':'')+'</div>').join('')||'<p>尚無回報。</p>')+card18('新增回報','<form id="report18" class="compose18"><input required maxlength="1200" aria-label="問題說明" placeholder="請說明遇到的情況"><button>送出回報</button></form>'));
 $('report18').onsubmit=e=>{e.preventDefault();const body=e.target.elements[0].value.trim();if(body&&put18('cases',[...get18('cases',[]),{id:Date.now(),actor,body,state:'已送出'}]))go18(name)};
 }else if(name==='通知'){
 const notes=get18('cases',[]).filter(x=>x.actor===actor).map(x=>'問題回報 · '+x.state+' · '+x.body);if(actor==='student'||actor==='learner')rows.forEach((r,i)=>{if(latest(r)?.feedback)notes.push(lessons[i].title+' · '+latest(r).feedback)});
 render(card18('通知中心',notes.map(n=>'<p>'+clean18(n)+'</p>').join('')||'<p>目前沒有新通知。</p>'));
 }else render(card18('本機示範資料','<p>4 個帳號 · '+Object.keys(names).length+' 門課程 · '+lessons.length+' 個教材單元</p><button data-p="問題回報">查看問題回報</button>'));
 if($('pickCourse'))$('pickCourse').onchange=e=>{courseFilter=e.target.value;go18(name)};
}
async function detail18(i,m,version=-1){
 if(!lessons[i]||!mine18(lessons[i].course))return;
 mode18=m;$('offlineView').hidden=true;$('page').hidden=false;$('page').dataset.mode=m;
 await openLesson(i,actor==='teacher',version);const old=$('localAsk18');if(old)old.remove();
 if(m==='lesson'){
 const q=document.createElement('section');q.id='localAsk18';q.className='box';q.innerHTML='<h2>課程提問</h2><form class="compose18"><input required maxlength="600" aria-label="課程問題" placeholder="輸入課程問題"><button type="submit">提問</button></form><div role="log" aria-label="課程對話"><small class="askEmpty">回答會顯示在這裡。</small></div>';$('plRoom').after(q);
 const result=q.querySelector('[role=log]');q.querySelector('form').onsubmit=e=>{e.preventDefault();const input=e.target.elements[0],raw=input.value.trim().toLowerCase();if(!raw)return;const usage=get18('queries19',{});usage[lessons[i].course]=(usage[lessons[i].course]||0)+1;put18('queries19',usage);const terms=[...new Set(raw.match(/[a-z0-9_-]+|[\u3400-\u9fff]{2}/g)||[])];const found=enrolledItems().filter(l=>l.course===lessons[i].course).flatMap(l=>l.sections.map((s,j)=>({l,s,j,score:terms.filter(t=>s.join(' ').toLowerCase().includes(t)).length}))).sort((a,b)=>b.score-a.score)[0];result.querySelector('.askEmpty')?.remove();const follow=result.scrollHeight-result.clientHeight-result.scrollTop<4;const p=add(result,'p',input.value.trim()+'　'+(found?.score?found.s[2]:'目前的教材找不到對應說明，可以改用課內概念再問。'));if(found?.score)btn(p,found.l.title+' '+fmt(found.j*8),async()=>{await detail18(found.l.i,'lesson');jump(found.j*8)});input.value='';if(follow)result.scrollTop=result.scrollHeight};
 }
}
document.addEventListener('click',e=>{if(!actor)return;const el=e.target.closest('#nav [data-p],#phead [data-p],#offlineView [data-p],#offlineView [data-filter],#offlineView [data-unit],#offlineView [data-finish]');if(!el)return;if(el.dataset.p){if(el.dataset.p==='教學短片'||el.dataset.p==='學習工坊')courseFilter='';go18(el.dataset.p)}else if(el.dataset.filter){filter18=el.dataset.filter;go18(pageName)}else if(el.dataset.unit!==undefined)detail18(+el.dataset.unit,el.dataset.mode);else if(actor==='admin'){const cases=get18('cases',[]);const item=cases.find(x=>x.id===+el.dataset.finish);if(item){item.state='已處理';put18('cases',cases);go18(pageName)}}});
window.addEventListener('storage',e=>{if(actor&&e.key==='ff18.permissions.'+actor){go18(pageName);return}if(actor&&pageName==='班級社群'&&e.key==='ff18.chat.'+courseFilter&&!document.querySelector('#sendChat input')?.value)go18(pageName)});
document.addEventListener('click',e=>{const b=e.target.closest('[data-playlab]');if(b && actor && actor!=='admin' && rights19(actor).active)PlayLab.open(b.dataset.playlab,actor)});
function showClassLink(route){
 const i=lessons.findIndex(l=>l.id===route.video&&l.course===route.course&&mine18(l.course));
 if(i<0)return false;
 pageName='系統課程';filter18='互動';deskNav();detail18(i,'lesson');return true;
}
$('classBack').onclick=()=>{filter18='互動';go18('系統課程');window.scrollTo(0,0)};
$('classJump').onclick=()=>{$('plLessonEntry').focus();$('plLessonEntry').scrollIntoView({block:'start'})};
window.addEventListener('popstate',()=>{
 if(!['student','learner'].includes(actor))return;
 const route=PlayLab.requested();
 if(route&&showClassLink(route))return;
 if(route||!$('classTools').hidden){filter18='互動';go18('系統課程')}
});
portal();

