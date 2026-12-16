"""Single local worker. Jobs are claimed in a transaction and survive restarts."""
import math
import os
import subprocess
import threading
import time
from contextlib import closing
from storage import db, check, one, many, digest, dumps, now, blobpath, Problem
import knowledge
import vectors

wake=threading.Event()
model_cache={}

def update(c, task, progress, detail):
    c.execute("update tasks set progress=?,detail=?,updated=? where id=? and state='running'",
              (progress,detail,now(),task['id']))
    c.commit()

def next_job(c):
    c.execute('begin immediate')
    job=one(c,"select * from tasks where state='queued' order by rowid limit 1")
    if job:
        c.execute("update tasks set state='running',updated=? where id=?",(now(),job['id']))
        if job['kind']!='embedding':
            c.execute("update videos set status='processing' where id=?",(job['video'],))
    c.commit()
    return job

def run_stt(c,task,path):
    check(os.getenv('FF_STT')=='1','語音辨識尚未啟用，請設定 FF_STT。')
    update(c,task,2,'載入語音模型')
    from faster_whisper import WhisperModel
    model_name=os.getenv('FF_WHISPER_MODEL','small')
    if model_name not in model_cache:
        model_cache[model_name]=WhisperModel(model_name,device='cpu',compute_type='int8')
    model=model_cache[model_name]
    update(c,task,5,'讀取音軌')
    stream,info=model.transcribe(str(path),language=os.getenv('FF_LANGUAGE','zh') or None,vad_filter=True)
    duration=float(info.duration or 0)
    rows=[]
    last=0
    for segment in stream:
        if segment.text.strip() and segment.end>segment.start:
            rows.append((float(segment.start),float(segment.end),segment.text.strip()))
        if time.monotonic()-last>=.8:
            percent=min(94,5+int(segment.end/max(1,duration)*89))
            update(c,task,percent,f'已辨識 {int(segment.end)} 秒，取得 {len(rows)} 段')
            last=time.monotonic()
    check(rows,'無可辨識語音，請檢查原音或匯入字幕。')
    return sorted(rows)

def extract_embedded(path):
    from learning import cues
    cmd=['ffmpeg','-nostdin','-loglevel','error','-i',str(path),'-map','0:s:0','-f','srt','pipe:1']
    try:
        out=subprocess.run(cmd,capture_output=True,check=True,timeout=120).stdout
    except (subprocess.SubprocessError,OSError):
        raise Problem('無法讀取內嵌文字字幕，請改附 SRT／VTT 或啟用語音辨識。')
    check(out and len(out)<=16000000,'無可用內嵌字幕或字幕過大')
    return cues(out.decode('utf-8-sig'))

def embeddings(c,task):
    video=task['video']
    while True:
        cfg=knowledge.config(c)
        model=cfg['embedding']
        check(cfg['semantic'] and cfg['generate'] and model,'語意模式已停用或模型尚未設定。')
        check(one(c,'select 1 from mounts where video=?',(video,)),'教材已解除掛載。')
        pending=many(c,'''select s.id,s.body from segments s left join vectors e on s.id=e.id and e.model=?
                   where s.video=? and e.id is null''',(model,video))
        total=one(c,'select count(*) n from segments where video=?',(video,))['n']
        if not pending:
            c.execute('begin immediate')
            if not one(c,'''select s.id from segments s left join vectors e on s.id=e.id and e.model=?
                      where s.video=? and e.id is null''',(model,video)):
                return
            c.commit()
            continue
        for i,s in enumerate(pending):
            if not knowledge.config(c)['semantic']:
                raise Problem('語意模式已停用。')
            if not one(c,'select 1 from segments s join mounts m on s.video=m.video where s.id=?',(s['id'],)):
                break
            done=total-len(pending)+i
            knowledge.count_call(c,'embedding')
            update(c,task,int(95*done/max(1,total)),f'已向量化 {done} / {total} 段')
            values=vectors.embed(s['body'],False)
            c.execute('''insert or replace into vectors(id,model,fingerprint,coords)
                select id,?,?,? from segments where id=? and body=?''',
                (model,digest(s['body']),dumps(values),s['id'],s['body']))
            c.commit()

def process_next(c):
    task=next_job(c)
    if not task:
        return False
    video=task['video']
    try:
        if task['kind']=='embedding':
            embeddings(c,task)
            c.execute('delete from faq where course in (select course from mounts where video=?)',(video,))
        else:
            source=one(c,'select b.* from blobs b join videos v on b.id=v.blob where v.id=?',(video,))
            check(source and blobpath(source).is_file(),'缺少原始影片。')
            if task['kind']=='speech':
                knowledge.count_call(c,'speech')
                rows=run_stt(c,task,blobpath(source))
                label='語音辨識'
            else:
                update(c,task,10,'讀取內嵌文字軌')
                rows=extract_embedded(blobpath(source))
                label='影片內嵌字幕'
            update(c,task,96,'更新逐字稿與本機索引')
            knowledge.replace_segments(c,video,[{'start':a,'end':b,'body':body} for a,b,body in rows],None,label)
        c.execute("""update tasks set state='done',progress=100,detail='已完成',updated=? where id=?""",
                  (now(),task['id']))
        c.commit()
    except Exception as exc:
        c.rollback()
        message=exc.msg if isinstance(exc,Problem) else f'處理失敗（{type(exc).__name__}），請核對模型、音軌或連線後重試。'
        c.execute("update tasks set state='failed',detail=?,updated=? where id=?",(message,now(),task['id']))
        if task['kind']!='embedding':
            state='ready' if one(c,'select 1 from segments where video=?',(video,)) else 'failed'
            c.execute('update videos set status=?,error=? where id=?',(state,message,video))
        c.commit()
    return True

def worker():
    while True:
        wake.wait(2)
        wake.clear()
        with closing(db()) as c:
            while process_next(c):
                pass
