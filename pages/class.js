'use strict';
const FF=(()=>{
 const E=clean18,B=card18,base={...bundle.names},view=$('offlineView');
 const stages={published:'已發布',archived:'已封存',draft:'草稿',review:'待審核',approved:'已核准'};
 const roles={student:'學生',teacher:'教師',admin:'管理員',owner:'站長'};
 let state,cloud=false,m,session='',cur='html',tab='',room='',urls=new Map(),timer,dirty=new Map(),saving=Promise.resolve(),epoch=0;
 const all=k=>m.all(k),find=(k,id)=>m.find(k,id),user=u=>find('user',u)?.name||'學員 '+u.slice(0,6);
 const now=t=>new Date(t).toLocaleString('zh-TW',{hour12:false}),lines=s=>s.split(/\r?\n/).map(l=>l.trim()).filter(Boolean);
 const button=(title,op,id='',primary=false)=>`<button type="button" data-ff="${op}" data-id="${E(id)}" class="${primary?'main':''}">${E(title)}</button>`;
 const field=(label,k,val='',type='text',extra='required')=>`<label>${label}<input name="${k}" type="${type}" value="${E(val)}" ${extra}></label>`;
 const area=(label,k,val='',extra='required')=>`<label>${label}<textarea name="${k}" rows="3" ${extra}>${E(val)}</textarea></label>`;
 const select=(label,k,list,v='')=>`<label>${label}<select name="${k}">${list.map(([id,s])=>`<option value="${E(id)}" ${String(id)===String(v)?'selected':''}>${E(s)}</option>`).join('')}</select></label>`;
 const form=(op,body,submit,id='')=>`<form data-form="${op}" data-id="${E(id)}">${body}<div class="ffbar"><button class="main">${submit}</button><output role="status"></output></div></form>`;
 const table=(cols,rows)=>`<div class="staffTable"><table><thead><tr>${cols.map(x=>'<th>'+x+'</th>').join('')}</tr></thead><tbody>${rows.map(row=>'<tr>'+row.map(x=>'<td>'+x+'</td>').join('')+'</tr>').join('')}</tbody></table></div>`;
 const grid=s=>'<div class="staffCourses">'+s+'</div>',bar=s=>'<div class="ffbar">'+s+'</div>',fold=(title,s)=>'<details><summary>'+E(title)+'</summary>'+s+'</details>';
 const inside=(k,c=cur)=>all(k).filter(x=>x.c===c),units=c=>[...lessons.filter(x=>x.course===c),...inside('unit',c)];
 const activeCourses=()=>m.courses.filter(x=>actor==='teacher'?m.manages(x.id):m.allowed(x.id));
 const members=()=>all('user').filter(x=>['student','owner'].includes(x.role));
 function tell(s){let n=$('ffAlert');if(!n){n=add(document.body,'div','','ffAlert');n.id='ffAlert';n.setAttribute('role','status')}n.textContent=s;n.hidden=false;clearTimeout(timer);timer=setTimeout(()=>n.hidden=true,4800)}
 function local(){
   let items=get18('class23',null);
   if(items)return items;
   items=Object.keys(roles18).map(id=>({kind:'user',id,name:name18(id),role:id==='learner'?'student':id,...rights19(id)}));
   for(const [id,title] of Object.entries(base)){
     items.push({kind:'course',id,c:id,title,desc:get18('desc.'+id,bundle.desc[id]),stage:'published',u:'teacher'});
     const count=get18('queries19',{})[id];if(count)items.push({kind:'usage',id:'student_'+id,c:id,u:'student',count});
     for(const p of get18('chat.'+id,[]))items.push({kind:'message',id:crypto.randomUUID(),c:id,u:p.actor,name:name18(p.actor),t:p.at,body:p.body,group:''});
   }
   for(const p of get18('cases',[]))items.push({kind:'report',id:String(p.id),u:p.actor,name:name18(p.actor),body:p.body,reply:p.state==='已處理'?'已處理':''});
   for(const l of lessons){const q=get18('quiz.'+l.id,null);if(q)items.push({...bundle.quizzes[lessons.indexOf(l)],...q,kind:'quiz',id:l.id,c:l.course})}
   for(const u of ['student','learner']){
    try{const saved=validate(localStorage.getItem('focusflow.studio.18.'+u)||'[]');saved.forEach((r,i)=>{
      const c=lessons[i].course,target=r.id;
      if(r.watched)items.push({kind:'progress',id:u+'_'+target,c,u,target,watched:true});
      for(const a of r.answers||[])items.push({kind:'attempt',id:crypto.randomUUID(),c,u,target,pass:a.pass,t:a.date});
      r.history.forEach((w,j)=>items.push({...w,c,u,target,kind:'work',version:j+1,id:u+'_'+target+'_'+(j+1)}));
    })}catch{}
   }
   return items;
 }
 function apply(){
   const names=cloud?Object.fromEntries(Object.entries(base).filter(([k])=>state.courses.some(x=>x.id===k))):base;
   m=classroom({...bundle,names},state.items,state.uid);
   bundle.names=Object.fromEntries(m.courses.filter(x=>x.stage==='published'||actor==='teacher').map(x=>[x.id,x.title]));
   for(const c of m.courses)bundle.desc[c.id]=c.desc;
 }
 function merge(x){
   const i=state.items.findIndex(e=>e.kind===x.kind&&e.id===x.id);
   if(i>=0)state.items[i]=x;else state.items.push(x);
   apply();
 }
 async function send(op,values={}){
   const a={c:cur,...values,op},ver=epoch;
   // Reload the shared demo classroom before editing it from another tab.
   state.items=local();apply();
   const x=m.act(a);
   if(ver!==epoch)throw Error('帳號已切換。');
   merge(x);
   if(!cloud){
     if(!put18('class23',state.items)){state.items=local();apply();throw Error('儲存空間不足，請匯出學習紀錄。')}
     if(x.kind==='user'){put18('permissions.'+x.id,{active:x.active,chat:x.chat});put18('name.'+x.id,x.name)}
   }
   return x;
 }
 async function sync(){
   const v=epoch;
   const data={uid:actor,items:local()};
   if(v!==epoch)return;
   if(data.uid!==state.uid)throw Error('登入帳號已變動，請重新登入。');
   state=data;apply();
 }
 function mountRows(){
   if(!['student','learner'].includes(actor))return;
   if(cloud){key='focusflow.cloud.'+state.uid;rows=fresh()}
   rows.forEach((r,i)=>{
     const c=lessons[i].course,p=find('progress',state.uid+'_'+r.id);
     if(cloud&&p?.data){
       for(const k of ['code','notes','cover','time','pass'])if(p.data[k]!=null)r[k]=p.data[k];
       r.watched=p.watched;
       for(const [k,v] of Object.entries(p.data.lab||{}))if(['lesson22','playlab.v20'].includes(k))try{localStorage.setItem('focusflow.'+k+'.'+session+'.'+r.id,v)}catch{}
     }
     const works=m.jobs(c,state.uid,r.id),ans=inside('attempt',c).filter(x=>x.u===state.uid&&x.target===r.id).sort((a,b)=>a.t-b.t);
     if(cloud||works.length)r.history=works.map(x=>({code:x.code,date:x.date,status:x.status,feedback:x.feedback,grade:x.grade}));
     if(cloud||ans.length)r.answers=ans.map(x=>({pass:x.pass,date:x.t}));
   });
 }
 function restore(records){
   const u=state.uid, ids=new Set(lessons.map(l=>l.id));
   const next=state.items.filter(x=>!(x.u===u&&ids.has(x.target)&&['progress','work','attempt'].includes(x.kind)));
   records.forEach((r,i)=>{
     const target=lessons[i].id,c=lessons[i].course;
     if(r.watched)next.push({kind:'progress',id:u+'_'+target,c,u,target,watched:true});
     for(const x of r.answers||[])next.push({kind:'attempt',id:crypto.randomUUID(),c,u,target,pass:x.pass,t:x.date});
     r.history.forEach((w,j)=>next.push({kind:'work',id:u+'_'+target+'_'+(j+1),version:j+1,c,u,target,code:w.code,grade:w.grade,feedback:w.feedback,date:w.date,status:w.status}));
   });
   if(!put18('class23',next))throw Error('瀏覽器儲存空間不足。');
   dirty.clear();state.items=next;apply();
 }
 function progress(){
   if(!m||!['student','learner'].includes(actor)||!rows[idx]||teacher||!m.allowed(lessons[idx].course))return;
   const {code,watched,cover,time,notes,pass,id}=rows[idx];
   if(!watched)return;
   const lab={};if(cloud)for(const k of ['lesson22','playlab.v20'])lab[k]=localStorage.getItem('focusflow.'+k+'.'+session+'.'+id);
   const data=cloud?{code,watched,cover,time,notes,pass,lab}:{watched};
   const before=find('progress',state.uid+'_'+id);
   if(JSON.stringify(before?.data)===JSON.stringify(data))return;
   dirty.set(id,{c:lessons[idx].course,target:id,data});clearTimeout(progress.timeout);
   progress.timeout=setTimeout(flush,900);
 }
 function flush(){
   const ver=epoch;
   saving=saving.then(async()=>{for(const [id,a] of dirty){
     if(epoch!==ver)return;
     await send('progress',a);if(dirty.get(id)===a)dirty.delete(id);
   }}).catch(e=>tell('學習紀錄尚未同步 · '+e.message));return saving;
 }
 async function enter(role,online=false){
   try{
    if(online)return location.assign('https://focus-flow-test-version.kaluwei.chatgpt.site/');
    if(!online){state={uid:role,items:local()};if(!get18('class23',null))put18('class23',state.items)}
    cloud=online;session=cloud?'cloud.'+state.uid:role;actor=role;apply();
    if(!m.me.active)throw Error('帳號已停用');
    tab='';room='';cur='html';filter18='已修';courseFilter='';teacher=role==='teacher';
    if(!cloud)chooseOwner(role==='learner'?'learner':'student');else{owner=actor;rows=fresh();idx=0;loaded=-1}
    mountRows();$('portal').querySelector('video')?.pause();$('portal').hidden=true;$('portal').replaceChildren();document.body.classList.remove('entry');$('desk18').hidden=false;
    const initial=PlayLab.requested();
    if(initial&&['student','learner'].includes(role)&&showClassLink(initial))return;
    await go18(role==='admin'?'AI 使用量':teacher?'課程與教學':'系統課程');
   }catch(e){tell(e.message)}
 }
 async function exit(){
   await closeDetail();await flush();if(dirty.size&&!confirm('尚有未同步的學習紀錄。確定離開？'))return;
   epoch++;dirty.clear();state=m=null;session='';cloud=false;actor='';teacher=false;rows=fresh();bundle.names={...base};PlayLab.setRoute(null,null);
   $('history').replaceChildren();$('lab').replaceChildren();$('localAsk18')?.remove();$('notes').replaceChildren();$('localQuiz').replaceChildren();$('memo').value='';quizFeedback='';$('ffAlert')?.remove();
   view.replaceChildren();for(const u of urls.values())URL.revokeObjectURL(u);urls.clear();portal();
 }
 function connect(){location.assign('https://focus-flow-test-version.kaluwei.chatgpt.site/')}
 async function dbfile(id,file){
   const db=await new Promise((ok,no)=>{const r=indexedDB.open('ff-media',1);r.onupgradeneeded=()=>r.result.createObjectStore('files');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
   return new Promise((ok,no)=>{const tx=db.transaction('files',file?'readwrite':'readonly'),s=tx.objectStore('files'),r=file?s.put(file,id):s.get(id);tx.oncomplete=()=>{db.close();ok(r.result)};tx.onabort=()=>no(tx.error)});
 }
 const video=(x,start=0,end=0)=>`<video data-file="${E(x.file||'')}" data-start="${start}" data-end="${end}" ${x.movie?'src="'+E(x.movie)+'" poster="'+E(x.poster)+'"':''} playsinline controls preload="metadata"></video>`;
 function players(){
   for(const v of view.querySelectorAll('video[data-file]')){
     if(!v.dataset.file||v.querySelector('track'))continue;
     const text=all('unit').find(x=>x.file===v.dataset.file)?.captions;
     if(!text){if(!['teacher','admin'].includes(actor)&&!+v.dataset.end)v.onended=()=>{const l=all('unit').find(x=>x.file===v.dataset.file);if(l)send('progress',{c:l.c,target:l.id,data:{watched:true}}).catch(e=>tell(e.message))};continue;}
     const id='vtt:'+v.dataset.file;
     if(!urls.has(id))urls.set(id,URL.createObjectURL(new Blob(['WEBVTT\n\n'+text.replace(/^WEBVTT[^\n]*/,'').trim().replace(/(\d\d:\d\d),(\d{3})/g,'$1.$2')],{type:'text/vtt'})));
     const track=document.createElement('track');track.kind='subtitles';track.label='中文字幕';track.srclang='zh-TW';track.default=true;track.src=urls.get(id);v.append(track);
     if(!['teacher','admin'].includes(actor))v.onended=()=>{const l=all('unit').find(x=>x.file===v.dataset.file);if(l&&!+v.dataset.end)send('progress',{c:l.c,target:l.id,data:{watched:true}}).catch(e=>tell(e.message))};
   }
   for(const v of view.querySelectorAll('video[data-file]')){
     const {file,start,end}=v.dataset;
     if(file){
       dbfile(file).then(blob=>{if(!blob)return;if(!urls.has(file))urls.set(file,URL.createObjectURL(blob));v.src=urls.get(file)}).catch(e=>tell(e.message));
     }
     v.onloadedmetadata=()=>{if(+start)v.currentTime=+start};
     v.onplay=()=>{if(+end&&(v.currentTime>=+end||v.currentTime<+start))v.currentTime=+start};
     v.ontimeupdate=()=>{if(+end&&v.currentTime>=+end)v.pause()};
   }
 }
 const pick=(list=activeCourses())=>select('目前課程','ffCourse',list.map(x=>[x.id,x.title]),cur);
 const empty=s=>'<p class="ffempty">'+s+'</p>';
 const choose=(op,opts,v)=>select('教材單元',op,opts.map(l=>[l.id,l.title]),v);
 const courseForm=x=>form('course',field('課程名稱','title',x?.title)+area('課程簡介','desc',x?.desc,'maxlength="600"')+select('發布狀態','stage',Object.entries(stages).slice(0,3),x?.stage||'draft'),x?'儲存課程':'建立課程',x?.id);
 function overview(){
   return bar(button('建立課程','new','',true)+'<span>'+activeCourses().length+' 門授課課程</span>')+
   grid(activeCourses().map(x=>B(x.title,'<small>'+stages[x.stage]+' · '+units(x.id).length+' 個單元 · '+members().filter(p=>m.member(x.id,p.id)).length+' 人修課</small><p>'+E(x.desc)+'</p>'+bar(button('管理課程','manage',x.id)+button('教學工坊','workshop',x.id)))).join(''));
 }
 function manage(x){
   const ids=members().filter(p=>m.member(cur,p.id)||!cloud||m.me.role==='owner');
   return grid(B('課程設定',courseForm(x)+(cloud&&m.me.role==='owner'?fold('移交課程',form('transfer',select('授課教師','user',all('user').filter(p=>['teacher','owner'].includes(p.role)).map(p=>[p.id,p.name]),x.u),'移交')):''))+
   B('上傳影片與字幕',form('upload',field('單元名稱','title')+field('教學影片 · MP4 或 WebM，最多 90 MB','file','','file','required accept="video/mp4,video/webm"')+field('字幕 · SRT 或 VTT（選填）','captions','','file','accept=".srt,.vtt"'),'加入教材')))+
   B('教材清單',units(cur).map(l=>fold(l.title,(l.movie?PlayLab.entry(l.id):'')+video(l)+'<pre>'+E(l.captions||l.sections?.map(s=>s.join(' · ')).join('\n')||'尚未附字幕')+'</pre>')).join('')||empty('上傳第一支課程影片。'))+
   B('修課名單',(cloud&&Object.hasOwn(base,cur)?'<p>內建課程沿用預設修課名單。若僅供指定學生使用，請另建課程並加入成員。</p>':'')+(cloud?form('enroll',field('新增學生 · 對方「個人資料」中的成員代碼','user'),'加入修課'):'')+ids.map(p=>form('member',bar('<strong>'+E(p.name)+'</strong>'+select('修課','active',[[1,'已修'],[0,'未修']],+m.member(cur,p.id))+field('組別','group',m.group(cur,p.id),'text','maxlength="36"')),'儲存名單',p.id)).join(''));
 }

 function workshop(){
   const list=units(cur),a=inside('attempt'),works=inside('work'),users=members().filter(p=>m.member(cur,p.id));
   return B('學習概況',table(['學生','看完影片','作答次數','待批改','已通過'],users.map(p=>[E(p.name),inside('progress').filter(x=>x.u===p.id&&x.watched).length,a.filter(x=>x.u===p.id).length,...['pending','approved'].map(s=>works.filter(x=>x.u===p.id&&x.status===s).length)])))+
    B('章節測驗',list.map(l=>{
      const q=m.quiz(cur,l.id),by=users.map(p=>a.filter(v=>v.target===l.id&&v.u===p.id).sort((x,y)=>x.t-y.t)).filter(v=>v.length);
      return fold(l.title+'　'+by.length+' 人作答 · 首次答對 '+by.filter(v=>v[0].pass).length+' 人 · 最近答對 '+by.filter(v=>v.at(-1).pass).length+' 人',
       form('quiz',area('題目','q',q?.q)+area('選項 · 一行一個','options',q?.options.join('\n'))+field('正確選項編號（從 1 開始）','correct',(q?.correct||0)+1,'number','min="1" max="6" required')+area('解題提示','hint',q?.hint),'儲存測驗',l.id));
    }).join('')||empty('先在課程管理上傳教材。'))+
    B('自訂專題',inside('project').map(p=>fold(p.title,projectInfo(p))).join('')+form('project',field('專題名稱','title')+area('任務說明','body')+field('截止時間（選填）','due','','datetime-local','')+area('評分規準 · 每行一項，最多 5 項','rules','功能完整度\n視覺與操作\n程式可讀性'),'發布專題'));
 }
 const projectInfo=p=>'<p>'+E(p.body)+'</p><small>'+E(p.rules.join(' ／ '))+(p.due?' · 截止 '+now(p.due):' · 不限期')+'</small>';
 const targetName=(id,c=cur)=>m.lesson(c,id)?.title||find('project',id)?.title||'作品';
 function gradeBook(history){
   const list=[];
   const targets=[...units(cur).filter(l=>Practice.has(l.id)),...inside('project')];
   for(const p of members().filter(p=>m.member(cur,p.id)||inside('work').some(w=>w.u===p.id))){
    for(const j of targets){
     const versions=m.jobs(cur,p.id,j.id);
     for(const w of history?versions.reverse():[versions.at(-1)]){
       list.push([E(p.name),E(j.title),w?'第 '+w.version+' 版'+(w.late?' · 遲交':''):'—',w?statusName[w.status]:'未繳交',w?.grade??'—',w?button(w.status==='pending'?'批改作品':'檢視作品','review',w.id):'—']);
     }
    }
   }
   return bar(field('搜尋學生或任務','search','','search','')+select('狀態','filter',['全部','待批改','未繳交','待修改','已通過'].map(x=>[x,x]))+button('匯出成績 CSV','csv'))+
   (list.length?table(['學生','任務','版本','狀態','成績','作品'],list):empty('尚無繳交紀錄。'));
 }
 const workInfo=w=>'<p>'+E(user(w.u))+' · 第 '+w.version+' 版 · '+E(w.t?now(w.t):w.date)+' · '+statusName[w.status]+(w.late?' · 遲交':'')+'</p><pre>'+E(typeof w.code==='string'?w.code:Object.entries(w.code).map(([k,v])=>'【'+k+'】\n'+v).join('\n\n'))+'</pre><p>'+E(w.summary)+'</p>'+(w.feedback?'<p>'+w.grade+' 分 · '+E(w.feedback)+'</p>'+(w.scores?'<p>'+w.rules.map((k,i)=>E(k)+' '+w.scores[i]+'/4').join(' ／ ')+'</p>':''):'');
 function review(w){
   return bar(button('返回成績簿','tab','成績簿')+m.jobs(cur,w.u,w.target).map(x=>button('第 '+x.version+' 版','review',x.id,w.id===x.id)).join(''))+
   B(targetName(w.target),workInfo(w)+(w.status==='pending'?form('grade',(w.rules?w.rules.map((r,i)=>field(E(r)+' · 0 到 4 級','score'+i,4,'number','required min="0" max="4"')).join(''):field('成績','grade',100,'number','min="0" max="100" required'))+area('教師評語','feedback')+select('結果','approve',[[1,'通過'],[0,'退回修改']]),'送出批改',w.id):''));
 }
 const refs=(c)=>units(c).flatMap(l=>(l.sections||[[l.title,'',l.captions||'']]).map(([title,code,body],i)=>({title,body:body+' '+code,target:l.id,start:i*8}))).concat(inside('knowledge',c));
 function knowledge(){
  const list=units(cur);
  return (list.length?B('校訂教材與常見問答',form('knowledge',choose('target',list)+field('時間點（秒）','start',0,'number','min="0" required')+field('索引詞或問題','title')+area('補充說明','body'),'加入知識庫')):'')+
   B('課內檢索測試',field('搜尋教材片段','lookup','','search','')+refs(cur).map((r,i)=>'<section class="ffref"><strong>'+E(r.title)+'</strong><p>'+E(r.body)+'</p>'+bar('<small>'+E(targetName(r.target))+' · '+r.start+' 秒</small>'+button('製作短片','createClip',i)+(r.id?button('編輯說明','editRef',r.id):''))+'</section>').join(''));
 }
 const clipView=x=>video(m.lesson(x.c,x.target),x.start,x.end)+'<p>'+E(x.body)+'</p><small>'+E(targetName(x.target,x.c))+' · '+x.start+' 至 '+x.end+' 秒</small>';
 function studio(x){
   const list=units(cur);if(!list.length)return empty('先在課程管理加入影片。');
   const l=list.find(v=>v.id===x?.target)||list[0],start=x?.start||0;
   const controls={draft:[['review','送交審核']],review:[['approved','核准'],['draft','退回']],approved:[['published','發布至教學短片']],published:[['draft','下架']]};
   return B(x?.id?'修改短片':'剪輯新短片',form('clip',choose('target',list,l.id)+'<div id="ffSource">'+video(l)+'</div>'+field('片名','title',x?.title||l.title)+bar(field('開始秒數','start',start,'number','min="0" required')+field('結束秒數','end',x?.end||Math.min(start+16,l.duration||24),'number','required min="1"')+button('試播選段','preview'))+area('講解腳本','body',x?.body||l.sections?.map(s=>s[2]).join('\n')||l.captions?.slice(0,500)),'儲存剪輯草稿',x?.id))+
   grid(inside('clip').map(z=>B(z.title,'<small>'+stages[z.stage]+'</small>'+clipView(z)+bar(controls[z.stage].map(([stage,label])=>button(label,'stage',z.id+':'+stage,true)).join('')+button('修改','editClip',z.id)))).join(''))+
   grid(list.filter(l=>l.short).map(l=>B(l.title,'<video controls playsinline preload="none" poster="'+E(l.shortCover)+'" src="'+E(l.short)+'"></video><small>內建配樂短片</small>')).join(''));
 }
 function administration(){
   if(pageName==='AI 使用量'){
     const records=all('usage'),n=records.reduce((total,x)=>total+x.count,0);
     return B('教材問答 · '+n+' 次','<p>使用課內片段與教師校訂資料檢索，未串接外部生成模型。以下為實際提問次數。</p>'+table(['課程','提問次數'],m.courses.map(c=>[E(c.title),records.filter(x=>x.c===c.id).reduce((t,x)=>t+x.count,0)])))+
     B('服務狀態',cloud?'雲端資料庫已連線 · '+all('user').length+' 個帳號':'本機示範 · 資料保存在目前瀏覽器');
   }
   if(tab==='服務回報')return cases(true);
   return B('帳號與權限',all('user').map(p=>{
     const locked=p.id===state.uid||p.role==='owner'||m.me.role==='admin'&&p.role==='admin';
     const toggle=[[1,'啟用'],[0,'停用']];
     return fold(p.name+' · '+roles[p.role]+(p.active?'':'（已停用）'),locked?'此帳號受到保護。':form('rights',bar((cloud?select('身分','role',Object.entries(roles).filter(([k])=>k!=='owner'&&(m.me.role==='owner'||k!=='admin')),p.role):'')+select('帳號','active',toggle,+p.active)+select('社群發言','chat',toggle,+p.chat)),'更新權限',p.id));
   }).join(''));
 }
 function cases(admin){
   return (!admin?B('回報問題',form('report',area('問題說明','body'),'送出回報')):'')+B('服務回報',all('report').filter(x=>admin||x.u===state.uid).reverse().map(x=>'<section class="ffref"><strong>'+E(x.name)+'</strong><p>'+E(x.body)+'</p>'+(x.reply?'已處理 · '+E(x.reply):admin?form('resolve',field('回覆內容','reply'),'回覆並結案',x.id):'待處理')+'</section>').join('')||empty('尚無回報。'));
 }
 function chat(){
   const groups=actor==='teacher'?[...new Set(inside('member').map(p=>p.group).filter(Boolean))]:[m.group(cur)].filter(Boolean);
   if(!groups.includes(room))room='';
   return bar(pick()+select('聊天室','ffGroup',[['','全班'],...groups.map(g=>[g,g])],room))+
     B(m.course(cur).title,'<div id="ffChat" class="chatlog18" role="log"></div>'+(m.me.chat?form('message',field('訊息','body','','text','required maxlength="1800" autocomplete="off"'),'送出'):'目前僅可閱讀訊息。'));
 }
 function log(){
   const el=$('ffChat');if(!el)return;
   const data=inside('message').filter(x=>(x.group||'')===room).sort((a,b)=>a.t-b.t);
   if(el.dataset.last===(data.at(-1)?.id||'-'))return;
   const bottom=!el.dataset.last||el.scrollHeight-el.clientHeight-el.scrollTop<40;
   el.dataset.last=data.at(-1)?.id||'-';
   el.innerHTML=data.map(x=>'<div class="bubble18 '+(x.u===state.uid?'mine':'')+'"><small>'+E(x.name)+' · '+now(x.t)+'</small>'+E(x.body)+'</div>').join('')||empty('尚無訊息。');
   if(bottom)el.scrollTop=el.scrollHeight;
 }
 function extra(name){
   const cs=activeCourses().filter(c=>!['教學短片','學習工坊'].includes(name)||!courseFilter||courseFilter===c.id);
   const work=cs.flatMap(c=>inside('project',c.id)),clips=cs.flatMap(c=>inside('clip',c.id).filter(x=>x.stage==='published'));
   let html='';
   if(name==='系統課程'){
     for(const c of cs){
       if(filter18!=='已修')break;
       const panel=[...view.querySelectorAll('.course18 .box')].find(el=>el.querySelector('h2')?.textContent===c.title);
       if(panel)for(const l of inside('unit',c.id))panel.insertAdjacentHTML('beforeend',bar('<b>'+E(l.title)+'</b>'+button('進入課堂','unit',l.id)));
     }
   }
   if(name==='實作練習')html=grid(work.map(p=>B(p.title,projectInfo(p)+bar(button('專題與繳交紀錄','project',p.id)))).join(''));
   if(name==='教學短片')html=grid(clips.map(x=>B(x.title,clipView(x))).join(''));
   if(name==='學習工坊')html=grid(cs.flatMap(c=>inside('unit',c.id)).filter(l=>find('quiz',l.id)).map(l=>B(l.title,button('章節測驗','unit',l.id))).join(''));
   if(html)view.querySelector('h1').parentElement.insertAdjacentHTML('afterend','<div class="ff23">'+html+'</div>');
   players();
 }
 function studentProject(p){
   const versions=m.jobs(p.c,state.uid,p.id);
   return bar(button('返回實作練習','back'))+B(p.title,projectInfo(p)+versions.map(w=>fold('第 '+w.version+' 版 · '+statusName[w.status],workInfo(w))).join('')+
    (!versions.length||versions.at(-1).status==='returned'?form('submit',area('作品原始碼','code',versions.at(-1)?.code)+area('設計說明與反思','summary'),'繳交專題',p.id):''));
 }
 function studentUnit(l){
   const q=find('quiz',l.id);
   return bar(button('返回','back'))+B(l.title,video(l)+fold('字幕與逐字稿','<pre>'+E(l.captions||'沒有字幕')+'</pre>')+
    form('ask',field('課程問題','question'),'提問',l.id)+(q?form('attempt',select(E(q.q),'choice',q.options.map((x,i)=>[i,x])),'送出答案',l.id):''));
 }

 function paint(body){
   view.innerHTML='<div class="ff23 staffBody">'+body+'</div>';players();log();
 }
 function render(){
   if(!m)return;
   const name=pageName,list=activeCourses(),staff=actor==='teacher'||actor==='admin';
   if(!list.some(x=>x.id===cur))cur=list[0]?.id||'';
   if(name==='個人資料')return paint(B('個人資料',(cloud?'<p>成員代碼 <code>'+E(state.uid)+'</code></p>':'')+form('profile',field('顯示名稱','name',m.me.name),'儲存')));
   if(name==='問題回報')return paint(cases(false));
   if(name==='通知')return paint(B('通知中心',all('report').filter(x=>x.u===state.uid).map(x=>'<p>'+E(x.body)+' · '+E(x.reply||'待處理')+'</p>').join('')+all('work').filter(x=>actor==='teacher'?m.manages(x.c)&&x.status==='pending':x.u===state.uid).map(x=>'<p>'+E(targetName(x.target,x.c))+' · '+statusName[x.status]+' '+(x.grade??'')+' '+E(x.feedback)+'</p>').join('')||'目前沒有新通知。'));
   if(name==='班級社群')return paint(cur?chat():empty('目前沒有可使用的課程。'));
   if(!staff)return;
   const tabs=localTabs19[name]||[];
   if(!tabs.includes(tab))tab=tabs[0];
   const top='<div class="staffHead"><div><small>'+(cloud?'雲端教室':'本機示範')+' · '+roles18[actor]+'</small><h1>'+name+'</h1></div>'+bar((actor==='teacher'&&cur&&tab!=='授課總覽'?pick():'')+button('重新整理','reload'))+'</div>'+
    '<div class="staffTabs">'+tabs.map(k=>button(k,'tab',k,k===tab)).join('')+'</div>';
   paint(top+(actor==='admin'?administration():tab==='授課總覽'?overview():!cur?empty('請先在授課總覽建立課程。'):tab==='課程管理'?manage(m.course(cur)):tab==='教學工坊'?workshop():tab==='AI 知識庫'?knowledge():tab==='短片工作室'?studio():gradeBook(tab==='繳交紀錄')));
 }
 async function navigate(name){
   tab='';room='';
   try{
     await flush();if(!dirty.size){await sync();mountRows()}
     if(!m.me.active||cloud&&m.me.role!=='owner'&&m.me.role!==actor){tell('權限已變更，請重新登入。');await exit();return true}
     if(['班級社群','通知','個人資料','問題回報'].includes(name)||actor==='admin'||actor==='teacher'){render();return true}
     return false;
   }catch(e){paint(B('無法讀取教室',E(e.message)+bar(button('重新整理','reload'))));return true}
 }
 async function answer(c,l,question){
   const terms=[...new Set(question.toLowerCase().match(/[a-z0-9_-]+|[\u3400-\u9fff]/g)||[])];
   const result=refs(c).map(x=>({...x,score:terms.reduce((n,t)=>n+(x.title.toLowerCase().includes(t)?3:x.body.toLowerCase().includes(t)?1:0),0)+(x.id?0.1:0)})).sort((a,b)=>b.score-a.score)[0];
   await send('usage',{c,target:l});return result?.score>=1?result:null;
 }
 async function ask(i,raw,result){
   const l=lessons[i],p=add(result,'p',raw+'　搜尋中…');result.querySelector('.askEmpty')?.remove();
   try{const x=await answer(l.course,l.id,raw);
   p.textContent=raw+'　'+(x?x.body:'目前教材找不到對應內容，請試試其他關鍵字。');
   if(x)btn(p,targetName(x.target,l.course)+' · '+x.start+' 秒',async()=>{
    const j=lessons.findIndex(v=>v.id===x.target);if(j>=0){await detail18(j,'lesson');jump(x.start)}
    else{await closeDetail();view.hidden=false;paint(studentUnit(find('unit',x.target)));view.querySelector('video').currentTime=x.start}
   })}catch(e){p.textContent=e.message}result.scrollTop=result.scrollHeight;
 }
 async function upload(f,d){
   const file=d.file;
   if(!file.size||file.size>90*1024*1024||!['video/webm','video/mp4'].includes(file.type))throw Error('請使用小於 90 MB 的 MP4 或 WebM 影片。');
   const v=document.createElement('video'),src=URL.createObjectURL(file);
   let duration;
   try{duration=await new Promise((ok,no)=>{v.onloadedmetadata=()=>ok(Math.ceil(v.duration));v.onerror=()=>no(Error('無法讀取影片。'));v.src=src})}finally{URL.revokeObjectURL(src)}
   if(!duration||duration>86400||d.captions.size>180000)throw Error('請確認影片長度和字幕大小。');
   const captions=await d.captions.text();
   if(captions.length>60000)throw Error('字幕不得超過 60,000 字。');
   f.querySelector('output').textContent='正在儲存影片…';
   const id=crypto.randomUUID().replaceAll('-','');
   await dbfile(id,file);
   await send('unit',{title:d.title,file:id,duration,captions});
 }
 document.addEventListener('submit',async e=>{
   const f=e.target,op=f.dataset.form;if(!op)return;e.preventDefault();
   const d=Object.fromEntries(new FormData(f)),id=f.dataset.id,out=f.querySelector('output'),b=f.querySelector('button.main');
   if(b.disabled)return;b.disabled=true;out.textContent='';
   try{
     let a=d;
     if(op==='course'){const x=await send(op,{...d,c:id});cur=x.id;tab='課程管理'}
     else if(op==='upload')await upload(f,d);
     else if(op==='enroll'||op==='member'){await send('member',{user:id||d.user.trim(),group:d.group||'',active:op==='enroll'||!!+d.active});if(cloud)await sync()}
     else if(op==='rights')await send(op,{user:id,active:!!+d.active,chat:!!+d.chat,role:d.role||find('user',id).role});
     else if(op==='submit'){const p=find('project',id);await send(op,{...d,target:id,c:p.c});paint(studentProject(p));tell('已繳交專題');return}
     else if(op==='message'){await send(op,{body:d.body,group:room});f.reset();log();f.querySelector('input').focus();return}
     else if(op==='ask'){const l=find('unit',id);const r=await answer(l.c,id,d.question);out.textContent=r?r.body:'找不到對應片段';return}
     else if(op==='attempt'){const q=find('quiz',id);const r=await send(op,{target:id,c:q.c,choice:+d.choice});out.textContent=(r.pass?'答對了。':'再想想。')+q.hint;return}
     else{
       if(op==='quiz')a={...d,target:id,options:lines(d.options),correct:+d.correct-1};
       if(op==='project')a={...d,rules:lines(d.rules),due:d.due?+new Date(d.due):0};
       if(op==='grade')a={id,feedback:d.feedback,grade:+d.grade,scores:find('work',id).rules?.map((_,i)=>+d['score'+i]),approve:!!+d.approve};
       if(op==='knowledge'||op==='clip')a={...d,id,start:+d.start,end:+d.end};
       if(op==='resolve')a={...d,id};
       await send(op,a);
     }
     render();tell(op==='grade'?'已送出批改':op==='upload'?'教材已加入':op==='report'?'已送出回報':'已儲存');
   }catch(err){out.textContent=err.message}finally{b.disabled=false}
 });
 document.addEventListener('click',async e=>{
   const b=e.target.closest('[data-ff]');if(!b)return;
   const {ff:op,id}=b.dataset;
   try{
    if(op==='mode')return enter(id,true);
    if(op==='demo'){state=null;portal();return}
    if(op==='connect')return connect();
    if(op==='new')return paint(bar(button('返回授課總覽','back'))+B('建立課程',courseForm()));
    if(op==='review')return paint(review(find('work',id)));
    if(op==='unit')return paint(studentUnit(find('unit',id)));
    if(op==='project')return paint(studentProject(find('project',id)));
    if(op==='reload'||op==='back')return go18(pageName);
    if(op==='manage'||op==='workshop'){cur=id;tab=op==='manage'?'課程管理':'教學工坊'}
    if(op==='tab')tab=id;
    if(op==='editRef'){const x=find('knowledge',id);return paint(bar(button('返回知識庫','back'))+B('編輯說明',form('knowledge',choose('target',units(cur),x.target)+field('時間點','start',x.start,'number')+field('問題','title',x.title)+area('說明','body',x.body),'儲存',id)))}
    if(op==='editClip'||op==='createClip'){
      const r=op==='createClip'?{...refs(cur)[+id],id:''}:find('clip',id);tab='短片工作室';
      return paint(bar(button('返回教材中心','back'))+studio(r));
    }
    if(op==='stage'){const [clip,stage]=id.split(':');await send('stage',{id:clip,stage});tell('短片'+stages[stage])}
    if(op==='preview'){
      const f=b.closest('form'),v=f.querySelector('video'),d=Object.fromEntries(new FormData(f));
      if(+d.end<=+d.start||+d.end>Math.ceil(v.duration))return tell('請確認開始和結束秒數。');
      v.currentTime=+d.start;v.ontimeupdate=()=>{if(v.currentTime>=+d.end)v.pause()};await v.play();return;
    }
    if(op==='csv'){
      const csv=[...view.querySelectorAll('tr:not([hidden])')].map(tr=>[...tr.cells].slice(0,-1).map(td=>'"'+td.innerText.replace(/^[=+@-]/,"'$&").replaceAll('"','""')+'"').join(',')).join('\r\n');
      return download('Focus-Flow-grades.csv','\ufeff'+csv,'text/csv;charset=utf-8');
    }
    render();
   }catch(e){tell(e.message)}
 });
 function filter(){
   const q=view.querySelector('[name=search]')?.value.toLowerCase()||'',s=view.querySelector('[name=filter]')?.value;
   for(const tr of view.querySelectorAll('tbody tr'))tr.hidden=!tr.textContent.toLowerCase().includes(q)||s!=='全部'&&tr.cells[3].textContent!==s;
 }
 view.addEventListener('input',e=>{
   if(e.target.name==='search')filter();
   if(e.target.name==='lookup')for(const x of view.querySelectorAll('.ffref'))x.hidden=!x.textContent.toLowerCase().includes(e.target.value.toLowerCase());
 });
 view.addEventListener('change',e=>{
   const {name,value}=e.target;
   if(name==='ffCourse'){cur=value;room='';render()}
   if(name==='ffGroup'){room=value;render()}
   if(name==='filter')filter();
   if(name==='target'&&$('ffSource')){$('ffSource').innerHTML=video(m.lesson(cur,value));players()}
 });
 setInterval(async()=>{if(actor&&pageName==='班級社群'&&$('ffChat')&&!document.hidden)try{await sync();log()}catch(e){tell(e.message)}},5000);
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&m){progress();flush()}});
 function login(){
   const box=document.querySelector('.rolePick');
   box.insertAdjacentHTML('afterbegin','<div class="cloudEntry"><h2>雲端教室</h2><p>與師生共用課程、成績及班級訊息</p><a target="_top" href="https://focus-flow-test-version.kaluwei.chatgpt.site/signin-with-chatgpt?return_to=%2F%3Fclass%3D1">使用 ChatGPT 登入雲端教室</a></div>');
   box.querySelector('.cloudEntry + h2').textContent='本機示範教室';
   if(new URLSearchParams(location.search).get('class')==='1')location.replace('https://focus-flow-test-version.kaluwei.chatgpt.site/')
 }
 return {enter,exit,login,restore,navigate,extra,send,progress,ask,tell,get cloud(){return cloud},get mode(){return session},get model(){return m}};
})();
