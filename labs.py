"""Course-bound practice drafts and immutable submission snapshots."""
import json
from storage import ROOT, check, one, many, now, uid, dumps, note, event

VIDEOS = {x['id'] for x in json.loads((ROOT/'seed/lessons.json').read_text(encoding='utf-8')) if not x.get('interactive') and x['id'] not in ('wayfinding','imgperf')}
SCHEMA = """
CREATE TABLE IF NOT EXISTS lab_drafts(
 course TEXT, video TEXT, student TEXT, rev INTEGER, code TEXT, stamp INTEGER,
 PRIMARY KEY(course, video, student));
CREATE TABLE IF NOT EXISTS lab_work(
 id TEXT PRIMARY KEY, course TEXT, video TEXT, student TEXT, attempt INTEGER,
 code TEXT, stamp INTEGER, status TEXT, reviewer TEXT, feedback TEXT, grade INTEGER,
 reviewed INTEGER, UNIQUE(course,video,student,attempt));
CREATE UNIQUE INDEX IF NOT EXISTS lab_waiting ON lab_work(course,video,student)
 WHERE status='pending';
"""
FIELDS = 'w.id,w.video,w.student,w.attempt,w.stamp,w.status,w.feedback,w.grade,w.reviewed'
def action(c,u,k,op,p):
    cid, who = k['id'], u['id']
    student = u['role']=='student'
    check(student == (op in ('lab','lab_save','lab_submit')), '身分不符',403)
    videos = [r for r in many(c,"select v.id,v.title from mounts m join videos v on m.video=v.id where m.course=? and v.status='ready' order by v.rowid",(cid,)) if r['id'] in VIDEOS]
    valid = {v['id'] for v in videos}
    if op=='lab_queue':
        rows = many(c,'select '+FIELDS+',u.name,u.email from lab_work w join users u on u.id=w.student where w.course=? order by (w.status="pending") desc,w.rowid desc',(cid,))
        return {'videos':videos,'items':rows}
    if op in ('lab_open','lab_review'):
        key=p.get('id')
        check(isinstance(key,str),'請選擇作業')
        work=one(c,'select * from lab_work where id=? and course=?',(key,cid))
        check(work,'查無作業',404)
        if op=='lab_open':
            work['code']=json.loads(work['code'])
            return work
        check(work['status']=='pending','此版本已批改，請重新整理',409)
        status, feedback, grade=p.get('status'),p.get('feedback'),p.get('grade')
        check(status in ('returned','approved'),'請選擇批改結果')
        check(isinstance(feedback,str) and 1<=len(feedback.strip())<=1500,'請輸入 1 至 1500 字評語')
        check((grade is None and status=='returned') or (type(grade) is int and 0<=grade<=100),'請輸入 0 至 100 的整數分數')
        rubric=p.get('rubric')
        if rubric is not None:
            check(isinstance(rubric,list) and len(rubric)==3 and all(type(x) is int and 0<=x<=4 for x in rubric),'各評分面向請選 0 至 4 級')
            c.execute('insert or replace into campus_rubrics values(?,?)',(key,dumps(rubric)))
            feedback+='\n分項評量（滿分 4） · 結構 '+str(rubric[0])+'／視覺 '+str(rubric[1])+'／互動 '+str(rubric[2])
        c.execute('update lab_work set status=?,feedback=?,grade=?,reviewer=?,reviewed=? where id=?',(status,feedback.strip(),grade,who,now(),key))
        label='作業通過' if status=='approved' else '作業退回修改'
        note(c,work['student'],cid,label,k['title']+' · '+feedback.strip()[:150],'lab',work['video'])
        event(c,who,cid,'lab_'+status)
        return {'status':status}
    video=p.get('video') or (videos[0]['id'] if videos else '')
    if op=='lab' and not videos and not video:
        return {'videos':[]}
    check(isinstance(video,str) and video in valid,'本課沒有這項實作',404)
    args=(cid,video,who)
    draft=one(c,'select rev,code,stamp from lab_drafts where course=? and video=? and student=?',args)
    rev=draft['rev'] if draft else 0
    last=one(c,'select attempt,status from lab_work where course=? and video=? and student=? order by attempt desc limit 1',args)
    if op=='lab':
        if draft:
            draft['code']=json.loads(draft['code'])
        history=many(c,'select '+FIELDS+' from lab_work w where course=? and video=? and student=? order by attempt desc',args)
        for v in videos:
            r=one(c,'select status from lab_work where course=? and video=? and student=? order by attempt desc limit 1',(cid,v['id'],who))
            v['status']=r['status'] if r else ('draft' if one(c,'select 1 from lab_drafts where course=? and video=? and student=?',(cid,v['id'],who)) else 'new')
        return {'videos':videos,'video':video,'draft':draft,'rev':rev,'history':history}
    check(not last or last['status']=='returned','這份作品已送出，退回後才能再修改',409)
    check(type(p.get('rev')) is int and p['rev']==rev,'另一個分頁已儲存，請先匯出目前作品再重新整理',409)
    code=p.get('code')
    check(isinstance(code,dict) and set(code)=={'html','css','js'} and all(isinstance(s,str) and len(s)<=30000 for s in code.values()),'每個編輯區最多 30,000 字')
    if op=='lab_submit':
        check(code['html'].strip(),'請先填寫 HTML')
    c.execute('insert or replace into lab_drafts values(?,?,?,?,?,?)',args+(rev+1,dumps(code),now()))
    if op=='lab_save':
        return {'rev':rev+1}
    attempt=(last['attempt'] if last else 0)+1
    key=uid()
    c.execute("insert into lab_work(id,course,video,student,attempt,code,stamp,status) values(?,?,?,?,?,?,?,'pending')",(key,)+args+(attempt,dumps(code),now()))
    title=next(v['title'] for v in videos if v['id']==video)
    note(c,k['teacher'],cid,'收到新作業',u['name']+' · '+title+' · 第 '+str(attempt)+' 版','lab_work',key)
    event(c,who,cid,'lab_submit')
    return {'id':key,'rev':rev+1,'attempt':attempt}
