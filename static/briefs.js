'use strict';
const Briefs=(()=>{
const b=(t,k,id='')=>`<button type="button" data-brief="${k}" data-id="${E(id)}">${t}</button>`;
const input=(id,t,area=false)=>`<label>${t}${area?`<textarea id="${id}" rows="3"></textarea>`:`<input id="${id}">`}</label>`;
const req=(op,p={})=>api('campus_brief_'+op,{course:cid,...p});
let items=[],origin='';
async function view(){
 items=(await req('list')).items;origin=cid;const teacher=home.user.role!=='student';
 const form=teacher?`<details><summary>新增網頁專題</summary>${input('btitle','作業名稱')}${input('bbrief','設計需求',true)}${input('bcriteria','評分規準（每行一項）',true)}<label>截止時間（可留白）<input id="bdue" type="datetime-local"></label>${b('發布專題','add')}</details>`:'';
 const list=items.map(t=>`<article class="thread"><h3>${E(t.title)}</h3><p>${E(t.brief)}</p><small>${t.due?'截止 '+T(t.due):'自由繳交'} · ${t.criteria.map(E).join('／')}</small>${!teacher&&(!t.works.length||t.works[0].status==='returned')?`<details><summary>撰寫並繳交</summary>${['html','css','js','reflection'].map((x,i)=>input(t.id+x,['HTML','CSS','JavaScript','設計反思'][i],true)).join('')}${b('繳交此版本','submit',t.id)}</details>`:''}${t.works.map(w=>`<details class="thread"><summary>${E(w.name)} · 第 ${w.version} 版 · ${({pending:'待批改',approved:'已通過',returned:'待修改'})[w.status]}</summary>${b('開啟繳交快照','open',w.id)}<div id="bw-${w.id}"></div>${w.grade!=null?`<p>${w.grade} 分 · ${E(w.feedback)}</p><small>${t.criteria.map((s,i)=>E(s)+' '+JSON.parse(w.scores)[i]+'/4').join('、')}</small>`:''}${teacher&&w.status==='pending'?t.criteria.map((s,i)=>`<label>${E(s)}<select id="score${w.id}-${i}"><option value="">選擇級別</option>${[0,1,2,3,4].map(n=>opt(n,n+' / 4')).join('')}</select></label>`).join('')+input('comment'+w.id,'評語',true)+b('通過','approved',w.id)+b('退回修改','returned',w.id):''}</details>`).join('')}</article>`).join('');
 return `<section class="card campusBox" id="briefArea"><h2>自訂專題作業</h2>${form}${list||empty('這門課尚未發布自訂專題。')}<p role="status" id="briefMsg"></p></section>`
}
function wire(){
 const root=$('briefArea');if(!root)return;const v=id=>$(id).value;
 root.onclick=async e=>{const el=e.target.closest('[data-brief]');if(!el||el.disabled||cid!==origin)return;el.disabled=true;
 try{const k=el.dataset.brief,id=el.dataset.id;
 if(k==='add')await req(k,{title:v('btitle'),brief:v('bbrief'),criteria:v('bcriteria').split('\n').map(s=>s.trim()).filter(Boolean),due:v('bdue')?new Date(v('bdue')).getTime()/1000:0});
 if(k==='submit'){if(!confirm('繳交目前這個版本？'))return;await req(k,{id,code:Object.fromEntries(['html','css','js'].map(x=>[x,v(id+x)])),reflection:v(id+'reflection')})}
 if(k==='open'){const w=await req(k,{id});$('bw-'+id).innerHTML='<p>'+E(w.reflection)+'</p>'+Object.entries(w.code).map(([lang,code])=>'<details><summary>'+E(lang.toUpperCase())+'</summary><pre>'+E(code)+'</pre></details>').join('');return}
 if(['approved','returned'].includes(k)){const t=items.find(t=>t.works.some(w=>w.id===id));await req('review',{id,status:k,scores:t.criteria.map((_,i)=>{const s=v('score'+id+'-'+i);return s===''?-1:Number(s)}),feedback:v('comment'+id)})}
 await load()
 }catch(err){$('briefMsg').textContent=err.message}finally{el.disabled=false}}
}
return {view,wire};
})();
