"""Course-scoped retrieval, transcript versions and quality checks."""
import collections
import datetime
import json
import math
import os
import re
import unicodedata

from storage import check, many, one, now, digest, dumps, uid, event, notify

SCHEMA = """
CREATE TABLE IF NOT EXISTS lexical(
    id TEXT PRIMARY KEY REFERENCES segments(id) ON DELETE CASCADE, terms TEXT);
CREATE TABLE IF NOT EXISTS revisions(
    id INTEGER PRIMARY KEY AUTOINCREMENT,video TEXT REFERENCES videos(id) ON DELETE CASCADE,
    author TEXT,created INTEGER,reason TEXT,snapshot TEXT);
CREATE INDEX IF NOT EXISTS by_video_rev ON revisions(video,id);
CREATE TABLE IF NOT EXISTS tasks(
    id TEXT PRIMARY KEY,video TEXT REFERENCES videos(id) ON DELETE CASCADE,
    kind TEXT,state TEXT,progress INTEGER,detail TEXT,updated INTEGER);
CREATE UNIQUE INDEX IF NOT EXISTS active_task ON tasks(video,kind)
    WHERE state IN ('queued','running');
CREATE TABLE IF NOT EXISTS traces(
    turn TEXT PRIMARY KEY REFERENCES turns(id),method TEXT,query TEXT,candidates TEXT,
    elapsed INTEGER,model TEXT);
CREATE TABLE IF NOT EXISTS assessments(
    turn TEXT PRIMARY KEY REFERENCES turns(id),vote TEXT,verdict TEXT,comment TEXT,teacher TEXT);
CREATE TABLE IF NOT EXISTS answers(
    id TEXT PRIMARY KEY,course TEXT,question TEXT,normalized TEXT,answer TEXT,
    segment TEXT,proof TEXT,author TEXT,stamp INTEGER,UNIQUE(course,normalized));
CREATE TABLE IF NOT EXISTS preferences(key TEXT PRIMARY KEY,value TEXT);
CREATE TABLE IF NOT EXISTS meter(kind TEXT,day TEXT,amount INTEGER,PRIMARY KEY(kind,day));
CREATE INDEX IF NOT EXISTS turns_by_course_date ON turns(course,stamp);
"""

def day():
    return datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=8))).date().isoformat()

def count_call(c, kind):
    c.execute("""insert into meter values(?,?,1) on conflict(kind,day)
                 do update set amount=amount+1""",(kind,day()))

def config(c):
    stored = dict(c.execute("select key,value from preferences"))
    mode = stored.get('mode','auto')
    model = os.getenv('FF_GEMINI_MODEL','')
    embed = os.getenv('FF_EMBED_MODEL','')
    ready = bool(os.getenv('GEMINI_API_KEY') and model)
    return {'mode':mode,'limit':int(stored.get('limit','5')),
            'generate':ready and mode!='local',
            'semantic':mode=='semantic' or (mode=='auto' and os.getenv('FF_VECTOR')=='1'),
            'model':model,'embedding':embed,'ready':ready}

def configure(c, p):
    cfg=config(c)
    mode=p['mode']
    limit=int(p['limit'])
    check(mode in ('auto','local','generate','semantic') and 1<=limit<=15,'模式或檢索筆數不正確')
    if mode in ('generate','semantic'):
        check(cfg['ready'],'請先設定 Gemini 金鑰及回答模型',503)
    if mode=='semantic':
        check(cfg['embedding'],'請先設定向量模型',503)
    c.executemany('insert or replace into preferences values(?,?)',[('mode',mode),('limit',str(limit))])
    c.execute("delete from faq")
    if config(c)['semantic'] and cfg['ready'] and cfg['embedding']:
        schedule_indexes(c)
    return {'message':'已更新問答模式與檢索範圍。'}

def normalized(q):
    return re.sub(r'\W','',unicodedata.normalize('NFKC',q).casefold())

def tokens(text):
    words = re.findall(r'[a-z0-9]+|[\u3400-\u9fff]+',unicodedata.normalize('NFKC',text).lower())
    return sorted({part for word in words for part in
        ([word] if word.isascii() or len(word)<2 else [word[i:i+2] for i in range(len(word)-1)])})

def index_local(c, video=None, force=False):
    if force:
        c.execute('delete from lexical where id in (select id from segments where video=?)',(video,))
    sql = """select s.* from segments s left join lexical l on l.id=s.id where l.id is null"""
    rows=many(c,sql+(' and s.video=?' if video else ''),(video,) if video else ())
    c.executemany("insert or replace into lexical values(?,?)",
        [(s['id'],dumps(tokens(' '.join([s['body'],s['title'],s['tags']])))) for s in rows])
    return len(rows)

def queue_task(c, video, kind):
    existing=one(c,"select id from tasks where video=? and kind=? and state in ('queued','running')",(video,kind))
    if existing:
        return existing['id']
    key=uid()
    c.execute("insert into tasks values(?,?,?,'queued',0,'等待處理',?)",(key,video,kind,now()))
    if kind in ('speech','embedded'):
        c.execute("update videos set status='queued',error='' where id=?",(video,))
        c.execute('delete from faq where course in (select course from mounts where video=?)',(video,))
    return key

def schedule_indexes(c, video=None):
    cfg=config(c)
    if not (cfg['semantic'] and cfg['generate'] and cfg['embedding']):
        return
    sql="""select distinct s.video from segments s join videos v on v.id=s.video
           join mounts m on m.video=v.id left join vectors e on e.id=s.id and e.model=?
           where v.status='ready' and e.id is null"""
    for item in many(c,sql+(' and s.video=?' if video else ''),
                     (cfg['embedding'],video) if video else (cfg['embedding'],)):
        queue_task(c,item['video'],'embedding')

def initialize(c):
    index_local(c)
    c.execute("""update tasks set state='failed',detail='上次執行中斷，可重試。'
                 where state='running'""")
    c.execute("""update videos set status=case when exists(select 1 from segments where video=videos.id)
                 then 'ready' else 'failed' end,error='上次處理中斷，可重試。'
                 where status in ('queued','processing') and not exists(
                 select 1 from tasks where video=videos.id and state='queued' and kind in ('speech','embedded'))""")
    cfg=config(c)
    fingerprint=digest(dumps(cfg))
    previous=one(c,"select value from preferences where key='provider'")
    if not previous or previous['value']!=fingerprint:
        c.execute('delete from faq')
        c.execute("insert or replace into preferences values('provider',?)",(fingerprint,))
    schedule_indexes(c)

def get_video(c,u,cid,key,edit=False):
    row=one(c,'''select v.* from videos v join mounts m on m.video=v.id
        where m.course=? and v.id=?''',(cid,key))
    check(row,'找不到課程教材',403)
    if edit:
        check(u['role']=='admin' or row['owner']==u['id'],'僅原片擁有者或管理員可修改',403)
        check(row['status'] not in ('queued','processing'),'已有處理中的任務',409)
    return row

def segments(c,video):
    return many(c,'select * from segments where video=? order by start,end,rowid',(video,))

def version(c,video):
    return one(c,'select coalesce(max(id),0) n from revisions where video=?',(video,))['n']

def save_revision(c,video,author,reason,rows):
    c.execute('insert into revisions(video,author,created,reason,snapshot) values(?,?,?,?,?)',
              (video,author,now(),reason,dumps(rows)))

def replace_segments(c,video,submitted,author,reason):
    check(isinstance(submitted,list) and 0<len(submitted)<=15000,'請保留 1 至 15,000 個片段')
    before=segments(c,video)
    known={s['id']:s for s in before}
    retained=set()
    values=[]
    prior=-1
    for i,row in enumerate(submitted,1):
        check(isinstance(row,dict),'無效的片段格式')
        start,end=float(row['start']),float(row['end'])
        body=str(row.get('body') or '').strip()
        check(math.isfinite(start) and math.isfinite(end) and 0<=start<end and start>=prior,
              f'第 {i} 段時間無效，請按起點排序並確認結束晚於起點')
        check(0<len(body)<=4000,f'第 {i} 段需含 1 到 4,000 字')
        prior=start
        title=str(row.get('title') or body[:30]).strip()[:100] or body[:30]
        tags=str(row.get('tags') or '').strip()[:300].replace('，',',')
        old=known.get(row.get('id'))
        fields=(start,end,title,body,tags)
        if old and tuple(old[k] for k in ('start','end','title','body','tags'))==fields:
            check(old['id'] not in retained,'片段重複')
            retained.add(old['id'])
        else:
            values.append((uid(),video,*fields))
    if before and not version(c,video):
        save_revision(c,video,None,'原始逐字稿',before)
    removed=[(key,) for key in known if key not in retained]
    c.executemany('delete from vectors where id=?',removed)
    c.executemany('delete from segments where id=?',removed)
    c.executemany('insert into segments values(?,?,?,?,?,?,?)',values)
    c.execute("update videos set status='ready',error='' where id=?",(video,))
    index_local(c,video)
    save_revision(c,video,author,reason,segments(c,video))
    for item in many(c,'select course from mounts where video=?',(video,)):
        cid=item['course']
        c.execute('delete from faq where course=?',(cid,))
        title=one(c,'select title from videos where id=?',(video,))['title']
        notify(c,cid,'教材處理完成',title,'video',video)
    schedule_indexes(c,video)
    return {'version':version(c,video),'changed':len(values),'retained':len(retained)}

def editor(c,u,cid,p,op):
    v=get_video(c,u,cid,p['video'],op!='editor')
    key=v['id']
    if op=='editor':
        return {'video':v,'segments':segments(c,key),'version':version(c,key),
                'editable':u['role']=='admin' or v['owner']==u['id'],
                'courses':one(c,'select count(*) n from mounts where video=?',(key,))['n'],
                'history':many(c,'''select r.id,r.created,r.reason,u.name from revisions r
                    left join users u on u.id=r.author where r.video=? order by r.id desc''',(key,))}
    check(p.get('version')==version(c,key),'其他人已更新逐字稿，請重新開啟後再修改。',409)
    if op=='restore_text':
        old=one(c,'select snapshot from revisions where id=? and video=?',(p['revision'],key))
        check(old,'此版本不存在',404)
        rows=json.loads(old['snapshot'])
        reason='還原紀錄 '+str(p['revision'])
    else:
        rows=p['rows']
        reason='教師校訂'
    return replace_segments(c,key,rows,u['id'],reason)

def jobs(c,cid):
    cfg=config(c)
    rows=many(c,'''select v.id,v.title,v.status,v.owner,v.error,v.blob,v.yt,
        count(s.id) total,count(l.id) AS "indexed",count(e.id) embedded
        from videos v join mounts m on m.video=v.id
        left join segments s on s.video=v.id left join lexical l on l.id=s.id
        left join vectors e on e.id=s.id and e.model=?
        where m.course=? group by v.id order by v.rowid''',(cfg['embedding'],cid))
    for v in rows:
        v['jobs']=many(c,'''select kind,state,progress,detail,updated from tasks where video=?
           and rowid in (select max(rowid) from tasks where video=? group by kind)
           order by rowid desc''',(v['id'],v['id']))
    return {'videos':rows,'config':cfg}

def answer_key(c,cid,q):
    return one(c,'''select a.answer,s.*,v.title videoTitle from answers a
        join segments s on s.id=a.segment join mounts m on m.video=s.video and m.course=a.course
        join videos v on v.id=s.video where a.course=? and a.normalized=? and v.status='ready' ''',
        (cid,normalized(q)))

def reference(c,cid,key):
    return one(c,'''select s.*,v.title videoTitle from segments s join videos v on v.id=s.video
             join mounts m on m.video=v.id where s.id=? and m.course=? and v.status='ready' ''',(key,cid))

def curate(c,u,cid,p):
    question=str(p.get('question','')).strip()
    answer=str(p.get('answer','')).strip()
    key=normalized(question)
    check(0<len(question)<=50 and key and 0<len(answer)<=3000,'請提供問句與答案')
    source=reference(c,cid,p['segment'])
    check(source,'來源已異動，請重新選擇可用的片段',409)
    old=one(c,'select id from answers where course=? and normalized=?',(cid,key))
    check(not old or old['id']==p.get('id'),'這題已有教師答案，請從清單編輯。',409)
    if p.get('id'):
        check(one(c,'select 1 from answers where id=? and course=?',(p['id'],cid)),'找不到此答案',404)
    key_id=p.get('id') or uid()
    c.execute('insert or replace into answers values(?,?,?,?,?,?,?,?,?)',
              (key_id,cid,question,key,answer,source['id'],dumps(source),u['id'],now()))
    c.execute('delete from faq where course=?',(cid,))
    return {'id':key_id}

def assess(c,u,cid,op,p):
    turn=one(c,'select * from turns where id=? and course=?',(p['turn'],cid))
    check(turn,'找不到此回答',404)
    if op=='vote':
        check(u['role']=='student' and turn['user']==u['id'],'只可評價自己的回答',403)
        check(p['vote'] in ('useful','wrong',''),'請選擇評價')
        c.execute('''insert into assessments(turn,vote) values(?,?)
            on conflict(turn) do update set vote=excluded.vote''',(p['turn'],p['vote']))
    else:
        verdict=p['verdict']
        check(verdict in ('accurate','incorrect','partial',''),'請選擇查核結果')
        check(not verdict or (turn['status']=='answered' and json.loads(turn['refs'])),
              '此題沒有引用可查核，請改存備註或建立教師解答。')
        c.execute('''insert into assessments(turn,verdict,comment,teacher) values(?,?,?,?)
            on conflict(turn) do update set verdict=excluded.verdict,comment=excluded.comment,
            teacher=excluded.teacher''',(p['turn'],verdict,str(p.get('comment',''))[:1000],u['id']))
        if verdict in ('incorrect','partial'):
            c.execute('delete from faq where course=? and q=?',(cid,normalized(turn['q'])))
    return {}

def review_data(c,cid,p):
    offset=max(0,int(p.get('offset',0)))
    base=""" from turns t left join assessments a on a.turn=t.id
            left join traces x on x.turn=t.id where t.course=? and t.source!='sample' """
    summary=one(c,'''select count(*) total, count(case when t.status='answered' then 1 end) answered,
          count(case when t.status='no_match' then 1 end) missed,
          count(case when t.status='failed' then 1 end) failed,
          count(case when a.verdict='accurate' then 1 end) accurate,
          count(case when a.verdict!='' then 1 end) reviewed,
          count(case when a.vote='wrong' then 1 end) flagged,
          count(case when a.vote='useful' then 1 end) helpful'''+base,(cid,))
    condition={'flagged':" and a.vote='wrong'",'pending':" and t.status='answered' and t.refs!='[]' and coalesce(a.verdict,'')=''",
        'misses':" and t.status!='answered'",'reviewed':" and a.verdict!='' "}.get(p.get('filter'),'')
    rows=many(c,'''select t.id,t.q,t.answer,t.refs,t.status,t.stamp,t.source,x.method,x.query,
        x.candidates,x.elapsed,x.model,a.vote,a.verdict,a.comment'''+base+condition+
        ' order by t.rowid desc limit 21 offset ?',(cid,offset))
    for row in rows:
        row['refs']=json.loads(row['refs'])
        row['candidates']=json.loads(row['candidates'] or '[]')
    return {'summary':summary,'items':rows[:20],'more':len(rows)>20}

def usage(c):
    return {'config':config(c),'day':day(),'calls':dict(c.execute('select kind,amount from meter where day=?',(day(),))),
            'courses':many(c,'''select k.title, count(t.id) total,
                count(case when t.source='課內 FAQ' then 1 end) cached,
                count(case when t.source='教師解答' then 1 end) curated,
                count(case when t.status='no_match' then 1 end) missed,
                count(case when t.status='failed' then 1 end) failed
                from courses k left join turns t on t.course=k.id and t.source!='sample'
                and date(t.stamp,'unixepoch','+8 hours')=? group by k.id order by total desc''',(day(),))}
