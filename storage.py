import os, sqlite3, hashlib, secrets, hmac, json, time, uuid, re
from pathlib import Path
from contextlib import closing

ROOT = Path(__file__).resolve().parent
DATA = Path(os.getenv('FOCUSFLOW_DATA', str(ROOT / 'data'))).resolve()
MEDIA = DATA / 'media'
def now(): return int(time.time())
def uid(): return uuid.uuid4().hex
def dumps(v): return json.dumps(v,ensure_ascii=False,separators=(',',':'))
def db():
    c=sqlite3.connect(DATA/'focusflow.sqlite3', timeout=30)
    c.row_factory=sqlite3.Row
    c.execute('pragma foreign_keys=on')
    return c
def many(c,s,a=()): return [dict(r) for r in c.execute(s,a)]
def one(c,s,a=()): return next(iter(many(c,s,a)),None)
class Problem(Exception):
    def __init__(self,msg,status=400): self.msg,self.status=msg,status
def check(v,msg,status=400):
    if not v: raise Problem(msg,status)
def pw(raw,salt=None):
    salt=salt or secrets.token_hex(16)
    return salt+':'+hashlib.pbkdf2_hmac('sha256',raw.encode(),salt.encode(),190000).hex()
def verify(raw,stored):return hmac.compare_digest(pw(raw,stored.split(':')[0]),stored)
def digest(raw):return hashlib.sha256(raw.encode()).hexdigest()
SCHEMA="""
CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,email TEXT UNIQUE COLLATE NOCASE,name TEXT,role TEXT,password TEXT,active INT DEFAULT 1,quota INT DEFAULT 5);
CREATE TABLE IF NOT EXISTS sessions(id TEXT PRIMARY KEY,user TEXT REFERENCES users,expires INT);
CREATE TABLE IF NOT EXISTS attempts(email TEXT PRIMARY KEY,n INT,ts INT);
CREATE TABLE IF NOT EXISTS resets(user TEXT PRIMARY KEY,hash TEXT,expires INT,tries INT);
CREATE TABLE IF NOT EXISTS courses(id TEXT PRIMARY KEY,title TEXT,description TEXT,stage TEXT,teacher TEXT REFERENCES users);
CREATE TABLE IF NOT EXISTS roster(course TEXT REFERENCES courses,user TEXT REFERENCES users,active INT,PRIMARY KEY(course,user));
CREATE TABLE IF NOT EXISTS blobs(id TEXT PRIMARY KEY,owner TEXT,filename TEXT,mime TEXT,size INT,path TEXT);
CREATE TABLE IF NOT EXISTS blob_hashes(owner TEXT, hash TEXT, blob TEXT REFERENCES blobs, PRIMARY KEY(owner,hash));
CREATE TABLE IF NOT EXISTS videos(id TEXT PRIMARY KEY,owner TEXT,title TEXT,blob TEXT,yt TEXT,status TEXT,error TEXT DEFAULT '',batch TEXT,stamp INT,poster TEXT DEFAULT '');
CREATE TABLE IF NOT EXISTS mounts(course TEXT REFERENCES courses,video TEXT REFERENCES videos,PRIMARY KEY(course,video));
CREATE TABLE IF NOT EXISTS segments(id TEXT PRIMARY KEY,video TEXT REFERENCES videos,start REAL,end REAL,title TEXT,body TEXT,tags TEXT);
CREATE INDEX IF NOT EXISTS idx_segments_video ON segments(video);
CREATE TABLE IF NOT EXISTS watches(user TEXT,course TEXT,video TEXT,PRIMARY KEY(user,course,video));
CREATE TABLE IF NOT EXISTS threads(id TEXT PRIMARY KEY,user TEXT,course TEXT,title TEXT,channel TEXT,stamp INT);
CREATE TABLE IF NOT EXISTS turns(id TEXT PRIMARY KEY,thread TEXT REFERENCES threads,user TEXT,course TEXT,q TEXT,answer TEXT,refs TEXT,status TEXT,stamp INT,source TEXT);
CREATE INDEX IF NOT EXISTS idx_turns_user ON turns(user,stamp);
CREATE TABLE IF NOT EXISTS faq(course TEXT,q TEXT,answer TEXT,refs TEXT,PRIMARY KEY(course,q));
CREATE TABLE IF NOT EXISTS scripts(id TEXT PRIMARY KEY,course TEXT,topic TEXT,evidence TEXT,versions TEXT,version INT,stage TEXT,author TEXT);
CREATE TABLE IF NOT EXISTS shorts(id TEXT PRIMARY KEY,script TEXT UNIQUE REFERENCES scripts,course TEXT,version INT,scriptversion INT,blob TEXT,stage TEXT,history TEXT,stamp INT);
CREATE TABLE IF NOT EXISTS notes(id TEXT PRIMARY KEY,user TEXT,course TEXT,title TEXT,body TEXT,seen INT,stamp INT);
CREATE TABLE IF NOT EXISTS reports(id TEXT PRIMARY KEY,user TEXT,category TEXT,severity TEXT,body TEXT,stage TEXT,remark TEXT,stamp INT);
CREATE TABLE IF NOT EXISTS events(id TEXT PRIMARY KEY,user TEXT,course TEXT,action TEXT,stamp INT);
CREATE TABLE IF NOT EXISTS vectors(id TEXT,model TEXT,fingerprint TEXT,coords TEXT,PRIMARY KEY(id,model));
"""
def seed():
    DATA.mkdir(parents=True,exist_ok=True);MEDIA.mkdir(exist_ok=True)
    with closing(db()) as c, c:
        c.execute('pragma journal_mode=WAL');c.executescript(SCHEMA)
        import classroom, knowledge, reels
        c.executescript(classroom.SCHEMA)
        c.executescript(knowledge.SCHEMA)
        c.executescript(reels.SCHEMA)
        import publishing
        c.executescript(publishing.SCHEMA)
        import briefs
        c.executescript(briefs.SCHEMA)
        import campus
        c.executescript(campus.SCHEMA)
        import labs,pathway
        c.executescript(pathway.SCHEMA)
        c.executescript(labs.SCHEMA)
        import edition
        classroom.clean_removed_files(c)
        if one(c,"select 1 from preferences where key='web_catalog_6'"):
            edition.install(c)
            knowledge.initialize(c)
            return
        if not one(c,'select id from users limit 1'):
            secret=secrets.token_urlsafe(11);hashed=pw(secret)
            (DATA/'首次啟動帳號.txt').write_text('示範帳號共用初始密碼：'+secret+'\n學生 A：student@focusflow.demo\n學生 B：learner@focusflow.demo\n教師：teacher@focusflow.demo\n管理員：admin@focusflow.demo\n請勿將本機示範主機直接公開到網際網路。',encoding='utf-8')
            for id,name,role in [('student','林小禾','student'),('learner','陳予安','student'),('teacher','徐老師','teacher'),('admin','管理員','admin')]:
                c.execute('insert into users(id,email,name,role,password) values(?,?,?,?,?)',(id,id+'@focusflow.demo',name,role,hashed))
        else:
            # Retain the old data and its media. Never retire a renamed or extended course.
            for key,title in [('ai','AI 入門基礎課'),('cv','OpenCV 影像入門')]:
                extra=one(c,"select 1 from mounts m join videos v on m.video=v.id where m.course=? and (v.batch!='seed' or v.batch is null)",(key,))
                if not extra and not one(c,"select 1 from roster where course=? and user not in ('student','learner')",(key,)):
                    c.execute("update courses set stage='archived' where id=? and title=? and teacher='teacher'",(key,title))
        for id,title,desc in json.loads((ROOT/'seed/courses.json').read_text(encoding='utf-8')):
            if id in edition.NEW | edition.INTERACTIVE:continue
            c.execute("insert into courses values(?,?,?,'published','teacher')",(id,title,desc))
            c.execute("insert into roster values(?,'student',1)",(id,))
            if id in ('css','layout','rwd','motion'):
                c.execute("insert into roster values(?,'learner',1)",(id,))
        for l in json.loads((ROOT/'seed/lessons.json').read_text(encoding='utf-8')):
            if l['course'] in edition.NEW | edition.INTERACTIVE:continue
            v=l['id'];c.execute("insert into videos(id,owner,title,blob,status,batch,stamp,poster) values(?,'teacher',?,?,'ready','seed',?,?)",(v,l['title'],v,now(),v+'.jpg'));c.execute('insert into mounts values(?,?)',(l['course'],v))
            for i,(title,sub,body,tags) in enumerate(l['sections']):
                c.execute('insert into segments values(?,?,?,?,?,?,?)',(v+'-'+str(i),v,i*8,i*8+8,title,body,tags))
            for blob in [v]+[v+'-'+str(i)+'-p' for i in range(3)]:
                f=ROOT/'seed'/(blob+'.mp4');c.execute("insert into blobs values(?,'teacher',?,'video/mp4',?,?)",(blob,f.name,f.stat().st_size,'seed/'+f.name))
        for l in json.loads((ROOT/'seed/lessons.json').read_text(encoding='utf-8')):
            if l['course'] in edition.NEW | edition.INTERACTIVE:continue
            cid,seg,q=l['course'],l['id']+'-1',l['question']
            t=uid();s=one(c,'select s.*,v.title as videoTitle from segments s join videos v on v.id=s.video where s.id=?',(seg,))
            c.execute("insert into threads values(?,'student',?,?,'web',?)",(t,cid,q,now()))
            c.execute("insert into turns values(?,?,'student',?,?,?,?,?,?,?)",(uid(),t,cid,q,s['body'],dumps([s]),'answered',now()-86400,'sample'))
        c.execute("insert into preferences values('web_catalog_6','1')")
        edition.install(c)
        knowledge.initialize(c)

def event(c,u,course,kind):c.execute('insert into events values(?,?,?,?,?)',(uid(),u,course,kind,now()))
def note(c,u,cid,title,body='',kind=None,target=None):
    key=uid()
    c.execute('insert into notes values(?,?,?,?,?,0,?)',(key,u,cid,title,body,now()))
    if kind and target:
        c.execute('insert into note_links values(?,?,?)',(key,kind,target))
def notify(c,cid,title,body='',kind=None,target=None):
    for r in many(c,"select r.user from roster r join courses k on k.id=r.course join users u on u.id=r.user where r.course=? and r.active=1 and u.active=1 and k.stage='published'",(cid,)):
        note(c,r['user'],cid,title,body,kind,target)
def course_ok(c,u,cid,manage=False):
    k=one(c,'select * from courses where id=?',(cid,));check(k,'找不到課程',404)
    if u['role']=='admin' or (u['role']=='teacher' and k['teacher']==u['id']):return k
    check(not manage and u['role']=='student' and k['stage']=='published' and one(c,'select 1 from roster where course=? and user=? and active=1',(cid,u['id'])),'未取得這門課的權限',403);return k
def blobpath(b):return (ROOT/b['path']) if b['path'].startswith('seed/') else MEDIA/b['id']
