'use strict';
const teacherAreas=[
 {label:'課程與教學',pages:[['總覽','授課總覽'],['課程管理','課程管理'],['教學工坊','教學工坊']],extra:['建立課程']},
 {label:'成績與批改',pages:[['成績簿','成績簿'],['作業批改','繳交紀錄']]},
 {label:'AI 教材中心',pages:[['AI 知識庫','AI 知識庫'],['短片工作室','短片工作室']]},
 {label:'班級社群',pages:[['班級社群','班級社群']]}];
const adminAreas=[{label:'AI 使用量',pages:[['AI 設定與用量','AI 使用量']]},{label:'使用者與服務',pages:[['使用者與服務','帳號與權限'],['問題回報','服務回報']]}];
const staffAreas=role=>role==='admin'?adminAreas:teacherAreas;
const areaFor=(role,page)=>staffAreas(role).find(a=>a.pages.some(([key])=>key===page)||a.extra?.includes(page));
function staffNav(role){
 return staffAreas(role).map(a=>button(a.label,'nav',a.pages[0][0],areaFor(role,section)===a?'on':'')).join('');
}
function staffPanel(html){
 const area=areaFor(home.user.role,section);
 if(!area)return html;
 const container=document.createElement('div');container.innerHTML=html;
 const oldHeading=container.querySelector('.heading'),choice=oldHeading?.querySelector('label');
 if(oldHeading)oldHeading.remove();
 const label=area.pages.find(p=>p[0]===section)?.[1]||section;
 const nav=area.pages.length>1?'<div class="staffTabs" aria-label="'+E(area.label)+'">'+area.pages.map(([route,title])=>button(title,'nav',route,route===section?'primary':'')).join('')+'</div>':'';
 const sub=section==='AI 設定與用量'?new Date().toLocaleDateString('zh-TW',{timeZone:'Asia/Taipei'}):section==='總覽'?home.courses.length+' 門授課課程':label!==area.label?label:'';
 return '<div class="staffHead"><div><small>'+L(home.user.role)+'工作區</small><h1>'+area.label+'</h1>'+(sub?'<p>'+E(sub)+'</p>':'')+'</div>'+(choice?.outerHTML||'')+'</div>'+nav+container.innerHTML;
}
function teacherOverview(){
 return '<div class="between staffListHead"><h2>我的授課</h2>'+button('建立課程','newCourse','','primary')+'</div><div class="staffCourses">'+home.courses.map(k=>'<section class="card"><div class="between"><h3>'+E(k.title)+'</h3>'+tag(L(k.stage))+'</div><p>'+E(k.description)+'</p><small>'+k.roster+' 位學生　·　'+k.videos+' 支教材</small><div class="actions">'+button('管理課程','openCourse',k.id,'soft')+button('開啟教學工坊','courseWorkshop',k.id)+'</div></section>').join('')+'</div>'+(!home.courses.length?empty('建立第一門課後，就能安排教材與測驗。'):'');
}

