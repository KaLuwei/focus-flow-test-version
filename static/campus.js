'use strict';
const Campus=(()=>{
let state,levels={},message='',context='';
const call=(op,p={})=>api('campus_'+op,{course:cid,...p});
const b=(label,act,id='')=>`<button type="button" data-c="${act}" data-id="${E(id)}">${E(label)}</button>`;
const val=id=>$(id)?.value||'';
const box=(title,html)=>`<section class="card campusBox"><h2>${E(title)}</h2>${html}</section>`;
const inp=(id,label,type='text')=>`<label>${label}<input id="${id}" type="${type}"></label>`;
function workshop(){
 const teacher=home.user.role!=='student',last=new Map(state.history.map(r=>[r.task,r])),wrong=state.tasks.filter(t=>last.has(t.id)&&!last.get(t.id).passed);
 const list=state.tasks.map(t=>`<article class="thread"><small>${E(t.title)} · ${t.due?'截止 '+T(t.due):'自由練習'}</small><h3>${E(t.q)}</h3>${teacher?`<p>正解 · ${E(t.options[t.correct])}</p>`:`<label>作答<select id="choice-${E(t.id)}"><option value="">請選答案</option>${t.options.map((o,i)=>opt(i,o)).join('')}</select></label><div class="pillGroup">${b('送出答案','answer',t.id)}${b('分層提示','hint',t.id)}${t.video?b('回看對應片段','watch',t.id):''}</div><div id="hint-${E(t.id)}" class="feedback" role="status"></div>${last.has(t.id)?'<small>最近結果 · '+(last.get(t.id).passed?'答對':'待複習')+'</small>':''}`}</article>`).join('');
 const quiz=box('章節測驗',list||empty('課程尚未發布章節題。'));
 if(!teacher)return quiz+box('相似問句',inp('relatedQ','搜尋教師校訂的常見問答')+b('找相似問句','related')+'<div id="relatedOut" aria-live="polite"></div>')+box('我的錯題簿',wrong.map(t=>`<div class="thread"><b>${E(t.title)}</b><p>${E(t.q)}</p>${b('回到這題','focus',t.id)} ${t.video?b('複習教材','watch',t.id):''}</div>`).join('')||empty(state.history.length?'目前的錯題都已訂正。':'作答後，這裡會收錄需要複習的概念。'))+box('帶回離線草稿','<p>選擇從免安裝版匯出的 JSON，再挑一個單元帶回自己的帳號。只有空白的線上草稿可以匯入。</p><input id="draftFile" type="file" accept=".json"><select aria-label="匯入單元" id="draftPick"></select>'+b('匯入所選草稿','import'));
 const vids=state.videos||[];
 return quiz+box('課內檢索測試','<p>以本課測驗為題庫，比對預期片段是否出現在檢索結果中。</p>'+b('執行題庫測試','benchmark')+'<div id="benchResult" aria-live="polite"></div>')+box('發布自訂測驗',inp('ctitle','評量概念')+inp('cq','題目')+'<label>選項（每行一項）<textarea id="copts" rows="3"></textarea></label>'+inp('ccorrect','正解為第幾項','number')+inp('chint','解題說明')+`<label>對應教材<select id="cvideo"><option value="">自由題</option>${vids.map(v=>opt(v.id,v.title)).join('')}</select></label>`+inp('cstart','回看起點（秒）','number')+inp('cdue','截止時間（可留白）','datetime-local')+b('發布題目','add'))+box('班級作答變化',state.stats.map(s=>`<div class="thread"><strong>${E(s.title)}</strong><p>${s.learners} 位作答，累計 ${s.tries} 次</p><small>首次答對 ${s.first} 人　最近答對 ${s.latest} 人</small><progress value="${s.latest}" max="${s.learners||1}"></progress></div>`).join('')||empty('尚無題目。'));
}
let selectedTab='',room='',replyTo='',poll18;
function messages(){
 const visible=state.posts.filter(p=>(p.team||'')===room || p.parent&&state.posts.some(parent=>parent.id===p.parent&&(parent.team||'')===room));
 return visible.slice().sort((a,b)=>a.stamp-b.stamp).map(p=>'<div class="bubble18 '+(p.author===home.user.id?'mine':'')+'"><small>'+E(p.name)+' · '+T(p.stamp)+'</small><p>'+(p.parent?'<small>回覆 '+E(state.posts.find(x=>x.id===p.parent)?.name||'同學')+'</small><br>':'')+E(p.body)+'</p>'+(!p.parent?b('回覆','pickReply',p.id):'')+(p.work?b('查看作品','project',p.id)+'<div id="project-'+E(p.id)+'"></div>':'')+(p.author===home.user.id||home.user.role!=='student'?b('撤回',p.author===home.user.id?'withdraw':'moderate',p.id):'')+'</div>').join('')||'<p class="muted">這是這個聊天室的第一則對話。你可以先提出設計問題。</p>';
}
function community(){
 const teacher=home.user.role!=='student';
 const groups=state.groups.map(g=>`<div class="between"><span>${E(g.title)} · ${g.members} 人</span>${b(g.joined?'退出':'加入',g.joined?'leave':'join',g.id)}</div>`).join('');
 const portfolio=teacher?'':box('我的作品集',state.works.length?state.works.map(w=>'<label><input style="display:inline;width:auto" class="portPick" type="checkbox" value="'+E(w.id)+'"> '+E(w.title)+'</label>').join('')+b('匯出勾選作品','portfolio'):empty('已通過的實作可以收進個人作品集。'));
 const options='<select id="room18" aria-label="聊天室"><option value="">班級大廳</option>'+state.groups.filter(g=>g.joined||teacher).map(g=>opt(g.id,g.title,room)).join('')+'</select>';
 const attach=teacher?'':'<details><summary>分享已通過的作品</summary><select id="cwork"><option value="">選擇作品</option>'+state.works.map(w=>opt(w.id,w.title)).join('')+'</select>'+b('分享作品','share')+'</details>';
 return box('班級聊天室',options+'<div class="chatlog18" id="chatlog18" role="log">'+messages()+'</div><div id="replyContext"></div><div class="compose18"><input id="cbody" maxlength="1800" aria-label="訊息" placeholder="寫給班上的同學…">'+b('送出','post')+'</div>'+attach)+'<details><summary>小組與作品集</summary>'+portfolio+groups+inp('cgroup','新小組名稱')+b('建立小組','group')+'</details>';
}
async function view(){
 if(context!==cid+section+home.user.id){context=cid+section+home.user.id;room='';replyTo='';selectedTab='';levels={};message=''}
 state=await call('state');const briefs=section==='班級社群'?'':await Briefs.view();return heading(section,section==='班級社群'?'依課程交流作品、提出問題與回饋。':'從一個設計概念開始，依作答紀錄安排下一次練習。',true)+`<p role="status" id="cstatus">${E(message)}</p><div id="campus" class="campusGrid">${section==='班級社群'?community():briefs+workshop()}</div>`
}
function wire(){
 clearInterval(poll18);
 const panel=$('campus');
 if($('chatlog18')){
  panel.classList.add('chat18');const log=$('chatlog18');log.scrollTop=log.scrollHeight;
  $('room18').onchange=e=>{room=e.target.value;replyTo='';$('replyContext').textContent='';log.innerHTML=messages();log.scrollTop=log.scrollHeight};
  if(!state.chatAllowed){$('cbody').disabled=true;$('cbody').placeholder='此帳號目前僅可閱讀對話';panel.querySelectorAll('[data-c=post],[data-c=share],[data-c=pickReply],[data-c=group]').forEach(b=>b.disabled=true)}
  $('cbody').onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)panel.querySelector('[data-c=post]').click()};
  let fetching=false;
  poll18=setInterval(async()=>{if(!log.isConnected){clearInterval(poll18);return}if(fetching||document.hidden)return;fetching=true;try{const fresh=await call('state');if(log.isConnected&&JSON.stringify(fresh.posts)!==JSON.stringify(state.posts)){const atEnd=log.scrollHeight-log.clientHeight-log.scrollTop<45;state.posts=fresh.posts;log.innerHTML=messages();if(atEnd)log.scrollTop=log.scrollHeight}}catch{}finally{fetching=false}},4000)
 }else{
  panel.classList.add('tabbed18');const sections=[...panel.children];const tabs=document.createElement('div');tabs.className='tabs18';panel.prepend(tabs);
  const choose=i=>{selectedTab=String(i);sections.forEach((el,n)=>{el.hidden=n!==i;tabs.children[n].classList.toggle('primary',n===i)})};
  sections.forEach((el,i)=>{const b=document.createElement('button');b.textContent=el.querySelector('h2,h3')?.textContent||'練習目標';b.onclick=()=>choose(i);tabs.append(b)});if(sections.length)choose(Math.min(sections.length-1,selectedTab===''?Math.max(0,sections.findIndex(el=>el.querySelector('h2')?.textContent==='章節測驗')):Number(selectedTab)));
 }
 Briefs.wire();let imported=[];const zone=$('campus');
 if($('draftFile'))$('draftFile').onchange=async e=>{try{const file=e.target.files[0];if(!file||file.size>8000000)throw Error('請選擇 8 MB 以下的學習紀錄');const data=JSON.parse(await file.text());if(!Array.isArray(data))throw Error('格式錯誤');imported=data.filter(x=>x.code&&state.tasks.some(t=>t.video===x.id));$('draftPick').replaceChildren(...imported.map((x,i)=>new Option(state.tasks.find(t=>t.video===x.id).title,i)));$('cstatus').textContent=imported.length?'請選擇要帶回的草稿。':'這份紀錄沒有本課可匯入的草稿。'}catch(e){$('cstatus').textContent=e.message}};
 zone.onclick=async e=>{const el=e.target.closest('[data-c]');if(!el||el.disabled)return;const op=el.dataset.c,id=el.dataset.id,t=state.tasks.find(t=>t.id===id);el.disabled=true;
 try{
 if(op==='benchmark'){const r=await call(op);$('benchResult').innerHTML='<strong>命中 '+r.rows.filter(x=>x.rank).length+' / '+r.rows.length+' 題</strong>'+r.rows.map(x=>'<p>'+E(x.title)+' · '+(x.rank?'第 '+x.rank+' 筆命中':'未命中')+'<br><small>首選片段 · '+E(x.source)+'</small></p>').join('');return}
 if(op==='related'){const r=await call(op,{q:val('relatedQ')});$('relatedOut').innerHTML=r.rows.map(x=>'<div class="thread"><b>'+E(x.q)+'</b><p>'+E(x.answer)+'</p><small>引用時間 '+fmt(x.start)+'</small></div>').join('')||'尚未找到相似的教師解答。';return}
 if(op==='focus'){const target=$('choice-'+id);const panel=target.closest('.campusBox');if(panel?.hidden){const tabs=zone.querySelector('.tabs18');tabs?.children[[...zone.children].indexOf(panel)-1]?.click()}target.focus();return}
 if(op==='watch'){section='課程學習';vid=t.video;seek={video:t.video,start:t.start};await load();return}
 if(op==='hint'){levels[id]=Math.min(3,(levels[id]||0)+1);const r=await call('hint',{id,level:levels[id]});$('hint-'+id).textContent='提示 '+levels[id]+' / 3　'+r.text;return}
 if(op==='portfolio'){const selected=[...zone.querySelectorAll('.portPick:checked')].map(x=>x.value);if(!selected.length)throw Error('請勾選作品');const r=await call(op,{selected});const html='<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>我的網頁設計作品集</title><style>body{font:16px/1.65 system-ui;max-width:840px;margin:3rem auto;padding:1rem;background:#f6f2e8;color:#203e3b}article{background:white;padding:1.5rem;margin:1rem 0;border-radius:15px}pre{white-space:pre-wrap}</style><h1>'+E(home.user.name)+'的網頁設計作品集</h1>'+r.items.map(w=>'<article><h2>'+E(w.title)+'</h2><p>第 '+w.attempt+' 版 · '+w.grade+' 分</p><p>'+E(w.feedback)+'</p>'+Object.entries(w.code).map(([lang,s])=>'<details><summary>'+E(lang.toUpperCase())+'</summary><pre>'+E(s)+'</pre></details>').join('')+'</article>').join('')+'</html>';const url=URL.createObjectURL(new Blob([html],{type:'text/html;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='FocusFlow-作品集.html';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);return}
 if(op==='project'){const r=await call('project',{id});$('project-'+id).innerHTML=Object.entries(r.code).map(([k,v])=>'<details><summary>'+E(k.toUpperCase())+'</summary><pre>'+E(v)+'</pre></details>').join('');return}
 message='';
 if(op==='answer'){const choice=val('choice-'+id);if(choice==='')throw Error('請先選擇答案');const r=await call(op,{id,choice:Number(choice)});message=(r.passed?'答對了。':'已加入錯題簿。')+r.text}
 if(op==='add'){await call(op,{title:val('ctitle'),q:val('cq'),options:val('copts').split('\n').map(s=>s.trim()).filter(Boolean),correct:Number(val('ccorrect'))-1,hint:val('chint'),video:val('cvideo'),start:Number(val('cstart')),due:val('cdue')?Math.floor(new Date(val('cdue')).getTime()/1000):0});message='題目已發布。'}
 if(op==='group')await call(op,{title:val('cgroup')});
 if(op==='join'||op==='leave')await call('join',{team:id,join:op==='join'});
 if(op==='pickReply'){replyTo=id;$('replyContext').innerHTML='回覆 '+E(state.posts.find(p=>p.id===id)?.name||'同學')+' '+b('取消回覆','cancelReply');$('cbody').focus();return}
 if(op==='cancelReply'){replyTo='';$('replyContext').textContent='';return}
 if(op==='post'||op==='share'){await call(op,{team:room,parent:op==='post'?replyTo:'',body:val('cbody'),work:val('cwork')});replyTo=''}
 if(op==='reply')await call('post',{parent:id,body:val('reply-'+id)});
 if(op==='withdraw'||op==='moderate'){if(!confirm('移除這篇內容及所有回覆？'))return;await call(op,{id})}
 if(op==='import'){const selected=imported[Number(val('draftPick'))];if(!selected)throw Error('請選擇有草稿的單元');await call(op,{video:selected.id,code:selected.code});message='草稿已帶回實作練習。'}
 await load()
 }catch(err){$('cstatus').textContent=err.message;$('cstatus').scrollIntoView({block:'nearest'})}finally{el.disabled=false}}
}
return {view,wire};
})();
