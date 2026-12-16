'use strict';
const LessonLab = (() => {
  const lessons=Object.create(null);
  const option=(label,items)=>({label,items});
  const slider=(label,min,max,value,step=1)=>({label,min,max,value,step});
  const textField=(label,value='')=>({label,value,kind:'text'});
  const esc=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const act=(key,label,attr='')=>'<button type="button" data-demo="'+key+'" '+attr+'>'+label+'</button>';
  const cards=['春日誌','色彩集','鉛字社','字間','山與海','城市誌'];
  const tiles=(n=6)=>cards.slice(0,n).map((x,i)=>'<b class="tile t'+i+'">'+x+'</b>').join('');
  const scene=(html,readout,code)=>({html,readout,code});
  function lesson(id,title,goal,fields,view,pass,hint,action){
    lessons[id]={title,goal,fields,view,pass,hint,action};
  }
  lesson('semantic','畫出首頁地標','為導覽和內容選標籤，再用「跳到主內容」測試。',
    {nav:option('導覽區標籤',['div','nav','aside']),main:option('內容區標籤',['div','main','section'])},
    (s,t)=>scene('<'+s.nav+' class="band">首頁　／　作品　／　聯絡</'+s.nav+'><'+s.main+' class="paper" tabindex="-1"><strong>本週選件</strong><p>一本談城市字體的手工誌。</p></'+s.main+'>'+act('jump','跳到主內容'),
      '頁面地標：'+([s.nav==='nav'?'導覽':null,s.main==='main'?'主要內容':null].filter(Boolean).join('、')||'尚未標記')+(t.note?' · '+t.note:''),
      '<'+s.nav+'>…</'+s.nav+'>\n<'+s.main+' id="content" tabindex="-1">…</'+s.main+'>'),
    (s,t)=>s.nav==='nav'&&s.main==='main'&&t.jumped,'請把導覽設成 nav、主要內容設成 main，再測試跳轉。',
    (a,s,t)=>{if(a==='jump'){t.jumped=s.main==='main';t.note=t.jumped?'焦點已移到主要內容':'找不到 main 地標';return t.jumped?'main':null}});
  lesson('forms','表單送出測試台','讓空白和錯誤格式都無法送出，再送出一個有效的示範地址。',
    {type:option('欄位格式',['text','email']),required:option('必填設定',['選填','必填']),value:textField('測試用地址','hello')},
    (s,t)=>scene('<div class="paper"><label>電子郵件<input readonly aria-label="測試內容" type="'+s.type+'" '+(s.required==='必填'?'required':'')+' value="'+esc(s.value)+'"></label>'+act('send','試送表單')+'</div>',
      t.note||'可用 hello、空白或 studio@example.com 比較結果。','<input type="'+s.type+'" '+(s.required==='必填'?'required':'')+'>'),
    (s,t)=>s.type==='email'&&s.required==='必填'&&t.ok,'請選 email 和必填，輸入有效的示範地址，再試送。',
    (a,s,t)=>{if(a==='send'){const input=document.createElement('input');input.type=s.type;input.required=s.required==='必填';input.value=s.value;t.ok=input.checkValidity();t.note=t.ok?'通過瀏覽器檢查，模擬送出成功。':input.validity.valueMissing?'缺少必填資料。':'格式有誤，請補上完整地址。'}});
  lesson('box','卡片寬度量尺','在有 20px 內距的情況下，讓卡片外框仍剛好填滿容器。',
    {model:option('尺寸計算',['content-box','border-box']),padding:slider('內距（px）',0,32,8,2)},
    s=>scene('<div class="ruler"><div style="box-sizing:'+s.model+';width:100%;border:2px solid #397266;padding:'+s.padding+'px;background:#c5ded0">作品封面</div></div>',
      s.model==='border-box'?'外框正好填滿容器。':'外框超出容器 '+(s.padding*2+4)+' px。','width: 100%;\nbox-sizing: '+s.model+';\npadding: '+s.padding+'px;\nborder: 2px solid;'),
    s=>s.model==='border-box'&&s.padding===20,'改用 border-box，並將左右內距設成 20px。');
  const colors={松綠:'#266352',磚紅:'#994635',靛藍:'#3d5091'};
  lesson('tokens','一鍵換品牌色','把品牌改為靛藍，同時讓限量商品維持磚紅。',
    {brand:option('全站品牌色',Object.keys(colors)),special:option('限量卡片',['跟隨品牌','覆寫為磚紅'])},
    s=>scene('<div style="--brand:'+colors[s.brand]+'"><div class="brand">山海選物</div><div class="pair"><b class="brand">標準系列</b><b class="brand" style="'+(s.special==='跟隨品牌'?'':'--brand:#994635')+'">限量系列</b></div></div>',
      '標準系列使用'+s.brand+'；限量系列使用'+(s.special==='跟隨品牌'?s.brand:'磚紅')+'。',
      ':root { --brand: '+colors[s.brand]+'; }\n.card { background: var(--brand); }'+(s.special==='跟隨品牌'?'':'\n.limited { --brand: #994635; }')),
    s=>s.brand==='靛藍'&&s.special==='覆寫為磚紅','先改全站品牌色，再替限量卡片覆寫同一個變數。');
  lesson('flex','排一列展場導覽','讓三個導覽標籤分散到左右兩端，並在高度不同的列裡垂直置中。',
    {justify:option('主軸分布',['flex-start','center','space-between']),align:option('交叉軸對齊',['flex-start','center','flex-end'])},
    s=>scene('<div class="rail" style="display:flex;justify-content:'+s.justify+';align-items:'+s.align+'"><b>展覽</b><b style="padding-block:14px">工作坊</b><b>關於</b></div>',
      '主軸 '+s.justify+' · 交叉軸 '+s.align,'display: flex;\njustify-content: '+s.justify+';\nalign-items: '+s.align+';'),
    s=>s.justify==='space-between'&&s.align==='center','主軸分配剩餘空間，交叉軸使用 center。');
  lesson('grid','作品展牆排版台','把六張海報排成三欄兩列，每張之間留下 12px。',
    {columns:slider('欄數',1,4,2),gap:slider('間距（px）',0,24,4,2)},
    s=>scene('<div style="display:grid;grid-template-columns:repeat('+s.columns+',1fr);gap:'+s.gap+'px">'+tiles()+'</div>',
      s.columns+' 欄 × '+Math.ceil(6/s.columns)+' 列','display: grid;\ngrid-template-columns: repeat('+s.columns+', 1fr);\ngap: '+s.gap+'px;'),
    s=>s.columns===3&&s.gap===12,'六張卡片排成三欄時會有兩列，間距設為 12。');
  lesson('breakpoint','跨越版面斷點','把斷點設為 600px，先試窄於斷點的畫面，再加寬到兩欄。',
    {width:slider('模擬視窗（px）',320,900,420,20),cut:slider('斷點（px）',400,800,640,20)},
    (s,t)=>{const wide=s.width>=s.cut;if(s.cut===600){if(wide)t.wide=true;else t.narrow=true}
      return scene('<div style="width:'+Math.round(s.width/900*100)+'%;min-width:100px;border:2px solid #315d59;padding:5px"><div class="band">視窗</div><div style="display:grid;grid-template-columns:repeat('+(wide?2:1)+',1fr);gap:3px">'+tiles(4)+'</div></div>',
        '模擬 '+s.width+' px · '+(wide?'雙欄':'單欄'),'.cards { display: grid; }\n@media (min-width: '+s.cut+'px) {\n  .cards { grid-template-columns: 1fr 1fr; }\n}')},
    (s,t)=>s.cut===600&&t.narrow&&t.wide,'斷點固定在 600，再把視窗從斷點以下拉到以上。');
  // Draw an image with a recognisable subject and frame markers for cropping.
  function sampleImage(){
    const canvas=document.createElement('canvas');canvas.width=320;canvas.height=160;
    const g=canvas.getContext('2d');g.fillStyle='#e6bda0';g.fillRect(0,0,320,160);
    g.fillStyle='#ffe190';g.beginPath();g.arc(254,45,26,0,2*Math.PI);g.fill();
    for(const [x,y,c] of [[-30,62,'#789c91'],[55,45,'#365f64'],[148,88,'#48816a']]){
      g.fillStyle=c;g.beginPath();g.moveTo(x,160);g.lineTo(x+90,y);g.lineTo(x+205,160);g.fill()}
    return canvas.toDataURL();
  }
  let landscape;
  const photo=()=>landscape||(landscape=sampleImage());
  lesson('responsiveimg','圖片取景框','用方形框填滿照片，再把焦點移到右側，讓右上角的太陽進入畫面。',
    {fit:option('圖片適應',['contain','cover','fill']),position:option('取景焦點',['left','center','right'])},
    s=>scene('<img alt="遠山與右上方的太陽" style="display:block;width:136px;height:136px;margin:auto;background:#f1ead5;object-fit:'+s.fit+';object-position:'+s.position+'" src="'+photo()+'">',
      ({contain:'保留全圖，可能留白。',cover:'維持比例填滿方框，多出的部分會被裁掉。',fill:'填滿方框，長寬比例隨框改變。'})[s.fit],
      'object-fit: '+s.fit+';\nobject-position: '+s.position+';'),
    s=>s.fit==='cover'&&s.position==='right','選 cover，再將焦點靠右，觀察太陽的位置。');
  lesson('typeface','編排一段展覽短文','做出清楚的標題與內文層級，給內文至少 1.6 倍行距，並把行長限制在 18 字以內。',
    {size:slider('標題字級（px）',16,36,18,2),leading:slider('行距（倍）',1,2,1.2,0.1),measure:slider('每行字數上限',10,26,24)},
    s=>scene('<article class="paper"><strong style="font-size:'+s.size+'px">沿著山線散步</strong><p style="font-size:16px;line-height:'+s.leading+';max-width:'+s.measure+'em">從車站出發，沿著舊街散步。沿途的招牌、磁磚與門牌，藏著每一代居民留下的字體風景。</p></article>',
      '標題 '+s.size+' px／內文 16 px','h2 { font-size: '+s.size+'px; }\np { line-height: '+s.leading+'; max-width: '+s.measure+'em; }'),
    s=>s.size>=24&&s.leading>=1.6&&s.measure<=18,'試試至少 24px 的標題、1.6 倍行距，以及較短的行長。');
  lesson('hierarchy','找出主要操作','設計活動報名卡：讓「立即報名」突出、「稍後再看」保持次要，再試按主要操作。',
    {primary:option('實心按鈕',['兩者相同','立即報名','稍後再看'])},
    (s,t)=>scene('<div class="paper"><strong>週六版畫體驗</strong><p>準備完成後，選擇下一步。</p><div class="pair">'+['立即報名','稍後再看'].map((n,i)=>act(i?'later':'join',n,'class="'+(s.primary===n?'solid':'quiet')+'"')).join('')+'</div></div>',
      t.note||'試著只看一眼，再按下最明顯的操作。','主操作：'+s.primary+'\n.primary { background: #27594f; color: white; }'),
    (s,t)=>s.primary==='立即報名'&&t.join,'把實心樣式給報名，再按一次立即報名。',
    (a,s,t)=>{t.join=a==='join'&&s.primary==='立即報名';t.note=a==='join'?'已進入模擬報名流程。':'活動已留待稍後查看。'});
  lesson('events','測試展開選單','接上點擊事件並同步展開狀態，再用同一顆按鈕打開、收回選單。',
    {listener:option('事件監聽',['未接上','click']),sync:option('aria-expanded',['固定 false','跟著選單'])},
    (s,t)=>scene(act('toggle','展場選單','aria-expanded="'+(s.sync==='跟著選單'&&!!t.open)+'"')+(t.open?'<div class="band">展覽時間　／　入場須知</div>':''),
      '畫面：'+(t.open?'展開':'收合')+' · aria-expanded='+String(s.sync==='跟著選單'&&!!t.open),
      s.listener==='click'?'button.onclick = () => {\n  menu.hidden = !menu.hidden;'+(s.sync==='跟著選單'?'\n  button.setAttribute("aria-expanded", !menu.hidden);':'')+'\n};':'// 尚未註冊 click 事件'),
    (s,t)=>s.listener==='click'&&s.sync==='跟著選單'&&t.cycled,'接上 click、同步狀態，再展開並收合一次。',
    (a,s,t)=>{if(s.listener==='click'){t.open=!t.open;if(t.open)t.seen=true;else if(t.seen&&s.sync==='跟著選單')t.cycled=true}});
  const works=['海報｜春光','網站｜山線','海報｜夜市','攝影｜港口'];
  lesson('filter','搜尋作品並處理零結果','搜尋「海報」找到兩件作品，再試一個不存在的名稱，顯示空結果提示。',
    {query:textField('搜尋作品'),empty:option('查無結果時',['留白','顯示提示'])},
    (s,t)=>{const matches=works.filter(x=>x.includes(s.query.trim()));if(s.query.trim()==='海報'&&matches.length===2)t.pair=true;
      return scene(matches.map(x=>'<div class="row">'+x+'</div>').join('')||(s.empty==='顯示提示'?'<div class="paper">沒有符合的作品，請換個關鍵字。</div>':'<div class="void"></div>'),
        '找到 '+matches.length+' 件作品','const matches = works.filter(name => name.includes(query.trim()));\n'+(s.empty==='顯示提示'?'if (!matches.length) showEmptyMessage();':''))},
    (s,t)=>t.pair&&s.query.trim()&&!works.some(x=>x.includes(s.query.trim()))&&s.empty==='顯示提示','先搜尋「海報」，再輸入清單沒有的詞，並開啟提示。');
  lesson('keyboard','用鍵盤領取入場券','選擇原生按鈕並打開焦點框，然後用 Tab 移到取票，再按 Enter 或空白鍵。',
    {element:option('取票元件',['一般文字','原生按鈕']),ring:option('鍵盤焦點框',['隱藏','顯示'])},
    (s,t)=>scene('<div class="paper"><p>先點「巡覽起點」，按 Tab 移到下一項。</p>'+act('start','巡覽起點')+' '+(s.element==='原生按鈕'?act('ticket','取票','class="'+(s.ring==='顯示'?'ring':'noring')+'"'):'<span class="faux">取票</span>')+'</div>',
      t.note||'等待鍵盤操作。',s.element==='原生按鈕'?'<button>取票</button>\nbutton:focus-visible { outline: '+(s.ring==='顯示'?'3px solid #a74d27':'none')+'; }':'<span>取票</span>'),
    (s,t)=>s.element==='原生按鈕'&&s.ring==='顯示'&&t.key,'使用原生按鈕與可見焦點，從巡覽起點按 Tab，再用鍵盤取票。',
    (a,s,t,event)=>{if(a==='start')return '[data-demo="start"]';if(a==='ticket'){t.key=event.detail===0;t.note=t.key?'已用鍵盤取票。':'已用指標取票，再試試鍵盤。';return '[data-demo="ticket"]'}});
  lesson('alttext','替三種圖片配上替代文字','切換三個情境，分別找出能表達內容、略過裝飾和傳達連結目的的替代文字。',
    {use:option('圖片用途',['內容照片','裝飾分隔','連結縮圖']),alt:option('替代文字',['圖片','暮色裡的遠山與夕陽','空字串','查看山線攝影集'])},
    (s,t)=>{const best={'內容照片':'暮色裡的遠山與夕陽','裝飾分隔':'空字串','連結縮圖':'查看山線攝影集'};
      if(s.alt===best[s.use])t[s.use]=true;const alt=s.alt==='空字串'?'':s.alt;
      return scene('<img src="'+photo()+'" alt="'+esc(alt)+'" style="width:100%;height:83px;object-fit:cover"><p class="row">文字替身：'+(alt||'（略過圖片）')+'</p>',
        '已配對 '+Object.keys(best).filter(k=>t[k]).length+'／3 種情境',(s.use==='連結縮圖'?'<a href="gallery.html">':'')+'<img src="mountains.jpg" alt="'+alt+'">'+(s.use==='連結縮圖'?'</a>':''))},
    (s,t)=>t['內容照片']&&t['裝飾分隔']&&t['連結縮圖'],'內容照片說明畫面；裝飾留空；連結要說出前往哪裡。');
  lesson('easing','按鈕懸浮試驗','設計 150～300ms 的小幅上浮，選 ease-out，按「試播」看看收尾。',
    {curve:option('緩動曲線',['linear','ease-in','ease-out']),time:slider('時長（ms）',100,800,400,50),lift:slider('上浮距離（px）',0,24,12,2)},
    s=>scene('<div class="demoFloor"><span class="badge" data-motion="lift">查看作品</span></div>'+act('play','試播'),
      s.lift+' px · '+s.time+' ms · '+s.curve,'button { transition: transform '+s.time+'ms '+s.curve+'; }\nbutton:hover { transform: translateY(-'+s.lift+'px); }'),
    (s,t)=>s.curve==='ease-out'&&s.time>=150&&s.time<=300&&s.lift>0&&s.lift<=6&&t.played,'試著使用 2～6px、150～300ms、ease-out，再播放。',
    (a,s,t)=>{t.played=true;return (root)=>root.querySelector('[data-motion]').animate([{transform:'translateY(0)'},{transform:'translateY(-'+s.lift+'px)'}],{duration:s.time,easing:s.curve,iterations:2,direction:'alternate'})});
  lesson('keyframes','設計兩種淡入體驗','在一般模式播放卡片淡入，再模擬使用者開啟「減少動態」，讓卡片直接出現。',
    {mode:option('使用者偏好',['一般','減少動態']),respect:option('網站行為',['一律播放','尊重偏好']),time:slider('動畫時間（ms）',200,1200,600,100)},
    s=>{const skip=s.mode==='減少動態'&&s.respect==='尊重偏好';return scene('<div class="demoFloor"><span class="badge" data-motion="fade">本日選件</span></div>'+act('play','播放入場'),
      skip?'現在會直接顯示卡片。':'現在會從透明淡入並小幅上移。',
      '@keyframes enter { from { opacity:0; transform:translateY(12px); } to { opacity:1; transform:none; } }\n.card { animation: enter '+s.time+'ms; }'+(s.respect==='尊重偏好'?'\n@media (prefers-reduced-motion: reduce) { .card { animation:none; } }':''))},
    (s,t)=>t.normal&&t.reduced&&s.respect==='尊重偏好','一般與減少動態兩種模式都要試播；在減少動態模式下使用尊重偏好。',
    (a,s,t)=>{if(s.mode==='減少動態'&&s.respect==='尊重偏好'){t.reduced=true;return}if(s.mode==='一般')t.normal=true;
      return root=>root.querySelector('[data-motion]').animate([{opacity:0,transform:'translateY(12px)'},{opacity:1,transform:'none'}],{duration:s.time})});
  lesson('tables','讓價目表在手機也讀得懂','標記欄位標題、將金額靠右，再在窄螢幕往右查看運費。',
    {header:option('第一列',['資料格 td','欄標題 th']),align:option('金額對齊',['left','right']),width:option('預覽尺寸',['桌機','手機'])},
    (s,t)=>{const h=s.header==='欄標題 th'?'th':'td';
      const row=(a,b,c,d)=>'<tr><td>'+a+'</td>'+[b,c,d].map(x=>'<td style="text-align:'+s.align+'">'+x+'</td>').join('')+'</tr>';
      return scene('<div class="scrollbox" tabindex="0" aria-label="價目表，可左右捲動" style="max-width:'+(s.width==='手機'?'150px':'100%')+'"><table><caption>設計刊物價目表</caption><thead><tr>'+['刊物','單價','數量','運費'].map(x=>'<'+h+(h==='th'?' scope="col"':'')+'>'+x+'</'+h+'>').join('')+'</tr></thead><tbody>'+row('季刊','280','2','60')+row('年鑑','1,200','1','80')+'</tbody></table></div>'+act('end','查看最右欄'),
        t.end?'最右欄是運費。':'試著改變閱讀寬度，再查看最右欄。','<'+h+(h==='th'?' scope="col"':'')+'>單價</'+h+'>\n.price { text-align: '+s.align+'; }\n.table-wrap { overflow-x:auto; }')},
    (s,t)=>s.header==='欄標題 th'&&s.align==='right'&&s.width==='手機'&&t.end,'將標題和數字對齊設定好，在手機尺寸查看最右欄。',
    (a,s,t)=>{if(s.width==='手機')t.end=true;return root=>{const el=root.querySelector('.scrollbox');el.scrollLeft=el.scrollWidth}});
  lesson('feedback','可以修正的表單回饋','先用錯誤地址送出，再依照提示修正，讓使用者收到明確的成功訊息。',
    {copy:option('回饋文案',['籠統','提供修正方式']),label:option('按鈕文字',['確定','訂閱電子報']),address:textField('輸入測試地址','hello')},
    (s,t)=>scene('<div class="paper"><strong>每週設計短箋</strong><p>'+esc(s.address||'尚未填入地址')+'</p>'+act('send',s.label)+'<p role="status">'+esc(t.note||'等待送出')+'</p></div>',
      '已完成：'+(t.bad?'錯誤回饋':'尚待測試錯誤')+'／'+(t.good?'成功回饋':'尚待測試成功'),
      '<button>'+s.label+'</button>\n<p role="status">…</p>'),
    (s,t)=>s.label==='訂閱電子報'&&s.copy==='提供修正方式'&&t.bad&&t.good,'用具體動作當按鈕名稱，先測錯誤地址，再用有效地址確認成功回饋。',
    (a,s,t)=>{const input=document.createElement('input');input.type='email';input.required=true;input.value=s.address;const ok=input.checkValidity();
      if(s.copy==='提供修正方式'){if(ok&&t.bad)t.good=true;else if(!ok)t.bad=true;t.note=ok?'訂閱成功，下期短箋將寄至 '+s.address:'請填寫完整地址，例如 name@example.com。'}else t.note=ok?'完成':'錯誤'});
  const tree=['首頁','設計選物','杯具','手作陶杯'];
  lesson('wayfinding','沿麵包屑找回杯具分類','排列清楚的層級、標出所在頁，再從商品頁按「杯具」回到分類。',
    {order:option('路徑方向',['由窄到廣','由廣到窄']),mark:option('目前頁面',['全部可點','標記所在頁'])},
    (s,t)=>{const index=t.index??3;let nodes=tree.slice(0,index+1);if(s.order==='由窄到廣')nodes.reverse();
      return scene('<nav aria-label="麵包屑">'+nodes.map(n=>s.mark==='標記所在頁'&&tree[index]===n?'<strong aria-current="page">'+n+'</strong>':act('go'+tree.indexOf(n),n)).join(' › ')+'</nav><div class="paper"><strong>'+tree[index]+'</strong></div>'+act('product','重回商品頁'),
        '目前位置：'+tree[index],'<nav aria-label="麵包屑">\n  '+nodes.map(n=>n===tree[index]&&s.mark==='標記所在頁'?'<span aria-current="page">'+n+'</span>':'<a href="/catalog/'+tree.indexOf(n)+'">'+n+'</a>').join('\n  ')+'\n</nav>')},
    (s,t)=>s.order==='由廣到窄'&&s.mark==='標記所在頁'&&t.back&&t.index===2,'從商品頁由廣到窄排列，標記所在頁，再按「杯具」。',
    (a,s,t)=>{const prev=t.index??3;t.index=a==='product'?3:Number(a.slice(2));t.back=prev===3&&t.index===2;});
  lesson('imgperf','等待圖片載入的版面','保留圖片空間，讓首屏載入主圖、延後下方圖集，再載入主圖看內文是否移位。',
    {reserve:option('圖片空間',['不預留','預留比例']),lazy:option('下方圖集',['立即載入','靠近時載入']),size:option('手機圖檔',['1200px','480px'])},
    (s,t)=>{const reserved=s.reserve==='預留比例',loaded=!!t.loaded;
      return scene('<div class="paper"><strong>旅行手記</strong><div style="height:'+(reserved||loaded?82:0)+'px;background:#d6e3d7;overflow:hidden">'+(loaded?'<img src="'+photo()+'" alt="山線日落" style="width:100%;height:82px;object-fit:cover">':'')+'</div><p>日落時，山線染上暖色。</p></div>'+act('load',loaded?'重新測試載入':'模擬主圖載入'),
        '模擬首屏請求 '+(s.lazy==='立即載入'?4:1)+' 張圖 · 主圖像素 '+(s.size==='480px'?'480 × 240（11.5 萬）':'1200 × 600（72 萬）')+(loaded?' · 內文位移 '+(reserved?0:82)+'px':' · 等待主圖'),
        '<img '+(reserved?'width="480" height="240" ':'')+'src="hero-'+s.size+'.jpg">'+'\n<img loading="'+(s.lazy==='立即載入'?'eager':'lazy')+'" src="gallery.jpg">')},
    (s,t)=>s.reserve==='預留比例'&&s.lazy==='靠近時載入'&&s.size==='480px'&&t.loaded,'先保留空間，使用手機圖檔並延後圖集，再測試主圖載入。',
    (a,s,t)=>{t.loaded=!t.loaded});
  const styles=':host{display:block;color:#193934;font:15px/1.6 system-ui,sans-serif;min-width:0}*{box-sizing:border-box}button,input{font:inherit}button{cursor:pointer;border:1px solid #97aba2;border-radius:6px;background:#fffaf2;color:#254a45;padding:6px 10px;margin:3px}button:focus-visible,[tabindex]:focus-visible{outline:3px solid #b25626;outline-offset:2px}.paper,.ruler,.rail,.scrollbox,.void,.demoFloor{background:#fffaf0;border:1px solid #bbcbbe;border-radius:8px;padding:12px;margin-block:8px}.void{height:56px}.band,.brand,.badge,.solid{display:block;padding:9px;background:#265950;color:white;border-radius:6px}.brand{background:var(--brand)}.pair{display:flex;flex-wrap:wrap;gap:5px;margin:6px 0}.rail{min-height:100px;padding:4px}.rail b,.tile,.faux{padding:6px;background:#d4e2ce;border-radius:5px}.tile{padding:10px 3px;text-align:center;min-width:0}.t1,.t4{background:#ecc8ae}.t2,.t5{background:#cac5dc}.row{padding:6px;border-bottom:1px solid #b0c4b8}.ruler{width:70%;padding:0;border:2px dashed #a1583e;margin:15px 0 15px 4px}.ruler div{overflow-wrap:anywhere}.quiet{background:transparent}.solid{display:inline-block}.noring:focus{outline:none}.ring:focus{outline:3px solid #b25626}.demoFloor{display:grid;place-items:center;height:110px}.badge{display:inline-block}.scrollbox{overflow:auto;padding:0}table{border-collapse:collapse;min-width:240px;width:100%}td,th{padding:5px 8px;border-bottom:1px solid #bfcdc3;white-space:nowrap}th{background:#e2ebd9}caption{text-align:left;padding:6px;font-weight:bold}label,input{display:block}input{max-width:100%}p{margin:6px 0}';
  function valid(field,value){
    if(field.items)return field.items.includes(value);
    if(field.kind==='text')return typeof value==='string'&&value.length<=100;
    return Number.isFinite(value)&&value>=field.min&&value<=field.max;
  }
  function open(id,actor,host){
    const spec=lessons[id],key='focusflow.lesson22.'+actor+'.'+id;
    const defaults=Object.fromEntries(Object.entries(spec.fields).map(([k,f])=>[k,f.items?f.items[0]:f.value]));
    let state={...defaults},trial={},done=false;
    try{const old=JSON.parse(localStorage.getItem(key));if(old){for(const [k,f] of Object.entries(spec.fields))if(valid(f,old.state?.[k]))state[k]=old.state[k];done=old.done===true}}catch{}
    const panel=document.createElement(host?'section':'dialog');panel.className=host?'plDialog plInline':'plDialog';panel.setAttribute('aria-label',spec.title);
    panel.innerHTML='<header class="plHead"><div><small>互動實驗</small><h2>'+spec.title+'</h2></div>'+(host?'':'<button type="button" data-close>關閉實驗</button>')+'</header><p class="plGoal">'+spec.goal+'</p><div class="plGrid"><section class="plControls" aria-label="操作面板"></section><section class="plStage" aria-label="即時預覽"><small>即時預覽</small><div class="lxCanvas"></div><p class="lxRead"></p></section></div><section class="plFoot"><div><button type="button" data-check>驗證挑戰</button><button type="button" data-reset>重設實驗</button><span class="plMark"></span></div><p class="plMsg" role="status"></p><details><summary>看底層是怎麼做的</summary><pre></pre></details></section>';
    (host||document.body).append(panel);
    const q=sel=>panel.querySelector(sel),controls=q('.plControls'),shadow=q('.lxCanvas').attachShadow({mode:'open'});
    shadow.innerHTML='<style>'+styles+'</style><div class="preview"></div>';
    const preview=shadow.querySelector('.preview');
    function save(){try{localStorage.setItem(key,JSON.stringify({state,done}))}catch{q('.plMsg').textContent='此瀏覽器無法保存，下次開啟會從頭開始。'}}
    function makeControls(){controls.replaceChildren();for(const [k,f] of Object.entries(spec.fields)){
      const label=document.createElement('label');label.className='plRange';label.append(f.label);
      const el=document.createElement(f.items?'select':'input');el.dataset.field=k;el.setAttribute('aria-label',f.label);
      if(f.items){for(const v of f.items)el.add(new Option(v,v))}
      else if(f.kind==='text'){el.type='text';el.maxLength=100;el.autocomplete='off'}
      else{el.type='range';el.min=f.min;el.max=f.max;el.step=f.step;const out=document.createElement('output');out.dataset.val=k;label.append(out)}
      el.value=state[k];label.append(el);controls.append(label);
    }}
    function draw(){const v=spec.view(state,trial);preview.innerHTML=v.html;q('.lxRead').textContent=v.readout;q('pre').textContent=v.code;q('.plMark').textContent=done?'已完成挑戰':'';for(const el of controls.querySelectorAll('output'))el.textContent=state[el.dataset.val]}
    controls.addEventListener('input',e=>{const el=e.target,k=el.dataset.field;if(!k)return;state[k]=el.type==='range'?Number(el.value):el.value;if(id==='imgperf')trial.loaded=false;if(id==='easing')trial.played=false;if(id==='forms')trial.ok=false;if(id==='feedback'||id==='forms')trial.note='';q('.plMsg').textContent='';draw();save()});
    if(id==='tables')shadow.addEventListener('scroll',e=>{
      const box=e.target;
      if(box.matches?.('.scrollbox')&&state.width==='手機'&&box.scrollLeft>0&&box.scrollLeft+box.clientWidth>=box.scrollWidth-2){
        trial.end=true;q('.lxRead').textContent='最右欄是運費。';
      }
    },true);
    shadow.addEventListener('click',e=>{const b=e.target.closest('[data-demo]');if(!b||!spec.action)return;
      const next=spec.action(b.dataset.demo,state,trial,e);draw();
      if(typeof next==='function')next(shadow);else if(next)shadow.querySelector(next)?.focus();else shadow.querySelector('[data-demo="'+b.dataset.demo+'"]')?.focus({preventScroll:true});
    });
    q('[data-check]').onclick=()=>{const ok=spec.pass(state,trial);if(ok){done=true;save();q('.plMark').textContent='已完成挑戰'}q('.plMsg').textContent=ok?'挑戰完成！可以繼續試其他組合。':spec.hint;};
    q('[data-reset]').onclick=()=>{state={...defaults};trial={};makeControls();draw();save();q('.plMsg').textContent='已重設操作參數。'};
    const dispose=()=>panel.remove();
    if(!host){q('[data-close]').onclick=()=>panel.close();panel.addEventListener('close',dispose,{once:true});panel.showModal()}
    makeControls();draw();return {id,actor,panel,dispose};
  }
  return {has:id=>Object.hasOwn(lessons,id),title:id=>lessons[id].title,open};
})();
