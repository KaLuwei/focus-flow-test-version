'use strict';

let kbTab='教材與索引';
let auditFilter='';
let auditOffset=0;
let kb=null;
let audit=null;
let editing=null;
let kbDetail=null;

function metrics(items) {
  return '<div class="aiStats">'+items.map(([label,value])=>
    `<div><small>${E(label)}</small><strong>${E(value)}</strong></div>`).join('')+'</div>';
}
function modeText(cfg) {
  if(cfg.semantic)return 'Gemini 語意向量';
  return cfg.generate?'本機檢索與 Gemini 回答':'本機詞彙檢索';
}
function taskView(t) {
  const name={speech:'語音辨識',embedded:'擷取字幕',embedding:'語意向量'}[t.kind];
  const status={queued:'排隊中',running:'進行中',failed:'失敗',done:'完成'}[t.state];
  return `<div class="job ${t.state}"><div class="between"><strong>${name} · ${status}</strong>
    <small>${t.progress}%　${T(t.updated)}</small></div>
    <progress value="${t.progress}" max="100"></progress><small>${E(t.detail)}</small></div>`;
}
function materialList(info) {
  const rows=info.videos;
  const total=rows.reduce((sum,v)=>sum+v.total,0);
  const count=rows.reduce((sum,v)=>sum+v.indexed,0);
  const active=rows.filter(v=>v.jobs.some(t=>['queued','running'].includes(t.state))).length;
  const list=rows.map(v=>{
    const editable=home.user.role==='admin'||v.owner===home.user.id;
    const busy=['processing','queued'].includes(v.status);
    const actions=[];
    if(!busy) {
      actions.push(button(editable?'校訂逐字稿':'檢視逐字稿','aiEditor',v.id,'primary'));
      if(v.total)actions.push(button('重建索引','aiReindex',v.id));
      if(editable&&v.blob&&home.settings.clip)actions.push(button('讀取內嵌字幕','aiExtract',v.id));
      if(editable&&v.blob&&home.settings.stt)actions.push(button('語音轉文字','aiSpeech',v.id));
    }
    const cloud=info.config.semantic?'　·　語意索引 '+v.embedded+' / '+v.total:'';
    return `<article class="material stack"><div class="between"><h3>${E(v.title)}</h3>${tag(v.status)}</div>
      <small>${v.yt?'YouTube':'本機影片'}　·　本機索引 ${v.indexed} / ${v.total} 段${cloud}</small>
      ${v.jobs.map(taskView).join('')}
      ${!v.jobs.length&&v.error?'<p class="notice">'+E(v.error)+'</p>':''}
      <div class="actions">${actions.join('')}</div></article>`;
  }).join('');
  return metrics([['課程影片',rows.length],['可查詢片段',count+' / '+total],['處理中的影片',active],['已完成字幕',rows.filter(v=>v.status==='ready').length]])+
    grid(card('教材處理進度',list||empty('請至備課頁新增影片。')),
      card('本課問答設定',`<h3>${modeText(info.config)}</h3><p>每次最多檢索 ${info.config.limit} 個候選片段。</p>
      <p>${home.settings.stt?'已啟用語音辨識，上傳沒有字幕的本機影片後會排隊處理。':'語音辨識尚未啟用，可在備課頁匯入 SRT、VTT，或在這裡直接建立逐字稿。'}</p>
      ${button('前往備課頁','aiPrep')}`)+card('教材快取',`<p>本課已快取 ${kb.cache} 則回答。校訂字幕會同步更新受影響課程的檢索內容。</p>${button('清除本課快取','aiClear')}`));
}
function sourceLabel(s) {
  return (s.videoTitle||'教材')+'　'+fmt(s.start)+'–'+fmt(s.end);
}
function proof(s) {
  return `<div class="proof"><small>${E(sourceLabel(s))}</small><p>${E(s.body)}</p>
    ${s.matched?.length?'<small>命中詞彙　'+E(s.matched.join('、'))+'</small>':''}</div>`;
}
function answerForm(item={}) {
  const options=kbDetail.videos.filter(v=>v.status==='ready').map(v=>
    `<optgroup label="${E(v.title)}">${v.segments.map(s=>opt(s.id,fmt(s.start)+'　'+s.body.slice(0,42),item.segment)).join('')}</optgroup>`).join('');
  return form('aiCurate',input('id','type="hidden" value="'+E(item.id||'')+'"')+
    field('標準問句',input('question','maxlength="50" required value="'+E(item.question||'')+'"'))+
    field('教師解答',area('answer',item.answer||'','required maxlength="3000" rows="5"'))+
    field('引用片段','<select name="segment" required><option value="">選擇本課依據</option>'+options+'</select>')+
    '<div id="curateSource"></div><small>學生問到同一句時優先顯示這份解答，系統會略過大小寫、空白和標點。</small>'+
    (item.id?button('取消編輯','aiNewAnswer'):''),item.id?'更新解答':'發布解答');
}
function answerList() {
  const items=kb.answers.map(a=>`<article class="item stack">
    <div class="between"><h3>${E(a.question)}</h3>${tag(a.valid?'使用中':'來源異動，暫停使用')}</div>
    <p class="reply">${E(a.answer)}</p>${proof(a.proof)}
    <div class="actions">${button('編輯解答','aiEditAnswer',a.id)}${button('撤下','aiWithdraw',a.id,'danger')}</div>
    </article>`).join('');
  return grid(card('教師解答',items||empty('尚未建立標準解答。'))+
    card('檢索試問',form('aiTry',field('測試問句',input('q','required maxlength="100"')),'檢查候選片段')+
    '<small>試問不列入學生紀錄。語意模式會呼叫查詢向量服務。</small><div id="tryResult" class="stack" aria-live="polite"></div>'),
    card('新增或校訂解答','<div id="answerForm">'+answerForm()+'</div>'));
}
function auditView() {
  const s=audit.summary;
  const percentage=s.reviewed?Math.round(s.accurate/s.reviewed*100)+'%':'尚無查核';
  const filter=[['','全部'],['pending','待查核'],['flagged','學生回報'],['misses','未命中或失敗'],['reviewed','已查核']];
  const list=audit.items.map(t=>{
    const cited=new Set(t.refs.map(s=>s.id));
    const result={answered:'已回答',no_match:'缺少依據',failed:'處理失敗'}[t.status];
    const controls=(t.refs.length?field('引用查核','<select name="verdict">'+[['','待查核'],['accurate','引用正確'],['partial','僅部分支持'],['incorrect','引用有誤']].map(([k,v])=>opt(k,v,t.verdict||'')).join('')+'</select>'):'<input type="hidden" name="verdict" value=""><small>此題沒有引用，可記錄備註或補上教師解答。</small>')+
      field('教師備註',area('comment',t.comment||'','maxlength="1000"'));
    const trace=t.candidates.map(s=>`<div class="item">${tag(cited.has(s.id)?'已引用':'候選')}${proof(s)}</div>`).join('');
    return `<details class="auditItem"><summary>${E(t.q)}<span>${E(result)} · ${t.verdict?'已查核':t.refs.length?'待查核':'無引用'}${t.vote==='wrong'?' · 學生回報':''}</span></summary>
      <div class="auditGrid"><div class="stack">
      <small>${T(t.stamp)}　${E(t.source)}　${t.elapsed==null?'':t.elapsed+' ms'}</small>
      <p class="reply">${E(t.answer)}</p>
      <p>${E(t.method||'舊版紀錄')}　${E(t.model||'')}</p>
      ${t.query?'<small>檢索問句　'+E(t.query)+'</small>':''}
      <h3>引用 ${t.refs.length} 段 · 候選 ${t.method?t.candidates.length+' 段':'未記錄'}</h3>
      ${trace||t.refs.map(proof).join('')||empty('這筆紀錄沒有可顯示的片段。')}</div>
      <div class="stack">${tag(t.vote==='useful'?'學生認為有幫助':t.vote==='wrong'?'學生回報有疑問':'學生尚未評價')}
      ${form('aiReview-'+t.id,controls,'儲存查核結果')}
      ${button('轉為教師解答草稿','aiDraft',t.id,'soft')}</div></div></details>`;
  }).join('');
  return metrics([['實際提問',s.total],['有回答',s.answered],['缺少依據',s.missed],['處理失敗',s.failed]])+
    card('引用查核',`<p>${s.reviewed?'已查核 '+s.reviewed+' 筆，其中 '+s.accurate+' 筆引用正確（'+percentage+'）。':'尚未查核任何引用。'}學生回饋為「有幫助」${s.helpful} 筆、「引用有疑問」${s.flagged} 筆。</p>
    <small>統計排除內建示範題。查核比例由教師逐筆評定，選擇部分支持或引用有誤時會清除該問句的快取。</small>
    <div class="actions">${filter.map(([v,n])=>button(n,'aiFilter',v,v===auditFilter?'soft':'bare')).join('')}</div>
    ${list||empty('此範圍暫無提問紀錄。')}<div class="actions">${auditOffset?button('上一頁','aiPage','-20'):''}${audit.more?button('下一頁','aiPage','20'):''}</div>`);
}
async function knowledgeView() {
  const top=heading('AI 知識庫',home.courses.find(k=>k.id===cid)?.title||'',true)+
    '<div class="actions subnav">'+['教材與索引','教師解答','回答查核'].map(name=>button(name,'aiTab',name,kbTab===name?'primary':'')).join('')+'</div>';
  if(kbTab==='回答查核'){
    audit=await api('audit',{course:cid,filter:auditFilter,offset:auditOffset});
    return top+auditView();
  }
  kb=await api('knowledge',{course:cid});
  if(kbTab==='教師解答'){
    kbDetail=await api('detail',{course:cid});
    return top+answerList();
  }
  return top+'<div id="jobList">'+materialList(kb)+'</div>';
}
function schedulePoll() {
  if(!$('jobList')||!kb.videos.some(v=>v.jobs.some(t=>['running','queued'].includes(t.state))))return;
  const id=cid,token=epoch;
  timer=setTimeout(async()=>{
    if(working||editing){schedulePoll();return}
    try{
      const info=await api('jobs',{course:id});
      if(id!==cid||epoch!==token||!$('jobList'))return;
      kb.videos=info.videos;
      $('jobList').innerHTML=materialList(kb);
      schedulePoll();
    }catch(e){msg(e.message,true)}
  },1800);
}
function adminAI(data) {
  const cfg=data.config,c=data.calls;
  const modes=[['auto','依啟動環境設定'],['local','本機詞彙檢索與摘錄'],['generate','本機檢索與 Gemini 回答'],['semantic','Gemini 語意向量與回答']];
  const settings=form('aiConfig',field('問答模式','<select name="mode">'+modes.map(([v,n])=>opt(v,n,cfg.mode)).join('')+'</select>')+
    field('每次候選片段上限',input('limit','type="number" min="1" max="15" required value="'+cfg.limit+'"'))+
    '<p class="notice">啟用語意模式後，系統會將已掛載的逐字稿提交至向量服務。外部回答會使用問句、近期對話與候選教材。變更設定將清除問答快取。</p>','套用問答設定');
  const list=data.courses.map(k=>`<div class="item"><div class="between"><b>${E(k.title)}</b>${tag(k.total+' 次提問')}</div>
    <small>快取 ${k.cached}　教師解答 ${k.curated}　缺少依據 ${k.missed}　失敗 ${k.failed}</small></div>`).join('');
  return heading('AI 設定與用量',data.day+'　台灣時間')+
    metrics([['回答生成',c.answer||0],['教材向量',c.embedding||0],['查詢向量',c.query||0],['語音任務',c.speech||0]])+
    grid(card('問答服務',`<h3>${modeText(cfg)}</h3><small>回答模型　${E(cfg.model||'尚未設定')}<br>向量模型　${E(cfg.embedding||'尚未設定')}</small>`+settings),
      card('今日課程用量',list+`<small>腳本生成 ${c.script||0} 次。用量計算站內已記錄的請求或任務次數，包含失敗重試。計費請以供應商帳單為準。</small>`));
}
function rateButtons(turn) {
  if(turn.source==='sample')return '';
  return `<div class="actions votes">${[['useful','有幫助'],['wrong','引用有疑問']].map(([v,n])=>button(n,'aiVote',turn.id+'|'+(turn.vote===v?'':v),turn.vote===v?'chosen':'bare')).join('')}</div>`;
}


function renderCueList() {
  const search=$('editSearch').value.trim().toLowerCase();
  const rows=editing.rows.map((r,i)=>({r,i})).filter(({r})=>!search||(r.title+' '+r.body+' '+r.tags).toLowerCase().includes(search));
  $('editCount').textContent=rows.length+' / '+editing.rows.length+' 段';
  $('editCues').innerHTML=rows.map(({r,i})=>`<button type="button" data-act="aiSelect" data-id="${i}" class="editCue ${i===editing.index?'chosen':''}"><time>${fmt(r.start)}–${fmt(r.end)}</time><span>${E(r.body||'新片段')}</span></button>`).join('');
}
function readCue() {
  if(!$('cueBody'))return;
  const row=editing.rows[editing.index];
  row.start=$('cueStart').value===''?-1:Number($('cueStart').value);
  row.end=$('cueEnd').value===''?-1:Number($('cueEnd').value);
  row.body=$('cueBody').value.trim();
  row.tags=$('cueTags').value.trim();
  row.title=$('cueTitle').value.trim();
}
function selectCue(index, play=false) {
  const r=editing.rows[index];
  editing.index=index;
  const lock=editing.editable?'':'disabled';
  $('editPanel').innerHTML=`<div class="between"><strong>第 ${index+1} 段</strong>${button('從起點試播','aiPreview')}</div>
    <div class="timings"><label>開始秒數<input id="cueStart" type="number" min="0" step="0.001" value="${r.start}" ${lock}></label>
    <label>結束秒數<input id="cueEnd" type="number" min="0" step="0.001" value="${r.end}" ${lock}></label></div>
    <label>逐字稿<textarea id="cueBody" maxlength="4000" rows="4" ${lock}>${E(r.body)}</textarea></label>
    <label>片段標題<input id="cueTitle" maxlength="100" value="${E(r.title)}" ${lock}></label>
    <label>關鍵詞或同義詞（逗號分隔）<input id="cueTags" maxlength="300" value="${E(r.tags)}" ${lock}></label>
    <div class="actions">${editing.editable?button('在後面新增','aiAdd')+button('移除此段','aiCut','','danger'):''}</div>`;
  renderCueList();
  $('editCues').querySelector('.chosen')?.scrollIntoView({block:'nearest'});
  if(play)previewCue(r);
}
function previewCue(r) {
  const film=$('editFilm');
  if(film){
    film.currentTime=Math.max(0,r.start);
    film.play().catch(()=>{});
  } else if($('editYT')){
    $('editYT').src='https://www.youtube-nocookie.com/embed/'+editing.video.yt+'?start='+Math.floor(r.start);
  }
}
function blankCue(start=0) {
  return {start,end:start+5,body:'',tags:'',title:''};
}
async function openEditor(key) {
  const data=await api('editor',{course:cid,video:key});
  editing={...data,rows:data.segments,dirty:false,index:0};
  if(!editing.rows.length)editing.rows.push(blankCue());
  const v=data.video;
  const el=document.createElement('dialog');
  el.id='textEditor';
  const player=v.yt?`<iframe class="film" title="影片預覽" id="editYT" src="https://www.youtube-nocookie.com/embed/${E(v.yt)}" allowfullscreen></iframe>`:
    `<video id="editFilm" class="film" controls playsinline preload="metadata" src="/media/video/${v.id}?course=${cid}"></video>`;
  const history=data.history.slice(1).map(h=>`<div class="between item"><small>${T(h.created)}　${E(h.reason)}　${E(h.name||'系統')}</small>${data.editable?button('還原此版','aiRestore',h.id):''}</div>`).join('');
  el.innerHTML=`<div class="between"><div><h2>${E(v.title)}</h2><small>${data.courses} 門課共用，儲存後會更新相關課程的索引。</small></div>${button('關閉','aiClose')}</div>
    <div class="editGrid"><div class="stack">${player}<div class="between"><input id="editSearch" type="search" placeholder="搜尋片段文字" aria-label="搜尋片段文字"><small id="editCount"></small></div><div id="editCues"></div></div>
    <div class="stack"><div class="stack" id="editPanel"></div>
    <details><summary>歷史版本（${Math.max(0,data.history.length-1)}）</summary>${history||empty('尚無舊版本。')}</details>
    <div class="actions">${data.editable?button('儲存並更新索引','aiSave','','primary'):''}${button('下載 SRT','aiExport')}</div>
    <p id="editError" role="status"></p></div></div>`;
  el.addEventListener('cancel',e=>{e.preventDefault();if(!working)closeEditor()});
  el.addEventListener('close',()=>{editing=null;el.remove()});
  document.body.append(el);
  el.showModal();
  selectCue(0);
}
function closeEditor(force=false) {
  if(!force&&editing.dirty&&!confirm('逐字稿還有未儲存的修改，確定離開？'))return;
  $('textEditor').close();
}
function validateCues() {
  let last=-1;
  for(let i=0;i<editing.rows.length;i++){
    const r=editing.rows[i];
    if(r.start<0||r.end<=r.start||r.start<last||!r.body){
      $('editSearch').value='';
      selectCue(i);
      throw Error('請確認第 '+(i+1)+' 段的文字、起訖秒數和順序。');
    }
    last=r.start;
  }
}
function downloadCues() {
  function clock(s) {
    const ms=Math.round(s*1000);
    const two=n=>String(n).padStart(2,'0');
    return two(Math.floor(ms/3600000))+':'+two(Math.floor(ms/60000)%60)+':'+two(Math.floor(ms/1000)%60)+','+String(ms%1000).padStart(3,'0');
  }
  const content=editing.rows.map((r,i)=>`${i+1}\n${clock(r.start)} --> ${clock(r.end)}\n${r.body.replace(/\n\s*\n/g,'\n')}\n`).join('\n');
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob(['\uFEFF'+content],{type:'text/plain;charset=utf-8'}));
  a.download=editing.video.title.replace(/[\\/:*?"<>|]/g,'_')+'.srt';
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),5000);
}
async function editorAction(act,id) {
  if(act==='aiClose'){closeEditor();return}
  readCue();
  const r=editing.rows[editing.index];
  if(act==='aiSelect'){selectCue(Number(id),true);return}
  if(act==='aiPreview'){previewCue(r);return}
  if(act==='aiExport'){validateCues();downloadCues();return}
  if(act==='aiAdd'||act==='aiCut'){
    if(act==='aiCut'&&editing.rows.length===1)throw Error('請至少保留一段字幕。');
    if(act==='aiAdd'){
      const cut=editing.index+1;
      const row=blankCue(r.end);
      editing.rows.splice(cut,0,row);
      editing.index=cut;
    }else editing.rows.splice(editing.index,1);
    editing.dirty=true;
    $('editSearch').value='';
    selectCue(Math.min(editing.index,editing.rows.length-1));
    return;
  }
  const p={course:cid,video:editing.video.id,version:editing.version};
  if(act==='aiSave'){
    validateCues();
    await api('save_text',{...p,rows:editing.rows});
  }else if(act==='aiRestore'){
    if(!confirm('還原會建立新版本並取代編輯中的內容，確定還原？'))return;
    await api('restore_text',{...p,revision:Number(id)});
  }else return;
  closeEditor(true);
  await load();
  msg('逐字稿已儲存，本機索引已更新。');
}
function fillProof(){
  const sel=$('aiCurate')?.elements.segment;
  if(!sel)return;
  const cue=kbDetail.videos.flatMap(v=>v.segments).find(s=>s.id===sel.value);
  $('curateSource').textContent=cue?.body||'';
}
document.addEventListener('input',e=>{
  if(e.target.id==='editSearch'){readCue();renderCueList()}
  if(e.target.closest('#editPanel')){editing.dirty=true;$('editError').textContent='有尚未儲存的修改。'}
  if(e.target.closest('#aiCurate')&&e.target.name==='segment')fillProof();
});
async function knowledgeAction(act,id) {
  if(editing)return editorAction(act,id);
  if(act==='aiEditor'){await openEditor(id);return}
  if(act==='aiTab'){kbTab=id;auditOffset=0;auditFilter=''}
  if(act==='aiPrep'){section='課程管理';prep='備課'}
  if(act==='aiFilter'){auditFilter=id;auditOffset=0}
  if(act==='aiPage')auditOffset=Math.max(0,auditOffset+Number(id));
  if(act==='aiVote'){
    const [turn,vote]=id.split('|');
    await api('vote',{turn,vote,course:cid});
    const item=turns.find(t=>t.id===turn);
    item.vote=vote;
    const old=Array.from(document.querySelectorAll('.votes button')).find(b=>b.dataset.id.startsWith(turn+'|'));
    if(old)old.parentElement.outerHTML=rateButtons(item);
    msg(vote?'已記錄這則回答的評價。':'已取消評價。');
    return;
  }
  if(act==='aiEditAnswer'||act==='aiNewAnswer'||act==='aiDraft'){
    let item=kb?.answers.find(a=>a.id===id);
    if(act==='aiDraft'){
      const t=audit.items.find(t=>t.id===id);
      item={question:t.q,answer:t.status==='answered'?t.answer:'',segment:t.refs[0]?.id};
      kbTab='教師解答';
      await load();
    }
    $('answerForm').innerHTML=answerForm(item||{});
    fillProof();scrollToBlock('answerForm');return;
  }
  if(act==='aiWithdraw'){
    if(!confirm('確定撤下此教師解答？'))return;
    await api('unpublish_answer',{course:cid,id});
  }
  if(act==='aiReindex'||act==='aiSpeech'||act==='aiExtract'){
    if(act!=='aiReindex'&&!confirm('處理成功後會更新共用逐字稿，現有內容可從歷史版本還原。繼續處理？'))return;
    const op={aiReindex:'reindex',aiSpeech:'transcribe',aiExtract:'embedded'}[act];
    const result=await api(op,{course:cid,video:id});
    await load();msg(result.message||'已排入處理佇列。');return;
  }
  if(act==='aiClear')await api('clear_cache',{course:cid});
  await load();
}
async function submitAI(id,p) {
  if(id==='aiTry'){
    const r=await api('try_query',{course:cid,q:p.q});
    $('tryResult').innerHTML='<h3>'+E(r.source)+'</h3>'+(r.answer?'<p>'+E(r.answer)+'</p>':'')+
      (r.candidates.map(proof).join('')||empty('未找到可支持此問題的教材。'));
    return;
  }
  if(id==='aiConfig')await api('ai_config',p);
  if(id==='aiCurate')await api('curate',{...p,course:cid});
  if(id.startsWith('aiReview-'))await api('assess',{turn:id.slice(9),course:cid,...p});
  await load();
  msg('已儲存。');
}

