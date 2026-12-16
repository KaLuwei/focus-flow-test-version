'use strict';
let pathRows=[],pathFilter='全部',pathQuery='';
const stateText={...labStatus,unsubmitted:'未繳交'};
function pathHeader(){
 const student=home.user.role==='student';
 if(!student)return button('查看成績簿','nav','成績簿','soft');
 const todo=pathRows.filter(x=>x.status==='returned').length,drafts=pathRows.filter(x=>x.status==='draft').length;
 return button('學習待辦 · '+todo+' 待修改 · '+drafts+' 草稿','nav','學習待辦','soft');
}
const pathLink=(r,j)=>button('回看 '+fmt(r.memos[j].point),'pathMemo',pathRows.indexOf(r)+'|'+j,'soft');
function pathMetrics(data){
 const count=s=>data.filter(x=>x.status===s).length,student=home.user.role==='student';
 const measures=student?[['影片完成',data.filter(x=>x.watched).length+' / '+data.length],['待修改',count('returned')],['待批改',count('pending')],['實作通過',count('approved')+' / '+data.filter(x=>x.practice).length]]:[['未繳交',count('unsubmitted')],['待批改',count('pending')],['待修改',count('returned')],['已通過',count('approved')]];
 return '<div class="pathmetrics">'+measures.map(([label,n])=>'<div><small>'+label+'</small><b>'+n+'</b></div>').join('')+'</div>';
}
async function pathView(){
 const student=home.user.role==='student';
 pathRows=(await api(student?'roadmap':'gradebook',{course:cid})).items;
 const choices=student?['全部','待完成','草稿','待修改','待批改','已通過','有筆記']:['全部','未繳交','待批改','待修改','已通過'];
 if(!choices.includes(pathFilter))pathFilter='全部';
 return heading(section,student?'按修改、草稿、未完成的順序排列，點選時間可回到影片。':'顯示本課有效名單與各題最新一次繳交結果。',!student)+pathMetrics(pathRows)+
 '<div class="pathbar"><input type="search" aria-label="搜尋清單" id="pathSearch" value="'+E(pathQuery)+'" placeholder="'+(student?'搜尋課名、單元或筆記':'搜尋姓名、Email 或單元')+'"><select id="pathFilter" aria-label="篩選狀態">'+choices.map(s=>opt(s,s,pathFilter)).join('')+'</select>'+(student?'':button('下載本課 CSV','pathCSV'))+'</div><div id="pathList" class="stack"></div>';
}
function pathRender(){
 const student=home.user.role==='student',rank=student?['returned','draft','new','pending','approved']:['pending','returned','unsubmitted','approved'];
 const active=pathRows.filter(x=>(pathFilter==='全部'||stateText[x.status]===pathFilter||pathFilter==='有筆記'&&x.memos?.length||pathFilter==='待完成'&&(!x.watched||x.practice&&!['pending','approved'].includes(x.status)))&&
 [x.name,x.email,x.title,x.courseTitle,...(x.memos||[]).map(m=>m.body)].join(' ').toLowerCase().includes(pathQuery.trim().toLowerCase()));
 active.sort((a,b)=>rank.indexOf(a.status)-rank.indexOf(b.status));
 if(!student){
  const entries=active.map(r=>'<tr><td>'+E(r.name)+'</td><td>'+E(r.title)+'</td><td>'+tag(stateText[r.status])+'</td><td>'+E(r.grade??'—')+'</td><td>'+(r.work?button(r.status==='pending'?'批改作品':'查看第 '+r.attempt+' 版','pathWork',pathRows.indexOf(r),'soft'):'—')+'</td></tr>').join('');
  $('pathList').innerHTML=entries?'<div class="staffTable"><table><thead><tr><th>學生</th><th>實作單元</th><th>狀態</th><th>分數</th><th>作品</th></tr></thead><tbody>'+entries+'</tbody></table></div>':empty('這個條件下沒有紀錄。');return;
 }
 $('pathList').innerHTML=active.map(r=>{
  const i=pathRows.indexOf(r);
  const actions=student?button(r.position&&r.position<r.duration-1?'從 '+fmt(r.position)+' 續看':'觀看影片','pathFilm',i)+(r.practice?button(['pending','approved'].includes(r.status)?'查看作品':r.status==='returned'?'修改作品':'開始實作','pathLab',i,'primary'):''):r.work?button(r.status==='pending'?'批改作品':'查看第 '+r.attempt+' 版','pathWork',i,'primary'):'';
  return '<section class="card"><div class="between"><div><small>'+E(student?r.courseTitle:r.name+' · '+r.email)+'</small><h3>'+E(r.title)+'</h3><div class="actions">'+tag(r.watched?'影片已完成':'影片未完成')+(student&&!r.practice?'':tag(stateText[r.status]))+(r.grade!=null?tag(r.grade+' 分'):'')+'</div></div><div class="actions">'+actions+'</div></div>'+
   (r.feedback?'<p class="labcomment">教師評語　'+E(r.feedback)+'</p>':'')+(r.memos||[]).map((m,j)=>'<div class="memoLine">'+pathLink(r,j)+'<span>'+E(m.body)+'</span></div>').join('')+'</section>'
 }).join('')||empty('這個條件下沒有紀錄。');
}
function wirePath(){
 $('pathFilter').onchange=e=>{pathFilter=e.target.value;pathRender()};
 $('pathSearch').oninput=e=>{pathQuery=e.target.value;pathRender()};pathRender();
}
function exportGrades(){
 const cell=x=>{let s=String(x??'');if(/^\s*[=+\-@]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'};
 const data=[['姓名','Email','單元','觀看完成','狀態','繳交次數','最新分數'],...pathRows.map(r=>[r.name,r.email,r.title,r.watched?'是':'否',stateText[r.status],r.attempt,r.grade])];
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+data.map(row=>row.map(cell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));a.download='FocusFlow-grades.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);
}
async function pathClick(act,id){
 if(act==='pathCSV')return exportGrades();
 const [i,j]=id.split('|'),r=pathRows[+i];
 if(act==='pathWork'){labWork=r.work;section='作業批改'}
 else{
   enterCourse(r.course);vid=r.id;
   if(act==='pathLab'){section='實作練習';labChoice=r.id}
   else{if(act==='pathMemo')seek={video:r.id,start:r.memos[+j].point};afterRender='film'}
 }
 await load();
}
function memoBox(v){
 if(!v||v.yt)return '';
 return '<details class="item" open><summary>我的時間筆記</summary><div class="memoLine"><input id="memoBody" aria-label="筆記內容" maxlength="500" placeholder="記下目前這一秒的重點">'+button('新增筆記','memoAdd')+'</div><div id="myMemos"></div></details>';
}
async function updateMemos(act,id){
 const root=$('myMemos'),course=cid,video=vid;
 if(!root)return;
 if(act==='memoDelete'&&!confirm('刪除這一則筆記？'))return;
 const p={course,video,id};
 if(act==='memoAdd'){p.body=$('memoBody').value;p.point=$('film').currentTime||0}
 const data=await api(({memoAdd:'memo_add',memoDelete:'memo_delete'})[act]||'memo_list',p);
 if(!root.isConnected)return;
 if(act==='memoAdd')$('memoBody').value='';
 root.innerHTML=data.items.map(m=>'<div class="memoLine">'+button(fmt(m.point),'seek',video+'|'+m.point,'soft')+'<span>'+E(m.body)+'</span>'+button('刪除','memoDelete',m.id)+'</div>').join('');
}
