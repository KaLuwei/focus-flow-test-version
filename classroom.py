"""Course activity, reports, linked notifications and original media lifecycle."""
import base64
import binascii
import json
import math
import re
import storage
from storage import dumps, check, course_ok, many, one, uid, now, event

SCHEMA = """
CREATE TABLE IF NOT EXISTS playback(
    user TEXT, course TEXT, video TEXT, position REAL, duration REAL, stamp INTEGER,
    PRIMARY KEY(user,course,video));
CREATE TABLE IF NOT EXISTS pictures(
    id TEXT PRIMARY KEY, owner TEXT REFERENCES users, purpose TEXT, mime TEXT, content BLOB);
CREATE TABLE IF NOT EXISTS case_context(
    report TEXT PRIMARY KEY REFERENCES reports, course TEXT, attachment TEXT REFERENCES pictures);
CREATE TABLE IF NOT EXISTS note_links(
    note TEXT PRIMARY KEY REFERENCES notes ON DELETE CASCADE, kind TEXT, target TEXT);
CREATE TABLE IF NOT EXISTS removed_files(id TEXT PRIMARY KEY);
CREATE INDEX IF NOT EXISTS by_course_turns ON turns(course,status);
CREATE INDEX IF NOT EXISTS by_video_mounts ON mounts(video);
CREATE INDEX IF NOT EXISTS by_recipient ON notes(user);
CREATE INDEX IF NOT EXISTS by_owner_picture ON pictures(owner,purpose);
"""

def save_picture(c, owner, purpose, encoded):
    if not encoded:
        return None
    check(isinstance(encoded, str), '請選擇 JPEG 或 PNG 圖片')
    try:
        data = base64.b64decode(encoded, validate=True)
    except (binascii.Error, ValueError):
        raise storage.Problem('圖片編碼錯誤')
    limit = 512000 if purpose == 'avatar' else 2000000
    check(20 < len(data) <= limit, '圖片過大或內容不完整')
    if data.startswith(b'\x89PNG\r\n\x1a\n') and data[12:16] == b'IHDR' and data[-8:-4] == b'IEND':
        mime = 'image/png'
    else:
        check(data.startswith(b'\xff\xd8\xff') and data.endswith(b'\xff\xd9'), '只接受 JPEG 或 PNG')
        mime = 'image/jpeg'
    if purpose == 'avatar':
        c.execute("delete from pictures where owner=? and purpose='avatar'", (owner,))
    key = uid()
    c.execute('insert into pictures values(?,?,?,?,?)',(key,owner,purpose,mime,data))
    return key

def get_picture(c, u, key):
    row = one(c, 'select * from pictures where id=?', (key,))
    check(row and (row['owner']==u['id'] or (u['role']=='admin' and row['purpose']=='report')),
          '無法查看此圖',403)
    return row

def file_report(c, u, p):
    body = str(p.get('body') or '').strip()
    check(0 < len(body) <= 2000, '請描述遇到的問題，最多 2,000 字')
    cid = p.get('course') or None
    if cid:
        course_ok(c,u,cid)
    key = uid()
    picture = save_picture(c,u['id'],'report',p.get('image'))
    category = str(p.get('category') or '其他')[:50]
    severity = str(p.get('severity') or '一般')[:30]
    c.execute("insert into reports values(?,?,?,?,?,'待處理','',?)",
              (key,u['id'],category,severity,body,now()))
    c.execute('insert into case_context values(?,?,?)',(key,cid,picture))
    for admin in many(c,"select id from users where active=1 and role='admin'"):
        storage.note(c,admin['id'],None,'收到問題回報',category+' · '+severity,'report',key)
    return {'report':key}

def reports(c, u, p):
    clauses, params = [], []
    if u['role'] != 'admin':
        clauses.append('r.user=?')
        params.append(u['id'])
    for name, field in [('course','ctx.course'),('category','r.category'),('stage','r.stage'),('id','r.id')]:
        if p.get(name):
            clauses.append(field+'=?')
            params.append(p[name])
    where = ' where '+' and '.join(clauses) if clauses else ''
    return many(c,'''select r.*,u.name,ctx.course,ctx.attachment,k.title courseTitle
        from reports r join users u on u.id=r.user
        left join case_context ctx on ctx.report=r.id left join courses k on k.id=ctx.course'''
        +where+' order by r.rowid desc',params)

def save_position(c, u, cid, p):
    check(u['role']=='student','僅學生能記錄進度',403)
    video = p['video']
    check(one(c,'select 1 from mounts where course=? and video=?',(cid,video)), '教材已移除',403)
    position, duration = float(p['position']), float(p['duration'])
    check(math.isfinite(position) and math.isfinite(duration) and 0<=position<=duration and duration>0,
          '播放時間無效')
    c.execute('insert or replace into playback values(?,?,?,?,?,?)',
              (u['id'],cid,video,position,duration,now()))
    raw=p.get('ranges',[])
    check(isinstance(raw,list) and len(raw)<=2000,'播放區間過多')
    previous=one(c,'select ranges from campus_coverage where student=? and course=? and video=?',(u['id'],cid,video))
    collected=json.loads(previous['ranges']) if previous else []
    for pair in raw:
        check(isinstance(pair,list) and len(pair)==2 and all(type(n) in (float,int) and math.isfinite(n) for n in pair) and 0<=pair[0]<=pair[1]<=duration+.1,'播放區間無效')
        collected.append([pair[0],min(pair[1],duration)])
    merged=[]
    for a,b in sorted(collected):
        if merged and a<=merged[-1][1]:merged[-1][1]=max(merged[-1][1],b)
        else:merged.append([a,b])
    c.execute('insert or replace into campus_coverage values(?,?,?,?)',(u['id'],cid,video,dumps(merged)))
    if sum(b-a for a,b in merged) >= duration*.8:
        c.execute('insert or ignore into watches values(?,?,?)',(u['id'],cid,video))
    return {}

def insights(c, cid):
    segments = many(c, """select s.*,v.title videoTitle from segments s join videos v on v.id=s.video
        join mounts m on m.video=v.id where m.course=? and v.status='ready'""",(cid,))
    by_id = {s['id']:s for s in segments}
    groups = {}
    misses = []
    for row in many(c, """select q,user,refs,status,stamp,source from turns
        where course=? and status in ('answered','no_match') order by rowid desc""",(cid,)):
        refs = json.loads(row['refs'])
        q = {'q':row['q'],'stamp':row['stamp'],'sample':row['source']=='sample'}
        if not refs:
            misses.append(q)
            continue
        ref = refs[0]
        s = by_id.get(ref['id'])
        if not s or any(s[f]!=ref.get(f) for f in ('body','start','end','video')):
            continue
        group = groups.setdefault(s['id'], {**s,'questions':[],'students':set()})
        group['questions'].append(q)
        group['students'].add(row['user'])
    scripts = {json.loads(r['evidence']).get('origin',json.loads(r['evidence']))['id']:r['id'] for r in many(c,"select id,evidence from scripts where course=? and id not like 'design-script-%'",(cid,))}
    for g in groups.values():
        g['people'] = len(g.pop('students'))
        g['n'] = len(g['questions'])
        g['example'] = g['questions'][0]['q']
        g['script'] = scripts.get(g['id'])
    return {'groups':sorted(groups.values(),key=lambda g:(-g['people'],-g['n'],g['start'])),
            'unanswered':misses}

def remove_video(c, u, p):
    key = p['video']
    v = one(c,'select * from videos where id=?',(key,))
    check(v and (v['owner']==u['id'] or u['role']=='admin'),'無權刪除該原片',403)
    check(v['status'] not in ('queued','processing'),'請等候教材處理完成',409)
    courses = many(c,'select course from mounts where video=? order by course',(key,))
    check(p.get('confirm')==v['title'] and sorted(p.get('affected',[]))==[r['course'] for r in courses],
          '請核對影片名稱和受影響課程後再刪除',409)
    for row in courses:
        c.execute('delete from faq where course=?',(row['course'],))
        event(c,u['id'],row['course'],'delete_video')
    c.execute("delete from notes where id in (select note from note_links where kind='video' and target=?)",(key,))
    c.execute('delete from vectors where id in (select id from segments where video=?)',(key,))
    for table in ['mounts','watches','playback','segments']:
        c.execute('delete from '+table+' where video=?',(key,))
    c.execute('delete from videos where id=?',(key,))
    blob = v['blob']
    if blob and re.fullmatch('[0-9a-f]{32}',blob) and not one(c,
            'select id from videos where blob=? union all select id from shorts where blob=?',(blob,blob)):
        c.execute('delete from blob_hashes where blob=?',(blob,))
        c.execute('delete from blobs where id=?',(blob,))
        c.execute('insert or ignore into removed_files values(?)',(blob,))
    return {'removed':len(courses)}

def clean_removed_files(c):
    # Only unlink after the metadata transaction committed. Retry busy files on restart.
    for item in many(c,'select id from removed_files'):
        key = item['id']
        if re.fullmatch('[a-f0-9]{32}',key) and not one(c,'select 1 from blobs where id=?',(key,)):
            try:
                (storage.MEDIA/key).unlink(missing_ok=True)
            except OSError:
                continue
            c.execute('delete from removed_files where id=?',(key,))
    c.commit()
