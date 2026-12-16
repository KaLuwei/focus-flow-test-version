'use strict';
const $=s=>document.getElementById(s);
const E=x=>String(x??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const labels={student:'學生',teacher:'教師',admin:'管理員',draft:'草稿',published:'已發布',archived:'已封存',awaiting:'待附字幕',queued:'排隊中',processing:'語音轉錄中',ready:'可提問',failed:'處理失敗',pending:'待審核',rejected:'已退回',approved:'已核准',evidence_ready:'證據已凍結',generated:'已產生腳本',changes_requested:'待修改'};
const L=x=>labels[x]||x, T=t=>new Date(t*1000).toLocaleString('zh-TW',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}),fmt=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0');
const button=(s,act,id='',cls='')=>'<button type="button" class="'+cls+'" data-act="'+act+'" data-id="'+E(id)+'">'+E(s)+'</button>';
const card=(t,body)=>'<section class="card stack"><h2>'+E(t)+'</h2>'+body+'</section>';
const grid=(a,b)=>'<div class="grid"><div class="stack">'+a+'</div><div class="stack">'+b+'</div></div>';
const field=(label,html)=>'<label>'+E(label)+html+'</label>',input=(n,extra='')=>'<input name="'+n+'" '+extra+'>',area=(n,v='',extra='')=>'<textarea name="'+n+'" '+extra+'>'+E(v)+'</textarea>';
const opt=(v,t,v0)=>'<option value="'+E(v)+'" '+(v===v0?'selected':'')+'>'+E(t)+'</option>';
const form=(id,body,submit)=>'<form id="'+id+'" class="formgrid">'+body+'<button class="primary">'+E(submit)+'</button></form>';
const empty=t=>'<p class="empty">'+E(t)+'</p>',tag=t=>'<span class="tag">'+E(L(t))+'</span>';
let home=null,detail=null,studio=null,adminData=null,cid='',vid='',thread='',turns=[],script='',section='總覽',prep='備課',loginMode='登入',authRole='student',epoch=0,seek=null,jobResults=[],timer=0;
let pendingClass=PlayLab.requested();
let working=false,chosenAccount='';
async function api(op,p={}){const r=await fetch('/api',{method:'POST',headers:{'Content-Type':'application/json','X-FocusFlow':'web'},body:JSON.stringify({...p,op})});let v=await r.json();if(!r.ok){if(r.status===401&&home){home=null;loginView()}throw Error(v.error||'伺服器無回應')}return v}
function msg(s='',err=false){const box=$('msg');box.hidden=!s;box.textContent=s;box.className=err?'error':''}
function heading(title,desc='',choose=false){return '<div class="heading"><div><h1>'+E(title)+'</h1><p>'+E(desc)+'</p></div>'+(choose&&home.courses.length?field('目前課程','<select id="course">'+home.courses.map(k=>opt(k.id,k.title,cid)).join('')+'</select>'):'')+'</div>'}
function loginView(){
 PlayLab.release();
 clearTimeout(timer);delete document.body.dataset.workspace;document.querySelector('header .brand em').textContent='AI v22.2';$('tools18').innerHTML='';document.body.classList.add('login');$('account').innerHTML='';$('nav').innerHTML='';const mode=loginMode;
 const common=field('Email',input('email','type="email" required autocomplete="username" value="'+E(chosenAccount)+'"'));
 let body=mode==='學生註冊'?field('姓名',input('name','required maxlength="60"'))+common+field('密碼（至少八字）',input('password','type="password" required minlength="8"')):mode==='寄送重設碼'?common:mode==='重設密碼'?common+field('六位驗證碼',input('code','required maxlength="6"'))+field('新密碼',input('password','type="password" minlength="8" required')):field('登入身分','<select name="role">'+['student','teacher','admin'].map(v=>opt(v,L(v),authRole)).join('')+'</select>')+common+field('密碼',input('password','required type="password" autocomplete="current-password"'));
 const shortcuts='<section class="demoPick"><h2>進入示範教室</h2><p>選擇帳號即可進入工作區。</p><div class="actions">'+[['student','學生 A'],['learner','學生 B'],['teacher','教師'],['admin','管理員']].map(([v,t])=>button(t,'demo',v,'soft')).join('')+'</div></section>';
 const credentials=form('auth',body,mode)+'<div class="actions">'+['登入','學生註冊','寄送重設碼','重設密碼'].filter(x=>x!==mode).map(x=>button(x,'authMode',x,'bare')).join('')+'</div>';
 $('view').innerHTML=Studio.login(mode==='登入'?'<section class="card stack">'+shortcuts+'<details><summary>使用個人帳號登入</summary>'+credentials+'</details></section>':card(mode,credentials));
}
function sidebar(){document.body.classList.remove('login');const role=home.user.role;
 document.body.dataset.workspace=role;
 document.querySelector('header .brand em').textContent=role==='student'?'AI v18':'AI v19';
 const studentNav=['系統課程','教學短片','實作練習','班級社群','學習工坊'].map(x=>button(x,'nav',x,section===x||x==='系統課程'&&['總覽','學習待辦','課程學習'].includes(section)?'on':'')).join('');
 $('nav').innerHTML='<div class="navWrap"><strong>'+L(role)+'工作區</strong>'+(role==='student'?studentNav:staffNav(role))+'</div>';
 $('tools18').innerHTML=role==='admin'?button('操作導覽','tour'):util18();$('account').innerHTML='<strong>'+E(home.user.name)+'</strong>'+button('登出','logout'); rail18();
}
function courseNew(){return form('create',field('新課程名稱',input('title','required maxlength="80"'))+field('說明',area('description'))+(home.user.role==='admin'?teacherField(''):'') ,'建立草稿')}
function teacherField(v){return field('授課教師','<select name="teacher">'+(adminData?.users||[]).filter(u=>u.role==='teacher'&&u.active).map(u=>opt(u.id,u.name,v)).join('')+'</select>')}
function managePanels(prep){const k=detail.course,vs=detail.videos;let left='',right='';
 if(prep==='設定'){left=card('課程設定',form('settings',field('課程名稱',input('title','required value="'+E(k.title)+'"'))+field('課程說明',area('description',k.description))+field('發布狀態','<select name="stage">'+['draft','published','archived'].map(v=>opt(v,L(v),k.stage)).join('')+'</select>')+(home.user.role==='admin'?teacherField(k.teacher):''),'儲存設定'));right=card('建立另一門課程',courseNew())}
 if(prep==='學習進度'){const p=detail.progress;left=card('學生學習進度',p.rows.map(r=>'<div class="item"><strong>'+E(r.name)+'</strong><p>完成 '+r.watched+' / '+p.total+' 支影片 · 提問 '+r.questions+' 次</p><small>'+E(r.email)+' · '+(r.last?'最近活動 '+T(r.last):'尚無課內活動')+'</small></div>').join('')||empty('尚無修課學生。'));right=card('完成條件','<p>本機影片累計看過八成內容會記為完成。你可以在這裡查看有效修課名單的進度及提問次數。</p>')}
 if(prep==='名單'){left=card('修課名單',form('assign',field('指派已註冊學生的完整 Email',input('email','required type="email"')),'加入學生')+detail.roster.map(r=>'<div class="item between"><div><b>'+E(r.name)+'</b> '+tag(r.active?'修課中':'已撤銷')+'<br><small>'+E(r.email)+'</small></div>'+(r.active?button('撤銷資格','revoke',r.user):button('恢復','restore',r.email))+'</div>').join(''));right=card('匯入 CSV 名單',form('import',field('讀取 UTF-8 CSV 檔',input('csvFile','type="file" accept=".csv" id="csvFile"'))+field('姓名、Email、學號',area('csv','','required id="csv" placeholder="姓名,Email,學號"'))+'<small>最多 200 筆。新帳號的初始密碼為學號，請提醒學生更換。</small>','匯入名單'))}
 if(prep==='教材'){
 left=card('本課影片',vs.map(v=>'<div class="item stack"><div class="between"><b>'+E(v.title)+'</b>'+tag(v.status)+'</div><small>'+v.segments.length+' 個片段 · 批次 '+E((v.batch||'').slice(0,8))+'</small>'+(v.error?'<p>'+E(v.error)+'</p>':'')+'<div class="actions">'+(!['queued','processing'].includes(v.status)?button('逐字稿與版本','aiEditor',v.id,'soft'):'')+button('從本課移除','unmount',v.id)+(detail.library.some(x=>x.id===v.id)?button('刪除原片','deleteSource',v.id,'danger'):'')+(home.settings.stt&&v.blob&&['failed','awaiting'].includes(v.status)?button('開始／重試轉錄','transcribe',v.id):'')+'</div>'+(v.segments.length?'<details><summary>檢查逐字稿</summary><div class="list">'+v.segments.map(t=>'<p class="item">'+fmt(t.start)+'–'+fmt(t.end)+'　'+E(t.body)+'</p>').join('')+'</div></details>':'')+'<label>新增或替換字幕<input type="file" data-captions="'+v.id+'" accept=".vtt,.srt"></label></div>').join('')||empty('尚未加入影片。'));
 right=card('上傳影片與字幕',form('upload',field('選擇影片（每批最多 10 支）',input('videos','type="file" multiple accept="video/*,.mkv" required'))+field('字幕（多檔時依影片檔名配對）',input('captions','type="file" multiple accept=".vtt,.srt"'))+'<small>每支上限 500 MB。'+(home.settings.stt?'未附字幕的本機影片將排入語音辨識。':'未啟用語音辨識時，可稍後補上 SRT 或 VTT。')+'</small>','建立上傳批次')+'<div id="batch"></div>')+card('加入 YouTube 教材',form('youtube',field('影片標題',input('title','required'))+field('YouTube 網址',input('url','required type="url"'))+field('字幕檔',input('caption','type="file" accept=".vtt,.srt"')),'加入課程'))}
 return [left,right];
}
function profileView(){let u=home.user;return heading('個人資料',u.email)+card('帳號設定',form('profile',displayAvatar()+field('上傳頭像（JPEG 或 PNG）',fileInput('picture'))+(home.avatar?'<label class="check"><input type="checkbox" name="clearAvatar">移除現有頭像</label>':'')+field('顯示名稱',input('name','required value="'+E(u.name)+'"'))+field('目前密碼（變更密碼時填寫）',input('current','type="password" autocomplete="current-password"'))+field('新密碼',input('password','type="password" minlength="8" autocomplete="new-password"')),'儲存個人資料'))}
function adminView(){return heading('使用者與服務','變更會在後端生效。')+grid(card('帳號管理',adminData.users.map(u=>u.id===home.user.id?'<p class="item">'+E(u.name)+' · 目前的管理員</p>':'<details class="item"><summary>'+E(u.name)+' · '+L(u.role)+' · '+(u.active?'啟用中':'已停用')+'</summary>'+form('user-'+u.id,'<small>'+E(u.email)+'</small>'+field('角色','<select name="role">'+['student','teacher','admin'].map(v=>opt(v,L(v),u.role)).join('')+'</select>')+'<label class="check"><input name="active" type="checkbox" '+(u.active?'checked':'')+'>帳號啟用</label><label class="check"><input type="checkbox" name="chatAllowed" '+(u.chatAllowed?'checked':'')+'>允許在班級社群發言與分享</label>'+field('重設此帳號密碼（選填）',input('resetPassword','type="password" minlength="8"')),'儲存帳號')+'</details>').join('')),card('服務設定',Object.entries(home.settings).map(([k,v])=>'<div class="between item"><b>'+E(({clip:'FFmpeg 直式剪輯',gemini:'Gemini 回答／腳本',stt:'Faster-Whisper 語音轉文字',smtp:'SMTP 驗證信',embedding:'語意向量檢索'})[k]||k)+'</b>'+tag(v?'已設定':'未啟用')+'</div>').join('')+'<small>設定狀態依本機環境判定；外部服務狀態以實際呼叫結果為準。</small>')+card('近期使用事件','<div class="list">'+adminData.events.map(e=>'<div class="item">'+E(e.name)+' · '+E(e.action)+'<br><small>'+T(e.stamp)+'</small></div>').join('')+'</div>'))}
function noteView(){const list=home.notes;return heading('站內通知','僅顯示目前可存取的課程消息與個人公告。')+card('收件匣',button('全部標為已讀','readAll')+list.map(n=>'<div class="item"><div class="between"><strong>'+E(n.title)+'</strong>'+(n.seen?tag('已讀'):button('標為已讀','read',n.id))+'</div><p>'+E(n.body)+'</p><small>'+T(n.stamp)+'</small>'+(n.kind||n.course?button(n.kind==='lab'?'查看評語':n.kind==='lab_work'?'查看作業':n.kind==='report'?'查看案件':n.kind==='short'?'前往短片':n.kind==='video'?'前往教材':n.kind==='script'?'查看腳本':'開啟課程','noteTarget',n.id,'soft'):'')+'</div>').join('')+(list.length?'':empty('目前沒有通知。')))+(home.user.role==='admin'?card('發送全站學生公告',form('announce',field('標題',input('title','required maxlength="120"'))+field('內容',area('body','','required')),'發送公告')):'')}
async function load(){
 if('speechSynthesis' in window)speechSynthesis.cancel();
 const token=++epoch;clearTimeout(timer);
 await persistFilm($('film'));
 await lastSave;
 const fresh=await api('home');if(token!==epoch)return;home=fresh;
 if(pendingClass){
   if(home.user.role==='student'&&home.courses.some(k=>k.id===pendingClass.course)){
     enterCourse(pendingClass.course);vid=pendingClass.video;
   }
   pendingClass=null;
 }
 if(home.user.role==='admin'&&!areaFor('admin',section))section='AI 設定與用量';if(!home.courses.some(k=>k.id===cid)){cid=home.courses[0]?.id||'';thread='';vid='';script=''}sidebar();let html;
 if(['成績簿','實作練習','作業批改','課程學習','課程管理','AI 知識庫','短片工作室','教學短片'].includes(section)&&!cid){
  if(section==='課程管理'){if(home.user.role==='admin')adminData=await api('admin');html=heading('課程管理')+card('建立第一門課',courseNew())}else html=heading(section)+empty('目前沒有可存取的課程。')}
 else if(section==='實作練習'&&!labChoice)html=await pick18();
 else if(home.user.role==='student'&&['系統課程','總覽','學習待辦'].includes(section))html=await overview18();
 else if(['實作練習','作業批改'].includes(section))html=await labView();
 else if(['學習工坊','教學工坊','班級社群'].includes(section))html=cid?await Campus.view():heading(section)+empty('尚無可使用的課程。');
 else if(section==='AI 知識庫')html=await knowledgeView();
 else if(section==='AI 設定與用量')html=adminAI(await api('ai_usage'));
 else if(section==='總覽')html=teacherOverview();
 else if(section==='學習待辦'||section==='成績簿')html=await pathView();
 else if(section==='建立課程'){if(home.user.role==='admin')adminData=await api('admin');html=heading('建立課程')+card('課程草稿',courseNew())}
 else if(section==='課程學習'||section==='課程管理'){
  const d=await api('detail',{course:cid});if(token!==epoch)return;detail=d;
  if(section==='課程學習'){if(thread&&!d.threads.some(t=>t.id===thread))thread='';turns=thread?(await api('thread',{course:cid,thread})).turns:[];html=lessonView()}
  else{if(home.user.role==='admin')adminData=await api('admin');if(prep==='學習進度')detail.progress=await api('progress',{course:cid});if(prep==='提問分析')detail.insights=await api('insights',{course:cid});html=prepView()}
 }else if(section==='短片工作室'){studio=await api('studio',{course:cid});studio.videos=(await api('detail',{course:cid})).videos;html=studioView()}
 else if(section==='教學短片')html=await feedView();
 else if(section==='個人資料')html=profileView();else if(section==='通知')html=noteView();else if(section==='使用者與服務'){adminData=await api('admin');html=adminView()}else html=caseView((await api('reports',reportsFilter)).items);
 if(token!==epoch)return;
 reelEditor?.stop();reelEditor=null;reelObserver?.disconnect();
 const previous=$('film');
 const resume=previous&&previous.readyState>=1?{url:previous.getAttribute('src'),time:previous.currentTime,playing:!previous.paused&&!previous.ended}:null;
 $('view').innerHTML=home.user.role==='student'?html:staffPanel(html);if($('batch'))$('batch').innerHTML=jobResults.map(x=>'<p class="muted">'+E(x)+'</p>').join('');
 if(section==='課程管理'&&prep==='備課'&&detail?.videos.some(v=>['processing','queued'].includes(v.status)))timer=setTimeout(pollJobs,3500);
 if(section==='AI 知識庫')schedulePoll();
 if(section==='短片工作室')wireStudio();
 if(section==='教學短片')watchFeed();
 const inlineHost=$('inlineExperiment');
 PlayLab.mount(inlineHost,vid,home.user.id);
 PlayLab.setRoute(cid,inlineHost?vid:null,inlineHost?detail.course.title:null);
 if(section==='課程學習')wireLesson(resume);
 if($('labRoot')){wireLab();wireLabVideo()}
 if($('pathList'))wirePath();
 if($('campus'))Campus.wire();
 if($('myMemos'))await updateMemos();
 seek=null;
 if($('log'))$('log').scrollTop=$('log').scrollHeight;
 if(afterRender){scrollToBlock(afterRender);afterRender=''}
}
function pollJobs(){
 if(section!=='課程管理'||prep!=='備課')return;
 const dirty=Array.from(document.querySelectorAll('#view input, #view textarea')).some(el=>el.value||el.files?.length);
 if(working||dirty||$('removeDialog')) timer=setTimeout(pollJobs,3500);
 else load().catch(e=>msg(e.message,true));
}
async function upload(file){if(!file||file.size>500*1024*1024)throw Error('請選擇 500 MB 以內的影片');const r=await fetch('/upload',{method:'POST',headers:{'X-FocusFlow':'web','X-File-Name':encodeURIComponent(file.name)},body:file});const o=await r.json();if(!r.ok)throw Error(o.error);return o.blob}
async function subtitle(file){if(!file?.size)return '';if(file.size>2000000)throw Error('字幕檔上限 2 MB');return file.text()}
function enterCourse(k){labChoice='';labWork='';jobResults=[];insightFilter='';prep='備課';cid=k;vid='';thread='';script='';section=home.user.role==='student'?'課程學習':'課程管理'}
function actionGuard(fn){return async e=>{if(e.type==='click'&&!e.target.closest('button[data-act]'))return;if(e.type==='change'&&!['course','thread','csvFile','insightVideo'].includes(e.target.id)&&!e.target.dataset.captions)return;if(working)return;working=true;try{
 const discussion=e.target.closest('#ask,#thread,[data-act="pin"],[data-act="unpin"],[data-act="prompt"],[data-act="retry"],[data-act="newThread"],[data-act="aiVote"]');
 if(!discussion)msg();
 await fn(e)}catch(err){if(section==='短片工作室'&&$('reelTop')){msg(err.message,true);$('msg').scrollIntoView({block:'nearest'})}else if($('editError'))$('editError').textContent=err.message;else if($('removeError'))$('removeError').textContent=err.message;else msg(err.message||'操作失敗',true)}finally{working=false}}}
document.addEventListener('click',actionGuard(async e=>{
 const b=e.target.closest('button[data-act]');if(!b)return;const {act,id}=b.dataset;
 if(['rFilter','rMore','rBookmark','rSource'].includes(act))return reelClick(act,id,b);
 if(reelEditor?.dirty&&act!=='copy'&&!confirm('分鏡尚未儲存，確定放棄變更？'))return;
 if(['freeze','script','useTopic','openScript'].includes(act))afterRender='reelTop';
 if(act==='tour'){Studio.showGuide(home?.user.role==='student');return}if(labEditor && !await leaveLab())return;
 if(act==='uploadApproved'){const h=selectedScript().asset;if(!confirm('把已核准的影片上傳到設定的 YouTube 頻道？系統會要求不公開列出；實際能見度依頻道狀態。'))return;await api('campus_youtube',{course:cid,id:h.id,version:h.version,confirm:true});await load();return}
 if(act==='boardDecision'){const s=selectedScript();await api('campus_script',{course:cid,id:s.id,version:s.version,stage:id,remark:$('scriptRemark').value});await load();return}
 if(act==='tour'){Studio.showGuide(home?.user.role==='student');return}
 if(act.startsWith('path'))return pathClick(act,id);
 if(act.startsWith('memo'))return updateMemos(act,id);
 if(act==='logout'){pathRows=[];pathFilter='全部';pathQuery='';labChoice='';labWork='';onlySaved=false;reelEditor?.stop();reelEditor=null;reelObserver?.disconnect();feedData=null;studio=null}
 if(act.startsWith('lab'))return labClick(act,id);
 if(act.startsWith('ai'))return knowledgeAction(act,id);
 if(act==='interactiveList'){scope18='互動';section='系統課程';await load();window.scrollTo(0,0);return}
 if(act==='courseFilter18'){scope18=id;await load();return}if(act==='authMode'){loginMode=id;loginView();return}if(act==='demo'){await api('demo_login',{email:id+'@focusflow.demo'});scope18='已修';shortScope18='';section='總覽';await load();return}
 if(act==='logout'){kbTab='教材與索引';auditOffset=0;auditFilter='';kb=null;audit=null;kbDetail=null;await persistFilm($('film'));await lastSave;await api('logout');PlayLab.setRoute(null,null);pendingClass=null;reportsFilter={};loginMode='登入';jobResults=[];home=null;thread='';cid='';section='總覽';loginView();return}
 if(act==='pin'){pinQuestion();return}
 if(act==='unpin'){anchorDraft=null;$('anchor').hidden=true;return}
 if(act==='deleteSource'){openDelete(id);return}
 if(act==='cancelDelete'){$('removeDialog').close();return}
 if(act==='jump'){scrollToBlock(id);return}
 if(act==='courseWorkshop'){enterCourse(id);section='教學工坊';await load();return}
 if(act==='newCourse') section='建立課程';
 else if(act==='clearFilter')reportsFilter={};
 else if(act==='publish'){
   const k=detail.course;
   await api('course_update',{course:cid,title:k.title,description:k.description,stage:'published'});
   afterRender='release';
 }
 else if(act==='useTopic'||act==='openScript'){
   script=act==='openScript'?id:(await api('freeze',{course:cid,topic:id})).script;
   section='短片工作室';
 }
 else if(act==='noteTarget'){
   const n=home.notes.find(x=>x.id===id);
   await api('read_notes',{id});routeNote(n);
 }
 else if(act==='nav'){if(id==='作業批改')labWork='';if(id==='實作練習')labChoice='';section=id}else if(act==='openCourse')enterCourse(id);else if(act==='prep')prep=id;else if(act==='video'){vid=id}
 else if(act==='newThread')return selectDiscussion('');
 else if(act==='seek'){const [video,t]=id.split('|');if(vid===video&&$('film')){anchorDraft=null;$('anchor').hidden=true;highlightCue(Number(t),true);$('film').currentTime=Number(t);$('film').play().catch(()=>{});return}vid=video;seek={video,start:Number(t)}}
 else if(act==='retry'||act==='prompt')return submitQuestion(id,act==='prompt'?anchorDraft:null);
 else if(act==='mount'||act==='unmount'){await api('mount',{course:cid,video:id,attach:act==='mount'})}
 else if(act==='restore'){await api('assign',{course:cid,email:id})}else if(act==='revoke'){if(!confirm('撤銷此學生的修課資格？'))return;await api('revoke',{course:cid,user:id})}
 else if(act==='freeze'){script=(await api('freeze',{course:cid,topic:id})).script}
 else if(act==='script'){script=id}
 else if(act==='copy'){const s=studio.scripts.find(x=>x.id===script);await navigator.clipboard.writeText(s.versions.at(-1).lines.join('\n'));msg('已複製完整腳本。');return}
 else if(act==='readAll'||act==='read')await api('read_notes',{all:act==='readAll',id});
 else if(act==='transcribe'){await api('transcribe',{course:cid,video:id})}
 await load()
}));
document.addEventListener('change',actionGuard(async e=>{
 const el=e.target;if(el.id==='insightVideo'){insightFilter=el.value;await load()}else if(el.id==='course'){if(labEditor && !await leaveLab()){el.value=cid;return}labChoice='';labWork='';if(reelEditor?.dirty&&!confirm('放棄未儲存的分鏡變更？')){el.value=cid;return}onlySaved=false;auditOffset=0;auditFilter='';jobResults=[];insightFilter='';cid=el.value;vid='';thread='';script='';await load()}else if(el.id==='thread'){await selectDiscussion(el.value)}else if(el.id==='csvFile'&&el.files[0]){if(el.files[0].size>512000)throw Error('名單檔過大');$('csv').value=await el.files[0].text()}else if(el.dataset.captions&&el.files[0]){await api('captions',{course:cid,video:el.dataset.captions,captions:await subtitle(el.files[0])});await load();msg('字幕已建立索引，舊的 FAQ 快取已清除。')}
}));
document.addEventListener('submit',e=>{e.preventDefault();actionGuard(async()=>{
 const f=e.target,id=f.id,p=Object.fromEntries(new FormData(f));let result={},status='已儲存。';
 if(['generate','rRender','rSend','rArchive','rSave'].includes(id))return reelSubmit(id,f,p);
 if(id.startsWith('ai'))return submitAI(id,p);
 if(id==='auth'){const map={'登入':'login','學生註冊':'register','寄送重設碼':'reset_request','重設密碼':'reset_confirm'};result=await api(map[loginMode],p);if(!result.user){loginMode=loginMode==='寄送重設碼'?'重設密碼':'登入';loginView();msg(result.message);return}section='總覽';await load();return}
 if(id==='filterCases'){reportsFilter=p;await load();return}
 if(id==='deleteOriginal'){
   const current=detail.library.find(x=>x.id===p.video);
   await api('delete_video',{...p,course:cid,affected:current.affected.map(x=>x.id)});
   $('removeDialog').close();status='已從教材庫與相關課程移除。';
 }else if(id==='report'){
   const image=await readImage(f.elements.picture.files[0]);
   await api('report',{body:p.body,category:p.category,severity:p.severity,course:p.course,image});
   reportsFilter={};status='回報已送至管理員。';
 }else if(id==='upload'){
 const vs=[...f.elements.videos.files],ss=[...f.elements.captions.files];if(!vs.length||vs.length>10)throw Error('每批請選擇 1–10 支影片');jobResults=[];const batch=Date.now().toString(36);const stem=x=>x.name.replace(/\.[^.]+$/,'').toLowerCase();
 for(const v of vs){msg('上傳中：'+v.name);try{const file=vs.length===1&&ss.length===1?ss[0]:ss.find(s=>stem(s)===stem(v));const blob=await upload(v);await api('add_video',{course:cid,title:stem(v),batch,blob,captions:await subtitle(file)});jobResults.push(v.name+'：已加入')}catch(err){jobResults.push(v.name+'：失敗，'+err.message)}}
 status='批次已結束，逐檔結果列在上傳區。'
 }else if(id==='youtube'){await api('add_video',{course:cid,title:p.title,url:p.url,captions:await subtitle(f.elements.caption.files[0])})}
 else if(id==='review'){const s=studio.scripts.find(x=>x.id===script);await api('review',{...p,course:cid,script,version:s.asset.version})}
 else if(id==='ask')return submitQuestion(p.q,anchorDraft,f.elements.q);
 else if(id.startsWith('user-')){await api('user_update',{...p,id:id.slice(5),active:!!p.active,chatAllowed:!!p.chatAllowed,quota:-1})}
 else if(id.startsWith('report-')){await api('report_update',{...p,id:id.slice(7)})}
 else if(id==='profile'){
   const image=await readImage(f.elements.picture.files[0],true);
   await api('profile',{name:p.name,current:p.current,password:p.password,image,clearAvatar:!!p.clearAvatar});if(p.password){home=null;section='總覽';loginView();msg('已更換密碼，請重新登入。');return}}
 else{const map={create:'course_create',settings:'course_update',assign:'assign',import:'import',report:'report',announce:'announce'};result=await api(map[id],{...p,course:cid});if(id==='create'){enterCourse(result.course);prep='備課'}if(id==='assign'||id==='import')afterRender='roster';if(result.message)status=result.message+(result.errors?.length?' '+result.errors.join('；'):'')}
 await load();msg(status);
})(e)});
window.addEventListener('popstate',()=>{
 const requested=PlayLab.requested();
 if(!home){pendingClass=requested;return}
 if(home.user.role!=='student')return;
 if(requested)pendingClass=requested;
 else if($('inlineExperiment')){scope18='互動';section='系統課程'}
 else return;
 load().catch(err=>msg(err.message,true));
});
load().catch(()=>loginView());

document.addEventListener('click',e=>{
 const target=e.target.closest('[data-playlab]');
 if(target && home?.user && home.user.role!=='admin')PlayLab.open(target.dataset.playlab,home.user.id);
});
