"""Install the web-design extension once, including existing v17 classrooms."""
from storage import ROOT,one,now,dumps
import json
NEW={'dataui','contentux','discovery','perf'}
INTERACTIVE={'scrolllab', 'easelab', 'eventlab', 'gridlab', 'branchlab', 'keylab'}

def install(c):
    install_courses(c,'edition18',NEW)
    install_courses(c,'edition20',INTERACTIVE)

def install_courses(c,version,added):
    if one(c,"select 1 from preferences where key=?",(version,)):return
    courses=json.loads((ROOT/'seed/courses.json').read_text(encoding='utf-8'))
    lessons=json.loads((ROOT/'seed/lessons.json').read_text(encoding='utf-8'))
    for k,title,description in courses:
        if k not in added:continue
        c.execute("insert or ignore into courses values(?,?,?,'published','teacher')",(k,title,description))
        if k in INTERACTIVE:
            for who in ('student','learner'):
                c.execute('insert or ignore into roster values(?,?,1)',(k,who))
        if k in ('dataui','contentux'):c.execute("insert or ignore into roster values(?,'student',1)",(k,))
    for l in lessons:
        k,v=l['course'],l['id']
        if (version=='edition20') != (k in INTERACTIVE):continue
        if k in added:
            c.execute("insert or ignore into videos(id,owner,title,blob,status,batch,stamp,poster) values(?,'teacher',?,?,'ready','seed',?,?)",(v,l['title'],v,now(),v+'.jpg'))
            c.execute("insert or ignore into mounts values(?,?)",(k,v))
            for j,(title,code,body,tags) in enumerate(l['sections']):
                c.execute('insert or ignore into segments values(?,?,?,?,?,?,?)',(v+'-'+str(j),v,8*j,8*j+8,title,body,tags))
        if not one(c,'select 1 from mounts where course=? and video=?',(k,v)):continue
        blobs=[v+'-recap']+([v]+[v+'-'+str(i)+'-p' for i in range(3)] if k in added else [])
        for b in blobs:
            f=ROOT/'seed'/(b+'.mp4')
            c.execute("insert or ignore into blobs values(?,'teacher',?,'video/mp4',?,?)",(b,f.name,f.stat().st_size,'seed/'+f.name))
        e=one(c,'select g.*,v.title videoTitle from segments g join videos v on g.video=v.id where g.id=?',(v+'-1',))
        if not e:continue
        script='design-script-'+v
        import reels
        e=reels.snapshot(c,k,e)
        lines,refs=reels.scene_lines(e,'課程重點')
        script_version={'version':1,'lines':lines,'scenes':reels.board(e,lines,refs),'feedback':'','style':'重點整理','source':'editor','snapshot':e,'evidence':e['id'],'at':now()}
        c.execute("insert or ignore into scripts values(?,?,?,?,?,1,'approved','teacher')",(script,k,l['title'],dumps(e),dumps([script_version])))
        c.execute("insert or ignore into shorts values(?,?,?,1,1,?,'published',?,?)",('design-'+v,script,k,v+'-recap',dumps([dict(version=1,decision='approved',by='教材編輯',at=now(),reason='課程重點短片')]),now()))
    if version=='edition18':c.execute("update users set quota=-1 where role='student'")
    c.execute("insert into preferences values(?,'1')",(version,))

