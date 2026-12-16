"""Teacher-authored design briefs with immutable code and assessment snapshots."""
from storage import check,one,many,uid,now,dumps,note
import json
SCHEMA="""
create table if not exists briefs(id text primary key,course text,title text,brief text,criteria text,due integer);
create table if not exists brief_work(id text primary key,brief text,student text,version integer,code text,reflection text,stamp integer,status text,grade integer,feedback text,scores text,unique(brief,student,version));
"""
def action(c,u,k,op,p):
    teacher=u['role']!='student';cid=k['id'];who=u['id']
    def text(field,limit):
        value=p.get(field);check(isinstance(value,str) and 0<len(value.strip())<=limit,'請填妥欄位');return value.strip()
    if op=='list':
        items=many(c,'select * from briefs where course=? order by rowid desc',(cid,))
        for t in items:
            t['criteria']=json.loads(t['criteria'])
            t['works']=many(c,"select w.id,w.version,w.stamp,w.status,w.grade,w.feedback,w.scores,u.name from brief_work w join users u on u.id=w.student where brief=? and (? or student=?) order by w.rowid desc",(t['id'],int(teacher),who))
        return {'items':items}
    if op=='add':
        check(teacher,'需要教師身分',403);criteria=p.get('criteria');due=p.get('due',0)
        check(type(due) is int and due>=0 and isinstance(criteria,list) and 1<=len(criteria)<=5 and all(isinstance(s,str) and 0<len(s.strip())<=100 for s in criteria),'請填寫 1 至 5 項評分規準及有效的截止時間')
        key=uid();c.execute('insert into briefs values(?,?,?,?,?,?)',(key,cid,text('title',100),text('brief',3000),dumps(criteria),due))
        return {'id':key}
    if op=='submit':
        check(not teacher,'需要學生身分',403);t=one(c,'select * from briefs where id=? and course=?',(p.get('id'),cid));check(t,'作業不存在',404)
        check(not t['due'] or now()<=t['due'],'作業已截止',409)
        last=one(c,'select version,status from brief_work where brief=? and student=? order by version desc limit 1',(t['id'],who))
        check(not last or last['status']=='returned','本版已繳交',409);v=1 if not last else last['version']+1
        code=p.get('code');check(isinstance(code,dict) and set(code)=={'html','css','js'} and all(isinstance(s,str) and len(s)<=30000 for s in code.values()) and code['html'].strip(),'請填寫有效的網頁作品')
        work=uid();c.execute("insert into brief_work values(?,?,?,?,?,?,?,'pending',null,'','[]')",(work,t['id'],who,v,dumps(code),text('reflection',1500),now()));note(c,k['teacher'],cid,'自訂專題已繳交',t['title']+' · '+u['name']);return {'id':work}
    w=one(c,'select w.*,b.course,b.criteria,b.title from brief_work w join briefs b on b.id=w.brief where w.id=? and b.course=?',(p.get('id'),cid));check(w,'找不到作品',404);check(teacher or w['student']==who,'無法讀取他人的作業',403)
    if op=='open':return {'code':json.loads(w['code']),'reflection':w['reflection']}
    check(teacher and op=='review','需要教師身分',403);status=p.get('status');scores=p.get('scores')
    check(w['status']=='pending','已批改這一版',409);check(status in ('approved','returned') and isinstance(scores,list) and len(scores)==len(json.loads(w['criteria'])) and all(type(n) is int and 0<=n<=4 for n in scores),'請為每個面向選擇 0 至 4 級')
    grade=round(100*sum(scores)/(4*len(scores)));feedback=text('feedback',1500)
    c.execute('update brief_work set status=?,grade=?,feedback=?,scores=? where id=?',(status,grade,feedback,dumps(scores),w['id']));note(c,w['student'],cid,'自訂專題已批改',w['title']+' · '+feedback[:120]);return {'grade':grade}
