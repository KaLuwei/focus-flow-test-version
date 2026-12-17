'use strict';
// Shared validation for local demonstrations and the authenticated Worker.
// The server always derives the actor and loads the authoritative records.
function classroom(data,items,uid){
 const all=k=>items.filter(x=>x.kind===k), find=(k,id)=>items.find(x=>x.kind===k&&x.id===id);
 const me=find('user',uid), root=me?.role==='owner', teacher=root||me?.role==='teacher', admin=root||me?.role==='admin';
 const courses=Object.keys(data.names).map(id=>find('course',id)||{kind:'course',id,c:id,title:data.names[id],desc:data.desc[id],stage:'published',u:'origin'}).concat(all('course').filter(x=>!Object.hasOwn(data.names,x.id)));
 const course=c=>courses.find(x=>x.id===c), manages=c=>!!course(c)&&teacher&&(root||course(c).u===uid);
 const member=(c,u=uid)=>find('member',c+'_'+u)?.active??(Object.hasOwn(data.names,c)&&(u==='learner'?['css','layout','rwd','motion','eventlab','branchlab','gridlab','easelab','keylab','scrolllab'].includes(c):!['discovery','perf'].includes(c)));
 const allowed=c=>course(c)?.stage==='published'&&member(c);
 const group=(c,u=uid)=>find('member',c+'_'+u)?.group||'';
 const lesson=(c,id)=>data.lessons.find(l=>l.id===id&&l.course===c)||all('unit').find(l=>l.id===id&&l.c===c);
 const quiz=(c,id)=>find('quiz',id)||data.quizzes.find(q=>q.course===c&&q.video===id);
 const jobs=(c,u,target)=>all('work').filter(x=>x.u===u&&x.c===c&&x.target===target).sort((a,b)=>a.version-b.version);
 const visible=x=>{
   if(x.kind==='user')return x.id===uid||admin||teacher&&courses.some(t=>manages(t.id)&&member(t.id,x.id));
   if(x.kind==='report')return admin||x.u===uid;
   if(x.kind==='usage')return admin||x.u===uid;
   if(x.kind==='course')return manages(x.id)||x.stage==='published';
   if(x.kind==='member')return x.u===uid||manages(x.c);
   if(x.kind==='progress')return manages(x.c)||x.u===uid&&allowed(x.c);
   if(x.kind==='message')return manages(x.c)||allowed(x.c)&&(!x.group||x.group===group(x.c));
   if(manages(x.c))return true;
   if(!allowed(x.c))return false;
   if(x.kind==='clip')return x.stage==='published';
   return ['unit','project','knowledge','quiz'].includes(x.kind)||x.u===uid;
 };
 const view=()=>({uid,items:items.filter(visible).map(x=>{
   if(x.kind==='progress'&&x.u!==uid)return {...x,data:undefined};
   if(x.kind==='quiz'&&!manages(x.c))return {...x,correct:null};
   if(x.kind==='user'&&x.id!==uid&&!admin)return {id:x.id,kind:'user',name:x.name,role:x.role,active:x.active};
   return x;
 }),courses:courses.filter(visible)});
 function act(a){
   const check=(v,msg='沒有這項操作權限。')=>{if(!v)throw Error(msg)};
   const str=(v,n=120,optional=false)=>{check(typeof v==='string'&&v.length<=n&&(optional||v.trim()),'請檢查必填欄位及字數。');return v.trim()};
   const num=(v,n)=>{check(Number.isInteger(v)&&v>=0&&v<=n,'數值超出範圍。');return v};
   check(me?.active,'帳號已停用。');
   const c=a.c,t=Date.now(),uid2=a.user,op=a.op;
   const newid=()=>crypto.randomUUID().replaceAll('-','');
   const row=(kind,id,fields)=>({kind,id,c,u:uid,t,...fields});
   if(op==='profile')return {...me,name:str(a.name,40)};
   if(op==='rights'){
     const user=find('user',uid2);check(admin&&user&&user.role!=='owner'&&user.id!==uid);
     check(['student','teacher','admin'].includes(a.role)&& (root||user.role!=='admin'&&a.role!=='admin'));
     check(a.role==='teacher'||!courses.some(x=>x.u===uid2),'請先移交該教師的課程。');
     return {...user,role:a.role,active:!!a.active,chat:!!a.chat};
   }
   if(op==='report')return row('report',newid(),{c:'',body:str(a.body,1200),name:me.name,reply:''});
   if(op==='resolve'){const r=find('report',a.id);check(admin&&r);return {...r,reply:str(a.reply,1000)}}
   if(op==='course'){
     check(teacher&&(!c||manages(c)));
     const id=c||newid(),u=course(c)?.u||uid;
     check(['draft','published','archived'].includes(a.stage));
     return row('course',id,{c:id,u,title:str(a.title,80),desc:str(a.desc,600,true),stage:a.stage});
   }
   check(typeof c==='string'&&course(c),'找不到課程。');
   if(op==='transfer'){check(root&&['teacher','owner'].includes(find('user',uid2)?.role));return {...course(c),u:uid2,t}}
   if(op==='member'){
     check(manages(c)&&['student','owner'].includes(find('user',uid2)?.role),'查無這位成員，請確認對方已登入雲端教室並提供成員代碼。');
     return row('member',c+'_'+uid2,{u:uid2,active:!!a.active,group:str(a.group||'',36,true)});
   }
   const unit=lesson(c,a.target);
   if(op==='unit'||op==='project'||op==='knowledge'||op==='quiz'||op==='clip'){
     check(manages(c));
     const id=a.id||newid(),old=find(op,id);check(!a.id||old?.c===c);
     if(op==='unit'){
       check(/^[a-f0-9]{32}$/.test(a.file)&&typeof a.file==='string');
       return row(op,id,{title:str(a.title),file:a.file,captions:str(a.captions||'',60000,true),duration:num(a.duration,86400)});
     }
     if(op==='project'){
       check(Array.isArray(a.rules)&&a.rules.length>0&&a.rules.length<=5,'請填入 1 到 5 項評分規準。');
       return row(op,id,{title:str(a.title),body:str(a.body,4000),rules:a.rules.map(v=>str(v)),due:num(a.due,9999999999999)});
     }
     if(op==='quiz'){
       check(unit&&Array.isArray(a.options)&&a.options.length>=2&&a.options.length<=6,'請填入 2 到 6 個選項。');
       return row(op,a.target,{video:a.target,title:unit.title,q:str(a.q,400),hint:str(a.hint,600),options:a.options.map(v=>str(v,300)),correct:num(a.correct,a.options.length-1)});
     }
     if(op==='knowledge'){
       check(unit);return row(op,id,{target:unit.id,title:str(a.title,200),body:str(a.body,2000),start:num(a.start,unit.duration||24)});
     }
     check(unit&&a.end>a.start&&a.end-a.start<=90,'短片長度需介於 1 至 90 秒。');
     return row(op,id,{target:unit.id,title:str(a.title),body:str(a.body,1200),start:num(a.start,(unit.duration||24)-1),end:num(a.end,unit.duration||24),stage:'draft'});
   }
   if(op==='stage'){
     const x=find('clip',a.id);check(manages(c)&&x?.c===c&&({draft:['review'],review:['approved','draft'],approved:['published','draft'],published:['draft']})[x.stage]?.includes(a.stage));
     return {...x,stage:a.stage,t};
   }
   if(op==='grade'){
     const w=find('work',a.id);check(manages(c)&&w?.c===c&&w.status==='pending','作品已批改或無法存取。');
     const scores=w.rules?.map((_,i)=>num(a.scores[i],4));
     const grade=scores?Math.round(scores.reduce((s,v)=>s+v,0)*25/scores.length):num(a.grade,100);
     return {...w,grade,scores,feedback:str(a.feedback,2000),status:a.approve?'approved':'returned',graded:t,by:me.name};
   }
   if(op==='message'){
     check(me.chat&&(manages(c)||['student','owner'].includes(me.role)&&allowed(c)));
     const g=str(a.group||'',36,true);check(!g||manages(c)||g===group(c));
     return row(op,newid(),{group:g,name:me.name,body:str(a.body,1800)});
   }
   check(['student','owner'].includes(me.role)&&allowed(c),'目前未修此課程或課程尚未發布。');
   const target=a.target,id=uid+'_'+target;
   if(op==='submit'){
     const project=find('project',target);
     check(unit||project?.c===c);const prev=jobs(c,uid,target).at(-1);
     check(!prev||prev.status==='returned','已繳交，請等候批改。');
     const code=project?str(a.code,30000):Object.fromEntries(['html','css','js'].map(k=>[k,str(a.code[k],30000,k!=='html')]));
     const version=(prev?.version||0)+1;
     return row('work',id+'_'+version,{target,version,code,rules:project?.rules,summary:project?str(a.summary,2000):'',late:!!project?.due&&project.due<t,status:'pending',feedback:'',grade:null,date:new Date(t).toISOString()});
   }
   check(unit);
   if(op==='usage'){
     const id=uid+'_'+c;return row(op,id,{count:(find(op,id)?.count||0)+1});
   }
   if(op==='attempt'){
     const q=quiz(c,target);check(q);
     const pass=num(a.choice,q.options.length-1)===q.correct;
     return row(op,newid(),{target,pass,choice:a.choice});
   }
   if(op==='progress'){
     const old=find(op,id);check(JSON.stringify(a.data).length<150000,'本次草稿過大。');
     check(!a.data.code||['html','css','js'].every(k=>typeof a.data.code[k]==='string'&&a.data.code[k].length<=30000));
     return row(op,id,{target,watched:!!old?.watched||!!a.data.watched,data:a.data});
   }
   throw Error('不支援此操作。');
 }
 return {all,find,me,view,courses,course,lesson,quiz,jobs,allowed,manages,member,group,act};
}
