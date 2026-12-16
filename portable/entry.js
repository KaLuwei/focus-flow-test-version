globalThis.ffLoginIntroSource=bundle.intro;
globalThis.ffLoginIntroPoster=bundle.introCover;
globalThis.ffStudentTourSource=bundle.studentGuide;
globalThis.ffStudentTourPoster=bundle.studentCover;
globalThis.ffTourSource=bundle.guide;
globalThis.ffTourPoster=bundle.cover;
let quizFeedback='',hintStep=0;
function portableQuiz(){
 const wrap=$('localQuiz');if(!wrap)return;wrap.replaceChildren();
 const q=quiz19(idx),r=rows[idx];if(!q||!r)return;
 add(wrap,'h2',teacher?'本機作答紀錄':'章節測驗');add(wrap,'p',q.q);
 if(!teacher){const select=document.createElement('select');select.setAttribute('aria-label','測驗答案');select.append(new Option('請選答案',''));q.options.forEach((x,i)=>select.append(new Option(x,i)));wrap.append(select);
 const actions=add(wrap,'div','','pillGroup');btn(actions,'送出答案',()=>{if(select.value===''){out.textContent='請先選擇答案。';return}const pass=+select.value===q.correct;r.answers=Array.isArray(r.answers)?r.answers:[];r.answers.push({pass,date:Date.now()});quizFeedback=(pass?'答對了。':'已加入本機錯題簿。')+q.hint;persist();portableQuiz()});
 btn(actions,'分層提示',()=>{hintStep=hintStep%3+1;out.textContent='提示 '+hintStep+' / 3　'+[q.title,q.hint,q.example][hintStep-1]});btn(actions,'回看教材 '+fmt(q.start),()=>jump(q.start));}
 const out=add(wrap,'p',quizFeedback,'feedback');out.setAttribute('role','status');
 const a=Array.isArray(r.answers)?r.answers:[];add(wrap,'small',a.length?'作答 '+a.length+' 次 · 首次'+(a[0].pass?'答對':'待複習')+' · 最近'+(a.at(-1).pass?'答對':'待複習'):'尚無作答紀錄');
 const missed=rows.map((r,i)=>r.answers?.length&&!r.answers.at(-1).pass?i:-1).filter(i=>i>=0&&mine18(lessons[i].course));if(missed.length){const d=add(wrap,'details','');add(d,'summary','本機錯題簿（'+missed.length+'）');missed.forEach(i=>btn(d,lessons[i].title,()=>detail18(i,'quiz')))}
}
$('readCue').onclick=()=>{if(!('speechSynthesis'in window)){$('error').textContent='此瀏覽器未提供語音朗讀。';return}movie.pause();speechSynthesis.cancel();const cue=lessons[idx].sections[Math.min(2,Math.floor(movie.currentTime/8))];const u=new SpeechSynthesisUtterance(cue[2]);u.lang='zh-TW';speechSynthesis.speak(u)};

