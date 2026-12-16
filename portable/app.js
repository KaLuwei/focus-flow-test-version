'use strict';
const $=id=>document.getElementById(id),lessons=bundle.lessons,movie=$('movie');let key='focusflow.studio.18.student';
const statusName={new:'未開始',draft:'草稿',pending:'待批改',returned:'待修改',approved:'已通過'};
const latest=r=>r.history[r.history.length-1];
function status(r){return latest(r)?.status||(r.code?'draft':'new')}
const fresh=()=>lessons.map(l=>({id:l.id,code:null,time:0,watched:false,pass:false,history:[],notes:[]}));
const validCode=c=>c&&['html','css','js'].every(k=>typeof c[k]==='string'&&c[k].length<=30000);
function validate(s){
 let a=JSON.parse(s);
 if(Array.isArray(a)&&[16,20].includes(a.length)&&a.every((r,i)=>r?.id===lessons[i].id))a=a.concat(fresh().slice(a.length));
 if(!Array.isArray(a)||a.length!==lessons.length||!a.every((r,i)=>r&&r.id===lessons[i].id&&(!r.code||validCode(r.code))&&Number.isFinite(r.time)&&r.time>=0&&r.time<=25&&typeof r.watched==='boolean'&&typeof r.pass==='boolean'&&Array.isArray(r.notes)&&r.notes.every(n=>n&&typeof n.text==='string'&&n.text.length<=500&&Number.isFinite(n.time)&&n.time>=0&&n.time<=25)&&Array.isArray(r.history)&&r.history.every(w=>w&&validCode(w.code)&&['pending','returned','approved'].includes(w.status)&&typeof w.feedback==='string'&&typeof w.date==='string'&&(w.grade===null||Number.isInteger(w.grade)&&w.grade>=0&&w.grade<=100))))throw Error('請選擇 相容版本匯出的練習紀錄。');
 if(!a.every(r=>(r.cover===undefined||Array.isArray(r.cover)&&r.cover.every(p=>Array.isArray(p)&&p.length===2&&Number.isFinite(p[0])&&Number.isFinite(p[1])&&p[0]>=0&&p[1]>=p[0]&&p[1]<=25))&&(r.answers===undefined||Array.isArray(r.answers)&&r.answers.every(x=>x&&typeof x.pass==='boolean'&&Number.isFinite(x.date)))))throw Error('學習紀錄格式錯誤。');
 return a;
}
let rows=fresh(),idx=0,teacher=false,ed=null,storageOK=true,rev=-1,loaded=-1,changedAt=0,opening=false;
try{const saved=localStorage.getItem(key)||localStorage.getItem('focusflow.studio.8');if(saved)rows=validate(saved);const j=Number(localStorage.getItem(key+'.last'));if(lessons[j])idx=j}catch(e){storageOK=false}
function persist(){
 if(!actor)return;
 try{localStorage.setItem(key,JSON.stringify(rows));localStorage.setItem(key+'.last',String(idx));storageOK=true}catch(e){storageOK=false}
 $('notice').textContent='單機示範 · 紀錄依學生帳號分開保存。'+(storageOK?'已自動儲存，換瀏覽器前請匯出紀錄。':'這個環境無法儲存，關閉前請匯出紀錄。');
}
function add(parent,tag,text,cls=''){const el=document.createElement(tag);el.className=cls;el.textContent=text;parent.append(el);return el}
function btn(parent,text,handler,cls=''){const b=add(parent,'button',text,cls);b.onclick=handler;return b}
const fmt=t=>'00:'+String(Math.floor(t)).padStart(2,'0');
function list(){
 if(typeof portableQuiz==='function')portableQuiz();
 const count=s=>rows.filter(r=>status(r)===s).length,passed=count('approved'),pending=count('pending');
 $('metricLabel').textContent=teacher?'待批改':'已通過實作';$('count').textContent=(teacher?pending:passed)+' / '+rows.filter((r,i)=>Practice.has(lessons[i].id)&&mine18(lessons[i].course)).length;$('progress').value=teacher?pending:passed;
 $('stats').textContent=teacher?'已通過 '+passed+'　待修改 '+count('returned'):'已看完 '+rows.filter(r=>r.watched).length+'　待修改 '+count('returned')+'　待批改 '+pending;
 $('nextTask').textContent=teacher?'下一份作業':'下一個待辦';
 $('list').replaceChildren();$('mobile').replaceChildren();let group='',filter=$('filter').value;
 rows.forEach((r,i)=>{
  const l=lessons[i],s=status(r),label=statusName[s]+(r.pass?' · 自測達成':'')+(r.notes.length&&!teacher?' · 筆記 '+r.notes.length:'');
  $('mobile').append(new Option((i+1)+'　'+l.title+' · '+label,i));
  if(filter!=='all'&&filter!==s&&!(filter==='todo'&&!['pending','approved'].includes(s))&&!(filter==='notes'&&r.notes.length))return;
  if(group!==l.course){group=l.course;add($('list'),'h3',bundle.names[group])}
  const b=btn($('list'),l.title,()=>openLesson(i),idx===i?'current':'');add(b,'small',label);
 });
 $('mobile').value=idx;if(!$('list').children.length)add($('list'),'p','目前沒有符合的單元。');
}
function position(){
 if(loaded!==idx||teacher||movie.readyState<1)return;
 const r=rows[idx];r.time=movie.currentTime;
 const ranges=[...(r.cover||[]),...Array.from({length:movie.played.length},(_,i)=>[movie.played.start(i),movie.played.end(i)])].sort((a,b)=>a[0]-b[0]);r.cover=[];for(const [a,b] of ranges){const last=r.cover.at(-1);if(last&&a<=last[1])last[1]=Math.max(last[1],b);else r.cover.push([a,b])}
 if(r.cover.reduce((s,[a,b])=>s+b-a,0)>=movie.duration*.8&&!r.watched){r.watched=true;list()}
 persist();
}
function jump(t){movie.currentTime=t;movie.play().catch(()=>{})}
function notes(){
 $('notes').replaceChildren();const r=rows[idx];
 r.notes.sort((a,b)=>a.time-b.time).forEach((n,j)=>{
   const row=add($('notes'),'div','','row');row.style.marginTop='7px';
   btn(row,fmt(n.time),()=>jump(n.time));const p=add(row,'p',n.text);p.style.flex='1';p.style.minWidth='0';
   btn(row,'刪除',()=>{if(confirm('刪除這則筆記？')){r.notes.splice(j,1);persist();notes();list()}});
 });
}
function film(){
 const l=lessons[idx],r=rows[idx];$('lesson').hidden=teacher;
 if(teacher){loaded=-1;movie.removeAttribute('src');movie.load();return}
 if(loaded!==idx){
   loaded=idx;const t=r.time;
   movie.onloadedmetadata=()=>{if(t>0&&t<movie.duration-.5)movie.currentTime=t};
   movie.poster=l.poster;movie.src=l.movie;
   $('cues').replaceChildren();$('memo').value='';
   l.sections.forEach(([title,code,desc],i)=>{
     const b=btn($('cues'),'',()=>jump(i*8));add(b,'small',fmt(i*8));add(b,'b',title);add(b,'span',desc);
   });
 }
 notes();highlight();
}
function highlight(){
 $('point').textContent=fmt(movie.currentTime||0);
 [...$('cues').children].forEach((b,j)=>b.classList.toggle('playing',j===Math.min(2,Math.floor(movie.currentTime/8))));
}
movie.ontimeupdate=()=>{highlight();if(!movie.paused&&Date.now()-changedAt>1200){changedAt=Date.now();position()}};
movie.onpause=position;movie.onended=position;
$('addNote').onclick=()=>{const text=$('memo').value.trim();if(!text)return;$('memo').value='';rows[idx].notes.push({text,time:movie.currentTime||0});persist();notes();list()};
$('memo').onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)$('addNote').click()};
function historyView(r,w){
 const root=$('history');root.hidden=!teacher&&!r.history.length;root.replaceChildren();
 if(!r.history.length){if(teacher)add(root,'p','此單元還沒有繳交紀錄。可切回學生完成實作，或選擇待批改的單元。');return}
 add(root,'h2','繳交與批改紀錄');const group=add(root,'div','','log');
 r.history.forEach((item,i)=>btn(group,'第 '+(i+1)+' 版 · '+statusName[item.status],()=>openLesson(idx,teacher,i),i===rev?'on':''));
 if(!teacher&&latest(r).status==='returned')btn(group,'修改草稿',()=>openLesson(idx),rev===-1?'on':'');
 const a=w||latest(r);add(root,'p',a.date+'　'+statusName[a.status]+(a.grade===null?'':' · '+a.grade+' 分')+(a.feedback?'\n教師評語　'+a.feedback:''),'feedback');
}
async function openLesson(i,asTeacher=teacher,v=-1){
 if(opening||!lessons[i])return;if(idx!==i){quizFeedback='';hintStep=0}opening=true;
 try{
   await ed?.flush();ed?.stop();ed=null;movie.pause();position();
   if(teacher!==asTeacher)$('filter').value='all';
   teacher=asTeacher;idx=i;const r=rows[i],l=lessons[i],s=status(r);
   rev=v<0&&(teacher||['pending','approved'].includes(s))?r.history.length-1:v;
   const w=r.history[rev];$('error').textContent='';$('course').textContent=bundle.names[l.course]+'　/　單元 '+(i+1)+' · '+statusName[s];$('title').textContent=l.title;const live=mode18==='lesson'&&!teacher&&PlayLab.has(l.id);
   $('classCode').hidden=!(live&&Practice.has(l.id));$('classCode').onclick=()=>detail18(i,'lab');
   $('plRoom').classList.toggle('classRoom',live);
   $('plLessonEntry').hidden=!live;$('classTools').hidden=!live;
   $('lesson').querySelector('.classFilmCaption').hidden=!live;
   PlayLab.mount(live?$('plLessonEntry'):null,l.id,actor);
   PlayLab.setRoute(l.course,live?l.id:null,live?bundle.names[l.course]:null);
   $('prev').disabled=i===0;$('next').disabled=i===lessons.length-1;$('student').classList.toggle('on',!teacher);$('teacher').classList.toggle('on',teacher);
   $('review').hidden=!(teacher&&w?.status==='pending');$('warning').textContent='';$('feedback').value='';$('grade').value='';
   list();film();historyView(r,w);$('lab').replaceChildren();$('lab').hidden=teacher&&!w;
   if(mode18==='lab'&&Practice.has(l.id)&&(!teacher||w))ed=Practice.mount($('lab'),l.id,{initial:w?.code||r.code,teacher,locked:teacher||!!w,
     save:code=>{r.code=code;persist();list()},
     onEdit:()=>{if(r.pass){r.pass=false;list()}},
     onCheck:ok=>{if(!teacher&&!w){r.pass=ok;persist();list()}},
     submit:async code=>{
       if(!code.html.trim())throw Error('請先填寫 HTML');
       if(['pending','approved'].includes(status(r)))throw Error('此作品已繳交');
       r.code={...code};r.history.push({code:{...code},date:new Date().toLocaleString('zh-TW'),status:'pending',grade:null,feedback:''});persist();await openLesson(i);$('history').scrollIntoView({block:'nearest'});
     }});
   persist();
 }catch(e){$('error').textContent=e.message}finally{opening=false}
}
function grade(approved){
 const w=rows[idx].history[rev],feedback=$('feedback').value.trim(),val=$('grade').value;
 if(!teacher||w?.status!=='pending')return;
 if(!feedback||approved&&!val||val!==''&&(!Number.isInteger(+val)||+val<0||+val>100)){$('warning').textContent='請填寫評語，通過時請填 0 到 100 的整數分數。';return}
 Object.assign(w,{feedback,grade:val===''?null:+val,status:approved?'approved':'returned'});persist();openLesson(idx,true,rev);
}
$('back').onclick=()=>grade(false);$('pass').onclick=()=>grade(true);
$('filter').onchange=list;$('mobile').onchange=()=>openLesson(+$('mobile').value);
$('student').onclick=()=>openLesson(idx,false);$('teacher').onclick=()=>{const j=rows.findIndex(r=>status(r)==='pending');openLesson(j<0?idx:j,true)};
$('prev').onclick=()=>openLesson(idx-1);$('next').onclick=()=>openLesson(idx+1);
$('nextTask').onclick=()=>{
 const order=rows.map((_,i)=>(idx+1+i)%lessons.length);
 for(const target of teacher?['pending']:['returned','draft','new']){
  const i=order.find(j=>status(rows[j])===target);if(i!==undefined){$('filter').value='all';openLesson(i);return}
 }
 $('error').textContent=teacher?'目前沒有待批改作品。':'目前沒有待繳交或待修改的作品。';
};
function download(name,s,type){
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([s],{type}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);
}
$('export').onclick=async()=>{await ed?.flush();position();download('FocusFlow-v17.json',JSON.stringify(rows),'application/json')};
$('importBtn').onclick=()=>$('import').click();
$('import').onchange=async e=>{
 const f=e.target.files[0];if(!f)return;
 try{if(f.size>16000000)throw Error('紀錄檔過大');const next=validate(await f.text());
 if(!confirm('匯入將取代這個瀏覽器的紀錄，作品可能包含程式碼。只匯入你信任的檔案。確定匯入？'))return;
 ed?.stop();ed=null;movie.pause();loaded=-1;rows=next;$('filter').value='all';persist();await go18('系統課程')
 }catch(ex){$('error').textContent=ex.message}finally{e.target.value=''}
};
$('csv').onclick=()=>download('FocusFlow-v8.csv','\ufeff課程,單元,影片完成,實作狀態,繳交次數,分數,筆記數\r\n'+rows.map((r,i)=>[bundle.names[lessons[i].course],lessons[i].title,r.watched?'是':'否',statusName[status(r)],r.history.length,latest(r)?.grade??'',r.notes.length].join(',')).join('\r\n'),'text/csv;charset=utf-8');
addEventListener('pagehide',()=>{if(ed?.dirty&&!teacher&&rev===-1)rows[idx].code=ed.getCode();position();persist()});
