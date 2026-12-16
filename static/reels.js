
let reelEditor=null,onlySaved=false,feedData=null,reelObserver=null;
const selectedScript=()=>studio.scripts.find(s=>s.id===script);
const boardMarkup="<div id=\"ff-board6\" lang=\"zh-Hant\">\n\n<div class=\"ffbar\"><span class=\"ffmark\">FocusFlow AI</span><span id=\"ffclock\" aria-live=\"polite\"></span></div>\n<div class=\"ffstrip\" id=\"ffnav\" aria-label=\"選擇分鏡\"></div>\n<div class=\"ffgrid\">\n<div class=\"ffstack\"><div style=\"position:relative\"><canvas id=\"ffpic\" width=\"540\" height=\"960\" role=\"img\" aria-label=\"直式短片分鏡預覽\"></canvas><canvas id=\"ffprevious\" width=\"540\" height=\"960\" style=\"position:absolute;inset:0;opacity:0;pointer-events:none\" aria-hidden=\"true\"></canvas></div>\n<div class=\"ffrow\"><button id=\"ffplay\" class=\"ffgo\">連續預覽</button><span id=\"ffnow\"></span></div>\n<label>影片配色<select id=\"fftheme\"><option value=\"ink\">深紫夜色</option><option value=\"jade\">青綠黑板</option><option value=\"paper\">暖白紙張</option></select></label></div>\n<div class=\"ffstack\">\n<label>短片主題<input id=\"fftopic\" readonly maxlength=\"30\"></label>\n<div class=\"ffduo\"><label>分鏡標題<input id=\"fftitle\" maxlength=\"20\"></label><label>秒數<input id=\"ffseconds\" type=\"number\" min=\"2\" max=\"12\" step=\"1\"></label></div>\n<label>口白與字幕<textarea id=\"ffline\" maxlength=\"80\" rows=\"3\"></textarea></label>\n<label>畫面建議<input id=\"ffvisual\" maxlength=\"160\"></label>\n<label>引用片段<select id=\"ffref\"></select></label>\n<div id=\"ffbody\" class=\"ffquote\"></div>\n<span role=\"alert\" id=\"fferr\"></span>\n</div></div>\n<div hidden><input id=\"ffraw\"><input id=\"ffvideo\"><input id=\"ffstart\"><input id=\"ffend\"></div>\n<details><summary>匯出字幕與分鏡 · 匯入同一份教材的分鏡</summary><div class=\"ffstack\"><div class=\"ffrow\"><button id=\"ffjson\" class=\"ffgo\">匯出分鏡 JSON</button><button id=\"ffsrt\">匯出字幕 SRT</button><button id=\"ffselect\">全選文字</button></div><label>匯出文字或貼上分鏡 JSON<textarea rows=\"6\" id=\"ffdata\"></textarea></label><div class=\"ffrow\"><button id=\"ffimport\">套用貼上的 JSON</button><button id=\"ffundo\">復原上次匯入</button></div><div id=\"ffstatus\" role=\"status\"></div></div></details>\n</div>\n";
function initBoard(scriptData){
const root=document.getElementById('ff-board6'),get=k=>root.querySelector('#ff'+k);
const reelRefs=e=>e.context,fmt=n=>Math.floor(n/60)+':'+String(Math.floor(n%60)).padStart(2,'0');
let reelTheme='ink',index=0,timer=0,prev=null;
const palettes={ink:['#221e43','#393367','#c8bcff','#fffef9','#83ebc8'],jade:['#073e42','#11595c','#9bebe0','#fffbe6','#f6c975'],paper:['#faf5e6','#eee5d0','#76462d','#342520','#ad492d']};
function drawReel(canvas,s,rows,i){
 const ctx=canvas.getContext('2d'),[bg,panel,accent,ink,high]=palettes[reelTheme],r=rows[i];
 const font=(size,weight=600)=>{ctx.font=weight+' '+size+'px -apple-system, "PingFang TC", "Microsoft JhengHei", sans-serif'};
 const text=(v,x,y,c,w=452)=>{ctx.fillStyle=c;ctx.fillText(v,x,y,w)};
 const rect=(x,y,w,h,c)=>{ctx.fillStyle=c;ctx.fillRect(x,y,w,h)};
 const dot=(x,y,r,c)=>{ctx.fillStyle=c;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill()};
 rect(0,0,540,960,bg);
 font(23,750);text('FocusFlow  /  AI',40,67,ink);font(21);text('0'+(i+1)+'   /   08',397,67,accent);
 for(let n=0;n<8;n++)rect(40+n*58,91,52,5,n<=i?high:panel);
 font(24);text(s.topic,40,148,accent);rect(40,182,460,228,panel);
 ctx.save();ctx.beginPath();ctx.rect(40,182,460,228);ctx.clip();
 rect(74,207,392,179,bg);rect(74,207,392,32,accent);
 for(let n=0;n<3;n++)dot(94+n*15,223,4,bg);
 font(19,700);text('WEB   /   0'+(i+1),100,276,high);
 const item=reelRefs(s.evidence).find(x=>x.id===r.ref);
 const code=item?.code||r.visual;
 font(21,500);text(code,100,317,ink,340);
 for(let j=0;j<3;j++)rect(100+j*113,343,101,18,j===i%3?high:panel);
 ctx.restore();font(25,650);text(r.title,40,472,high);
 let size=42,lines;
 do{
  font(size,660);lines=[];let line='';
  for(const ch of r.line.replace(/\s+/g,' ')){
   if(ctx.measureText(line+ch).width>454){lines.push(line);line=''}line+=ch;
  }
  lines.push(line);
  if(lines.length*size*1.38<=300)break;
  size-=2;
 }while(size>=20);
 lines.forEach((line,j)=>text(line,40,516+size*.78+j*size*1.38,ink));
 const ref=reelRefs(s.evidence).find(x=>x.id===r.ref)||s.evidence;
 rect(40,839,460,1,accent);font(20,500);text(ref.videoTitle,40,883,accent);
 font(19);text('原課程   '+fmt(ref.start)+' – '+fmt(ref.end),40,921,ink);
}

let model=JSON.parse(JSON.stringify({topic:scriptData.topic,evidence:{context:scriptData.evidence.context||[scriptData.evidence]},scenes:scriptData.versions.at(-1).scenes,theme:scriptData.preview?.theme||'ink'}));reelTheme=model.theme;
function total(m){return m.scenes.reduce((a,r)=>a+r.seconds,0)}
function problem(m){
 const str=(x,max)=>typeof x==='string'&&x.trim().length>0&&x.length<=max;
 const refs=m?.evidence?.context;
 if(!str(m?.topic,100)||!Array.isArray(refs)||refs.length<1||refs.length>3||!Array.isArray(m.scenes)||m.scenes.length!==8)return '需有主題、1 至 3 個引用及 8 個分鏡。';
 if(refs.some(x=>!str(x?.id,80)||!str(x.videoTitle,180)||!str(x.body,4000)||!Number.isFinite(x.start)||x.start<0||!Number.isFinite(x.end)||x.end<=x.start))return '請確認教材名稱、原文和起訖秒數。';
 const bad=m.scenes.findIndex(r=>!str(r?.title,20)||!str(r.line,80)||!str(r.visual,160)||!refs.some(x=>x.id===r.ref)||!Number.isInteger(r.seconds)||r.seconds<2||r.seconds>12);
 if(bad>=0)return '請檢查第 '+(bad+1)+' 鏡的文字、引用與秒數（2 至 12 秒）。';
 return total(m)>60?'總長超過 60 秒，請縮短部分鏡頭。':'';
}
function ref(){return reelRefs(model.evidence).find(x=>x.id===model.scenes[index].ref)}
function paint(){
 const row=model.scenes[index],start=total({scenes:model.scenes.slice(0,index)});
 get('clock').textContent='第 '+(index+1)+' 鏡　·　'+total(model)+' / 60 秒';
 get('now').textContent=fmt(start)+' – '+fmt(start+row.seconds);
 get('err').textContent=problem(model);get('body').textContent=ref().body;
 get('pic').setAttribute('aria-label',row.title+'。'+row.line);
 drawReel(get('pic'),model,model.scenes,index);
}
function show(i){
 if(i!==index&&get("pic").animate&&!window.matchMedia("(prefers-reduced-motion: reduce)").matches){const pic=get("pic"),old=get("previous");old.getContext("2d").drawImage(pic,0,0);old.getAnimations().forEach(a=>a.cancel());old.animate([{opacity:1},{opacity:0}],{duration:750,easing:"ease-in-out"})}
 index=i;const r=model.scenes[i];
 get('topic').value=model.topic;get('theme').value=reelTheme;
 for(const k of ['title','line','visual','seconds'])get(k).value=r[k];
 get('ref').replaceChildren(...reelRefs(model.evidence).map((x,n)=>new Option('片段 '+(n+1)+'　'+fmt(x.start)+' – '+fmt(x.end),x.id,false,x.id===r.ref)));
 get('raw').value=ref().body;get('video').value=ref().videoTitle;
 for(const k of ['start','end'])get(k).value=ref()[k];
 [...get('nav').children].forEach((b,n)=>b.setAttribute('aria-pressed',n===i?'true':'false'));paint();
}
function stop(){clearTimeout(timer);timer=0;get('play').textContent='連續預覽'}
function run(i){if(i===8){stop();return}show(i);get('play').textContent='停止預覽';timer=setTimeout(()=>run(i+1),model.scenes[i].seconds*1000+(i===0?-375:i===7?375:0))}
for(let i=0;i<8;i++){const b=document.createElement('button');b.textContent='0'+(i+1);b.setAttribute('aria-label','第 '+(i+1)+' 鏡');b.onclick=()=>{stop();show(i)};get('nav').append(b)}
get('play').onclick=()=>{if(timer)stop();else if(!problem(model))run(0);else paint()};
for(const k of ['title','line','visual','seconds','topic','start','end','raw','video']){
 get(k).oninput=()=>{stop();const v=get(k).value;
 if(k==='topic')model.topic=v;
 else if(k==='video')ref().videoTitle=v;
 else if(k==='raw')ref().body=v;
 else if(k==='start'||k==='end')ref()[k]=Number(v);
 else model.scenes[index][k]=k==='seconds'?Number(v):v;
 paint()};
}
get('ref').onchange=()=>{stop();model.scenes[index].ref=get('ref').value;show(index)};
get('theme').onchange=()=>{model.theme=reelTheme=get('theme').value;paint()};
function emit(kind){
 stop();const err=problem(model);if(err){get('status').textContent=err;return}
 let at=0;const time=n=>'00:'+String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0')+',000';
 const data=kind==='json'?JSON.stringify(model,null,2):model.scenes.map((r,i)=>{const a=at;at+=r.seconds;return (i+1)+'\n'+time(a)+' --> '+time(at)+'\n'+r.line.replace(/\s+/g,' ')+'\n'}).join('\n');
 get('data').value=data;get('status').textContent='已產生 '+kind.toUpperCase()+'。請全選並複製文字保存。';
}
get('json').onclick=()=>emit('json');get('srt').onclick=()=>emit('srt');
get('select').onclick=()=>{get('data').focus();get('data').select()};
function swap(next){
 stop();prev=model;model=next;reelTheme=Object.keys(palettes).includes(next.theme)?next.theme:'ink';model.theme=reelTheme;show(0);
}
get('import').onclick=()=>{try{const x=JSON.parse(get('data').value),err=problem(x);if(err)throw Error(err);if(x.scenes.some(r=>!model.evidence.context.some(q=>q.id===r.ref)))throw Error('引用來源不符，請使用相同教材。');x.evidence=model.evidence;x.topic=model.topic;swap(x);get('status').textContent='已匯入 8 個分鏡。'}catch(e){get('status').textContent='匯入失敗，原稿已保留。'+e.message}};
get('undo').onclick=()=>{if(prev){swap(prev);get('status').textContent='已切換回上一份分鏡。'}else get('status').textContent='目前沒有可復原的匯入。'};
show(0);
 const editor={dirty:false,stop,model:()=>model, validate(){stop();const err=problem(model);if(err)throw Error(err)}, frames(){const c=document.createElement('canvas');c.width=540;c.height=960;return model.scenes.map((r,i)=>{drawReel(c,model,model.scenes,i);return c.toDataURL('image/png').split(',')[1]})}};
 root.oninput=e=>{if(!['ffdata','fftheme'].includes(e.target.id))editor.dirty=true};
 root.addEventListener('click',ev=>{if(['ffimport','ffundo'].includes(ev.target.id))editor.dirty=true});
 if(['published','pending'].includes(scriptData.asset?.stage))root.querySelectorAll('input,textarea,select,#ffimport,#ffundo').forEach(el=>{if(!['ffdata','fftheme'].includes(el.id))el.disabled=true});
 return editor;
}


function studioView(){
 const s=selectedScript()||studio.scripts[0];script=s?.id||'';
 const topics=studio.topics.filter(t=>!t.script);
 const left=card('待製作主題',topics.map(t=>'<div class="item stack"><b>'+E(t.example)+'</b><p><small>'+t.people+' 位學生 · '+t.n+' 次提問'+(t.questions.some(q=>q.sample)?' · 含示範題':'')+'</small></p>'+button('以此主題建立腳本','freeze',t.id,'soft')+'</div>').join('')+(topics.length?button('自動選題並凍結證據','freeze','','primary'):empty('目前沒有待製作的問題。')))+card('既有腳本',studio.scripts.map(x=>button(x.topic+' · '+L(x.stage),'script',x.id,'pick '+(script===x.id?'chosen':''))).join('')||empty('先選取一則問題。'));
 let right='<section class="studioIntro"><h2>從課堂提問到直式短片</h2><p>選一個問題，核對教材後產生八段腳本。每個鏡頭都能自訂文字、秒數和引用。</p></section>';
 if(s){
  const e=s.evidence,o=e.origin,h=s.asset,last=s.versions.at(-1),locked=['pending','published'].includes(h?.stage);
  let body=(o?.example?'<div class="notice"><b>'+E(o.example)+'</b><p>'+o.people+' 位學生 · '+o.n+' 次提問</p></div>':'')+'<h3>'+E(e.videoTitle)+'</h3>'+(!s.current?'<p class="notice">原片段已異動，可重新選取教材。</p>':'')+(e.context||[e]).map(r=>'<div class="item"><small>'+(r.id===e.id?'主要引用':'相鄰教材')+'　'+fmt(r.start)+'–'+fmt(r.end)+'</small><p>'+E(r.body)+'</p></div>').join('');
  if(!locked){
   const opts=studio.videos.filter(v=>v.status==='ready').map(v=>'<optgroup label="'+E(v.title)+'">'+v.segments.map(r=>opt(r.id,fmt(r.start)+'　'+r.body.slice(0,38),'')).join('')+'</optgroup>').join('');
   body+=form('generate',field('教材依據','<select name="replace"><option value="">沿用凍結的教材</option>'+opts+'</select>')+field('敘事方式','<select name="style"><option>提問導向</option><option>重點複習</option></select>')+(last?field('改版原因或給 Gemini 的修改意見',area('feedback','','required maxlength="1000"')):'')+(home.ai.generate?'<label class="check"><input name="useAI" type="checkbox">使用已設定的 Gemini</label>':'')+'<small>本機模式套用教材範本，修改意見會保存在歷程。</small>',last?'重新生成八段腳本':'生成八段腳本');
  }
  right='<div id="reelTop" class="between"><h2>'+E(s.topic)+'</h2>'+tag(s.stage)+'</div>';
  if(h)right+=reviewPanel(s);
  right+='<details class="card" '+(last?.scenes?'':'open')+'><summary>教材依據與腳本生成</summary><div class="stack">'+body+'</div></details>';
  if(last?.scenes){
   right+='<div class="between"><h3>分鏡腳本 · 第 '+s.version+' 版</h3>'+button('複製已存口白','copy')+'</div>'+boardMarkup;
   if(!locked)right+=form('rSave',field('修改紀錄',input('feedback','required maxlength="500" value="教師校訂分鏡"')),'儲存為新版腳本');
  }
  if(last&&!locked)right+=card('分鏡簽核', '<p>'+E(s.scriptReview?(s.scriptReview.stage==='approved'?'已核准':'已退回')+' · '+s.scriptReview.remark:'可在成品送審前請教師確認這版分鏡。')+'</p>'+field('審核意見','<input id="scriptRemark" maxlength="500">')+button('核准這版分鏡','boardDecision','approved')+button('退回修改','boardDecision','returned'))+production(s,last);
  if(last)right+=card('腳本歷程',s.versions.slice().reverse().map(v=>'<details><summary>腳本第 '+v.version+' 版 · '+E(v.source)+' · '+T(v.at)+'</summary><p>'+E(v.feedback)+'</p><ol>'+v.lines.map(l=>'<li>'+E(l)+'</li>').join('')+'</ol><small>當時原文</small><p>'+E(v.snapshot?.body||e.body)+'</p></details>').join(''));
 }
 return heading('短片工作室','教材依據、分鏡編輯與成品審核',true)+'<div class="studioGrid"><aside class="stack">'+left+'</aside><div class="stack" id="studioRight">'+right+'</div></div>';
}
function production(s,last){
 const d=s.preview;
 let body='';
 if(last.scenes)body+=card('製作直式短片','<p>將已儲存的八段口白製成 9:16 字卡影片，鏡頭之間交叉淡化。畫面建議可供外部拍攝參考。</p>'+(home.settings.clip?form('rRender',field('旁白音檔（選填）',input('voice','type="file" accept=".wav,.mp3"'))+'<small>MP3 或 WAV，最多 6 MB。音軌從片頭開始，超過片長會截短。系統會加入配樂，旁白可選填。</small>','產生 MP4 預覽'):'<p class="notice">找不到 FFmpeg，可下載分鏡與字幕，或上傳成品。</p>')+'<p id="renderHint" role="status"></p>');
 if(d){
  const url='/media/preview/'+d.blob+'?course='+cid;
  body+=card('待送審預覽','<div id="draftVideo"><video class="short" src="'+url+'" controls playsinline></video><p>腳本第 '+d.version+' 版 · '+d.duration+' 秒 · '+(d.audio?'旁白與配樂':'配樂字卡')+'</p><a href="'+url+'" download="FocusFlow-v'+d.version+'.mp4">下載 MP4</a></div>');
 }
 const method=(d?'<option value="draft">剛製作的分鏡影片</option>':'')+'<option value="upload">上傳外部成品</option>'+(home.settings.clip&&studio.videos.find(v=>v.id===s.evidence.video)?.blob?'<option value="clip">剪輯原片引用區間（保留原音）</option>':'')+(s.sample?'<option value="sample">使用內建示範短片（不套用腳本）</option>':'');
 return body+card('成品送審',form('rSend',field('選擇送審成品','<select id="rMethod" name="method">'+method+'</select>')+'<div id="rFile">'+field('選取影片',input('file','type="file" accept="video/*"'))+'</div><label class="check"><input name="disclose" type="checkbox" required>已確認影片的 AI 製作揭露</label><label class="check"><input name="consent" type="checkbox" required>已確認素材使用權與數位分身所需的書面同意</label>','提交當版成品'));
}
function reviewPanel(s){
 const h=s.asset,stats=h.stats;
 let body='<video controls playsinline class="short" src="/media/short/'+h.id+'?course='+cid+'&v='+h.version+'"></video><h3>成品第 '+h.version+' 版　'+tag(h.stage)+'</h3><small>對應腳本第 '+h.scriptversion+' 版</small><p>'+stats.viewers+' 人播放 · '+stats.finished+' 人看到八成 · '+stats.saves+' 人收藏</p>';
 if(h.stage==='pending')body+=form('review',field('審核決定','<select name="decision"><option value="approved">通過並上架</option><option value="rejected">退回修改</option></select>')+field('退回原因',area('reason'))+'<label class="check"><input type="checkbox" required>已核對本版成品與審核決定</label>','確認審核決定');
 if(h.stage==='published')body+='<details><summary>下架並保留歷程</summary>'+form('rArchive',field('下架原因',area('reason','','required maxlength="500"')),'確認下架')+'</details>';
 if(h.stage==='published')body+=h.uploadVideo?'<a target="_blank" rel="noopener" href="https://youtu.be/'+E(h.uploadVideo)+'">在頻道開啟已上傳的影片</a>':h.uploadEnabled?button('傳送到已授權 YouTube 頻道','uploadApproved',h.id):'<small>設定頻道授權後，可將此核准版本送往 YouTube。</small>';
 return card('成品預覽與審核',body+'<details><summary>審核歷程</summary>'+h.history.slice().reverse().map(r=>'<div class="item"><b>第 '+r.version+' 版 · '+E(L(r.decision))+'</b>　'+E(r.by)+'　'+T(r.at)+'<p>'+E(r.reason||r.kind||'')+'</p>'+(r.disclosed&&r.consented?'<small>已確認 AI 揭露與素材同意</small>':'')+'</div>').join('')+'</details>');
}
function wireStudio(){
 if($('ff-board6'))reelEditor=initBoard(selectedScript());
 if($('rMethod')){const set=()=>{$('rFile').hidden=$('rMethod').value!=='upload'};$('rMethod').onchange=set;set()}
}
function audioData(file){
 if(!file)return '';
 if(file.size>6000000)throw Error('音檔不可超過 6 MB。');
 return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result.split(',')[1]);r.onerror=()=>reject(Error('音檔讀取失敗'));r.readAsDataURL(file)});
}

async function reelSubmit(id,f,p){
 const s=selectedScript(),base={course:cid,script,version:s.version};
 let status='已儲存。';
 if(reelEditor?.dirty&&id!=='rSave')throw Error('請先儲存分鏡修改。');
 reelEditor?.stop();
 if(id==='generate'){
  await api('generate',{...base,...p,useAI:!!p.useAI});afterRender='reelTop';
 }else if(id==='rSave'){
  reelEditor.validate();
  await api('generate',{...base,scenes:reelEditor.model().scenes,feedback:p.feedback});afterRender='reelTop';
 }else if(id==='rArchive'){
  await api('archive_reel',{...base,version:s.asset.version,reason:p.reason});status='已下架，學生無法再存取影片。';
 }else if(id==='rRender'){
  reelEditor.validate();
  const frames=reelEditor.frames(),theme=reelEditor.model().theme;
  const hint=$('renderHint');hint.textContent='正在輸出八段分鏡，完成後會顯示預覽。';
  const inputs=document.querySelectorAll('#studioRight input:enabled,#studioRight textarea:enabled,#studioRight select:enabled,#studioRight button:enabled');
  inputs.forEach(el=>el.disabled=true);
  try{
   const audio=await audioData(f.elements.voice.files[0]);
   await api('render_reel',{...base,frames,theme,audio});
   afterRender='draftVideo';status='MP4 已完成。請預覽後再送審。';
  }catch(err){hint.textContent=err.message;throw err}
  finally{inputs.forEach(el=>el.disabled=false)}
 }else if(id==='rSend'){
  const file=f.elements.file.files[0];
  if(p.method==='upload'&&!file)throw Error('請選取成品影片。');
  const blob=p.method==='upload'?await upload(file):p.method==='draft'?s.preview.blob:'';
  await api('submit_asset',{...base,blob,scriptversion:s.version,clip:p.method==='clip',disclose:!!p.disclose,consent:!!p.consent});
  afterRender='reelTop';status='已送審，學生尚無法播放。';
 }
 await load();msg(status);
}
async function reelClick(act,id,b){
 if(act==='rFilter'){onlySaved=id==='saved';await load();return}
 if(act==='rMore'){await moreReels();return}
 if(act==='rSource'){
  const r=feedData.items.find(r=>r.id===id);
  const fresh=await api('short_feed',{course:r.course,focus:id});
  const source=fresh.items[0]?.source;
  if(!source||fresh.items[0].version!==r.version)throw Error('教材或成品已異動，請重新整理。');
  cid=r.course;vid=source.video;seek={video:vid,start:source.start};section='課程學習';thread='';afterRender='film';await load();return;
 }
 if(act==='rBookmark'){
  const r=feedData.items.find(r=>r.id===id);
  await api('reel_action',{course:r.course,id,version:r.version,action:r.saved?'unsave':'save'});
  r.saved=!r.saved;b.textContent=r.saved?'取消收藏':'收藏短片';b.classList.toggle('chosen',r.saved);
  if(onlySaved&&!r.saved)await load();
 }
}
function feedCard(r){
 const source=r.source,cid=r.course;
 return '<article class="card stack"><div class="between"><h2>'+E(r.topic)+'</h2><span id="reelState-'+r.id+'">'+(r.finished?tag('已看完'):'')+'</span></div>'+
 '<video id="short-'+r.id+'" class="short reelFilm" '+(r.id.startsWith('design-')?'poster="/'+E(r.id.slice(7))+'-recap.jpg"':'')+' data-reel="'+r.id+'" data-version="'+r.version+'" data-course="'+cid+'" controls playsinline preload="metadata" src="/media/short/'+r.id+'?course='+cid+'&v='+r.version+'"></video>'+
 '<small>第 '+r.version+' 版 · '+T(r.stamp)+' · 教師已確認 AI 揭露</small><div class="actions">'+button(r.saved?'取消收藏':'收藏短片','rBookmark',r.id,r.saved?'chosen':'')+(source?button('回看原課程 '+fmt(source.start),'rSource',r.id,'soft'):'')+'</div>'+
 (source?'<details><summary>'+E(source.videoTitle)+' · 引用原文</summary><p>'+E(source.body)+'</p></details>':'<small>原課程片段已異動。</small>')+'</article>';
}
let shortScope18='';
async function feedView(){
 const focus=afterRender?.startsWith('short-')?afterRender.slice(6):'';
 if(focus)onlySaved=false;
 if(focus)shortScope18=cid;
 feedData=await api(shortScope18?'short_feed':'all_reels',{course:shortScope18,saved:onlySaved});
 if(focus&&!feedData.items.some(x=>x.id===focus)){const found=await api('short_feed',{course:cid,focus});feedData.items.unshift(...found.items)}
 return heading('教學短片','每支短片複習一個教材單元，播放至八成會記為已看完。')+'<label>課程篩選<select id="scopeReels18"><option value="">全部已修課程</option>'+home.courses.map(k=>opt(k.id,k.title,shortScope18)).join('')+'</select></label>'+'<div class="actions subnav">'+button('全部短片','rFilter','all',onlySaved?'':'primary')+button('我的收藏','rFilter','saved',onlySaved?'primary':'')+'</div><div id="reelWall">'+(feedData.items.map(feedCard).join('')||empty(onlySaved?'還沒有收藏的短片。':'這門課尚無已發布的短片。'))+'</div><div id="feedNext">'+(feedData.more?button('載入更多','rMore'):'')+'</div>';
}
async function moreReels(){
 const current=feedData;
 if(!current?.more||current.busy)return;
 current.busy=true;
 try{
  const next=await api(shortScope18?'short_feed':'all_reels',{course:shortScope18,offset:current.offset,saved:onlySaved});
  if(current!==feedData||!$('reelWall'))return;
  const rows=next.items.filter(r=>!current.items.some(x=>x.id===r.id));
  current.items.push(...rows);current.offset=next.offset;current.more=next.more;
  $('reelWall').insertAdjacentHTML('beforeend',rows.map(feedCard).join(''));
  if(!next.more){reelObserver?.disconnect();$('feedNext').innerHTML=''}
 }finally{current.busy=false}
}
function watchFeed(){
 $('scopeReels18').onchange=async e=>{shortScope18=e.target.value;await load()};
 if(!feedData.more||!window.IntersectionObserver)return;
 reelObserver=new IntersectionObserver(entries=>{if(entries[0].isIntersecting)moreReels().catch(e=>msg(e.message,true))},{rootMargin:'180px'});reelObserver.observe($('feedNext'));
}
async function watchShort(e){
 const el=e.target;
 if(!el.matches?.('video.reelFilm')||!el.isConnected)return;
 const id=el.dataset.reel,version=Number(el.dataset.version),course=el.dataset.course;
 let action='play';
 if(e.type==='play'){
  document.querySelectorAll('video.reelFilm').forEach(v=>{if(v!==el)v.pause()});
 }else{
  if(!el.duration||el.currentTime<el.duration*.8)return;
  action='finish';
 }
 if(el.dataset[action])return;
 el.dataset[action]='1';
 try{await api('reel_action',{course,id,version,action});
  if(action==='finish'&&el.isConnected)$('reelState-'+id).innerHTML=tag('已看完');
 }catch(err){if(el.isConnected)msg(err.message,true)}
}
document.addEventListener('play',watchShort,true);
document.addEventListener('timeupdate',watchShort,true);
window.addEventListener('beforeunload',e=>{if(reelEditor?.dirty){e.preventDefault();e.returnValue=''}});

