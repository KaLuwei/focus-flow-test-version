'use strict';

let selectedCue = null;
let afterRender = '';
let reportsFilter = {};
let insightFilter = '';
let anchorDraft = null;
let lastSave = Promise.resolve();

function summaryView() {
  const student = home.user.role === 'student';
  const courses = home.courses;
  const recent=courses.filter(k=>k.resume).sort((a,b)=>b.resume.stamp-a.resume.stamp || b.resume.sequence-a.resume.sequence);
  const active=recent[0] || courses[0];
  const unread = home.notes.filter(n=>!n.seen).length;
  const primary = active && (student ? active.resume : null);
  const hero = active ? `<section class="feature">
    <div><small>${student ? primary?'繼續觀看':'我的課程' : L(active.stage)}</small>
    <h2>${E(primary?.title||active.title)}</h2>
    <p>${primary ? E(active.title)+'　·　上次停在 '+fmt(primary.position):E(active.description)}</p>
    ${button(student?(primary?'從 '+fmt(primary.position)+' 繼續':'進入課程'):'進入備課頁','openCourse',active.id,'light')}</div>
    <img src="/${E(active.cover||'semantic.jpg')}" alt=""></section>` : '';
  const list = courses.map(k=>card(k.title, `${k.cover?'<img class="courseCover" src="/'+E(k.cover)+'" alt="">':''}<div class="between">${tag(student?k.teacherName:L(k.stage))}
    <small>${k.videos} 支影片　·　${student?k.questions+' 次提問':k.roster+' 位學生'}</small></div>
    <p>${E(k.description)}</p>
    ${k.resume?`<progress value="${k.resume.position}" max="${k.resume.duration}"></progress><small>${E(k.resume.title)}　${fmt(k.resume.position)} / ${fmt(k.resume.duration)}</small>`:''}
    <div>${button(k.resume?'繼續觀看':'開啟課程','openCourse',k.id,'soft')}</div>`)).join('');
  const quota='提問不限次數';
  return heading(home.user.name+'，歡迎回來',student?quota:'選擇課程，管理教材與學生的學習進度。')+
    hero+`<div class="between coursesHead"><h2>${student?'我的課程':'授課清單'} · ${courses.length}</h2>
    <div class="actions">${pathHeader()}${unread?button(unread+' 則未讀通知','nav','通知','soft'):''}
    ${student?'':button('建立課程','newCourse','','primary')}</div></div>
    <div class="deck">${list||empty(student?'尚未加入課程，請向授課教師確認修課名單。':'請先建立課程草稿。')}</div>`;
}
function activeVideo() {
  return detail.videos.find(v=>v.id===vid);
}
function transcript(v) {
  const rows = v.segments.map(s=>`<button class="cue" type="button" data-act="seek" data-id="${v.id}|${s.start}" data-cue="${s.id}">
    <time>${fmt(s.start)}–${fmt(s.end)}</time><span>${E(s.body)}</span></button>`).join('');
  return `<div class="between"><h3>逐字稿</h3><small id="found">${v.segments.length} 個片段</small></div>
    <input type="search" id="findCue" aria-label="搜尋逐字稿" placeholder="輸入關鍵字搜尋逐字稿">
    <div class="transcript" id="captions">${rows||empty('這支教材尚無字幕。')}</div>`;
}
function player(v,part='all') {
  if(!v) return empty('這門課還沒有教材。');
  const start = seek?.video===v.id ? Math.floor(seek.start):0;
  const media = v.yt ? `<iframe id="yt" class="film" title="YouTube 課程影片" src="https://www.youtube-nocookie.com/embed/${E(v.yt)}?start=${start}" allowfullscreen></iframe>`:
    `<video id="film" class="film" preload="metadata" controls playsinline src="/media/video/${v.id}?course=${cid}" ${v.poster?'poster="/'+E(v.poster)+'"':''}></video>`;
  if(part==='film')return media;
  return (part==='details'?'':media)+`<div class="between"><h3>${E(v.title)}</h3>${tag(v.watched?'已完成':v.status)}</div>
    ${v.status!=='ready'?'<p class="notice">老師完成字幕後即可從這支影片提問。</p>':
    (v.yt?'<small>可點選下方字幕，指定要問的段落。</small>':button('針對目前播放位置提問','pin','','soft'))+transcript(v)}
    ${v.yt&&v.segments.length?button('針對選取的字幕提問','pin','','soft'):''}`;
}
function answerBlock(turn) {
  const sources = turn.refs.map(s=>{
    const v = detail.videos.find(x=>x.id===s.video);
    const current = v?.segments.some(c=>c.id===s.id && c.body===s.body && c.start===s.start && c.end===s.end);
    const label = fmt(s.start)+'–'+fmt(s.end)+'　'+s.videoTitle;
    return `<div class="source">${current?button(label,'seek',s.video+'|'+s.start,'citation'):
      '<small>'+E(label)+' · '+(v?'字幕已更新':'教材已下架')+'</small>'}
      <details><summary>查看當時引用原文</summary><p>${E(s.body)}</p></details></div>`;
  }).join('');
  return `<div class="q">${E(turn.q)}</div><p class="reply">${E(turn.answer)}</p>
    <small>${E(turn.source)} · ${T(turn.stamp)}</small>${sources}
    ${turn.status==='failed'?button('重新嘗試','retry',turn.q):rateButtons(turn)}`;
}
function discussionHTML() {
  return turns.map(answerBlock).join('') || empty('直接問整門課，或選取左側片段再提問。');
}
async function selectDiscussion(id) {
  const log = $('log'), picker = $('thread');
  try {
    const rows = id ? (await api('thread', {course:cid, thread:id})).turns : [];
    if (!log.isConnected) return;
    thread = id;
    turns = rows;
    picker.value = id;
    log.innerHTML = discussionHTML();
    log.scrollTop = log.scrollHeight;
    anchorDraft = null;
    $('anchor').hidden = true;
    $('askStatus').textContent = '';
  } catch (error) {
    if (log.isConnected) {
      picker.value = thread;
      $('askStatus').textContent = error.message;
    }
  }
}
async function submitQuestion(question, anchor, input) {
  const log = $('log'), status = $('askStatus'), picker = $('thread');
  const draft = input?.value;
  status.textContent = '正在查找課內片段…';
  try {
    const result = await api('ask', {course:cid, thread, q:question, ...anchor});
    if (!log.isConnected) return;
    const previous = detail.threads.find(item => item.id === result.thread);
    const title = previous?.title || Array.from(question.trim()).slice(0,36).join('');
    thread = result.thread;
    detail.threads = [{id:thread, title, stamp:result.stamp}, ...detail.threads.filter(item => item.id !== thread)];
    picker.innerHTML = opt('', '新對話', thread) + detail.threads.map(item => opt(item.id, item.title, thread)).join('');
    const turn = {...result, id:result.turn, q:question.trim()};
    if (!turns.length) log.replaceChildren();
    turns.push(turn);
    const follow = log.scrollHeight - log.clientHeight - log.scrollTop < 4;
    log.insertAdjacentHTML('beforeend', answerBlock(turn));
    if (follow) log.scrollTop = log.scrollHeight;
    if (input && input.value === draft) input.value = '';
    anchorDraft = null;
    $('anchor').hidden = true;
    status.textContent = result.status === 'failed' ? '回答失敗，可於對話中重試。' : '已取得課程回覆。';
  } catch (error) {
    if (log.isConnected) status.textContent = error.message || '提問失敗，請再試一次。';
  }
}
function lessonView() {
  const recent = home.courses.find(k=>k.id===cid)?.resume;
  const v = activeVideo()||detail.videos.find(x=>x.id===recent?.video)||detail.videos[0];
  vid=v?.id||'';
  const queue = detail.videos.map(x=>button(x.title+'　·　'+(x.watched?'已完成':x.resume?'續看 '+fmt(x.resume.position):L(x.status)),
    'video',x.id,'pick '+(x.id===vid?'chosen':''))).join('');
  const prompts=(v?.segments||[]).slice(0,2).map(s=>button(s.title.slice(0,22),'prompt',s.title.slice(0,46)+'？','soft')).join('');
  const quota='提問不限次數';
  const chat = `<div class="between"><select id="thread" aria-label="最近對話">${opt('','新對話',thread)}
      ${detail.threads.map(t=>opt(t.id,t.title,thread)).join('')}</select>${button('開新對話','newThread')}</div>
    <div class="log" id="log" role="log" aria-label="課程對話">${discussionHTML()}</div>
    <div class="actions">${prompts}</div>
    ${form('ask',field('輸入問題（50 字內）',input('q','required maxlength="50" autocomplete="off" placeholder="想了解哪個概念？"')),'送出提問')}
    <div id="anchor" hidden></div><small id="askStatus" role="status"></small><small>${quota}　·　${modeText(home.ai)}</small>`;
  if(PlayLab.has(vid)){
    const back=button('返回互動課程','interactiveList','','soft');
    const tools='<div class="classActions">'+back+button('前往互動區','jump','inlineExperiment','soft')+(Practice.has(vid)?button('進入程式實作','labOpen',vid,'soft'):'')+'</div>';
    const film=card('本課影片',player(v,'film'));
    return tools+heading(detail.course.title,detail.course.description,true)+
      '<div class="classRoom"><div class="classFilm">'+film+'</div><div id="inlineExperiment" tabindex="-1"></div></div>'+
      grid(card('影片章節與筆記',player(v,'details')+memoBox(v))+card('播放清單',queue),card('課程助教',chat));
  }
  return heading(detail.course.title,detail.course.description,true)+grid(
    card('課程影片',player(v)+memoBox(v)+(Practice.has(vid)?button('跟著影片動手做','labOpen',vid,'primary'):''))+card('播放清單',queue||empty('尚無影片')),card('課程助教',chat));
}
function highlightCue(second, reveal=false) {
  const v=activeVideo();
  if(!v||!$('captions'))return;
  const cue=v.segments.find(s=>s.start<=second && s.end>second);
  if(selectedCue?.id===cue?.id&&!reveal)return;
  selectedCue=cue;
  $('captions').querySelector('.playing')?.classList.remove('playing');
  if(!cue)return;
  if(reveal && $('findCue').value) {
    $('findCue').value='';
    filterCues('');
  }
  const row=$('captions').querySelector('[data-cue="'+CSS.escape(cue.id)+'"]');
  row?.classList.add('playing');
  if(reveal && row) $('captions').scrollTop=row.offsetTop-$('captions').clientHeight/3;
}
function filterCues(query) {
  let count=0;
  for(const row of $('captions').querySelectorAll('.cue')) {
    row.hidden=!row.textContent.toLowerCase().includes(query.trim().toLowerCase());
    if(!row.hidden)count++;
  }
  $('found').textContent=count?count+' 個片段':'找不到符合的段落';
}
document.addEventListener('input',e=>{
  if(e.target.id==='findCue')filterCues(e.target.value);
});
function pinQuestion() {
  const second=$('film')?.currentTime??selectedCue?.start;
  if(second!=null)highlightCue(second,true);
  if(!selectedCue)throw Error('這個時間沒有字幕，請先點選一段逐字稿。');
  anchorDraft={video:vid,second,segment:selectedCue.id};
  if($('film'))$('film').pause();
  $('anchor').hidden=false;
  $('anchor').innerHTML=`<div class="notice"><div class="between"><strong>${fmt(selectedCue.start)}–${fmt(selectedCue.end)}</strong>${button('取消指定','unpin')}</div><p>${E(selectedCue.body)}</p></div>`;
  $('ask').elements.q.focus({preventScroll:true});
}
function persistFilm(f, final=false) {
  if(!f || !f.isConnected || !f.dataset.course || !Number.isFinite(f.duration) || !f.duration || !f.dataset.started)return;
  const p={op:'position',course:f.dataset.course,video:f.dataset.video,position:Math.min(f.currentTime,f.duration),duration:f.duration,ranges:Array.from({length:f.played.length},(_,i)=>[f.played.start(i),f.played.end(i)])};
  if(f.dataset.saved===String(p.position))return;
  f.dataset.saved=String(p.position);
  const send=()=>fetch('/api',{method:'POST',keepalive:true,headers:{'Content-Type':'application/json','X-FocusFlow':'web'},body:JSON.stringify(p)}).then(r=>{
    if(!r.ok)throw Error('進度未儲存');
  }).catch(()=>{f.dataset.saved='';if(!final)msg('進度儲存失敗，請確認連線或修課資格。',true)});
  lastSave=lastSave.then(send);
  return lastSave;
}
window.addEventListener('pagehide',()=>persistFilm($('film'),true));
document.addEventListener('visibilitychange',()=>{if(document.hidden)persistFilm($('film'),true)});
function wireLesson(resume) {
  selectedCue=null;
  anchorDraft=null;
  const f=$('film');
  const current=activeVideo();
  if(!f) {
    if(seek)highlightCue(seek.start,true);
    return;
  }
  if('speechSynthesis' in window){const read=document.createElement('button');read.type='button';read.textContent='朗讀目前片段';read.onclick=()=>{const s=current.segments.find(s=>s.start<=f.currentTime&&s.end>f.currentTime);if(s){f.pause();speechSynthesis.cancel();const voice=new SpeechSynthesisUtterance(s.body);voice.lang='zh-TW';speechSynthesis.speak(voice)}};f.after(read)}
  f.dataset.course=cid;
  f.dataset.video=vid;
  const saved=current.resume;
  const jump=seek?.video===vid?{time:seek.start,playing:true}:resume?.url===f.getAttribute('src')?resume:
    saved && saved.position<saved.duration-1?{time:saved.position,playing:false}:null;
  function restore(){
    if(f!==$('film'))return;
    if(jump){
      f.currentTime=Math.min(jump.time,f.duration);
      highlightCue(jump.time,true);
      if(jump.playing)f.play().catch(()=>{});
    }else highlightCue(0);
  }
  if(f.readyState>=1)restore();else f.addEventListener('loadedmetadata',restore,{once:true});
  let last=0,done=!!current.watched;
  f.onplay=()=>{
    f.dataset.started='1';
    f.onplay=null;
    api('watch',{course:f.dataset.course,video:f.dataset.video}).catch(()=>{});
  };
  f.onpause=()=>persistFilm(f);
  f.onseeked=()=>{if(f.paused&&f.currentTime>0){f.dataset.started='1';persistFilm(f)}};
  f.ontimeupdate=()=>{
    if(f!==$('film'))return;
    highlightCue(f.currentTime);
    if((!done&&f.duration>0&&f.currentTime>=.8*f.duration)||Math.abs(f.currentTime-last)>=5){
      done=done||f.currentTime>=.8*f.duration;
      last=f.currentTime;
      persistFilm(f);
    }
  };
}


function prepView() {
 const sections=[['備課','教材'],['名單','修課名單'],['學習進度','學習進度'],['提問分析','提問分析'],['設定','設定與發布']];
 const tabs='<div class="actions subnav">'+sections.map(([k,t])=>button(t,'prep',k,prep===k?'primary':'')).join('')+'</div>';
 let content;
 if(prep==='備課'){
  const [materials,upload]=managePanels('教材');
  const available=detail.library.filter(x=>!detail.videos.some(v=>v.id===x.id));
  const choose=available.map(x=>'<div class="item between"><b>'+E(x.title)+'</b><span>'+button('加入本課','mount',x.id)+button('刪除原片','deleteSource',x.id,'danger')+'</span></div>').join('')||empty('沒有其他可掛載的教材。');
  content='<section id="materials">'+detail.videos.map(v=>PlayLab.entry(v.id)).join('')+materials+'<details class="card"><summary>上傳或加入外部教材</summary>'+upload+'</details><details class="card"><summary>從既有教材選用</summary>'+choose+'</details></section>';
 }else if(prep==='提問分析')content=insightView();
 else if(prep==='名單'){const [roster,imports]=managePanels('名單');content='<div id="roster">'+roster+'<details class="card"><summary>匯入 CSV 名單</summary>'+imports+'</details></div>'}
 else if(prep==='設定'){content=managePanels('設定')[0]}
 else content=grid(...managePanels(prep));
 return heading('課程管理',detail.course.title,true)+tabs+content;
}
function insightView() {
  const {groups,unanswered}=detail.insights;
  const shown=groups.filter(g=>!insightFilter||g.video===insightFilter);
  const high=Math.max(1,...shown.map(g=>g.n));
  const filter=field('依影片篩選',`<select id="insightVideo">${opt('','全部影片',insightFilter)}
    ${detail.videos.map(v=>opt(v.id,v.title,insightFilter)).join('')}</select>`);
  const topics=shown.map(g=>`<article class="item stack">
    <div class="between"><small>${E(g.videoTitle)}　·　${fmt(g.start)}–${fmt(g.end)}</small>${tag(g.people+' 位學生 · '+g.n+' 次')}</div>
    <h3>${E(g.title)}</h3><progress max="${high}" value="${g.n}"></progress>
    <details><summary>查看教材與 ${g.n} 次問法</summary><p class="notice">${E(g.body)}</p>
    ${g.questions.map(q=>`<p class="item">${E(q.q)}<br><small>${T(q.stamp)}${q.sample?' · 示範提問':''}</small></p>`).join('')}</details>
    ${g.script?button('開啟既有腳本','openScript',g.script):button('用此片段建立腳本','useTopic',g.id,'soft')}</article>`).join('');
  return grid(card('哪些片段最常被問？',filter+'<small>依每次回答的第一筆有效引用分組，同一位學生重複提問只算一人。</small>'+(topics||empty('這個範圍尚無可用的引用。'))),
    card('全課未找到依據的問題 · '+unanswered.length,unanswered.map(q=>`<div class="item"><p>${E(q.q)}</p><small>${T(q.stamp)}</small></div>`).join('')||empty('目前沒有缺少依據的問題。')));
}
function openDelete(key) {
  const item=detail.library.find(x=>x.id===key);
  if(!item)throw Error('只有原片擁有者或管理員可刪除。');
  const modal=document.createElement('dialog');
  modal.id='removeDialog';
  modal.innerHTML=`<h2>刪除原片</h2><p>將從以下 ${item.affected.length} 門課移除《${E(item.title)}》和字幕。舊回答保留引用原文，播放連結會失效。</p>
   <ul>${item.affected.map(k=>'<li>'+E(k.title)+'</li>').join('')}</ul>
   <p>只想調整本課清單，可取消後選「從本課移除」。</p>
   ${form('deleteOriginal',field('輸入完整影片名稱確認刪除',input('confirm','required autocomplete="off"'))+input('video','type="hidden" value="'+item.id+'"'),'確認刪除原片')}
   ${button('取消','cancelDelete')}<p id="removeError" role="alert"></p>`;
  modal.addEventListener('close',()=>modal.remove());
  document.body.append(modal);
  modal.showModal();
}
function fileInput(name) {
  return input(name,'type="file" accept="image/png,image/jpeg"');
}
async function readImage(file,avatar=false) {
  if(!file?.size)return '';
  if(file.size>12*1024*1024||!['image/png','image/jpeg'].includes(file.type)) throw Error('請選擇 12 MB 以內的 PNG 或 JPEG 圖片。');
  const src=URL.createObjectURL(file);
  try {
    const image=new Image();
    image.src=src;
    await image.decode();
    const canvas=document.createElement('canvas');
    const size=avatar?400:1800;
    const scale=Math.min(1,size/Math.max(image.width,image.height));
    canvas.width=Math.max(1,Math.round(image.width*scale));
    canvas.height=Math.max(1,Math.round(image.height*scale));
    const ctx=canvas.getContext('2d');
    ctx.fillStyle='#fff';
    ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.drawImage(image,0,0,canvas.width,canvas.height);
    for(const quality of [.9,.75,.55]){
      const data=canvas.toDataURL('image/jpeg',quality).split(',')[1];
      if(data.length<(avatar?650000:2600000))return data;
    }
    throw Error('圖片過大，請裁切後再試。');
  } finally {URL.revokeObjectURL(src)}
}
function displayAvatar() {
  return home.avatar?`<img src="/picture/${home.avatar}" alt="個人頭像" class="avatar">`:'';
}
function caseView(items) {
  const admin=home.user.role==='admin';
  const types=['課程與教材','問答與引用','播放或上傳','其他'];
  const stages=['待處理','處理中','已解決','已結案'];
  const courses=home.reportCourses||home.courses;
  const selectCourse=(name,all,value)=>`<select name="${name}">${opt('',all,value)}${courses.map(k=>opt(k.id,k.title,value)).join('')}</select>`;
  const filter=admin?form('filterCases',field('課程',selectCourse('course','全部課程',reportsFilter.course))+
    field('問題類型','<select name="category">'+opt('','全部類型',reportsFilter.category)+types.map(t=>opt(t,t,reportsFilter.category)).join('')+'</select>')+
    field('處理狀態','<select name="stage">'+opt('','全部狀態',reportsFilter.stage)+stages.map(t=>opt(t,t,reportsFilter.stage)).join('')+'</select>')+
    button('清除條件','clearFilter'),'篩選案件'):'';
  const list=items.map(r=>`<article id="case-${r.id}" class="item stack"><div class="between"><b>${E(r.category)} · ${E(r.name)}</b>${tag(r.stage)}</div>
    <small>${E(r.courseTitle||'一般問題')} · ${E(r.severity)} · ${T(r.stamp)}</small><p class="reply">${E(r.body)}</p>
    ${r.attachment?`<details><summary>查看附圖</summary><a href="/picture/${r.attachment}" target="_blank" rel="noopener"><img class="attachment" loading="lazy" alt="問題回報截圖" src="/picture/${r.attachment}"></a></details>`:''}
    ${r.remark?'<p class="notice">'+E(r.remark)+'</p>':''}
    ${admin?form('report-'+r.id,'<select name="stage">'+stages.map(t=>opt(t,t,r.stage)).join('')+'</select>'+field('處理說明',area('remark',r.remark)),'儲存處理結果'):''}</article>`).join('');
  const create=form('report',field('相關課程',selectCourse('course','一般問題',cid))+
    field('問題類型','<select name="category">'+types.map(t=>opt(t,t,'')).join('')+'</select>')+
    field('影響程度','<select name="severity"><option>一般</option><option>無法繼續操作</option></select>')+
    field('問題描述',area('body','','required maxlength="2000"'))+field('附上截圖（選填）',fileInput('picture')),'送出回報');
  return heading('問題回報')+grid(card('回報紀錄 · '+items.length,filter+(list||empty('沒有符合條件的回報。'))),card('提交問題',create));
}
function routeNote(n) {
  if(n.course)enterCourse(n.course);
  if(n.kind==='lab'){section='實作練習';labChoice=n.target}
  if(n.kind==='lab_work'){section='作業批改';labWork=n.target}
  if(n.kind==='video'){vid=n.target;afterRender='film'}
  if(n.kind==='report'){reportsFilter={};section='問題回報';afterRender='case-'+n.target}
  if(n.kind==='short'){section='教學短片';afterRender='short-'+n.target}
  if(n.kind==='script'){section='短片工作室';script=n.target}
}
function scrollToBlock(key) {
  const node=$(key);
  if(!node)return;
  node.scrollIntoView({behavior:'smooth',block:'start'});
  node.classList.add('attention');
  setTimeout(()=>node.classList.remove('attention'),1800);
}

