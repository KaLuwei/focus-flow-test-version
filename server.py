import sys,shutil,mimetypes,webbrowser,socket,traceback
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from http.cookies import SimpleCookie
from service import *
def session(c,cookies):
    cookie=SimpleCookie()
    try:cookie.load(cookies)
    except Exception:pass
    sid=cookie.get('ff_session');key=digest(sid.value) if sid else ''
    u=one(c,'select u.* from sessions s join users u on u.id=s.user where s.id=? and s.expires>? and u.active=1',(key,now()));return key,u
class HTTP(BaseHTTPRequestHandler):
    def log_message(self,fmt,*args):pass
    def reply(self,code,body=b'',mime='application/json; charset=utf-8',headers=None):
        self.send_response(code);self.send_header('Content-Type',mime);self.send_header('Content-Length',str(len(body)));self.send_header('Cache-Control','no-store');self.send_header('X-Content-Type-Options','nosniff')
        for k,v in (headers or {}).items():self.send_header(k,v)
        self.end_headers();self.wfile.write(body)
    def run(self,post):
        try:
            url=urllib.parse.urlparse(self.path);path=url.path
            if post:
                length=int(self.headers.get('Content-Length','0'));check(length>=0,'無效長度')
                origin=self.headers.get('Origin');check(not origin or urllib.parse.urlparse(origin).netloc==self.headers.get('Host'),'來源不符',403)
                check(self.headers.get('X-FocusFlow')=='web','請使用 FocusFlow 用戶端',403)
            with closing(db()) as c,c:
                sess,u=session(c,self.headers.get('Cookie',''))
                if path=='/api' and post:
                    check(length<=16000000,'請求過大',413);p=json.loads(self.rfile.read(length));op=p.get('op');check(isinstance(op,str),'缺少操作')
                    if op not in ('home','detail','thread','studio','reports','admin','short_feed','progress','insights','knowledge','editor','ai_usage','jobs','audit','render_reel'):
                        c.execute('begin immediate')
                        sess,u=session(c,self.headers.get('Cookie',''))
                    headers={}
                    if op=='demo_login':
                        local=self.headers.get('Host','').split(':')[0] in ('127.0.0.1','localhost') and self.client_address[0]=='127.0.0.1'
                        check(local and not any(h.lower().startswith(('forwarded','x-forwarded')) for h in self.headers) and os.getenv('FF_DEMO_LOGIN','1')=='1','此環境未開放示範登入',403)
                    if op in ('demo_login','register','login','reset_request','reset_confirm'):
                        result=auth(c,op,p)
                        if '_token'in result:headers['Set-Cookie']='ff_session='+result.pop('_token')+'; Path=/; HttpOnly; SameSite=Strict; Max-Age=604800'
                    elif op=='logout':
                        c.execute('delete from sessions where id=?',(sess,));headers['Set-Cookie']='ff_session=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0';result={}
                    else:check(u,'請先登入',401);result=action(c,u,op,p)
                    c.commit()
                    if op=='delete_video':classroom.clean_removed_files(c)
                    if op in ('add_video','transcribe','captions','save_text','restore_text','ai_config','reindex','embedded','mount'):pipeline.wake.set()
                    self.reply(200,dumps(result).encode(),headers=headers);return
                if path=='/upload' and post:
                    check(u and u['role']=='teacher','需要教師權限',403);check(0<length<=500*1024*1024,'單支上限 500 MB',413)
                    name=Path(urllib.parse.unquote(self.headers.get('X-File-Name','video.mp4'))).name[:160];ext=Path(name).suffix.lower();check(ext in ('.mp4','.mov','.mkv','.webm'),'請上傳 MP4、MOV、MKV 或 WebM')
                    id=uid();f=MEDIA/id;fingerprint=hashlib.sha256()
                    try:
                        with f.open('xb') as out:
                            remaining=length
                            while remaining:
                                data=self.rfile.read(min(1048576,remaining));check(data,'上傳中斷');out.write(data);fingerprint.update(data);remaining-=len(data)
                        with f.open('rb') as inp:head=inp.read(32)
                        check(head[4:8] in (b'ftyp',b'moov',b'mdat',b'wide') or head.startswith(bytes.fromhex('1a45dfa3')),'內容不是支援的影片容器')
                        c.execute('begin immediate')
                        same=one(c,'select blob from blob_hashes where owner=? and hash=?',(u['id'],fingerprint.hexdigest()))
                        if same:
                            f.unlink();id=same['blob']
                        else:
                            c.execute('insert into blobs values(?,?,?,?,?,?)',(id,u['id'],name,mimetypes.guess_type(name)[0] or 'video/mp4',length,id))
                            c.execute('insert into blob_hashes values(?,?,?)',(u['id'],fingerprint.hexdigest(),id))
                        c.commit()
                    except Exception:f.unlink(missing_ok=True);raise
                    self.reply(200,dumps({'blob':id}).encode());return
                if path.startswith('/picture/') and not post:
                    check(u,'請先登入',401)
                    pic=classroom.get_picture(c,u,path.split('/')[-1])
                    self.reply(200,pic['content'],pic['mime'],{'Content-Security-Policy':"default-src 'none'"})
                    return
                if path.startswith('/media/') and not post:
                    check(u,'請先登入',401);check(u['role']!='admin','此媒體限教學工作區使用',403);parts=path.split('/');check(len(parts)==4,'媒體路徑錯誤')
                    typ,id=parts[2:];cid=urllib.parse.parse_qs(url.query).get('course',[''])[0];course_ok(c,u,cid)
                    if typ=='video':r=one(c,'select v.* from videos v join mounts m on m.video=v.id where v.id=? and m.course=?',(id,cid))
                    elif typ=='preview':
                        course_ok(c,u,cid,True)
                        r=one(c,'select r.blob from reel_previews r join scripts s on s.id=r.script where r.blob=? and s.course=?',(id,cid))
                    elif typ=='short':r=one(c,'select * from shorts where id=? and course=?',(id,cid));check(r and (u['role']!='student' or r['stage']=='published'),'成品尚未上架',403)
                    else:raise Problem('未知媒體',404)
                    check(r,'此教材已無存取權',403);b=one(c,'select * from blobs where id=?',(r['blob'],));check(b,'找不到播放檔',404);self.stream(blobpath(b),b['mime']);return
                if not post and path in ('/guide.mp4','/student-tour.mp4','/login-intro.mp4'):
                    self.stream(ROOT/'seed'/path[1:],'video/mp4');return
                if not post and path=='/offline.html':
                    from build_offline import render
                    self.reply(200,render().encode('utf-8'),'text/html; charset=utf-8')
                    return
                if not post and re.fullmatch('/[a-z0-9-]+[.]jpg',path):
                    jpg=ROOT/'seed'/path[1:]
                    check(jpg.is_file(),'找不到封面',404)
                    self.reply(200,jpg.read_bytes(),'image/jpeg');return
                if not post and path in ('/','/index.html','/style.css','/app.js','/classroom.js','/ai.js','/ai.css','/reels.js','/reels.css','/labs.css','/lessonlab.js','/playlab.js','/playlab.css','/practice.js','/labs.js','/pathway.js','/studio-icon.png','/studio-small.png','/briefs.js','/campus.js','/design.css','/manifest.webmanifest','/sw.js','/tour.js','/v18.js','/v18.css','/staff19.js','/staff19.css','/network.jpg','/dataset.jpg','/vision.jpg'):
                    f=(ROOT/'seed'/path[1:]) if path.endswith('.jpg') else ROOT/'static'/('index.html' if path=='/' else path[1:]);self.reply(200,f.read_bytes(),mimetypes.guess_type(f.name)[0] or 'text/plain');return
                raise Problem('找不到這個頁面',404)
        except (BrokenPipeError,ConnectionResetError):pass
        except Problem as e:self.reply(e.status,dumps({'error':e.msg}).encode())
        except (ValueError,TypeError,KeyError,IndexError,csv.Error):self.reply(400,dumps({'error':'請確認輸入格式與欄位'}).encode())
        except Exception:traceback.print_exc();self.reply(500,dumps({'error':'操作未完成，請查看啟動終端訊息。'}).encode())
    def stream(self,f,mime):
        check(f.is_file(),'播放檔遺失',404);n=f.stat().st_size;start,end=0,n-1;r=self.headers.get('Range')
        if r:
            m=re.fullmatch(r'bytes=(\d*)-(\d*)',r);check(m and (m[1] or m[2]),'無效媒體範圍',416)
            if m[1]:start=int(m[1]);end=min(int(m[2]),n-1) if m[2] else n-1
            else:start=max(0,n-int(m[2]))
            check(0<=start<=end<n,'範圍超出影片',416)
        self.send_response(206 if r else 200);self.send_header('Content-Type',mime);self.send_header('Accept-Ranges','bytes');self.send_header('Cache-Control','private, no-store');self.send_header('Content-Length',str(end-start+1))
        if r:self.send_header('Content-Range',f'bytes {start}-{end}/{n}')
        self.end_headers()
        with f.open('rb') as src:
            src.seek(start);left=end-start+1
            while left:
                chunk=src.read(min(left,262144))
                if not chunk:break
                self.wfile.write(chunk);left-=len(chunk)
    def do_GET(self):self.run(False)
    def do_POST(self):self.run(True)
def main():
    import errno
    try:
        srv=ThreadingHTTPServer(('127.0.0.1',int(os.getenv('FF_PORT','8765'))),HTTP)
    except OSError as exc:
        if exc.errno!=errno.EADDRINUSE or 'FF_PORT' in os.environ:
            raise
        srv=ThreadingHTTPServer(('127.0.0.1',0),HTTP)
    seed()
    threading.Thread(target=pipeline.worker,daemon=True).start()
    url='http://127.0.0.1:'+str(srv.server_port)
    print('\nfocus flow test version · '+url+'\n'+((DATA/'首次啟動帳號.txt').read_text(encoding='utf-8') if (DATA/'首次啟動帳號.txt').exists() else '請用原帳號登入。')+'\n關閉服務請按 Ctrl+C。',flush=True)
    if '--no-browser' not in sys.argv:webbrowser.open(url)
    try:srv.serve_forever()
    except KeyboardInterrupt:pass
    finally:srv.server_close()
if __name__=='__main__':main()
