"""Personal study timeline and instructor gradebook."""
import math
from storage import one,many,check,uid,now
from labs import VIDEOS

SCHEMA="""
CREATE TABLE IF NOT EXISTS lesson_memos(
 id TEXT PRIMARY KEY, student TEXT, course TEXT, video TEXT, point REAL,
 body TEXT, stamp INTEGER);
CREATE INDEX IF NOT EXISTS memo_lookup ON lesson_memos(student,course,video);
"""

def listing(c,student,course):
    rows=many(c,'''select v.id,v.title,v.yt,v.poster,v.status ready,p.position,p.duration,
        exists(select 1 from watches a where a.user=? and a.course=m.course and a.video=m.video) watched,
        d.rev,w.id work,w.status,w.grade,w.attempt,w.feedback
        from mounts m join videos v on v.id=m.video
        left join playback p on p.user=? and p.course=m.course and p.video=m.video
        left join lab_drafts d on d.student=? and d.course=m.course and d.video=m.video
        left join lab_work w on w.id=(select x.id from lab_work x where x.course=m.course
          and x.video=m.video and x.student=? order by x.attempt desc limit 1)
        where m.course=? order by v.rowid''',(student,student,student,student,course))
    for r in rows:
        r['practice']=r['id'] in VIDEOS and r['ready']=='ready'
        r['status']=r['status'] or ('draft' if r['rev'] else 'new')
        del r['rev']
    return rows

def roadmap(c,u,courses):
    check(u['role']=='student','僅供學生查看',403)
    result=[]
    for k in courses:
        for r in listing(c,u['id'],k['id']):
            r.update(course=k['id'],courseTitle=k['title'])
            r['memos']=many(c,'select id,point,body from lesson_memos where student=? and course=? and video=? order by point,stamp',(u['id'],k['id'],r['id']))
            result.append(r)
    return {'items':result}

def action(c,u,k,op,p):
    cid=k['id']
    if op=='gradebook':
        check(u['role'] in ('teacher','admin'),'需要授課教師權限',403)
        result=[]
        for s in many(c,"select u.id,u.name,u.email from roster r join users u on r.user=u.id where r.course=? and r.active=1 and u.active=1 and u.role='student' order by u.name",(cid,)):
            for r in listing(c,s['id'],cid):
                if not r['practice']:continue
                result.append(dict(student=s['id'],name=s['name'],email=s['email'],title=r['title'],video=r['id'],watched=r['watched'],work=r['work'],
                                   status=r['status'] if r['work'] else 'unsubmitted',attempt=r['attempt'] or 0,grade=r['grade']))
        return {'items':result}
    check(u['role']=='student','僅學生能使用個人筆記',403)
    video=p.get('video')
    check(isinstance(video,str) and one(c,'select 1 from mounts where course=? and video=?',(cid,video)),'此教材已移除',404)
    args=(u['id'],cid,video)
    if op=='memo_add':
        point,body=p.get('point'),p.get('body')
        check(type(point) in (float,int) and 0<=point<=86400 and math.isfinite(point),'時間格式有誤')
        check(isinstance(body,str) and 0<len(body.strip())<=500,'請輸入 1 到 500 字的筆記')
        c.execute('insert into lesson_memos values(?,?,?,?,?,?,?)',(uid(),)+args+(point,body.strip(),now()))
    if op=='memo_delete':
        check(isinstance(p.get('id'),str),'無效的筆記')
        check(c.execute('delete from lesson_memos where student=? and course=? and video=? and id=?',args+(p['id'],)).rowcount,'找不到筆記',404)
    return {'items':many(c,'select id,point,body from lesson_memos where student=? and course=? and video=? order by point,stamp',args)}

