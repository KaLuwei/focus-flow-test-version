"""Explicit, opt-in Gemini vector index. Only text in selected courses is sent."""
import json,math,os,re,urllib.request
from storage import check,dumps,Problem,many,digest
def embed(text,query):
    model=os.getenv('FF_EMBED_MODEL','');check(re.fullmatch(r'[A-Za-z0-9._-]+',model) and os.getenv('GEMINI_API_KEY'),'向量模型尚未設定',503)
    prefix='task: search result | query: ' if query else 'title: course | text: '
    payload={'model':'models/'+model,'content':{'parts':[{'text':prefix+text}]},'outputDimensionality':3072}
    req=urllib.request.Request('https://generativelanguage.googleapis.com/v1beta/models/'+model+':embedContent',data=dumps(payload).encode(),headers={'Content-Type':'application/json','x-goog-api-key':os.environ['GEMINI_API_KEY']})
    try:
        with urllib.request.urlopen(req,timeout=20) as r:values=json.load(r)['embedding']['values']
        length=math.sqrt(sum(x*x for x in values))
        if len(values)!=3072 or not math.isfinite(length) or not length:raise ValueError()
        return [v/length for v in values]
    except Exception:raise Problem('向量服務未提供有效的 3,072 維向量',502)
def rebuild(c,cid):
    model=os.getenv('FF_EMBED_MODEL','');check(model and os.getenv('GEMINI_API_KEY'),'請設定 GEMINI_API_KEY 及 FF_EMBED_MODEL')
    rows=many(c,'select s.* from segments s join mounts m on m.video=s.video where m.course=?',(cid,));check(rows,'此課沒有已索引的逐字稿')
    done=0
    for s in rows:
        fp=digest(s['body']);v=c.execute('select 1 from vectors where id=? and model=? and fingerprint=?',(s['id'],model,fp)).fetchone()
        if v:continue
        values=embed(s['body'],False);c.execute('insert or replace into vectors values(?,?,?,?)',(s['id'],model,fp,dumps(values)));c.commit();done+=1
    c.execute('delete from faq where course=?',(cid,));c.commit();return done
def search(c,rows,q):
    if not rows:return []
    model=os.getenv('FF_EMBED_MODEL','');stored={r['id']:r for r in many(c,'select v.* from vectors v join segments s on s.id=v.id join mounts m on m.video=s.video where m.course=? and v.model=?',(rows[0]['scope'],model))}
    check(all(s['id'] in stored and stored[s['id']]['fingerprint']==digest(s['body']) for s in rows),'本課語意索引尚未完成，請稍後重試。教師可在「AI 知識庫」查看進度或重建索引。',503)
    from knowledge import count_call
    count_call(c,'query')
    vec=embed(q,True);scores=[(sum(a*b for a,b in zip(vec,json.loads(stored[s['id']]['coords']))),s) for s in rows]
    return [dict(s,score=round(score,4)) for score,s in sorted(scores,key=lambda k:-k[0])[:15]]
