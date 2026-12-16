'use strict';
const PlayLab = (() => {
  const courses = {
    bookmark: ['事件積木', '收藏按鈕', '把「點擊按鈕、翻轉收藏、更新畫面」接成流程，讓同一顆按鈕能收藏，也能取消。'],
    stockgate: ['條件積木', '最後兩張票', '票亭只剩兩張票。組裝購票流程，讓第三次點擊停在售罄。'],
    gridwall: ['排版實驗', '色票卡片牆', '把卡片下限設為 120、間距設為 12，找出剛好放得下三欄的最小寬度。'],
    easerace: ['緩動實驗', '等時賽跑', '讓下方選手先衝出去，再慢慢靠站。把時長調到至少一秒，播放比較兩條軌道。'],
    keybounce: ['影格實驗', '前半拍的彈跳', '把最高點安排在 30%，高度設為 80 像素，再把時間游標移到最高點觀察。'],
    readmeter: ['捲動實驗', '讀到哪裡了', '替文章挑選正確的進度公式。實際捲到文章底端，讓進度條剛好走到 100%。']
  };
  const blocks = {
    bookmark: {event:'點擊按鈕',flip:'翻轉收藏',paint:'更新畫面',on:'固定為已收藏'},
    stockgate: {event:'點擊購票',guard:'售罄就停止',take:'扣掉一張',extra:'加回一張'}
  };
  const button=(id,text)=>'<button type="button" data-do="'+id+'">'+text+'</button>';
  function entry(id) {
    return LessonLab.has(id)?'<button type="button" class="plLaunch" data-playlab="'+id+'">預覽實驗 · '+LessonLab.title(id)+'</button>':Object.hasOwn(courses,id) ? '<button type="button" class="plLaunch" data-playlab="'+id+'">進入互動實驗 · '+courses[id][1]+'</button>' : '';
  }
  const has=id=>Object.hasOwn(courses,id)||LessonLab.has(id);
  const originalTitle=document.title;
  let mounted=null;
  function requested() {
    const parts=location.hash.match(/^#classroom\/([a-zA-Z0-9_-]+)\/([a-zA-Z0-9_-]+)$/);
    return parts && has(parts[2]) ? {course:parts[1],video:parts[2]} : null;
  }
  function setRoute(course,video,title) {
    document.title=title ? title+' · focus flow test version' : originalTitle;
    if (!video && !requested())return;
    const hash=video?'#classroom/'+course+'/'+video:'';
    if(location.hash!==hash){
      try{history.pushState(null,'',hash||location.href.split('#')[0])}
      catch(error){if(error.name!=='SecurityError')throw error}
    }
  }
  function release() {
    if(!mounted)return;
    mounted.dispose();mounted=null;
  }
  function mount(host,id,actor) {
    if(!host||!has(id)||!actor){release();return}
    if(mounted && mounted.id===id && mounted.actor===actor){
      if(mounted.panel.parentNode!==host)host.replaceChildren(mounted.panel);
      return;
    }
    release();
    mounted=open(id,actor,host);
  }
  function open(id,actor,host=null) {
    if(actor && LessonLab.has(id) && !document.querySelector('dialog.plDialog'))return LessonLab.open(id,actor,host);
    if (!courses[id] || !actor || document.querySelector('dialog.plDialog')) return;
    const [type,title,goal]=courses[id];
    const key='focusflow.playlab.v20.'+actor+'.'+id;
    const defaults={chain:[],width:320,min:140,gap:8,curve:'linear',duration:800,peak:60,height:50,point:0,formula:'full',done:false};
    let s={...defaults};
    try {
      const saved=JSON.parse(localStorage.getItem(key));
      if(saved && typeof saved==='object') {
        if(blocks[id] && Array.isArray(saved.chain)) s.chain=[...new Set(saved.chain.filter(k=>Object.hasOwn(blocks[id],k)))].slice(0,3);
        for(const [k,lo,hi] of [['width',240,620],['min',80,170],['gap',0,24],['duration',400,2200],['peak',10,90],['height',20,100],['point',0,100]])
          if(Number.isInteger(saved[k])&&saved[k]>=lo&&saved[k]<=hi)s[k]=saved[k];
        if(['ease-in','ease-out','linear','ease-in-out'].includes(saved.curve))s.curve=saved.curve;
        if(['full','visible','travel'].includes(saved.formula))s.formula=saved.formula;
        s.done=saved.done===true;
      }
    } catch {}
    let bookmark=false,stock=2,display=false,actions=[],played=false,scrolled=false,drag=null,observer,animations=[],frame;
    const dialog=document.createElement(host?'section':'dialog');dialog.className=host?'plDialog plInline':'plDialog';
    dialog.setAttribute('aria-labelledby','plTitle');
    dialog.innerHTML='<header class="plHead"><div><small>'+(host?'互動實驗 · ':'')+type+'</small><h2 id="plTitle">'+title+'</h2></div>'+ (host?'':button('close','關閉實驗')) +'</header><p class="plGoal">'+goal+'</p><div class="plGrid"><section class="plControls" aria-label="操作面板"></section><section class="plStage" aria-label="即時預覽"></section></div><section class="plFoot"><div>'+button('check','驗證挑戰')+button('reset','重設實驗')+' <span class="plMark"></span></div><p role="status" class="plMsg"></p><details><summary>看底層是怎麼做的</summary><pre></pre></details></section>';
    (host||document.body).append(dialog);
    const q=sel=>dialog.querySelector(sel), controls=q('.plControls'),stage=q('.plStage'),msg=q('.plMsg'),code=q('pre');
    function persist(){try{localStorage.setItem(key,JSON.stringify(s))}catch{msg.textContent='本次實驗可以繼續，本機無法保存進度。'}}
    function mark(){q('.plMark').textContent=s.done?'已完成挑戰':''}
    function hint(text){msg.textContent=text}
    function range(k,label,min,max,step=1){return '<label class="plRange">'+label+' <output data-value="'+k+'">'+s[k]+'</output><input aria-label="'+label+'" type="range" data-key="'+k+'" min="'+min+'" max="'+max+'" step="'+step+'" value="'+s[k]+'"></label>'}
    function choices(k,label,pairs){return '<label>'+label+'<select data-key="'+k+'">'+pairs.map(([v,t])=>'<option value="'+v+'" '+(s[k]===v?'selected':'')+'>'+t+'</option>').join('')+'</select></label>'}
    function clearRun(){bookmark=false;display=false;stock=2;actions=[];played=false;scrolled=false}
    function cancel(){for(const a of animations)a.cancel();animations=[];cancelAnimationFrame(frame)}
    function clearAll(){cancel();observer?.disconnect();observer=null}
    function makeBlocks(){
      const names=blocks[id];
      controls.innerHTML='<h3>積木盒</h3><p>拖到流程空位，或按積木依序加入。</p><div class="plPalette">'+Object.entries(names).map(([k,v])=>'<button draggable="true" data-piece="'+k+'">'+v+'</button>').join('')+'</div><h3>執行順序</h3><ol class="plChain">'+[0,1,2].map(i=>{const k=s.chain[i];return '<li data-slot="'+i+'">'+(k?'<b draggable="true" data-move="'+i+'">'+names[k]+'</b><div>'+(i?button('left-'+i,'往前'):'')+button('del-'+i,'移除')+'</div>':'<span>放入積木</span>')+'</li>'}).join('')+'</ol>';
      stage.innerHTML='<small>網頁預覽</small><div class="plTicket"><span>'+ (id==='bookmark'?'我的口袋展覽':'週末設計展')+'</span><h3>'+ (id==='bookmark'?'字體的日常':'午後場入場券')+'</h3><p class="plState"></p>'+button('trigger',id==='bookmark'?'收藏':'購買一張')+'</div><small>最近三次操作</small><p class="plLog"></p>';
      showBlocks();
    }
    function showBlocks(){
      q('.plState').textContent=id==='bookmark'?(display?'已加入收藏':'尚未收藏'):'剩餘票數　'+stock;
      if(id==='bookmark'){const b=q('[data-do="trigger"]');b.textContent=display?'取消收藏':'收藏';b.setAttribute('aria-pressed',String(display))}
      q('.plLog').textContent=actions.length?actions.slice(-3).join(' → '):'等待你操作預覽';
      const lines={flip:'saved = !saved;',paint:'render(saved);',on:'saved = true;',guard:'if (stock <= 0) return;',take:'stock -= 1;',extra:'stock += 1;'};
      code.textContent=(s.chain[0]==='event'?'button.addEventListener("click", () => {':'// 尚未接上點擊事件')+'\n'+s.chain.filter(k=>k!=='event').map(k=>'  '+lines[k]).join('\n')+(s.chain[0]==='event'?'\n});':'');
    }
    function place(k,to){
      if(!Object.hasOwn(blocks[id],k))return;
      let next=s.chain.filter(x=>x!==k);
      if(next.length===3){hint('流程已有三塊，先移除其中一塊再試。');return}
      next.splice(Math.min(to,next.length),0,k);s.chain=next;clearRun();persist();makeBlocks();hint('流程已更新，可以測試預覽。');
    }
    function fire(){
      if(s.chain[0]!=='event'){hint('點擊還沒有接到流程，把事件放在第一格。');return}
      for(const k of s.chain.slice(1)){
        if(k==='guard'&&stock<=0)break;
        if(k==='flip')bookmark=!bookmark;
        if(k==='paint')display=bookmark;
        if(k==='on')bookmark=true;
        if(k==='take')stock--;if(k==='extra')stock++;
      }
      actions.push(id==='bookmark'?(display?'已收藏':'未收藏'):stock);showBlocks();
    }
    function grid(){
      controls.innerHTML=range('width','容器寬度（px）',240,620)+range('min','卡片下限（px）',80,170)+range('gap','間距（px）',0,24);
      stage.innerHTML='<small>響應式色票牆</small><div class="plScale"><div class="plWall">'+['鼠尾草','蜜桃','丁香','海鹽','琥珀','莓果'].map((n,i)=>'<b style="--sw:'+['#b5ccaa','#eab19d','#c5b8e0','#96c5c7','#e8c575','#dba7b8'][i]+'">'+n+'</b>').join('')+'</div></div><p class="plRead"></p>';
      const wrap=q('.plScale'),wall=q('.plWall');
      function fit(){const f=Math.min(1,wrap.clientWidth/s.width);wall.style.transform='scale('+f+')';wrap.style.height=Math.ceil(wall.offsetHeight*f)+'px'}
      observer=new ResizeObserver(fit);observer.observe(wrap);
      return ()=>{wall.style.width=s.width+'px';wall.style.gap=s.gap+'px';wall.style.gridTemplateColumns='repeat(auto-fit,minmax('+s.min+'px,1fr))';fit();q('.plRead').textContent=s.width+' px · '+getComputedStyle(wall).gridTemplateColumns.split(' ').length+' 欄';code.textContent='display: grid;\ngrid-template-columns: '+wall.style.gridTemplateColumns+';\ngap: '+s.gap+'px;'};
    }
    function race(){
      controls.innerHTML=choices('curve','挑選速度曲線',[['linear','linear · 等速'],['ease-in','ease-in · 慢起步'],['ease-out','ease-out · 慢收尾'],['ease-in-out','ease-in-out · 兩端慢']])+range('duration','播放時間（毫秒）',400,2200,100)+button('play','發車比較');
      stage.innerHTML='<small>同起點 · 同終點</small>'+['等速參考','你的曲線'].map((t,i)=>'<p>'+t+'</p><div class="plLane"><b class="plCar c'+i+'"></b></div>').join('')+'<p class="plRead"></p>';
      return ()=>{q('.plRead').textContent=s.curve+' · '+s.duration+' ms';code.textContent='car.animate([{transform:"translateX(0)"},\n  {transform:"translateX("+distance+"px)"}],\n  {duration:'+s.duration+', easing:"'+s.curve+'", fill:"forwards"});'};
    }
    function bounce(){
      controls.innerHTML=range('peak','最高點時間（%）',10,90,5)+range('height','彈跳高度（px）',20,100,5)+range('point','時間游標（%）',0,100)+button('play','播放彈跳');
      stage.innerHTML='<small>逐格動畫台</small><div class="plCourt"><i></i></div><p class="plRead"></p>';
      return ()=>{const h=Math.round(s.height*(s.point<=s.peak?s.point/s.peak:(100-s.point)/(100-s.peak)));q('.plCourt i').style.transform='translateY(-'+h+'px)';q('.plRead').textContent='時間 '+s.point+'% · 離地 '+h+' px';code.textContent='ball.animate([\n  {transform:"translateY(0)"},\n  {offset:'+s.peak/100+', transform:"translateY(-'+s.height+'px)"},\n  {transform:"translateY(0)"}\n], {duration:1200, easing:"linear"});'};
    }
    function meter(){
      controls.innerHTML=choices('formula','用哪段距離當分母？',[['full','整篇文章高度'],['visible','目前視窗高度'],['travel','全文高度 − 可視高度']])+'<p>用滑鼠、手指或方向鍵，在右側文章裡往下捲。</p>'+button('bottom','跳到文末測試');
      stage.innerHTML='<small>閱讀預覽</small><div class="plBar"><i></i></div><div class="plArticle" tabindex="0" aria-label="可捲動文章">'+[['把網站當成一本雜誌','標題提供閱讀入口，留白幫助視線停下來。'],['建立節奏','把段落分成幾個短章節，在主題轉換時留下空間。'],['畫面會移動','捲動時，文章頂端離開視窗，可視範圍也跟著改變。'],['留一個結尾','進度條抵達終點的時候，最後一行仍在視窗內。']].map(([t,p])=>'<h3>'+t+'</h3><p>'+p+'</p>').join('')+'</div><p class="plRead"></p>';
      const a=q('.plArticle');
      const update=()=>{const travel=a.scrollHeight-a.clientHeight;const den=s.formula==='travel'?travel:s.formula==='full'?a.scrollHeight:a.clientHeight;const ratio=den?a.scrollTop/den:1;const pct=Math.round(ratio*100);q('.plBar i').style.transform='scaleX('+Math.min(1,ratio)+')';q('.plRead').textContent='捲動 '+Math.round(a.scrollTop)+' px · 計算結果 '+pct+'%';code.textContent='const distance = '+({full:'article.scrollHeight',visible:'article.clientHeight',travel:'article.scrollHeight - article.clientHeight'})[s.formula]+';\nconst ratio = distance ? article.scrollTop / distance : 1;\nbar.style.transform = "scaleX("+Math.min(1,ratio)+")";';scrolled=travel>0&&Math.abs(a.scrollTop-travel)<2;};
      a.onscroll=update;return update;
    }
    let refresh;
    function draw(){clearAll();if(blocks[id]){makeBlocks();refresh=()=>{}}else{refresh=({gridwall:grid,easerace:race,keybounce:bounce,readmeter:meter})[id]();refresh()}mark()}
    function play(){
      cancel();
      if(id==='easerace'){
        const cars=stage.querySelectorAll('.plCar');cars.forEach((el,i)=>{const dx=el.parentNode.clientWidth-el.offsetWidth;animations.push(el.animate([{transform:'translateX(0px)'},{transform:'translateX('+dx+'px)'}],{duration:s.duration,easing:i?s.curve:'linear',fill:'forwards'}))});
        played=true;hint('比較起步與抵達前的速度。');
      }else{
        const start=performance.now();
        function tick(now){s.point=Math.min(100,Math.round((now-start)/12));q('[data-key="point"]').value=s.point;q('[data-value="point"]').textContent=s.point;refresh();if(s.point<100)frame=requestAnimationFrame(tick);else persist()}
        frame=requestAnimationFrame(tick);
      }
    }
    function check(){
      const tests={
        bookmark:()=>[s.chain.join()==='event,flip,paint'&&actions.includes('已收藏')&&actions.includes('未收藏'),'試著點兩次；翻轉狀態之後，記得更新畫面。'],
        stockgate:()=>[s.chain.join()==='event,guard,take'&&actions.length>=3&&stock===0,'從兩張票連買三次，應得到 1 → 0 → 0。'],
        gridwall:()=>[s.width===384&&s.min===120&&s.gap===12,'三張卡片加上兩道間距。把容器調到剛好，不多一個像素。'],
        easerace:()=>[s.curve==='ease-out'&&s.duration>=1000&&played,'選慢收尾的曲線，設好時間後再發車比較。'],
        keybounce:()=>[s.peak===30&&s.height===80&&s.point===30,'讓最高點與時間游標都停在 30%，高度是 80。'],
        readmeter:()=>[s.formula==='travel'&&scrolled,'確認分母只算能捲動的路程，然後到文末檢查。']
      };
      const [ok,feedback]=tests[id]();if(ok){s.done=true;persist();mark()}hint(ok?'挑戰完成！可以繼續改參數，觀察另一種結果。':feedback);
    }
    dialog.addEventListener('click',e=>{
      const b=e.target.closest('button');if(!b)return;
      if(b.dataset.piece){place(b.dataset.piece,s.chain.length);return}
      const a=b.dataset.do;if(!a)return;
      if(a==='close')dialog.close();
      if(a==='check')check();
      if(a==='trigger')fire();
      if(a==='play')play();
      if(a==='bottom'){const el=q('.plArticle');el.scrollTop=el.scrollHeight;refresh()}
      if(a==='reset'){s={...defaults,chain:[],done:s.done};clearRun();draw();persist();hint('實驗已回到起點。')}
      if(a.startsWith('left-')){const i=Number(a.slice(5));place(s.chain[i],i-1)}
      if(a.startsWith('del-')){s.chain.splice(Number(a.slice(4)),1);clearRun();makeBlocks();persist();hint('已移除積木。')}
    });
    dialog.addEventListener('input',e=>{const k=e.target.dataset.key;if(!k)return;cancel();played=false;s[k]=e.target.type==='range'?Number(e.target.value):e.target.value;const output=q('[data-value="'+k+'"]');if(output)output.textContent=s[k];refresh();hint('');persist()});
    dialog.addEventListener('dragstart',e=>{const el=e.target.closest('[data-piece],[data-move]');if(!el)return;drag=el.dataset.piece||s.chain[Number(el.dataset.move)];e.dataTransfer.setData('text/plain',drag);e.dataTransfer.effectAllowed='move'});
    dialog.addEventListener('dragover',e=>{if(drag&&e.target.closest('[data-slot]'))e.preventDefault()});
    dialog.addEventListener('drop',e=>{const slot=e.target.closest('[data-slot]');if(!slot||!drag)return;e.preventDefault();place(drag,Number(slot.dataset.slot));drag=null});
    dialog.addEventListener('dragend',()=>{drag=null});
    const dispose=()=>{clearAll();dialog.remove()};
    if(!host){dialog.addEventListener('close',dispose,{once:true});dialog.showModal()}
    draw();return {id,actor,panel:dialog,dispose};

  }
  return {entry,open,has,mount,release,requested,setRoute};
})();
