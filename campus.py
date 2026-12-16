"""Course-scoped assessments, collaboration and consent-based portfolios."""
from storage import ROOT, check, one, many, now, uid, dumps, note, course_ok
import json
DEFAULTS=json.loads((ROOT/'seed/challenges.json').read_text(encoding='utf-8'))
SCHEMA="""
create table if not exists community_readonly(user text primary key references users(id));
create table if not exists campus_tasks(id text primary key,course text,video text,start integer,title text,q text,options text,correct integer,hint text,example text,due integer);
create table if not exists campus_answers(id text primary key,course text,task text,student text,choice integer,passed integer,stamp integer);
create index if not exists campus_answers_course on campus_answers(course,student,task);
create table if not exists campus_groups(id text primary key,course text,title text,unique(course,title));
create table if not exists campus_members(team text,user text,primary key(team,user));
create table if not exists campus_posts(id text primary key,course text,author text,team text,parent text,work text,body text,stamp integer);
create table if not exists campus_coverage(student text,course text,video text,ranges text,primary key(student,course,video));
create table if not exists campus_scripts(script text,version integer,stage text,author text,remark text,stamp integer,primary key(script,version));
create table if not exists campus_rubrics(work text primary key,criteria text);
"""
def string(p,key,limit=300):
    v=p.get(key)
    check(isinstance(v,str) and 0<len(v.strip())<=limit,'請填寫有效的文字')
    return v.strip()
def tasks(c,cid):
    vids={v['video'] for v in many(c,'select video from mounts where course=?',(cid,))}
    rows=[x for x in DEFAULTS if x['course']==cid and x['video'] in vids]
    for r in many(c,'select * from campus_tasks where course=? order by rowid',(cid,)):
        r['options']=json.loads(r['options']);rows.append(r)
    return rows
def action(c,u,op,p):
    who=u['id'];cid=p.get('course');k=course_ok(c,u,cid);teacher=u['role']!='student'
    chat_allowed=not one(c,'select 1 from community_readonly where user=?',(who,))
    if op in ('post','share','group'):check(chat_allowed,'此帳號的班級社群目前僅供閱讀',403)
    if op=='youtube':
        import publishing
        return publishing.upload(c,u,p)
    if op.startswith('brief_'):
        import briefs
        return briefs.action(c,u,k,op[6:],p)
    if op in ('add','rubric'):check(teacher,'需要授課教師權限',403)
    if op in ('answer','share','import','withdraw'):check(not teacher,'需要學生身分',403)
    qs=tasks(c,cid);allq={x['id']:x for x in qs}
    def group_ok(team):
        if team:
            check(one(c,'select id from campus_groups where id=? and course=?',(team,cid)) and (teacher or one(c,'select 1 from campus_members where team=? and user=?',(team,who))),'需要加入本組',403)
    if op=='state':
        history=many(c,'select * from campus_answers where course=? and student=? order by rowid',(cid,who))
        groups=many(c,'select g.*,exists(select 1 from campus_members m where m.team=g.id and m.user=?) joined,(select count(*) from campus_members m where m.team=g.id) members from campus_groups g where course=? order by g.rowid',(who,cid))
        posts=many(c,"select p.*,u.name,v.title project from campus_posts p join users u on u.id=p.author left join lab_work w on w.id=p.work left join videos v on v.id=w.video where p.course=? and (p.team='' or ? or exists(select 1 from campus_members m where m.team=p.team and m.user=?)) order by p.rowid",(cid,int(teacher),who))
        works=many(c,"select w.id,w.video,v.title,w.grade,w.feedback from lab_work w join videos v on v.id=w.video where w.course=? and w.student=? and w.status='approved'",(cid,who))
        stats=[]
        if teacher:
            for task in qs:
                ans=many(c,'select student,passed from campus_answers where course=? and task=? order by rowid',(cid,task['id']))
                first={};last={}
                for a in ans:first.setdefault(a['student'],a['passed']);last[a['student']]=a['passed']
                stats.append(dict(id=task['id'],title=task['title'],learners=len(first),first=sum(first.values()),latest=sum(last.values()),tries=len(ans)))
        return dict(chatAllowed=chat_allowed,videos=many(c,'select v.id,v.title from videos v join mounts m on m.video=v.id where m.course=? order by v.rowid',(cid,)),tasks=[{key:v for key,v in x.items() if teacher or key not in ('correct','hint','example')} for x in qs],history=history,groups=groups,posts=posts,works=works,stats=stats)
    if op=='benchmark':
        check(teacher,'需要授課教師權限',403)
        from learning import ranked
        rows=[]
        for q in qs[:20]:
            if not q['video']:continue
            hits=ranked(c,cid,q['q'])
            match=next((i+1 for i,r in enumerate(hits) if r['video']==q['video'] and r['start']<=q['start']<r['end']),None)
            rows.append(dict(question=q['q'],rank=match,title=q['title'],source=hits[0]['title'] if hits else '無候選'))
        return {'rows':rows}
    if op=='related':
        from difflib import SequenceMatcher
        from knowledge import normalized,reference
        query=normalized(string(p,'q',100));rows=[]
        for a in many(c,'select question,answer,segment from answers where course=?',(cid,)):
            ref=reference(c,cid,a['segment'])
            if ref:
                similarity=SequenceMatcher(None,query,normalized(a['question'])).ratio()
                if similarity>=.44:rows.append(dict(score=similarity,q=a['question'],answer=a['answer'],video=ref['video'],start=ref['start']))
        return {'rows':sorted(rows,key=lambda r:-r['score'])[:3]}
    if op=='script':
        check(teacher,'需要本課教師權限',403)
        sid=p.get('id');version=p.get('version');stage=p.get('stage')
        check(stage in ('approved','returned') and type(version) is int and version>0,'審核狀態無效')
        check(one(c,'select 1 from scripts where id=? and course=? and version=?',(sid,cid,version)),'此分鏡已有新版',409)
        check(not one(c,"select 1 from shorts where script=? and stage in ('pending','published')",(sid,)),'成品已送審',409)
        c.execute('insert or replace into campus_scripts values(?,?,?,?,?,?)',(sid,version,stage,who,string(p,'remark',500),now()))
        return {}
    if op=='add':
        video=p.get('video','');start=p.get('start',0);due=p.get('due',0)
        check(type(due) is int and due>=0 and type(start) is int and start>=0,'日期或時間無效')
        check(not video or one(c,'select 1 from mounts where course=? and video=?',(cid,video)),'教材不在本課')
        opts=p.get('options');correct=p.get('correct')
        check(isinstance(opts,list) and 2<=len(opts)<=6 and all(isinstance(s,str) and 0<len(s.strip())<=150 for s in opts) and type(correct) is int and 0<=correct<len(opts),'題目選項不完整')
        key=uid();c.execute('insert into campus_tasks values(?,?,?,?,?,?,?,?,?,?,?)',(key,cid,video,start,string(p,'title',70),string(p,'q'),dumps(opts),correct,string(p,'hint'),str(p.get('example',''))[:300],due))
        return {'id':key}
    if op in ('hint','answer'):
        q=allq.get(p.get('id'));check(q,'找不到題目',404)
        if op=='hint':
            level=p.get('level',1);check(level in (1,2,3),'提示層級無效')
            return {'text':[q['title']+'：先找出這題要控制的行為。',q['hint'],q['example'] or q['hint']][level-1],'video':q['video'],'start':q['start']}
        check(not q['due'] or now()<=q['due'],'已超過截止時間',409)
        n=p.get('choice');check(type(n) is int and 0<=n<len(q['options']),'請先選擇答案')
        ok=int(n==q['correct']);c.execute('insert into campus_answers values(?,?,?,?,?,?,?)',(uid(),cid,q['id'],who,n,ok,now()))
        return {'passed':ok,'text':q['hint']}
    if op=='group':
        title=string(p,'title',45);check(not one(c,'select 1 from campus_groups where course=? and title=?',(cid,title)),'組名重複')
        key=uid();c.execute('insert into campus_groups values(?,?,?)',(key,cid,title));c.execute('insert into campus_members values(?,?)',(key,who));return {'id':key}
    if op=='join':
        team=p.get('team');check(one(c,'select 1 from campus_groups where course=? and id=?',(cid,team)),'找不到小組',404)
        if p.get('join') is True:c.execute('insert or ignore into campus_members values(?,?)',(team,who))
        else:c.execute('delete from campus_members where team=? and user=?',(team,who))
        return {}
    if op in ('post','share'):
        team=p.get('team','');parent=p.get('parent','');work=''
        if parent:
            orig=one(c,"select * from campus_posts where id=? and course=? and parent=''",(parent,cid));check(orig,'討論已移除',404);team=orig['team']
        group_ok(team)
        if op=='share':
            work=p.get('work');check(one(c,"select 1 from lab_work where id=? and student=? and course=? and status='approved'",(work,who,cid)),'僅能分享自己已通過的作品',403)
            check(not parent and not one(c,'select 1 from campus_posts where course=? and work=?',(cid,work)),'此作品已分享')
        key=uid();c.execute('insert into campus_posts values(?,?,?,?,?,?,?,?)',(key,cid,who,team,parent,work,string(p,'body',1800),now()))
        if parent and orig['author']!=who:note(c,orig['author'],cid,'討論收到回覆',u['name']+' 已回覆你的班級討論。')
        return {'id':key}
    if op=='portfolio':
        rows=many(c,"select w.id,v.title,w.code,w.attempt,w.feedback,w.grade from lab_work w join videos v on v.id=w.video where w.student=? and w.course=? and w.status='approved' order by w.rowid",(who,cid))
        ids=p.get('selected');check(isinstance(ids,list) and len(ids)<=500,'請選擇作品')
        return {'items':[dict(r,code=json.loads(r['code'])) for r in rows if r['id'] in ids]}
    if op=='project':
        post=one(c,"select * from campus_posts where id=? and course=? and work!=''",(p.get('id'),cid));check(post,'分享已撤回',404);group_ok(post['team'])
        row=one(c,'select code from lab_work where id=?',(post['work'],));return {'code':json.loads(row['code'])}
    if op=='withdraw' or op=='moderate':
        post=one(c,'select * from campus_posts where id=? and course=?',(p.get('id'),cid));check(post,'找不到內容',404)
        check((op=='withdraw' and post['author']==who) or (op=='moderate' and teacher),'沒有管理權限',403)
        c.execute('delete from campus_posts where id=? or parent=?',(post['id'],post['id']));return {}
    if op=='import':
        import labs
        video=p.get('video');st=labs.action(c,u,k,'lab',{'video':video})
        check(st.get('video')==video and not st['draft'] and not st['history'],'此單元已有雲端作品，請保留原稿並選擇其他單元',409)
        return labs.action(c,u,k,'lab_save',dict(video=video,rev=st['rev'],code=p.get('code')))
    check(False,'未知工坊操作',404)
