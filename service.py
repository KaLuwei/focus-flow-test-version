import classroom, reels
import clips,shutil
import csv,io,importlib.util,smtplib,ssl
from email.message import EmailMessage
from learning import *
PUBLIC='id,email,name,role,quota,active'
def public(u):return {k:u[k] for k in PUBLIC.split(',')}
def mailaddr(a):return bool(re.fullmatch(r'[^@\s]{1,128}@[^@\s]{1,120}\.[^@\s]{1,50}',a))
def settings():
    return {'clip':bool(shutil.which('ffmpeg')),'embedding':os.getenv('FF_VECTOR')=='1','gemini':bool(os.getenv('GEMINI_API_KEY') and os.getenv('FF_GEMINI_MODEL')),'stt':bool(os.getenv('FF_STT')=='1' and importlib.util.find_spec('faster_whisper')),'smtp':bool(os.getenv('FF_SMTP_HOST') and os.getenv('FF_SMTP_FROM'))}
def auth(c,op,p):
    email=text(p.get('email'),254).lower();password=str(p.get('password',''));check(len(password)<=256,'密碼過長')
    u=one(c,'select * from users where email=?',(email,))
    if op=='demo_login':
        roles={'student':'student','learner':'student','teacher':'teacher','admin':'admin'}
        check(u and u['active'] and roles.get(u['id'])==u['role'] and u['email']==u['id']+'@focusflow.demo','此示範帳號無法使用',403)
        token=secrets.token_urlsafe(32)
        c.execute('insert into sessions values(?,?,?)',(digest(token),u['id'],now()+86400*7))
        event(c,u['id'],None,'demo_login')
        return {'user':public(u),'_token':token}
    if op=='register':
        check(mailaddr(email) and text(p.get('name'),60) and len(password)>=8,'請填寫姓名、有效 Email 與至少 8 字密碼');check(not u,'Email 已使用',409)
        c.execute("insert into users(id,email,name,role,password) values(?,?,?,'student',?)",(uid(),email,text(p['name'],60),pw(password)));u=one(c,'select * from users where email=?',(email,))
    if op=='reset_request':
        check(settings()['smtp'],'尚未設定寄信服務，請聯絡管理員',503)
        if u and u['active']:
            old=one(c,'select expires from resets where user=?',(u['id'],));check(not old or old['expires']<now()+540,'請稍後再申請驗證碼',429)
            code=str(secrets.randbelow(1000000)).zfill(6);msg=EmailMessage();msg['Subject']='FocusFlow 密碼重設';msg['From']=os.environ['FF_SMTP_FROM'];msg['To']=email;msg.set_content('你的驗證碼是 '+code+'，10 分鐘內有效。')
            try:
                with smtplib.SMTP(os.environ['FF_SMTP_HOST'],int(os.getenv('FF_SMTP_PORT','587')),timeout=12) as s:
                    s.starttls(context=ssl.create_default_context())
                    if os.getenv('FF_SMTP_USER'):s.login(os.environ['FF_SMTP_USER'],os.environ['FF_SMTP_PASSWORD'])
                    s.send_message(msg)
            except Exception:raise Problem('驗證信寄送失敗',503)
            c.execute('insert or replace into resets values(?,?,?,0)',(u['id'],pw(code),now()+600))
        return {'message':'若帳號可使用，驗證信將寄至該信箱。'}
    if op=='reset_confirm':
        r=u and one(c,'select * from resets where user=?',(u['id'],));check(r and r['expires']>=now() and r['tries']<5,'驗證碼已失效');check(len(password)>=8,'新密碼至少 8 字')
        if not verify(str(p.get('code',''))[:10],r['hash']):
            c.execute('update resets set tries=tries+1 where user=?',(u['id'],));c.commit();raise Problem('驗證碼錯誤')
        c.execute('update users set password=? where id=?',(pw(password),u['id']));c.execute('delete from resets where user=?',(u['id'],));c.execute('delete from sessions where user=?',(u['id'],));return {'message':'密碼已重設，請重新登入。'}
    at=one(c,'select * from attempts where email=?',(email,))
    check(not at or at['n']<5 or at['ts']<now()-900,'登入暫時鎖定，請於 15 分鐘後再試',429)
    if not (u and u['active'] and verify(password,u['password']) and (not p.get('role') or p['role']==u['role'])):
        count=at['n'] if at and at['ts']>now()-900 else 0
        c.execute('insert or replace into attempts values(?,?,?)',(email,count+1,now()));c.commit();raise Problem('帳號、密碼或角色不符',401)
    c.execute('delete from attempts where email=?',(email,));token=secrets.token_urlsafe(32);c.execute('insert into sessions values(?,?,?)',(digest(token),u['id'],now()+86400*7));event(c,u['id'],None,'login');return {'user':public(u),'_token':token}
def courses(c,u):
    sql='select k.*,u.name as teacherName from courses k join users u on u.id=k.teacher '
    if u['role']=='student':return many(c,sql+"join roster r on r.course=k.id where k.stage='published' and r.user=? and r.active=1 order by k.id in ('ai','cv'),k.rowid",(u['id'],))
    if u['role']=='teacher':return many(c,sql+"where k.teacher=? order by k.id in ('ai','cv'),k.rowid",(u['id'],))
    return many(c,sql+"order by k.id in ('ai','cv'),k.rowid")
def action(c,u,op,p):
    who=u['id'];role=u['role'];cid=p.get('course','');admin=role=='admin';teacher=role in ('teacher','admin')
    if admin:
        check(op in {'home','admin','user_update','reports','report','report_update','read_notes','announce','profile','ai_usage','ai_config'},'此操作限教學工作區使用',403)
    if op in ('ai_usage','ai_config'):
        check(admin,'需要管理員權限',403)
        if op=='ai_usage':
            return knowledge.usage(c)
        return knowledge.configure(c,p)
    if op.startswith('campus_'):
        import campus
        return campus.action(c,u,op[7:],p)
    if op=='all_reels':
        check(role=='student','僅供修課學生',403)
        return reels.feed(c,u,None,p)
    if op=='catalog':return {'items':many(c,"select id,title,description from courses where stage='published' order by rowid")}
    if op=='roadmap':
        import pathway
        return pathway.roadmap(c,u,courses(c,u))
    if op=='home' and admin:
        return {'user':public(u),'courses':[],'reportCourses':many(c,'select id,title from courses order by rowid'),'notes':[],'settings':settings(),'ai':knowledge.config(c),'avatar':None,'used':0}
    if op=='home':
        ks=courses(c,u);ids={k['id'] for k in ks};notices=[n for n in many(c,'select n.*,l.kind,l.target from notes n left join note_links l on l.note=n.id where n.user=? order by n.rowid desc',(who,)) if not n['course'] or n['course'] in ids][:120]
        for k in ks:
            thumb=one(c,"select v.poster from videos v join mounts m on v.id=m.video where m.course=? and v.poster!='' order by v.rowid limit 1",(k['id'],))
            k['cover']=thumb['poster'] if thumb else ''
            k['videos']=one(c,'select count(*) n from mounts where course=?',(k['id'],))['n'];k['questions']=one(c,'select count(*) n from turns where course=?'+(' and user=?' if not teacher else ''),(k['id'],who) if not teacher else (k['id'],))['n']
            if not teacher:
                k['resume']=one(c,'''select p.position,p.duration,p.video,p.stamp,p.rowid sequence,v.title from playback p join mounts m
                  on m.course=p.course and m.video=p.video join videos v on v.id=p.video
                  where p.user=? and p.course=? and p.position>0 and p.position<p.duration-1 order by p.stamp desc,p.rowid desc limit 1''',(who,k['id']))
            else:
                k['roster']=one(c,'select count(*) n from roster where course=? and active=1',(k['id'],))['n']
        avatar=one(c,"select id from pictures where owner=? and purpose='avatar'",(who,))
        return {'ai':knowledge.config(c),'avatar':avatar and avatar['id'],'used':daily_used(c,who),'user':public(u),'courses':ks,'notes':notices,'settings':settings()}
    if op=='profile':
        name=text(p.get('name'),60);check(name,'姓名不能空白');c.execute('update users set name=? where id=?',(name,who))
        if p.get('image'):
            classroom.save_picture(c,who,'avatar',p['image'])
        elif p.get('clearAvatar') is True:
            c.execute("delete from pictures where owner=? and purpose='avatar'",(who,))
        if p.get('password'):
            check(verify(str(p.get('current','')),u['password']) and 8<=len(p['password'])<=256,'請確認舊密碼與新密碼長度')
            c.execute('update users set password=? where id=?',(pw(p['password']),who));c.execute('delete from sessions where user=?',(who,))
        return {'message':'已更新個人資料'}
    if op=='read_notes':
        c.execute('update notes set seen=1 where user=? and (id=? or ?=1)',(who,p.get('id'),int(p.get('all') is True)));return {}
    if op=='report':
        return classroom.file_report(c,u,p)
    if op=='reports':
        return {'items':classroom.reports(c,u,p)}
    if op=='delete_video':
        check(teacher,'需要教師權限',403)
        return classroom.remove_video(c,u,p)
    if op in ('admin','user_update','report_update','announce'):
        check(admin,'需要管理員權限',403)
        if op=='admin':return {'users':many(c,'select '+PUBLIC+',not exists(select 1 from community_readonly m where m.user=users.id) chatAllowed from users order by rowid'),'events':many(c,'select e.*,u.name from events e join users u on u.id=e.user order by e.rowid desc limit 100'),'settings':settings()}
        if op=='user_update':
            target=p['id'];check(target!=who,'無法以此頁異動自身管理帳號');check(p['role'] in ('student','teacher','admin'),'角色無效');quota=int(p.get('quota',5));check(-1<=quota<=10000,'額度須介於 -1 至 10000')
            old=one(c,'select * from users where id=?',(target,));check(old,'找不到帳號',404)
            if old['role']=='teacher' and p['role']!='teacher':check(not one(c,'select id from courses where teacher=?',(target,)),'請先移轉此教師名下的課程')
            c.execute('update users set active=?,quota=?,role=? where id=?',(int(bool(p.get('active'))),quota,p['role'],target));c.execute('delete from sessions where user=?',(target,))
            if 'chatAllowed' in p:
                check(isinstance(p['chatAllowed'],bool),'發言權限格式錯誤')
                if p['chatAllowed']:c.execute('delete from community_readonly where user=?',(target,))
                else:c.execute('insert or ignore into community_readonly values(?)',(target,))
            if p.get('resetPassword'):
                check(8<=len(p['resetPassword'])<=256,'新密碼至少八字');c.execute('update users set password=? where id=?',(pw(p['resetPassword']),target))
        elif op=='report_update':
            check(p['stage'] in ('待處理','處理中','已解決','已結案'),'狀態無效');r=one(c,'select user from reports where id=?',(p['id'],));check(r,'找不到回報');c.execute('update reports set stage=?,remark=? where id=?',(p['stage'],text(p.get('remark'),1000),p['id']));note(c,r['user'],None,'問題回報已更新',p['stage']+' '+text(p.get('remark'),1000),'report',p['id'])
        else:
            check(text(p.get('title')) and text(p.get('body')),'請填寫公告標題和內容')
            for r in many(c,"select id from users where role='student' and active=1"):note(c,r['id'],None,text(p['title'],120),text(p['body'],2000))
        return {}
    if op=='course_create':
        check(teacher,'需要教師權限',403);title=text(p.get('title'),80);check(title,'請輸入課程名稱');cid=uid()
        owner=p.get('teacher') if admin else who
        check(one(c,"select id from users where id=? and role='teacher' and active=1",(owner,)),'請指定授課教師')
        c.execute("insert into courses values(?,?,?,'draft',?)",(cid,title,text(p.get('description'),600),owner));return {'course':cid}
    k=course_ok(c,u,cid,op not in ('detail','thread','ask','watch','position','short_feed','reel_action','vote','lab','lab_save','lab_submit','memo_add','memo_list','memo_delete'))
    if op in ('memo_add','memo_list','memo_delete','gradebook'):
        import pathway
        return pathway.action(c,u,k,op,p)
    if op in ('lab','lab_save','lab_submit','lab_queue','lab_open','lab_review'):
        import labs
        return labs.action(c,u,k,op,p)
    if op in ('editor','save_text','restore_text'):
        return knowledge.editor(c,u,cid,p,op)
    if op in ('vote','assess'):
        return knowledge.assess(c,u,cid,op,p)
    if op=='audit':
        return knowledge.review_data(c,cid,p)
    if op=='jobs':
        return knowledge.jobs(c,cid)
    if op=='knowledge':
        result=knowledge.jobs(c,cid)
        result['answers']=many(c,'select * from answers where course=? order by stamp desc',(cid,))
        for row in result['answers']:
            row['proof']=json.loads(row['proof'])
            row['valid']=bool(knowledge.reference(c,cid,row['segment']))
        result['cache']=one(c,'select count(*) n from faq where course=?',(cid,))['n']
        return result
    if op=='curate':
        return knowledge.curate(c,u,cid,p)
    if op=='unpublish_answer':
        c.execute('delete from answers where course=? and id=?',(cid,p['id']))
        c.execute('delete from faq where course=?',(cid,))
        return {}
    if op=='clear_cache':
        c.execute('delete from faq where course=?',(cid,))
        return {}
    if op=='try_query':
        query=text(p.get('q'),100)
        check(query,'請輸入想測試的問題')
        approved=knowledge.answer_key(c,cid,query)
        if approved:return {'source':'教師解答','answer':approved.pop('answer'),'candidates':[approved]}
        return {'source':'語意向量' if knowledge.config(c)['semantic'] else '本機詞彙向量','candidates':ranked(c,cid,query)}
    if op=='reindex':
        v=knowledge.get_video(c,u,cid,p['video'])
        check(v['status']=='ready','請先完成逐字稿',409)
        count=knowledge.index_local(c,v['id'],True)
        knowledge.schedule_indexes(c,v['id'])
        c.execute('delete from faq where course in (select course from mounts where video=?)',(v['id'],))
        return {'message':f'已重建 {count} 段本機索引。'}
    if op=='embedded':
        v=knowledge.get_video(c,u,cid,p['video'],True)
        check(v['blob'] and shutil.which('ffmpeg'),'需要本機檔案和 FFmpeg。',503)
        knowledge.queue_task(c,v['id'],'embedded')
        return {}
    if op=='position':return classroom.save_position(c,u,cid,p)
    if op=='insights':return classroom.insights(c,cid)
    if op=='progress':
        rows=many(c,'''select u.id,u.name,u.email,
          (select count(*) from watches w join mounts m on m.video=w.video and m.course=w.course where w.course=r.course and w.user=u.id) as watched,
          (select count(*) from turns t where t.course=r.course and t.user=u.id) as questions,
          (select max(e.stamp) from events e where e.course=r.course and e.user=u.id) as last
          from roster r join users u on u.id=r.user where r.course=? and r.active=1 order by u.name''',(cid,))
        return {'rows':rows,'total':one(c,'select count(*) n from mounts where course=?',(cid,))['n']}
    if op=='detail':
        vs=many(c,'select v.* from videos v join mounts m on m.video=v.id where m.course=? order by v.rowid',(cid,))
        for v in vs:
            v['resume']=one(c,'select position,duration from playback where user=? and course=? and video=?',(who,cid,v['id']))
            v['segments']=many(c,'select id,start,end,title,body from segments where video=? order by start',(v['id'],));v['watched']=bool(one(c,'select 1 from watches where user=? and course=? and video=?',(who,cid,v['id'])))
        library=[]
        if teacher:
            library=many(c,'select id,title,owner,status from videos '+('' if admin else 'where owner=?'),() if admin else (who,))
            for item in library:
                item['affected']=many(c,'select k.id,k.title from mounts m join courses k on k.id=m.course where m.video=? order by k.id',(item['id'],))
        return {'course':k,'videos':vs,'threads':many(c,"select id,title,stamp from threads where user=? and course=? and channel='web' order by stamp desc,rowid desc",(who,cid)),'roster':many(c,'select r.*,u.name,u.email from roster r join users u on u.id=r.user where course=?',(cid,)) if teacher else [],'library':library}
    if op=='thread':
        t=one(c,"select id from threads where id=? and user=? and course=? and channel='web'",(p.get('thread'),who,cid));check(t,'無權開啟對話',403);rows=many(c,'select * from turns where thread=? order by rowid',(t['id'],))
        for r in rows:
            r['refs']=json.loads(r['refs'])
            rating=one(c,'select vote from assessments where turn=?',(r['id'],))
            r['vote']=rating and rating['vote']
        return {'turns':rows}
    if op=='ask':return ask(c,u,p)
    if op=='watch':
        v=p.get('video');check(one(c,'select 1 from mounts where course=? and video=?',(cid,v)),'教材已移除',403)
        check(not p.get('complete'),'請由實際影片播放紀錄計算觀看進度')
        event(c,who,cid,'watch' if p.get('complete') else 'video_open');return {}
    if op=='course_update':
        st=p.get('stage');title=text(p.get('title'),80);check(title and st in ('draft','published','archived'),'名稱或狀態無效')
        owner=p.get('teacher',k['teacher']) if admin else k['teacher'];check(one(c,"select 1 from users where id=? and role='teacher'",(owner,)),'教師無效')
        c.execute('update courses set title=?,description=?,stage=?,teacher=? where id=?',(title,text(p.get('description'),600),st,owner,cid))
        if st=='published' and st!=k['stage']:notify(c,cid,'課程已發布',title)
        return {}
    if op in ('assign','import','revoke'):
        if op=='revoke':
            c.execute('update roster set active=0 where course=? and user=?',(cid,p['user']));return {}
        rows=[[None,text(p.get('email'),254).lower(),None]] if op=='assign' else list(csv.reader(io.StringIO(str(p.get('csv','')).lstrip('\ufeff'))))
        if rows and len(rows[0])==3 and str(rows[0][1]).strip().lower()=='email':rows.pop(0)
        check(0<len(rows)<=200,'每次匯入 1–200 筆');errors=[];seen=set();added=existing=created=0
        for i,row in enumerate(rows):
            if len(row)!=3:errors.append(f'第 {i+1} 筆：欄位數不符');continue
            n,email,num=row;email=email.strip().lower();sr=one(c,'select * from users where email=?',(email,))
            if not mailaddr(email) or email in seen or (op=='import' and (not text(n) or len(num.strip())<4)) or (sr and (sr['role']!='student' or not sr['active'])):
                errors.append(f'第 {i+1} 筆：格式、身分或重複 Email 不符');continue
            seen.add(email)
            if not sr:
                if op=='assign':raise Problem('找不到啟用中的學生，請先註冊或匯入名單')
                sid=uid();c.execute("insert into users(id,email,name,role,password) values(?,?,?,'student',?)",(sid,email,text(n,60),pw(num.strip())));created+=1
            else:sid=sr['id']
            if one(c,'select 1 from roster where course=? and user=? and active=1',(cid,sid)):existing+=1;continue
            c.execute('insert or replace into roster values(?,?,1)',(cid,sid));added+=1;note(c,sid,cid,'已加入修課名單',k['title'])
        return {'message':f'指派 {added} 位，原已修課 {existing} 位，新帳號 {created} 位，略過 {len(errors)} 筆。','errors':errors}
    if op=='mount':
        v=one(c,'select * from videos where id=?',(p['video'],));check(v and (admin or v['owner']==who or (not p.get('attach') and one(c,'select 1 from mounts where course=? and video=?',(cid,v['id'])))),'教材不屬於你',403)
        if p.get('attach'):c.execute('insert or ignore into mounts values(?,?)',(cid,v['id']))
        else:c.execute('delete from mounts where course=? and video=?',(cid,v['id']))
        c.execute('delete from faq where course=?',(cid,))
        if not p.get('attach'):
            c.execute("delete from notes where course=? and id in (select note from note_links where kind='video' and target=?)",(cid,v['id']))
        elif v['status']=='ready':
            knowledge.schedule_indexes(c,v['id'])
            notify(c,cid,'已加入教材',v['title'],'video',v['id'])
        return {}
    if op=='add_video':
        v=uid();b=None;yt=None
        if p.get('blob'):
            b=one(c,'select * from blobs where id=? and owner=?',(p['blob'],who));check(b,'找不到上傳檔');check(not one(c,'select 1 from videos v join mounts m on m.video=v.id where v.blob=? and m.course=?',(b['id'],cid)),'重複教材',409)
        else:
            url=urllib.parse.urlparse(str(p.get('url','')));host=url.hostname or ''
            yt=url.path.strip('/') if host=='youtu.be' else urllib.parse.parse_qs(url.query).get('v',[''])[0] if host in ('www.youtube.com','youtube.com','m.youtube.com') else ''
            check(re.fullmatch(r'[A-Za-z0-9_-]{11}',yt),'請使用有效的 YouTube 影片網址');check(not one(c,'select 1 from videos v join mounts m on m.video=v.id where v.yt=? and m.course=?',(yt,cid)),'本課已有此影片',409)
        c.execute('insert into videos(id,owner,title,blob,yt,status,batch,stamp) values(?,?,?,?,?,?,?,?)',(v,who,text(p.get('title') or (b['filename'] if b else 'YouTube 影片'),120),b['id'] if b else None,yt,'awaiting',text(p.get('batch'),64) or uid(),now()))
        c.execute('insert into mounts values(?,?)',(cid,v))
        c.execute('delete from faq where course=?',(cid,))
        if p.get('captions'):install_cues(c,v,cues(p['captions']),who)
        elif b and settings()['stt']:knowledge.queue_task(c,v,'speech')
        return {'video':v}
    if op in ('captions','transcribe'):
        v=one(c,'select v.* from videos v join mounts m on m.video=v.id where v.id=? and m.course=?',(p['video'],cid));check(v and (admin or v['owner']==who),'無權處理此教材',403);check(v['status'] not in ('queued','processing'),'影片正在處理',409)
        if op=='captions':install_cues(c,v['id'],cues(p.get('captions','')),who);return {}
        check(settings()['stt'] and v['blob'],'未啟用本機語音辨識或缺少本機來源',503)
        knowledge.queue_task(c,v['id'],'speech')
        return {}
    return shorts(c,u,op,p)
def shorts(c,u,op,p):
    cid=p['course'];who=u['id']
    if op=='short_feed':return reels.feed(c,u,cid,p)
    if op=='reel_action':return reels.interact(c,u,cid,p)
    if op=='studio':
        scripts=many(c,'select * from scripts where course=? order by rowid desc',(cid,))
        for s in scripts:
            s['evidence']=json.loads(s['evidence']);s['versions']=json.loads(s['versions']);s['asset']=one(c,'select * from shorts where script=?',(s['id'],))
            if s['asset']:s['asset']['history']=json.loads(s['asset']['history'])
            reels.studio_data(c,s)
            s['scriptReview']=one(c,'select stage,remark,stamp from campus_scripts where script=? and version=?',(s['id'],s['version']))
            s['sample']=bool(one(c,"select 1 from blobs where id=? and path like 'seed/%'",(s['evidence']['id']+'-p',)))
            if s['asset']:
                import publishing
                uploaded=one(c,'select video from youtube_exports where asset=? and version=?',(s['asset']['id'],s['asset']['version']))
                s['asset'].update(uploadEnabled=publishing.ready(),uploadVideo=uploaded['video'] if uploaded else '')
        return {'topics':topic_list(c,cid),'scripts':scripts}
    if op=='freeze':
        topics=topic_list(c,cid);topic=p.get('topic') or next((t['id'] for t in topics if not t.get('script')),None);check(any(t['id']==topic for t in topics),'沒有可用的課內主題')
        e=one(c,'select s.*,v.title videoTitle from segments s join videos v on v.id=s.video join mounts m on m.video=v.id where s.id=? and m.course=?',(topic,cid));check(e,'證據已失效');s=uid()
        old=next((t.get('script') for t in topics if t['id']==topic),None);check(not old,'此主題已有腳本，請到腳本清單查看',409)
        e=reels.snapshot(c,cid,e,next(g for g in topics if g['id']==topic))
        c.execute("insert into scripts values(?,?,?,?,'[]',0,'evidence_ready',?)",(s,cid,e['title'],dumps(e),who));return {'script':s}
    s=one(c,'select * from scripts where id=? and course=?',(p.get('script'),cid));check(s,'找不到本課腳本',404)
    e=json.loads(s['evidence']);h=one(c,'select * from shorts where script=?',(s['id'],))
    if op=='render_reel':return reels.render(c,u,p,s,h)
    if op=='archive_reel':return reels.archive(c,u,s,h,p)
    if op=='generate':
        check(not h or h['stage'] in ('rejected','archived'),'待審或已發布成品不能修改腳本',409)
        check(p.get('version',s['version'])==s['version'],'已有新版腳本，請重新整理',409)
        style=text(p.get('style'),30) or '提問導向'
        feedback=text(p.get('feedback'),1000)
        check(not s['version'] or feedback,'請提供本次改版意見')
        if p.get('replace'):
            fresh=knowledge.reference(c,cid,p['replace'])
            check(fresh,'請選擇本課有效的逐字稿',409)
            fresh=reels.snapshot(c,cid,fresh)
            fresh['origin']=e.get('origin',{'id':e['id']})
            e=fresh
        rows,refs=reels.scene_lines(e,style)
        source='本機腳本模板'
        edited=p.get('scenes')
        if edited is not None:
            check(not p.get('replace') and isinstance(edited,list) and len(edited)==8 and all(isinstance(x,dict) and isinstance(x.get('line'),str) for x in edited),'請完整填寫八個分鏡')
            rows=[x['line'].strip() for x in edited]
            source='教師編修'
        elif p.get('edited'):
            rows=[x.strip() for x in str(p['edited']).splitlines() if x.strip()]
            check(len(rows)==8,'自訂腳本請填八行口白')
            source='教師編修'
            refs=None
        elif p.get('useAI'):
            check(knowledge.config(c)['generate'],'管理員尚未允許外部生成。',503)
            knowledge.count_call(c,'script')
            resp=gemini('僅依教材，將以下資料寫成八段繁體中文短片。回傳 JSON 物件 scenes 陣列，每段含 title（20字內）、line（60字內）、visual（畫面建議，160字內）、ref（所引用的片段原始 id）。'+dumps({'證據':e.get('context') or [e],'風格':style,'回饋':feedback}))
            edited=resp.get('scenes') if isinstance(resp,dict) else None
            check(isinstance(edited,list) and len(edited)==8 and all(isinstance(x,dict) and isinstance(x.get('line'),str) and x.get('ref') for x in edited),'生成格式錯誤，舊版本已保留',502)
            rows=[x['line'].strip() for x in edited]
            source='Gemini'
        scenes=reels.board(e,rows,refs,edited)
        vs=json.loads(s['versions'])
        vs.append({'version':s['version']+1,'lines':rows,'scenes':scenes,'feedback':feedback,'style':style,'source':source,'evidence':e['id'],'snapshot':e,'at':now()})
        c.execute("update scripts set evidence=?,versions=?,version=version+1,stage='generated' where id=?",(dumps(e),dumps(vs),s['id']))
        return {}
    if op=='submit_asset':
        decision=one(c,'select stage from campus_scripts where script=? and version=?',(s['id'],s['version']))
        check(not decision or decision['stage']=='approved','腳本已退回，請修改或重新核准',409)
        check(s['version'] and (not h or h['stage'] in ('rejected','archived')),'請先產生腳本，或等待此版審核',409);check(p.get('disclose') is True and p.get('consent') is True,'請完成揭露和同意確認')
        check(p.get('scriptversion',s['version'])==s['version'],'腳本版本已更新，請重新預覽',409)
        blob=p.get('blob');expected=e['id']+'-p'
        if not blob and p.get('clip') is True:blob=clips.create_clip(c,who,e)
        if not blob:blob=expected
        draft=one(c,'select * from reel_previews where blob=?',(blob,))
        if draft:
            check(draft['script']==s['id'] and draft['version']==s['version'],'此成品屬於不同腳本或舊版，請重新輸出。',409)
        else:
            check(one(c,'select id from blobs where id=? and ((owner=? and path not like \'seed/%\') or id=?)',(blob,who,expected)),'請上傳你製作的短片成品')
        media=one(c,'select * from blobs where id=?',(blob,))
        check(media and blobpath(media).is_file(),'找不到成品影片')
        rev=h['version']+1 if h else 1;hist=json.loads(h['history']) if h else []
        hist.append({'version':rev,'decision':'送審','by':u['name'],'at':now(),'disclosed':True,'consented':True,'scriptversion':s['version'],'blob':blob,'kind':'分鏡輸出' if draft else '示範短片' if blob==expected else '原片剪輯' if p.get('clip') else '外部成品'})
        c.execute("insert or replace into shorts values(?,?,?,?,?,?,'pending',?,?)",(h['id'] if h else uid(),s['id'],cid,rev,s['version'],blob,dumps(hist),now()));return {}
    if op=='review':
        check(h and h['stage']=='pending' and p.get('version')==h['version'],'成品已變更或已審核，請重新整理',409)
        decision=p.get('decision');reason=text(p.get('reason'),500);check(decision in ('approved','rejected') and (decision=='approved' or reason),'退回時須註明原因')
        hist=json.loads(h['history']);hist.append({'version':h['version'],'decision':decision,'by':u['name'],'reason':reason,'at':now()})
        c.execute('update shorts set stage=?,history=?,stamp=? where id=?',('published' if decision=='approved' else 'rejected',dumps(hist),now(),h['id']))
        c.execute('update scripts set stage=? where id=?',('approved' if decision=='approved' else 'changes_requested',s['id']))
        if decision=='approved':
            media=one(c,'select * from blobs where id=?',(h['blob'],))
            check(media and blobpath(media).is_file(),'成品影片不存在，請退回重送',409)
            notify(c,cid,'短片已上架',s['topic'],'short',h['id'])
        else:note(c,s['author'],cid,'短片被退回',reason,'script',s['id'])
        return {}
    raise Problem('未知操作',404)
