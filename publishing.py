"""Explicit, resumable upload of a teacher-approved short to the configured channel."""
import http.client,json,os,re,urllib.request,urllib.parse,urllib.error
from storage import DATA,check,Problem,one,now,course_ok,blobpath
SCHEMA="""create table if not exists youtube_exports(asset text,version integer,session text,video text,primary key(asset,version));"""
def ready():return all(os.getenv(k) for k in ('FF_YT_CLIENT_ID','FF_YT_CLIENT_SECRET','FF_YT_REFRESH_TOKEN'))
def token():
    data={k:os.getenv('FF_YT_'+k.upper()) for k in ('client_id','client_secret','refresh_token')};data['grant_type']='refresh_token'
    r=urllib.request.Request('https://oauth2.googleapis.com/token',urllib.parse.urlencode(data).encode(),method='POST')
    with urllib.request.urlopen(r,timeout=20) as reply:return json.load(reply)['access_token']
def upload(c,u,p):
    cid=p.get('course');course_ok(c,u,cid,True);check(p.get('confirm') is True,'請確認要傳送此成品到設定的頻道')
    h=one(c,"select h.*,s.topic from shorts h join scripts s on s.id=h.script where h.course=? and h.id=? and h.stage='published'",(cid,p.get('id')));check(h and h['version']==p.get('version'),'僅限目前已核准發布的成品',409)
    key=(h['id'],h['version']);row=one(c,'select * from youtube_exports where asset=? and version=?',key)
    if row and row['video']:return {'video':row['video']}
    check(ready(),'管理員尚未設定頻道授權',503)
    blob=one(c,'select * from blobs where id=?',(h['blob'],));file=blobpath(blob);n=file.stat().st_size
    try:
        auth={'Authorization':'Bearer '+token()}
        url=row['session'] if row else ''
        if not url:
            endpoint='https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status'
            meta={'snippet':{'title':h['topic'][:95],'description':'FocusFlow 課程短片','categoryId':'27'},'status':{'privacyStatus':'unlisted'}}
            request=urllib.request.Request(endpoint,json.dumps(meta).encode(),method='POST',headers={**auth,'Content-Type':'application/json','X-Upload-Content-Length':str(n),'X-Upload-Content-Type':blob['mime']})
            with urllib.request.urlopen(request,timeout=25) as res:url=res.headers['Location']
            parsed=urllib.parse.urlsplit(url);check(parsed.scheme=='https' and (parsed.hostname or '').endswith('.googleapis.com'),'上傳服務回傳無效位置',502)
            c.execute('insert or replace into youtube_exports values(?,?,?,?)',key+(url,''));c.commit()
        loc=urllib.parse.urlsplit(url);path=loc.path+('?'+loc.query if loc.query else '')
        conn=http.client.HTTPSConnection(loc.hostname,timeout=75)
        try:
            conn.request('PUT',path,body=b'',headers={**auth,'Content-Range':'bytes */'+str(n),'Content-Length':'0'})
            reply=conn.getresponse();body=reply.read();status=reply.status
            if status==308:
                rg=re.fullmatch(r'bytes=0-(\d+)',reply.getheader('Range',''));offset=int(rg[1])+1 if rg else 0
                with file.open('rb') as f:
                    f.seek(offset);conn.request('PUT',path,body=f,headers={**auth,'Content-Type':blob['mime'],'Content-Length':str(n-offset),'Content-Range':f'bytes {offset}-{n-1}/{n}'})
                    reply=conn.getresponse();body=reply.read();status=reply.status
            if status in (404,410):
                c.execute('delete from youtube_exports where asset=? and version=?',key);c.commit();raise Problem('上傳工作已過期。請檢查頻道後再開始新的上傳。',409)
            check(status in (200,201),'外部上傳未完成，可於稍後接續',502)
            vid=json.loads(body)['id'];check(isinstance(vid,str) and re.fullmatch(r'[A-Za-z0-9_-]{11}',vid),'頻道未回傳影片編號',502)
            c.execute('update youtube_exports set video=? where asset=? and version=?',(vid,)+key)
            return {'video':vid}
        finally:conn.close()
    except (OSError,ValueError,KeyError,http.client.HTTPException):raise Problem('頻道授權或連線失敗，請確認設定後再試。',502)
