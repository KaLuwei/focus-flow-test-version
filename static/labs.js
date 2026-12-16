'use strict';
let labEditor=null,labChoice='',labWork='',labData=null,labItem=null;
const labStatus={new:'未開始',draft:'草稿',pending:'待批改',returned:'待修改',approved:'已通過'};
async function leaveLab(){
 const ed=labEditor;
 if(!ed)return true;
 try{await ed.flush()}catch(e){msg(e.message,true);return false}
 ed.stop();labEditor=null;return true;
}
addEventListener('beforeunload',e=>{if(labEditor?.dirty){e.preventDefault();e.returnValue=''}});
function labHistory(w){
 return '<div class="item"><b>第 '+w.attempt+' 版　'+labStatus[w.status]+'</b>　'+(w.grade!=null?tag(w.grade+' 分'):'')+' <small>'+T(w.stamp)+'</small>'+(w.feedback?'<p class="labcomment">'+E(w.feedback)+'</p>':'')+'</div>';
}
async function labView(){
 const student=home.user.role==='student';
 const title=heading(section,student?'跟著課程修改程式碼，檢查後再繳交。':'先查看學生的程式碼，再決定是否執行預覽。',true);
 labItem=null;
 if(student){
   const d=labData=await api('lab',{course:cid,video:labChoice});
   if(!d.videos.length)return title+empty('這門課尚未掛載內建的實作教材。');
   labChoice=d.video;
   d.media=(await api('detail',{course:cid})).videos.find(x=>x.id===d.video);
   return title+'<div class="labnav">'+button('返回任務清單','nav','實作練習')+button('回到影片','labBack',d.video)+'</div>'+labVideo(d.media)+
    (d.history.length?card('繳交與批改紀錄',d.history.map(labHistory).join('')):'')+'<div id="labRoot"></div>';
 }
 const d=labData=await api('lab_queue',{course:cid}),pending=d.items.filter(w=>w.status==='pending').length;
 const row=d.items.find(w=>w.id===labWork);
 const name=w=>d.videos.find(v=>v.id===w.video)?.title||w.video;
 if(!row)return title+card('待批改 '+pending+' 份　·　全部 '+d.items.length+' 份',d.items.map(w=>'<div class="item between"><div><b>'+E(w.name)+' · '+E(name(w))+'</b> '+tag(labStatus[w.status])+'<br><small>'+E(w.email)+'　·　第 '+w.attempt+' 版　·　'+T(w.stamp)+'</small></div>'+button('查看作品','labSelect',w.id)+'</div>').join('')||empty('本課尚未收到作品。學生繳交後會顯示在這裡。'));
 labItem=await api('lab_open',{course:cid,id:row.id});
 return title+'<div class="labnav">'+button('返回成績簿','nav','成績簿')+'<b>'+E(row.name)+' · '+E(name(row))+'</b></div>'+labHistory(row)+'<div id="labRoot"></div>'+
 (row.status==='pending'?card('批改這個版本','<fieldset><legend>分項評量（選填）</legend>'+['結構','視覺','互動'].map((s,i)=>field(s,'<select id="rubric'+i+'"><option value="">未評</option>'+[0,1,2,3,4].map(n=>opt(n,n+' 級')).join('')+'</select>')).join('')+'</fieldset>'+field('給學生的評語','<textarea id="labFeedback" maxlength="1500" placeholder="指出做得好的地方與下一步修改建議"></textarea>')+field('分數（通過時必填）','<input type="number" min="0" max="100" id="labGrade">')+'<div class="actions">'+button('退回修改','labReview','returned')+button('通過並送出','labReview','approved','primary')+'</div><small id="labProblem" role="alert"></small>'):'');
}
function wireLab(){
 const root=$('labRoot'),d=labData,course=cid;
 if(labItem){labEditor=Practice.mount(root,labItem.video,{teacher:true,locked:true,initial:labItem.code});return}
 const video=d.video;
 labEditor=Practice.mount(root,video,{
   initial:d.draft?.code,locked:['approved','pending'].includes(d.history[0]?.status),
   save:async code=>{const r=await api('lab_save',{course,video,code,rev:d.rev});d.rev=r.rev},
   submit:async code=>{
     const r=await api('lab_submit',{course,video,code,rev:d.rev});d.rev=r.rev;
     if(!root.isConnected)return;
     labEditor?.stop();labEditor=null;await load();msg('第 '+r.attempt+' 版已繳交，教師已收到通知。');
   }
 });
}
async function labClick(act,id){
 if(act==='labOpen'){section='實作練習';labChoice=id}
 if(act==='labBack'){section='課程學習';vid=id;afterRender='film'}
 if(act==='labSelect'){labWork=id}
 if(act==='labReview'){
   const val=$('labGrade').value,feedback=$('labFeedback').value.trim();
   try{await api('lab_review',{course:cid,id:labItem.id,status:id,feedback,rubric:[0,1,2].some(i=>$('rubric'+i).value!=='')?[0,1,2].map(i=>$('rubric'+i).value===''?-1:Number($('rubric'+i).value)):null,grade:val===''?null:Number(val)})}
   catch(e){$('labProblem').textContent=e.message;wireLab();return}
   labWork='';section='成績簿';await load();msg('已送出評語並通知學生。');return;
 }
 await load();
}
function labVideo(v){
 if(!v)return '';
 return '<div class="card labpreview"><video id="film" controls playsinline preload="metadata" poster="/'+E(v.poster)+'" src="/media/video/'+E(v.id)+'?course='+E(cid)+'"></video><div><h3>'+E(v.title)+'</h3>'+v.segments.map(s=>'<button type="button" data-labtime="'+Number(s.start)+'">'+fmt(s.start)+'　'+E(s.title)+'</button>').join('')+'</div></div>';
}
function wireLabVideo(){
 const f=$('film');if(!f||!labData.media)return;
 const v=labData.media;f.dataset.video=v.id;f.dataset.course=cid;
 const init=()=>{if(v.resume&&v.resume.position<f.duration-1)f.currentTime=v.resume.position};
 if(f.readyState>=1)init();else f.onloadedmetadata=init;
 const cues=[...document.querySelectorAll('[data-labtime]')];
 cues.forEach(b=>b.onclick=()=>{f.currentTime=Number(b.dataset.labtime);f.play().catch(()=>{})});
 let stamp=0;
 f.onplay=()=>f.dataset.started='1';
 f.onpause=()=>persistFilm(f);
 f.ontimeupdate=()=>{
  cues.forEach((b,j)=>b.classList.toggle('current',f.currentTime>=Number(b.dataset.labtime)&&(!cues[j+1]||f.currentTime<Number(cues[j+1].dataset.labtime))));
  if(Date.now()-stamp>3000||f.ended){persistFilm(f);stamp=Date.now()}
 };
}
