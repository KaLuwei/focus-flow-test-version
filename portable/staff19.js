'use strict';
const teacherMenu19=['課程與教學','成績與批改','AI 教材中心','班級社群'],adminMenu19=['AI 使用量','使用者與服務'];
const localTabs19={'課程與教學':['授課總覽','課程管理','教學工坊'],'成績與批改':['成績簿','繳交紀錄'],'AI 教材中心':['AI 知識庫','短片工作室'],'使用者與服務':['帳號與權限','服務回報']};
let localCourse19=lessons[0].course,activeTab19={},gradeFilter19='全部';
function rights19(id){return get18('permissions.'+id,{active:true,chat:true})}
function desc19(k){return get18('desc.'+k,bundle.desc[k])}
function quiz19(i){return {...bundle.quizzes[i],...get18('quiz.'+lessons[i].id,{})}}
function staffSelect19(){
 return '<label>目前課程 <select id="staffCourse19">'+Object.entries(bundle.names).map(([k,n])=>`<option value="${k}" ${k===localCourse19?'selected':''}>${clean18(n)}</option>`).join('')+'</select></label>';
}
function staffLocal19(name){
 const view=$('offlineView'),tabs=localTabs19[name]||[],tab=activeTab19[name]||tabs[0],units=lessons.map((l,i)=>({l,i})).filter(({l})=>l.course===localCourse19);
 const refresh=()=>go18(name);
 const show=body=>{view.innerHTML=`<div class="staffHead"><div><small>${roles18[actor]}工作區</small><h1>${name}</h1></div>${actor==='teacher'&&tab!=='授課總覽'?staffSelect19():''}</div>`+(tabs.length?'<div class="staffTabs">'+tabs.map(t=>`<button class="${t===tab?'main':''}" data-stafftab="${t}">${t}</button>`).join('')+'</div>':'')+'<div class="staffBody">'+body+'</div>';
 view.querySelectorAll('[data-stafftab]').forEach(b=>b.onclick=()=>{activeTab19[name]=b.dataset.stafftab;refresh()});if($('staffCourse19'))$('staffCourse19').onchange=e=>{localCourse19=e.target.value;refresh()};};
 const title=bundle.names[localCourse19];
 if(name==='課程與教學'&&tab==='授課總覽'){
  show('<div class="staffCourses">'+Object.entries(bundle.names).map(([k,n])=>card18(n,'<p>'+clean18(desc19(k))+'</p><small>'+lessons.filter(l=>l.course===k).length+' 個教材單元</small><div><button data-manage="'+k+'">管理課程</button></div>')).join('')+'</div>');
  view.querySelectorAll('[data-manage]').forEach(b=>b.onclick=()=>{localCourse19=b.dataset.manage;activeTab19[name]='課程管理';refresh()});
 }else if(name==='課程與教學'&&tab==='課程管理'){
  show(card18(title,'<form id="courseEdit19"><label>課程簡介<textarea required maxlength="600">'+clean18(desc19(localCourse19))+'</textarea></label><button>儲存簡介</button></form>')+card18('教材清單',units.map(({l})=>'<p>'+clean18(l.title)+PlayLab.entry(l.id)+'</p>').join(''))+'<p role="status" id="save19"></p>');
  $('courseEdit19').onsubmit=e=>{e.preventDefault();if(put18('desc.'+localCourse19,e.target.querySelector('textarea').value.trim()))$('save19').textContent='課程簡介已更新。'};
 }else if(name==='課程與教學'){
  show(units.map(({l,i})=>{const q=quiz19(i);return card18(l.title,`<form data-quiz="${i}"><label>章節測驗題目<textarea required maxlength="300" name="q">${clean18(q.q)}</textarea></label><label>正確選項<select name="correct">${q.options.map((o,j)=>`<option value="${j}" ${j===q.correct?'selected':''}>${clean18(o)}</option>`).join('')}</select></label><label>解題提示<textarea required name="hint" maxlength="600">${clean18(q.hint)}</textarea></label><button>儲存測驗</button><output></output></form>`)}).join(''));
  view.querySelectorAll('[data-quiz]').forEach(f=>f.onsubmit=e=>{e.preventDefault();const d=new FormData(f);if(put18('quiz.'+lessons[+f.dataset.quiz].id,{q:d.get('q'),correct:Number(d.get('correct')),hint:d.get('hint')}))f.querySelector('output').textContent='已儲存，學生下次開啟即可作答。'});
 }else if(name==='成績與批改'){
  const options=['全部','待批改','待修改','已通過','未繳交'];
  const records=units.filter(({l})=>mine18(l.course)&&Practice.has(l.id)).flatMap(({l,i})=>{const h=rows[i].history;if(tab==='繳交紀錄')return h.map((w,j)=>({l,i,w,j})).reverse();return [{l,i,w:h.at(-1),j:h.length-1}]}).filter(r=>gradeFilter19==='全部'||(r.w?statusName[r.w.status]:'未繳交')===gradeFilter19);
  show('<div class="staffSearch"><label>查看學生 <select id="student19">'+['student','learner'].map(w=>`<option value="${w}" ${w===owner?'selected':''}>${clean18(name18(w))}</option>`).join('')+'</select></label><label>狀態 <select id="gradeFilter19">'+options.map(o=>`<option ${o===gradeFilter19?'selected':''}>${o}</option>`).join('')+'</select></label></div>'+(records.length?'<div class="staffTable"><table><thead><tr><th>實作</th><th>狀態</th><th>分數</th><th>作品</th></tr></thead><tbody>'+records.map(({l,i,w,j})=>`<tr><td>${clean18(l.title)}</td><td>${w?statusName[w.status]:'未繳交'}</td><td>${w?.grade??'—'}</td><td>${w?`<button data-grade="${i}" data-version="${j}">${w.status==='pending'?'批改作品':'查看第 '+(j+1)+' 版'}</button>`:'—'}</td></tr>`).join('')+'</tbody></table></div>':'<p>這個學生、課程與篩選條件下沒有紀錄。</p>'));
  $('student19').onchange=e=>{chooseOwner(e.target.value);refresh()};$('gradeFilter19').onchange=e=>{gradeFilter19=e.target.value;refresh()};
  view.querySelectorAll('[data-grade]').forEach(b=>b.onclick=async()=>{await detail18(+b.dataset.grade,'lab',+b.dataset.version)});
 }else if(name==='AI 教材中心'){
  if(tab==='短片工作室'){
   show(units.map(({l,i})=>card18(l.title,`<details><summary>預覽配樂短片與來源</summary><video controls playsinline preload="none" data-preview="${i}" poster="${l.shortCover}"></video><small>來源　${clean18(title)} ／ ${clean18(l.title)}</small></details>`)).join('')+'<small>剪輯、審核與發布在完整工作站處理。</small>');
   view.querySelectorAll('details').forEach(el=>el.ontoggle=()=>{const v=el.querySelector('video');if(el.open&&!v.getAttribute('src'))v.src=lessons[+v.dataset.preview].short;if(!el.open)v.pause()});
  }else{
   show('<label>搜尋教材片段 <input type="search" placeholder="輸入觀念或程式碼" id="find19"></label><div id="refs19"></div>');
   const find=()=>{const q=$('find19').value.trim().toLowerCase();$('refs19').innerHTML=units.map(({l})=>{const list=l.sections.map(([t,code,desc],i)=>[t,code,desc,i]).filter(r=>r.join(' ').toLowerCase().includes(q));return list.length?card18(l.title,list.map(([t,code,desc,i])=>`<details><summary>${fmt(i*8)}　${clean18(t)}</summary><p>${clean18(desc)}</p><code>${clean18(code)}</code></details>`).join('')):''}).join('')||'<p>本課沒有符合的片段。</p>'};$('find19').oninput=find;find();
  }
 }else if(name==='AI 使用量'){
  const logs=get18('queries19',{});show(card18('本機課內提問','<p>累計 '+Object.values(logs).reduce((a,b)=>a+b,0)+' 次。單檔版使用內嵌教材檢索。</p>')+card18('各課程提問',Object.entries(logs).map(([k,n])=>'<p>'+clean18(bundle.names[k]||k)+'　'+n+' 次</p>').join('')||'<p>目前尚無本機提問紀錄。</p>')+'<small>完整工作站顯示回答生成、向量及語音任務的實際使用次數。</small>');
 }else if(tab==='服務回報'){
  show(card18('服務回報',get18('cases',[]).map(r=>'<div class="unit18"><b>'+clean18(r.body)+'</b>'+clean18(r.state)+(r.state==='已送出'?'<button data-finish="'+Number(r.id)+'">標為已處理</button>':'')+'</div>').join('')||'<p>目前尚無回報。</p>'));
 }else{
  show(card18('帳號與權限',Object.entries(roles18).map(([id,n])=>{const rights=rights19(id);return id===actor?'<p>'+n+' · 目前帳號</p>':`<details><summary>${n}　·　${rights.active?'啟用中':'已停用'}</summary><form data-rights="${id}"><label><input type="checkbox" name="active" ${rights.active?'checked':''}> 啟用帳號</label><label><input type="checkbox" name="chat" ${rights.chat?'checked':''}> 允許班級社群發言</label><button>儲存權限</button><output></output></form></details>`}).join('')));view.querySelectorAll('[data-rights]').forEach(f=>f.onsubmit=e=>{e.preventDefault();if(put18('permissions.'+f.dataset.rights,{active:f.elements.active.checked,chat:f.elements.chat.checked})){f.closest('details').querySelector('summary').textContent=roles18[f.dataset.rights]+'　·　'+(f.elements.active.checked?'啟用中':'已停用');f.querySelector('output').textContent='已儲存權限。'}});
 }
}

