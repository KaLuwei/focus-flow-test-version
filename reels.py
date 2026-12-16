"""Versioned storyboards and classroom-only short video releases."""
import base64
import binascii
import json
import shutil
import struct
import subprocess
import tempfile
from pathlib import Path
import storage
import knowledge
from storage import one,many,check,dumps,now,uid,Problem,course_ok,blobpath

SCHEMA = """
CREATE TABLE IF NOT EXISTS reel_previews(
    blob TEXT PRIMARY KEY, script TEXT, version INT, theme TEXT, duration INT, audio INT, stamp INT);
CREATE INDEX IF NOT EXISTS previews_by_script ON reel_previews(script,version);
CREATE TABLE IF NOT EXISTS reel_progress(
    user TEXT, asset TEXT, version INT, saved INT DEFAULT 0, watched INT DEFAULT 0,
    finished INT DEFAULT 0, stamp INT, PRIMARY KEY(user,asset,version));
"""
HEADS=['先想一想','先備概念','課堂重點','關鍵細節','連回教材','自我檢查','回想一下','帶走一句話']
VISUALS=['用問句開場，標出主題','顯示前一段教材','放大第一個重點','對照第二個重點','連結下一段教材','停下來自己作答','顯示回看時間碼','回顧今天的關鍵概念']

def snapshot(c,cid,e,g=None):
    rows=many(c,'''select s.*,v.title videoTitle from segments s join videos v on s.video=v.id
        join mounts m on m.video=s.video where m.course=? and s.video=? order by s.start,s.rowid''',(cid,e['video']))
    ix=next(i for i,r in enumerate(rows) if r['id']==e['id'])
    e['context']=rows[max(0,ix-1):ix+2]
    if g:
        e['origin']={'id':g['id'],'n':g['n'],'people':g['people'],'example':g['example'],
                     'questions':list(dict.fromkeys(q['q'] for q in g['questions']))[:20]}
    return e

def scene_lines(e,style):
    refs=e.get('context') or [e]
    before,after=refs[0],refs[-1]
    title=e['title'][:28]
    body=e['body'].strip()
    import re
    parts=[p.strip() for p in re.split(r'(?<=[。！？；])',body) if p.strip()]
    def brief(t,n=54):
        return t if len(t)<=n else t[:n-1]+'…'
    prompt='你能解釋「'+title+'」嗎？' if style=='提問導向' else '一起複習「'+title+'」。'
    second=before['body'] if before['id']!=e['id'] else '先想想看，你對「'+title+'」了解多少？'
    fourth=parts[1] if len(parts)>1 else '想一想，這段話裡哪個詞最重要？'
    fifth=after['body'] if after['id']!=e['id'] else '試著舉一個和「'+title+'」有關的例子。'
    return [prompt,brief(second),brief(parts[0]),brief(fourth),brief(fifth),
            '先暫停，試著用自己的話解釋「'+title+'」。',
            '回看《'+brief(e['videoTitle'],28)+'》第 '+str(int(e['start']))+' 秒，核對你的說法。',
            brief(parts[0])], [e['id'],before['id'],e['id'],e['id'],after['id'],e['id'],e['id'],e['id']]

def board(e,lines,sources=None,edited=None):
    allowed={r['id'] for r in e.get('context') or [e]}
    if edited is not None:
        check(isinstance(edited,list) and len(edited)==8,'請提供八個分鏡')
    out=[]
    for i,line in enumerate(lines):
        r=edited[i] if edited is not None else {}
        check(isinstance(r,dict),'分鏡資料錯誤')
        ref=r.get('ref',sources[i] if sources else e['id'])
        check(ref in allowed,'請使用凍結證據中的引用')
        title=str(r.get('title',HEADS[i])).strip()
        visual=str(r.get('visual',VISUALS[i])).strip()
        secs=r.get('seconds',min(8,max(4,(len(line)+5)//6)))
        check(type(secs)==int and 2<=secs<=12,'每鏡請設定 2 至 12 秒的整數')
        check(0<len(title)<=20 and 0<len(visual)<=160 and 0<len(line.strip())<=80,'每鏡標題最多 20 字、口白 80 字、畫面建議 160 字，皆須填寫')
        out.append(dict(title=title,visual=visual,seconds=secs,ref=ref,line=line.strip()))
    check(len(out)==8 and sum(x['seconds'] for x in out)<=60,'八個分鏡合計不可超過 60 秒')
    return out

def studio_data(c,s):
    e=s['evidence']
    s['current']=bool(knowledge.reference(c,s['course'],e['id']))
    s['preview']=one(c,'select * from reel_previews where script=? and version=? order by rowid desc limit 1',(s['id'],s['version']))
    if s['asset']:
        h=s['asset']
        h['stats']=one(c,'''select coalesce(sum(watched),0) viewers,coalesce(sum(finished),0) finished,
            coalesce(sum(saved),0) saves from reel_progress where asset=? and version=?''',(h['id'],h['version']))

def decode(data,limit):
    check(isinstance(data,str) and len(data)<limit*1.4,'素材過大')
    try:
        raw=base64.b64decode(data,validate=True)
    except (binascii.Error,ValueError):
        raise Problem('素材格式錯誤')
    check(32<len(raw)<=limit,'請檢查素材大小')
    return raw

def encode(folder,frames,scenes,audio,target):
    exe=shutil.which('ffmpeg')
    check(exe,'請先安裝 FFmpeg，或使用外部製作的 MP4。',503)
    check(isinstance(frames,list) and len(frames)==8,'請提供八張分鏡圖')
    total=sum(r['seconds'] for r in scenes)
    from video_mix import timeline
    images=[]
    for i,(data,r) in enumerate(zip(frames,scenes)):
        raw=decode(data,1000000)
        check(raw[:8]==b'\x89PNG\r\n\x1a\n' and raw[12:16]==b'IHDR'
              and struct.unpack('>II',raw[16:24])==(540,960) and raw[-8:-4]==b'IEND','分鏡尺寸或 PNG 格式不正確')
        name=f'{i}.png'
        (folder/name).write_bytes(raw)
        images.append(name)
    args,graph=timeline(images,[r['seconds'] for r in scenes])
    args=[exe,'-nostdin','-loglevel','error']+args
    audio_options=[]
    if audio:
        raw=decode(audio,6000000)
        fmt='wav' if raw[:4]==b'RIFF' and raw[8:12]==b'WAVE' else 'mp3'
        check(fmt=='wav' or raw[:3]==b'ID3' or raw[0]==255 and raw[1]&224==224,'旁白限 MP3 或 WAV')
        (folder/'voice').write_bytes(raw)
        args+=['-f',fmt,'-i','voice']
    args+=['-i',str(storage.ROOT/'seed/workshop-music.m4a')]
    music=9 if audio else 8
    graph+=f';[{music}:a]volume={0.48 if audio else 1},afade=t=out:st={total-0.5}:d=0.5[score]'
    if audio:
        graph+=';[8:a]apad[voice];[voice][score]amix=inputs=2:duration=shortest:normalize=0[sound]'
    audio_options=['-map','[sound]' if audio else '[score]','-c:a','aac','-ar','44100','-ac','2']
    args+=['-filter_complex',graph,'-map','[outv]']+audio_options+['-t',str(total),'-c:v','libx264','-threads','2','-preset','veryfast',
           '-movflags','+faststart','-f','mp4',str(target)]
    try:
        subprocess.run(args,cwd=folder,timeout=100,check=True,capture_output=True)
        check(target.is_file() and target.stat().st_size>1024,'未產生有效影片')
    except (OSError,subprocess.SubprocessError):
        raise Problem('影片轉檔未完成，請檢查旁白檔與 FFmpeg 的 H.264 支援。',502)
    return total

def render(c,u,p,s,h):
    check(s['version'] and p.get('version')==s['version'] and
          (not h or h['stage'] in ('rejected','archived')),'腳本已變更或成品無法編輯',409)
    scenes=json.loads(s['versions'])[-1].get('scenes')
    check(scenes,'舊版腳本請先儲存新版分鏡。')
    theme=p.get('theme','ink')
    check(theme in ('ink','jade','paper'),'不支援的配色')
    key=uid()
    target=storage.MEDIA/key
    try:
        with tempfile.TemporaryDirectory() as tmp:
            duration=encode(Path(tmp),p['frames'],scenes,p.get('audio'),target)
        c.execute('begin immediate')
        current=one(c,'select * from users where id=? and active=1',(u['id'],))
        check(current,'登入已失效',403)
        course_ok(c,current,s['course'],True)
        fresh=one(c,'select * from scripts where id=?',(s['id'],))
        check(fresh and fresh['version']==s['version'] and fresh['stage']==s['stage']
              and not one(c,"select 1 from shorts where script=? and stage in ('pending','published')",(s['id'],)),
              '轉檔時腳本已變更，請重新整理後再試。',409)
        c.execute('insert into blobs values(?,?,?,?,?,?)',(key,u['id'],'FocusFlow.mp4','video/mp4',target.stat().st_size,key))
        c.execute('insert into reel_previews values(?,?,?,?,?,?,?)',(key,s['id'],s['version'],theme,duration,int(bool(p.get('audio'))),now()))
        c.commit()
    except Exception:
        target.unlink(missing_ok=True)
        raise
    return {'blob':key,'duration':duration}

def feed(c,u,cid,p):
    where=" where h.course=? and h.stage='published' "
    args=[u['id'],cid]
    if cid is None:
        where=" where h.stage='published' and exists(select 1 from roster en join courses c on c.id=en.course where en.course=h.course and en.user=? and en.active=1 and c.stage='published') "
        args=[u['id'],u['id']]
    if p.get('saved'):where+=' and r.saved=1'
    if p.get('focus'):
        where+=' and h.id=?'
        args.append(p['focus'])
    offset=max(0,int(p.get('offset',0)))
    rows=many(c,'''select h.id,h.course,h.version,h.stamp,s.topic,s.evidence,r.saved,r.finished,b.path,b.id media
        from shorts h join scripts s on s.id=h.script join blobs b on b.id=h.blob
        left join reel_progress r on r.asset=h.id and r.user=? and r.version=h.version'''
        +where+' order by h.stamp desc,h.rowid desc limit 7 offset ?',(*args,offset))
    items=[]
    for r in rows[:6]:
        if not blobpath({'id':r.pop('media'),'path':r.pop('path')}).is_file():continue
        e=json.loads(r.pop('evidence'))
        ref=knowledge.reference(c,r['course'],e['id'])
        if ref:
            r['source']={k:ref[k] for k in ('videoTitle','video','start','end','body')}
        items.append(r)
    return {'items':items,'more':len(rows)>6,'offset':offset+6}

def interact(c,u,cid,p):
    check(u['role']=='student','只有修課學生可紀錄短片狀態',403)
    h=one(c,"select * from shorts where id=? and course=? and stage='published'",(p['id'],cid))
    check(h and h['version']==p['version'],'影片已下架或更新',409)
    what=p['action']
    check(what in ('save','unsave','play','finish'),'不支援的動作')
    key=(u['id'],h['id'],h['version'])
    c.execute('insert or ignore into reel_progress(user,asset,version) values(?,?,?)',key)
    c.execute('''update reel_progress set saved=coalesce(?,saved),watched=max(watched,?),
               finished=max(finished,?),stamp=? where user=? and asset=? and version=?''',
               (1 if what=='save' else 0 if what=='unsave' else None,int(what in ('play','finish')),int(what=='finish'),now(),*key))
    return {}

def archive(c,u,s,h,p):
    check(h and h['stage']=='published' and h['version']==p.get('version'),'此成品已異動',409)
    reason=str(p.get('reason','')).strip()
    check(0<len(reason)<=500,'請輸入下架原因')
    history=json.loads(h['history'])
    history.append(dict(version=h['version'],decision='archived',by=u['name'],at=now(),reason=reason))
    c.execute("update shorts set stage='archived',history=?,stamp=? where id=?",(dumps(history),now(),h['id']))
    c.execute("update scripts set stage='changes_requested' where id=?",(s['id'],))
    c.execute("delete from notes where id in (select note from note_links where kind='short' and target=?)",(h['id'],))
    storage.note(c,s['author'],s['course'],'短片已下架',reason,'script',s['id'])
    return {}
