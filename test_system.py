"""End-to-end HTTP checks with isolated users, database, uploads and real media."""
import base64
import hashlib
import hmac
import http.client
import json
import os
import shutil
import sqlite3
import tempfile
import threading
import unittest
from contextlib import closing
from pathlib import Path
from unittest.mock import patch

import clips, learning, manage, server, service, storage, vectors


class SystemTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.data = self.root / 'data'
        for module in (storage, server, learning, service, clips, manage):
            for var, value in [('DATA', self.data), ('MEDIA', self.data / 'media')]:
                if hasattr(module, var):
                    p = patch.object(module, var, value)
                    p.start()
                    self.addCleanup(p.stop)
        p = patch.dict(os.environ, {k:'' for k in ('GEMINI_API_KEY','FF_VECTOR','FF_STT','FF_SMTP_HOST')})
        p.start()
        self.addCleanup(p.stop)
        storage.seed()
        self.password = (self.data / '首次啟動帳號.txt').read_text(encoding='utf-8').splitlines()[0].split('：')[1]
        self.cookies = {}
        self.httpd = server.ThreadingHTTPServer(('127.0.0.1', 0), server.HTTP)
        self.addCleanup(self.httpd.server_close)
        listener = threading.Thread(target=self.httpd.serve_forever, kwargs={'poll_interval':.02}, daemon=True)
        listener.start()
        self.addCleanup(listener.join)
        self.addCleanup(self.httpd.shutdown)

    def http(self, path, role='', body=None, headers=None):
        with closing(http.client.HTTPConnection('127.0.0.1',self.httpd.server_port,timeout=120)) as client:
            hdr = {'Cookie':self.cookies.get(role,''),'X-FocusFlow':'web'}
            hdr.update(headers or {})
            client.request('GET' if body is None else 'POST',path,body,headers=hdr)
            res = client.getresponse()
            return res.status,dict(res.getheaders()),res.read()

    def api(self, actor, op, want=200, **kw):
        status,head,data = self.http('/api',actor,json.dumps(dict(kw,op=op)).encode(),{'Content-Type':'application/json'})
        result = json.loads(data)
        self.assertEqual(status,want,(op,result))
        if 'Set-Cookie' in head:
            self.cookies[actor] = head['Set-Cookie'].split(';')[0]
        return result

    def login(self,*roles):
        for role in roles:
            self.api(role,'login',email=role+'@focusflow.demo',password=self.password)

    def upload(self,role,data):
        code,_,result=self.http('/upload',role,data,{'X-File-Name':'lesson.mp4'})
        return code,json.loads(result)

    def test_interactive_course_access_and_restart(self):
        self.login('student','learner','teacher','admin')
        six = [x for x in json.loads((storage.ROOT / 'seed/lessons.json').read_text()) if x.get('interactive')]
        self.assertEqual(len(six), 6)
        for item in six:
            for actor in ('student', 'learner'):
                row = self.api(actor, 'detail', course=item['course'])['videos'][0]
                self.assertEqual(row['id'], item['id'])
        self.api('teacher','revoke',course='eventlab',user='learner')
        storage.seed()
        self.api('learner','detail',403,course='eventlab')
        self.api('admin','detail',403,course='eventlab')

    def test_role_specific_guide_media(self):
        seed = server.ROOT / 'seed'
        for path in ('guide.mp4', 'student-tour.mp4', 'login-intro.mp4'):
            status, headers, data = self.http('/' + path, headers={'Range': 'bytes=0-127'})
            self.assertEqual(status, 206)
            self.assertEqual(headers['Content-Type'], 'video/mp4')
            self.assertEqual(data, (seed / path).read_bytes()[:128])
        for path in ('student-tour.jpg', 'studio.jpg', 'login-intro.jpg'):
            status, headers, data = self.http('/' + path)
            self.assertEqual(status, 200)
            self.assertEqual(data, (seed / path).read_bytes())

    def test_staff_workspace_assets(self):
        import re
        entry=self.http('/')[2].decode()
        for path in re.findall(r'(?:src|href)="(/[^"]+\.(?:css|js))"',entry):
            self.assertEqual(self.http(path)[0],200,path)
        book=self.http('/offline.html')[2].decode()
        for name in ('課程與教學','成績與批改','AI 教材中心','使用者與服務'):
            self.assertIn(name,book)
    def test_admin_scope_and_community_permission(self):
        self.login('admin','teacher','student')
        self.assertFalse(self.api('admin','home')['courses'])
        for op in ('studio','knowledge','campus_state','lab_queue','detail'):
            self.api('admin',op,403,course='html')
        self.assertEqual(self.http('/media/video/semantic?course=html','admin')[0],403)
        self.api('teacher','user_update',403,id='student',active=True,role='student',chatAllowed=False)
        for allowed in (False,True):
            self.api('admin','user_update',id='student',active=True,role='student',chatAllowed=allowed)
            self.login('student')
            self.assertEqual(self.api('student','campus_state',course='html')['chatAllowed'],allowed)
            self.api('student','campus_post',200 if allowed else 403,course='html',body='測試發言權限')
        self.api('admin','user_update',400,id='admin',active=False,role='student',chatAllowed=False)

    def test_demo_role_buttons(self):
        for who in ('student','learner','teacher','admin'):
            self.assertEqual(self.api(who,'demo_login',email=who+'@focusflow.demo')['user']['id'],who)
            self.assertEqual(self.api(who,'home')['user']['id'],who)
        self.api('bad','demo_login',403,email='new@school.test')
        with patch.dict(os.environ,{'FF_DEMO_LOGIN':'0'}):
            self.api('bad','demo_login',403,email='admin@focusflow.demo')
    def test_question_count_is_unlimited(self):
        self.login('admin','student')
        self.api('admin','user_update',id='student',role='student',active=True,quota=1)
        self.login('student')
        for n in range(7):
            self.assertTrue(self.api('student','ask',course='html',q='語意標籤')['turn'])
    def test_recap_enrolments_and_migration(self):
        self.login('student','learner')
        for who,count in [('student',24),('learner',14)]:
            self.assertEqual(len(self.api(who,'catalog')['items']),18)
            found=[];offset=0
            while True:
                page=self.api(who,'all_reels',offset=offset)
                found.extend(page['items'])
                if not page['more']:break
                offset=page['offset']
            self.assertEqual(len({r['id'] for r in found}),count)
            self.assertTrue(all(r.get('source') for r in found))
        self.api('learner','detail',403,course='dataui')
        self.assertEqual(self.http('/media/short/design-feedback?course=contentux','learner')[0],403)
        storage.seed()
        with closing(storage.db()) as c:
            self.assertEqual(c.execute("select count(*) from shorts where id like 'design-%'").fetchone()[0],26)

    def test_login_registration_and_sessions(self):
        self.assertIn('focus flow test version',self.http('/')[2].decode())
        self.api('','home',401)
        self.assertEqual(self.http('/api',body=b'{}',headers={'Origin':'https://elsewhere.invalid'})[0],403)
        registered=self.api('new','register',name='學生',email='new@school.test',password='sample-pass')
        self.assertEqual(registered['user']['role'],'student')
        self.api('new','admin',403)
        for _ in range(5):
            self.api('','login',401,email='new@school.test',password='wrong')
        self.api('','login',429,email='new@school.test',password='wrong')
        self.api('','reset_request',503,email='new@school.test')
        self.api('new','logout')
        self.api('new','home',401)

    def test_course_permissions_and_video_ranges(self):
        self.login('student','learner','teacher')
        self.assertEqual([k['id'] for k in self.api('learner','home')['courses']],['css', 'layout', 'rwd', 'motion', 'eventlab', 'branchlab', 'gridlab', 'easelab', 'keylab', 'scrolllab'])
        self.api('learner','detail',403,course='html')
        url='/media/video/semantic?course=html'
        self.assertEqual(self.http(url,'learner')[0],403)
        code,h,data=self.http(url,'student',headers={'Range':'bytes=0-19'})
        self.assertEqual((code,len(data),data[4:8]),(206,20,b'ftyp'))
        self.assertTrue(h['Content-Range'].startswith('bytes 0-19/'))
        self.api('teacher','revoke',course='html',user='student')
        self.assertEqual(self.http(url,'student')[0],403)
        self.api('student','ask',403,course='html',q='語意標籤')

    def test_course_lifecycle_roster_and_progress(self):
        self.login('teacher','student')
        k=self.api('teacher','course_create',title='新課程')['course']
        self.api('teacher','mount',course=k,attach=True,video='semantic')
        result=self.api('teacher','import',course=k,csv='姓名,Email,學號\n王同學,student@focusflow.demo,1234\n小明,m@school.test,202566\n重複,m@school.test,202566\n錯誤列')
        self.assertEqual(len(result['errors']),2)
        self.api('student','detail',403,course=k)
        self.api('teacher','course_update',course=k,title='新課程',stage='published')
        self.assertEqual(len(self.api('student','detail',course=k)['videos']),1)
        self.api('student','position',course=k,video='semantic',position=21,duration=24,ranges=[[0,21]])
        rows=self.api('teacher','progress',course=k)['rows']
        self.assertEqual(next(r for r in rows if r['id']=='student')['watched'],1)
        self.api('student','progress',403,course=k)
        self.api('teacher','course_update',course=k,title='新課程',stage='archived')
        self.api('student','detail',403,course=k)

    def test_qa_threads_evidence_and_faq(self):
        self.login('student','learner')
        q='盒模型是什麼？'
        a=self.api('student','ask',course='css',q=q)
        self.assertEqual(a['status'],'answered')
        self.assertTrue(all(r['video']=='box' for r in a['refs']))
        b=self.api('student','ask',course='css',q=q)
        self.assertEqual(b['source'],'課內 FAQ')
        self.assertNotEqual(a['thread'],b['thread'])
        self.api('student','ask',course='css',thread=a['thread'],q='那為什麼呢？')
        self.assertEqual(len(self.api('student','thread',course='css',thread=a['thread'])['turns']),2)
        self.api('learner','thread',403,course='css',thread=a['thread'])
        self.assertEqual(self.api('student','ask',course='css',q='巴西嘉年華舞衣')['status'],'no_match')

    def test_upload_and_subtitle_replacement(self):
        self.login('teacher','student')
        data=(storage.ROOT/'seed/semantic.mp4').read_bytes()
        self.assertEqual(self.upload('student',data)[0],403)
        self.assertEqual(self.upload('teacher',b'invalid')[0],400)
        code,res=self.upload('teacher',data)
        self.assertEqual(code,200)
        blob=res['blob']
        self.assertEqual(self.upload('teacher',data)[1]['blob'],blob)
        v=self.api('teacher','add_video',course='html',blob=blob)['video']
        self.api('teacher','add_video',409,course='html',blob=blob)
        self.api('teacher','captions',400,course='html',video=v,captions='bad')
        self.api('teacher','captions',course='html',video=v,captions='WEBVTT\n\n00:00.000 --> 00:01.500\n紫斑蝶的翅膀。')
        a=self.api('student','ask',course='html',q='紫斑蝶')
        self.assertEqual((a['refs'][0]['video'],a['refs'][0]['end']),(v,1.5))
        self.api('teacher','captions',course='html',video=v,captions='1\n00:00:00,000 --> 00:00:02,000\n太空旅行。')
        self.assertEqual(self.api('student','ask',course='html',q='紫斑蝶')['status'],'no_match')
        url='https://youtu.be/abcdefgh123'
        self.api('teacher','add_video',course='html',url=url)
        self.api('teacher','add_video',409,course='html',url=url)

    def test_short_revisions_and_release(self):
        self.login('teacher','student','learner')
        k={'course':'html'}
        topic=self.api('teacher','studio',**k)['topics'][0]
        script=self.api('teacher','freeze',topic=topic['id'],**k)['script']
        req=dict(k,script=script)
        self.api('teacher','generate',**req)
        self.assertEqual(len(self.api('teacher','studio',**k)['scripts'][0]['versions'][0]['lines']),8)
        self.api('teacher','submit_asset',400,**req)
        self.api('teacher','submit_asset',disclose=True,consent=True,**req)
        item=self.api('teacher','studio',**k)['scripts'][0]['asset']
        url='/media/short/'+item['id']+'?course=html'
        self.assertEqual(self.http(url,'student')[0],403)
        self.api('teacher','review',decision='rejected',reason='補來源',version=1,**req)
        self.api('teacher','generate',feedback='已補引用',**req)
        self.api('teacher','submit_asset',disclose=True,consent=True,**req)
        self.api('teacher','review',409,decision='approved',version=1,**req)
        self.api('teacher','review',decision='approved',version=2,**req)
        self.assertEqual(self.api('student','short_feed',**k)['items'][0]['version'],2)
        self.assertEqual(self.http(url,'student',headers={'Range':'bytes=0-19'})[0],206)
        self.assertEqual(self.http(url,'learner')[0],403)

    @unittest.skipUnless(shutil.which('ffmpeg'),'FFmpeg required')
    def test_ffmpeg_clip(self):
        self.login('teacher')
        script=self.api('teacher','freeze',course='html')['script']
        self.api('teacher','generate',course='html',script=script)
        self.api('teacher','submit_asset',course='html',script=script,clip=True,disclose=True,consent=True)
        asset=self.api('teacher','studio',course='html')['scripts'][0]['asset']
        self.assertTrue((self.data/'media'/asset['blob']).is_file())
        self.assertEqual(self.http('/media/short/'+asset['id']+'?course=html','teacher',headers={'Range':'bytes=4-7'})[2],b'ftyp')

    def test_reports_and_web_quota(self):
        self.login('admin','student')
        self.api('student','report',category='教材',severity='一般',body='補上字幕')
        r=self.api('admin','reports')['items'][0]
        self.api('admin','report_update',id=r['id'],stage='已解決',remark='已補')
        self.api('admin','announce',title='開課',body='教材已更新')
        self.assertEqual(len(self.api('student','home')['notes']),2)
        self.api('student','read_notes',all=True)
        self.assertTrue(all(n['seen'] for n in self.api('student','home')['notes']))
        self.api('admin','user_update',id='student',role='student',active=True,quota=1)
        self.api('student','home',401)
        self.login('student')
    def test_backup_restore(self):
        self.login('teacher')
        _,res=self.upload('teacher',(storage.ROOT/'seed/box.mp4').read_bytes())
        src=self.root/'backup.zip'
        target=self.root/'recovered'
        manage.backup(src)
        manage.restore(src,target)
        self.assertTrue((target/'media'/res['blob']).is_file())
        with closing(sqlite3.connect(target/'focusflow.sqlite3')) as c:
            self.assertEqual(c.execute('select count(*) from users').fetchone()[0],4)
            self.assertEqual(c.execute('select count(*) from sessions').fetchone()[0],0)
        with self.assertRaises(storage.Problem):
            manage.restore(src,target)

    def test_generation_failure_and_retry(self):
        self.login('learner')
        with patch.dict(os.environ,{'GEMINI_API_KEY':'test','FF_GEMINI_MODEL':'test'}),patch.object(learning,'gemini',side_effect=[{'ids':[999],'answer':'失效'},{'ids':[1],'answer':'依據課堂'}]):
            a=self.api('learner','ask',course='css',q='盒模型')
            self.assertEqual(a['status'],'failed')
            b=self.api('learner','ask',course='css',thread=a['thread'],q='盒模型')
            self.assertEqual((b['status'],b['source']),('answered','Gemini'))

    def test_vector_index_scope_and_subtitle_changes(self):
        self.login('student','teacher')
        env={'GEMINI_API_KEY':'test','FF_GEMINI_MODEL':'test','FF_VECTOR':'1','FF_EMBED_MODEL':'test'}
        with patch.dict(os.environ,env),patch.object(vectors,'embed',return_value=[1.0]+[0.0]*3071),patch.object(learning,'gemini',return_value={'ids':[1],'answer':'已比對'}):
            self.api('student','ask',503,course='html',q='語意標籤')
            with closing(storage.db()) as c:
                self.assertEqual(vectors.rebuild(c,'html'),6)
            a=self.api('student','ask',course='html',q='語意標籤')
            self.assertIn(a['refs'][0]['video'],['semantic','forms'])
            self.api('student','ask',503,course='css',q='內距')
            self.api('teacher','captions',course='html',video='semantic',captions='1\n00:00:00,000 --> 00:00:01,000\n新的片段')
            self.api('student','ask',503,course='html',q='語意標籤')

    def test_new_class_two_learners_and_pinned_questions(self):
        self.login('teacher','student','learner')
        cid = self.api('teacher','course_create',title='實作課')['course']
        roster='姓名,Email,學號\n小禾,student@focusflow.demo,12345\n予安,learner@focusflow.demo,12346'
        self.api('teacher','import',course=cid,csv=roster)
        _,media=self.upload('teacher',(storage.ROOT/'seed/semantic.mp4').read_bytes())
        cues='WEBVTT\n\n00:00.000 --> 00:08.000\n輸入層處理資料\n\n00:08.000 --> 00:16.000\n隱藏層提取特徵'
        video=self.api('teacher','add_video',course=cid,blob=media['blob'],captions=cues)['video']
        self.api('teacher','course_update',course=cid,title='實作課',stage='published')
        for actor,query in [('student','老師這裡在說什麼？'),('learner','請幫我回顧這一段')]:
            answer=self.api(actor,'ask',course=cid,q=query,video=video,second=9.75)
            self.assertEqual(answer['answer'],'隱藏層提取特徵')
            self.assertEqual(answer['refs'][0]['start'],8)
        self.api('student','ask',course=cid,q='天氣預報')
        self.api('student','ask',409,course=cid,q='這裡呢？',video=video,second=20)
        self.api('learner','ask',409,course=cid,q='不同課',video='semantic',second=10)
        info=self.api('teacher','insights',course=cid)
        g=info['groups'][0]
        self.assertEqual((g['people'],g['n'],len(info['unanswered'])),(2,2,1))
        self.api('student','insights',403,course=cid)
        script=self.api('teacher','freeze',course=cid,topic=g['id'])['script']
        self.assertEqual(self.api('teacher','insights',course=cid)['groups'][0]['script'],script)
        self.api('student','position',course=cid,video=video,position=9.75,duration=24)
        self.api('student','logout')
        self.login('student')
        detail=self.api('student','detail',course=cid)
        self.assertEqual(detail['videos'][0]['resume']['position'],9.75)
        self.assertIsNone(self.api('learner','detail',course=cid)['videos'][0]['resume'])
        self.api('teacher','revoke',course=cid,user='student')
        self.api('student','position',403,course=cid,video=video,position=12,duration=24)
        self.assertEqual(self.http('/media/video/'+video+'?course='+cid,'student')[0],403)
        self.assertEqual(self.http('/media/video/'+video+'?course='+cid,'learner')[0],200)

    def test_shared_original_history_and_cleanup(self):
        self.login('teacher','student','admin')
        _,data=self.upload('teacher',(storage.ROOT/'seed/forms.mp4').read_bytes())
        v=self.api('teacher','add_video',course='html',blob=data['blob'],title='範例課',
                   captions='1\n00:00:00,000 --> 00:00:08,000\n紫斑蝶遷徙。')['video']
        self.api('teacher','mount',course='css',attach=True,video=v)
        a=self.api('student','ask',course='html',q='紫斑蝶')
        self.api('student','ask',course='css',q='紫斑蝶')
        self.api('teacher','mount',course='html',attach=False,video=v)
        self.assertEqual(self.http('/media/video/'+v+'?course=html','student')[0],403)
        self.assertEqual(self.http('/media/video/'+v+'?course=css','student')[0],200)
        self.api('student','delete_video',403,video=v,confirm='範例課',affected=['css'])
        self.api('teacher','delete_video',409,video=v,confirm='範例課',affected=['html','css'])
        self.api('teacher','delete_video',video=v,confirm='範例課',affected=['css'])
        self.assertFalse((self.data/'media'/data['blob']).exists())
        self.assertEqual(self.api('student','ask',course='css',q='紫斑蝶')['status'],'no_match')
        ref=self.api('student','thread',course='html',thread=a['thread'])['turns'][0]['refs'][0]
        self.assertEqual(ref['body'],'紫斑蝶遷徙。')
        self.assertFalse(any(n['target']==v for n in self.api('student','home')['notes']))

    def test_images_reports_filters_and_notification_links(self):
        self.login('student','learner','admin','teacher')
        payload=(storage.ROOT/'seed/semantic.jpg').read_bytes()
        image=base64.b64encode(payload).decode()
        self.api('student','profile',name='學員',image=image)
        avatar=self.api('student','home')['avatar']
        self.assertEqual(self.http('/picture/'+avatar,'student')[2],payload)
        self.assertEqual(self.http('/picture/'+avatar,'learner')[0],403)
        self.api('student','profile',400,name='無效修改',image='not_an_image')
        self.assertEqual(self.api('student','home')['user']['name'],'學員')
        report=self.api('student','report',course='html',image=image,body='字幕時間有問題',category='課程與教材')['report']
        self.api('learner','report',403,course='html',body='其他')
        self.api('learner','report',course='css',body='另一堂課')
        self.assertEqual(self.api('admin','reports',stage='已結案')['items'],[])
        cases=self.api('admin','reports',course='html',category='課程與教材',stage='待處理')['items']
        self.assertEqual([x['id'] for x in cases],[report])
        url='/picture/'+cases[0]['attachment']
        self.assertEqual(self.http(url,'admin')[2],payload)
        self.assertEqual(self.http(url,'teacher')[0],403)
        self.assertEqual(self.http(url,'learner')[0],403)
        self.api('admin','report_update',id=report,stage='已解決',remark='已更新')
        n=self.api('student','home')['notes'][0]
        self.assertEqual((n['kind'],n['target']),('report',report))
        self.api('student','profile',name='學員',clearAvatar=True)
        self.assertIsNone(self.api('student','home')['avatar'])

    def test_replaced_caption_cannot_point_to_old_topic(self):
        self.login('student','teacher')
        a=self.api('student','ask',course='html',q='這段呢？',video='semantic',second=9)
        old=a['refs'][0]['id']
        self.api('teacher','captions',course='html',video='semantic',captions='1\n00:00:00,000 --> 00:00:12,000\n新內容')
        self.api('student','ask',409,course='html',q='這段呢？',video='semantic',second=9,segment=old)
        self.assertNotIn(old,[g['id'] for g in self.api('teacher','insights',course='html')['groups']])
        self.assertEqual(self.api('student','home')['notes'][0]['target'],'semantic')
        self.assertEqual(self.api('student','thread',course='html',thread=a['thread'])['turns'][0]['refs'][0]['id'],old)

    def test_v3_schema_upgrade_preserves_threads_and_enrolment(self):
        self.login('student')
        a=self.api('student','ask',course='html',q='語意標籤')
        with closing(storage.db()) as c,c:
            for table in ('playback','note_links','case_context','pictures','removed_files'):
                c.execute('drop table '+table)
        storage.seed()
        storage.seed()
        self.assertEqual(self.api('student','thread',course='html',thread=a['thread'])['turns'][0]['answer'],a['answer'])
        self.assertEqual(len(self.api('student','home')['courses']),16)
        self.api('student','position',course='html',video='semantic',position=10,duration=24)

    def test_editor_versions_reindex_and_stale_edits(self):
        self.login('teacher','student')
        key={'course':'html','video':'semantic'}
        self.api('student','editor',403,**key)
        initial=self.api('teacher','editor',**key)
        self.assertEqual(initial['version'],0)
        rows=initial['segments']
        previous=rows[0].copy()
        rows[0].update(body='文字校訂測試，用聲音辨識音高。',title='聲音辨識',tags='頻率,音高,聲音辨識')
        save=self.api('teacher','save_text',version=0,rows=rows,**key)
        self.assertEqual((save['retained'],save['changed']),(2,1))
        self.api('teacher','save_text',409,version=0,rows=rows,**key)
        self.api('teacher','save_text',400,version=save['version'],rows=[dict(rows[0],end=-1)],**key)
        edited=self.api('teacher','editor',**key)
        self.assertEqual(edited['segments'][0]['body'],rows[0]['body'])
        self.assertEqual(edited['segments'][1]['id'],rows[1]['id'])
        self.assertEqual(len(edited['history']),2)
        a=self.api('student','ask',course='html',q='音高')
        self.assertEqual(a['refs'][0]['body'],rows[0]['body'])
        self.api('teacher','restore_text',version=save['version'],revision=edited['history'][1]['id'],**key)
        restored=self.api('teacher','editor',**key)
        self.assertEqual(restored['segments'][0]['body'],previous['body'])
        self.assertEqual(self.api('student','ask',course='html',q='音高')['status'],'no_match')
        self.assertEqual(self.api('teacher','reindex',**key)['message'],'已重建 3 段本機索引。')

    def test_teacher_answers_invalidate_with_evidence(self):
        self.login('teacher','student','learner')
        key={'course':'html','question':'請說明輸入層','answer':'先把圖片轉為數字。','segment':'semantic-0'}
        self.api('student','curate',403,**key)
        self.api('teacher','curate',409,**dict(key,segment='box-0'))
        saved=self.api('teacher','curate',**key)
        self.api('teacher','curate',409,**key)
        self.api('learner','ask',403,course='html',q='請說明輸入層')
        a=self.api('student','ask',course='html',q='請說明輸入層？')
        self.assertEqual(a['source'],'教師解答')
        self.assertEqual(a['answer'],key['answer'])
        self.assertEqual(a['refs'][0]['id'],key['segment'])
        self.api('teacher','captions',course='html',video='semantic',captions='1\n00:00:00,000 --> 00:00:02,000\n貓咪愛睡覺')
        data=self.api('teacher','knowledge',course='html')
        self.assertFalse(data['answers'][0]['valid'])
        self.assertNotEqual(self.api('student','ask',course='html',q=key['question'])['source'],'教師解答')
        self.api('teacher','unpublish_answer',course='html',id=saved['id'])
        self.assertFalse(self.api('teacher','knowledge',course='html')['answers'])

    def test_teacher_review_vote_and_usage(self):
        self.login('student','learner','teacher','admin')
        a=self.api('student','ask',course='css',q='盒模型是什麼？')
        self.api('learner','vote',403,course='css',turn=a['turn'],vote='wrong')
        self.api('student','vote',course='css',turn=a['turn'],vote='wrong')
        self.api('student','audit',403,course='css')
        info=self.api('teacher','audit',course='css',filter='flagged')
        self.assertEqual(info['summary']['flagged'],1)
        self.assertTrue(info['items'][0]['candidates'])
        self.assertTrue(info['items'][0]['refs'])
        self.api('teacher','assess',course='css',turn=a['turn'],verdict='partial',comment='需要補足上下文')
        self.assertEqual(self.api('teacher','knowledge',course='css')['cache'],0)
        self.assertEqual(self.api('teacher','audit',course='css')['summary']['reviewed'],1)
        self.api('teacher','ai_config',403,mode='local',limit=3)
        self.api('admin','ai_config',503,mode='semantic',limit=3)
        self.api('admin','ai_config',mode='local',limit=1)
        self.assertEqual(self.api('admin','ai_usage')['config']['limit'],1)
        self.assertEqual(len(self.api('teacher','try_query',course='css',q='盒模型')['candidates']),1)

    def test_no_evidence_excluded_from_citation_rate(self):
        self.login('student','teacher')
        a=self.api('student','ask',course='html',q='馬鈴薯的烹調方式')
        self.assertEqual(a['status'],'no_match')
        self.api('teacher','assess',400,course='html',turn=a['turn'],verdict='accurate')
        self.api('teacher','assess',course='html',turn=a['turn'],verdict='',comment='待補教材')
        pending=self.api('teacher','audit',course='html',filter='pending')
        self.assertFalse(pending['items'])
        self.assertEqual(pending['summary']['reviewed'],0)
        self.assertEqual(self.api('teacher','audit',course='html',filter='misses')['items'][0]['comment'],'待補教材')

    def test_followup_and_unrelated_question(self):
        self.login('student')
        first=self.api('student','ask',course='html',q='語意標籤如何分辨主內容？')
        second=self.api('student','ask',course='html',thread=first['thread'],q='可以再說明一次嗎？')
        self.assertEqual(second['refs'][0]['id'],first['refs'][0]['id'])
        self.assertEqual(self.api('student','ask',course='html',thread=first['thread'],q='義大利火山在哪裡')['status'],'no_match')

    @unittest.skipUnless(shutil.which('ffmpeg'),'requires ffmpeg')
    def test_embedded_subtitles_actual_media(self):
        import subprocess, pipeline
        self.login('teacher','student')
        caption=self.root/'sample.srt'
        caption.write_text('1\n00:00:01,000 --> 00:00:05,000\n山谷有松鼠\n',encoding='utf-8')
        out=self.root/'media.mp4'
        subprocess.run(['ffmpeg','-loglevel','error','-i',str(storage.ROOT/'seed/semantic.mp4'),
                        '-i',str(caption),'-map','0:v:0','-map','1:0','-c:v','copy','-c:s','mov_text',str(out)],check=True)
        _,data=self.upload('teacher',out.read_bytes())
        v=self.api('teacher','add_video',course='html',blob=data['blob'])['video']
        self.api('teacher','embedded',course='html',video=v)
        self.api('teacher','embedded',409,course='html',video=v)
        with closing(storage.db()) as c:
            self.assertTrue(pipeline.process_next(c))
        videos=self.api('teacher','jobs',course='html')['videos']
        status=next(x for x in videos if x['id']==v)
        self.assertEqual((status['status'],status['indexed'],status['jobs'][0]['progress']),('ready',1,100))
        self.assertEqual(self.api('student','ask',course='html',q='松鼠')['refs'][0]['video'],v)

    def test_speech_queue_and_failure_preserve_prior_subtitles(self):
        import pipeline, knowledge
        from types import SimpleNamespace
        self.login('teacher','student')
        fake=SimpleNamespace(transcribe=lambda *args,**kwargs:([SimpleNamespace(start=0,end=4,text='池塘裡的小蝌蚪')],SimpleNamespace(duration=10)))
        with patch.dict(os.environ,{'FF_STT':'1','FF_WHISPER_MODEL':'fixture'}),patch.dict(pipeline.model_cache,{'fixture':fake}),patch.dict('sys.modules',{'faster_whisper':SimpleNamespace(WhisperModel=object)}):
            with closing(storage.db()) as c,c:
                knowledge.queue_task(c,'semantic','speech')
                c.commit()
                self.assertTrue(pipeline.process_next(c))
                self.assertEqual(storage.one(c,"select status from videos where id='semantic'")['status'],'ready')
                knowledge.queue_task(c,'semantic','speech')
                c.commit()
                with patch.object(pipeline,'run_stt',side_effect=ValueError()):
                    pipeline.process_next(c)
                self.assertEqual(storage.one(c,"select status from videos where id='semantic'")['status'],'ready')
                self.assertEqual(storage.one(c,"select state from tasks order by rowid desc")['state'],'failed')
        self.assertEqual(self.api('student','ask',course='html',q='蝌蚪')['status'],'answered')

    def test_auto_embedding_worker_and_trace(self):
        import pipeline
        self.login('teacher','admin','student')
        env={'GEMINI_API_KEY':'test','FF_GEMINI_MODEL':'test','FF_EMBED_MODEL':'fixture'}
        with patch.dict(os.environ,env),patch.object(vectors,'embed',return_value=[1.0]+[0.0]*3071),patch.object(learning,'gemini',return_value={'ids':[1],'answer':'回答測試'}):
            self.api('admin','ai_config',mode='semantic',limit=4)
            with closing(storage.db()) as c:
                for _ in range(len(json.loads((storage.ROOT / "seed/lessons.json").read_text()))):
                    self.assertTrue(pipeline.process_next(c))
                self.assertFalse(pipeline.process_next(c))
            self.api('student','ask',course='html',q='語意標籤')
            row=self.api('teacher','audit',course='html')['items'][0]
            self.assertEqual((len(row['candidates']),len(row['refs'])),(4,1))
            self.assertTrue(all(s['scope']=='html' for s in row['candidates']))
            calls=self.api('admin','ai_usage')['calls']
            self.assertEqual((calls['answer'],calls['query'],calls['embedding']),(1,1,78))
            self.api('teacher','captions',course='html',video='semantic',captions='1\n00:00:00,000 --> 00:00:02,000\n新版本的內容')
            with closing(storage.db()) as c:
                self.assertTrue(pipeline.process_next(c))
                self.assertFalse(pipeline.process_next(c))
            self.assertEqual(self.api('admin','ai_usage')['calls']['embedding'],79)

    def new_board(self):
        self.login('teacher','student','learner','admin')
        req={'course':'html','script':self.api('teacher','freeze',course='html',topic='semantic-1')['script']}
        self.api('teacher','generate',**req)
        return req,self.api('teacher','studio',course='html')['scripts'][0]

    def test_web_design_catalog(self):
        self.login('teacher','student')
        courses=self.api('student','home')['courses']
        self.assertEqual(len(courses),16)
        for k in courses:
            self.assertEqual(self.http('/'+k['cover'])[0],200)
            detail=self.api('student','detail',course=k['id'])
            self.assertEqual(len(detail['videos']),1 if k['id'] in ('dataui', 'contentux', 'eventlab', 'branchlab', 'gridlab', 'easelab', 'keylab', 'scrolllab') else 2)
            for v in detail['videos']:
                self.assertEqual(len(v['segments']),3)
                self.assertEqual(self.http('/media/video/'+v['id']+'?course='+k['id'],'student',headers={'Range':'bytes=4-7'})[2],b'ftyp')
        self.assertEqual(self.http('/reels.js')[0],200)

    def test_board_evidence_version(self):
        req,s=self.new_board()
        self.assertEqual(len(s['evidence']['context']),3)
        self.assertTrue(s['evidence']['origin']['example'])
        scenes=s['versions'][0]['scenes']
        self.assertEqual(len(scenes),8)
        self.assertLessEqual(sum(x['seconds'] for x in scenes),60)
        scenes[1]['line']='這是第二版口白'
        self.api('teacher','generate',**req,version=1,scenes=scenes,feedback='調整說明')
        self.api('teacher','generate',409,**req,version=1,scenes=scenes,feedback='過期版本')
        self.api('teacher','generate',409,**req,version=2,replace='box-1',feedback='跨課')
        self.api('teacher','generate',**req,version=2,replace='forms-1',feedback='重新選取')
        versions=self.api('teacher','studio',course='html')['scripts'][0]['versions']
        self.assertEqual(versions[1]['lines'][1],'這是第二版口白')
        self.assertEqual(versions[0]['snapshot']['id'],'semantic-1')
        self.assertEqual(versions[2]['snapshot']['id'],'forms-1')

    def test_board_validation(self):
        req,s=self.new_board()
        rows=s['versions'][0]['scenes']
        for name,value in [('ref','box-0'),('line',' '),('title',''),('seconds',1),('seconds',13)]:
            invalid=[dict(x) for x in rows]
            invalid[0][name]=value
            self.api('teacher','generate',400,**req,scenes=invalid,feedback='格式檢查')
        self.api('teacher','generate',400,**req,scenes=[dict(x,seconds=9) for x in rows],feedback='超過片長')
        self.api('student','render_reel',403,**req,version=1,frames=[])
        self.api('teacher','render_reel',409,**req,version=0,frames=[])
        self.assertEqual(self.api('teacher','studio',course='html')['scripts'][0]['version'],1)

    def test_feed_stats_and_archive(self):
        req,s=self.new_board()
        self.api('teacher','submit_asset',**req,consent=True,disclose=True)
        self.api('admin','review',403,**req,decision='approved',version=1)
        self.api('teacher','review',**req,decision='approved',version=1)
        r=self.api('student','short_feed',course='html')['items'][0]
        self.assertEqual(r['source']['start'],8)
        key={'course':'html','id':r['id'],'version':1}
        self.api('learner','reel_action',403,**key,action='play')
        for a in ['play','finish','save','save']:
            self.api('student','reel_action',**key,action=a)
        self.assertEqual(len(self.api('student','short_feed',course='html',saved=True)['items']),1)
        self.assertEqual(self.api('teacher','studio',course='html')['scripts'][0]['asset']['stats'],{'viewers':1,'finished':1,'saves':1})
        self.api('teacher','archive_reel',400,**req,version=1,reason='')
        self.api('teacher','archive_reel',**req,version=1,reason='換版')
        self.assertEqual(self.http('/media/short/'+r['id']+'?course=html','student')[0],403)
        self.assertNotIn(r['id'],[x['id'] for x in self.api('student','short_feed',course='html')['items']])
        self.api('teacher','submit_asset',**req,consent=True,disclose=True)
        self.api('teacher','review',**req,decision='approved',version=2)
        self.api('student','reel_action',409,**key,action='finish')
        self.assertFalse(self.api('student','short_feed',course='html',saved=True)['items'])

    @unittest.skipUnless(shutil.which('ffmpeg') and shutil.which('ffprobe'),'FFmpeg and FFprobe required')
    def test_real_reel_with_audio(self):
        import subprocess, io, wave
        req,s=self.new_board()
        def frame(color):
            png=subprocess.check_output(['ffmpeg','-v','error','-f','lavfi','-i','color=c='+color+':size=540x960','-frames:v','1','-f','image2pipe','-vcodec','png','-'])
            return base64.b64encode(png).decode()
        data=io.BytesIO()
        with wave.open(data,'wb') as w:
            w.setparams((1,2,8000,0,'NONE','none'))
            w.writeframes(bytes(16000))
        frames=[frame('black'),frame('white')]*4
        r=self.api('teacher','render_reel',**req,version=1,frames=frames,audio=base64.b64encode(data.getvalue()).decode())
        path=self.data/'media'/r['blob']
        info=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_streams','-show_format','-of','json',str(path)]))
        self.assertEqual((info['streams'][0]['width'],info['streams'][0]['height']),(540,960))
        self.assertEqual(info['streams'][1]['codec_type'],'audio')
        self.assertAlmostEqual(float(info['format']['duration']),r['duration'],delta=.15)
        raw=subprocess.check_output(['ffmpeg','-v','error','-i',str(path),'-vf','scale=1:1,format=gray','-f','rawvideo','-'])
        t=0
        for scene in s['versions'][0]['scenes'][:-1]:
            t+=scene['seconds']
            self.assertTrue(85<raw[t*24]<175, (t,raw[t*24]))
        url='/media/preview/'+r['blob']+'?course=html'
        self.assertEqual(self.http(url,'student')[0],403)
        self.assertEqual(self.http(url,'teacher',headers={'Range':'bytes=4-7'})[2],b'ftyp')
        self.api('teacher','generate',**req,feedback='修改內容')
        self.api('teacher','submit_asset',409,**req,blob=r['blob'],consent=True,disclose=True)


    def test_lab_lifecycle(self):
        self.login('student','teacher')
        p=dict(course='html',video='semantic',code=dict(html='<h1>A</h1>',css='',js=''))
        self.assertEqual(self.api('student','lab_save',rev=0,**p)['rev'],1)
        self.assertEqual(self.api('teacher','lab_queue',course='html')['items'],[])
        r=self.api('student','lab_submit',rev=1,**p)
        self.api('student','lab_submit',409,rev=2,**p)
        self.api('student','lab_save',409,rev=2,**p)
        self.assertEqual(self.api('teacher','home')['notes'][0]['target'],r['id'])
        review=dict(course='html',id=r['id'],feedback='請補連結',status='returned')
        self.api('teacher','lab_review',**review)
        self.api('teacher','lab_review',409,**review)
        self.assertEqual(self.api('student','home')['notes'][0]['target'],'semantic')
        p['code']['html']='<h1>B</h1>'
        newer=self.api('student','lab_submit',rev=2,**p)
        self.assertEqual(self.api('teacher','lab_open',course='html',id=r['id'])['code']['html'],'<h1>A</h1>')
        self.api('teacher','lab_review',course='html',id=newer['id'],status='approved',grade=98,feedback='很好')
        history=self.api('student','lab',course='html',video='semantic')['history']
        self.assertEqual([(w['attempt'],w['grade']) for w in history],[(2,98),(1,None)])
        self.api('student','lab_save',409,rev=3,**p)

    def test_lab_access_and_isolation(self):
        self.login('student','learner','teacher')
        self.api('learner','lab',403,course='html')
        self.api('student','lab',404,course='css',video='semantic')
        self.api('teacher','lab',403,course='html')
        self.api('student','lab_queue',403,course='html')
        p=dict(course='css',video='box',code=dict(html='private',css='',js=''),rev=0)
        key=self.api('student','lab_submit',**p)['id']
        self.assertIsNone(self.api('learner','lab',course='css',video='box')['draft'])
        self.api('learner','lab_open',403,course='css',id=key)
        self.api('teacher','lab_open',404,course='html',id=key)
        self.api('student','lab_review',403,course='css',id=key,status='approved',grade=100,feedback='OK')
        self.api('teacher','lab_review',404,course='html',id=key,status='approved',grade=100,feedback='OK')

    def test_lab_draft_conflict_and_validation(self):
        self.login('student','teacher')
        p=dict(course='css',video='tokens',code=dict(html=' ',css='',js=''),rev=0)
        self.api('student','lab_submit',400,**p)
        p['code']['html']='x'*30001
        self.api('student','lab_save',400,**p)
        p['code']['html']='A'
        self.api('student','lab_save',**p)
        self.api('student','lab_save',409,**p)
        p['rev']=1
        w=self.api('student','lab_submit',**p)
        for grade in (None,True,-1,101,7.5):
            self.api('teacher','lab_review',400,course='css',id=w['id'],status='approved',grade=grade,feedback='通過')
        self.api('teacher','lab_review',400,course='css',id=w['id'],status='returned',feedback='  ')
        self.assertEqual(self.api('teacher','lab_queue',course='css')['items'][0]['status'],'pending')

    def test_lab_catalog_and_static(self):
        self.login('student')
        self.assertEqual(sum(len(self.api('student','lab',course=k['id'])['videos']) for k in self.api('student','home')['courses']),18)
        for path in ('/practice.js','/labs.js','/labs.css'):
            self.assertEqual(self.http(path)[0],200)
        storage.seed()
        self.assertEqual(len(self.api('student','lab',course='html')['videos']),2)


    def test_v8_roadmap(self):
        self.login('student','learner','teacher')
        self.assertEqual(len(self.api('student','roadmap')['items']),24)
        self.assertEqual(len(self.api('learner','roadmap')['items']),14)
        self.api('teacher','roadmap',403)
        self.api('student','position',course='css',video='box',position=20,duration=24,ranges=[[0,20]])
        self.api('student','lab_save',course='css',video='box',rev=0,code=dict(html='hello',css='',js=''))
        r=next(x for x in self.api('student','roadmap')['items'] if x['id']=='box')
        self.assertEqual((r['status'],r['position'],r['watched']),('draft',20,1))
        self.assertNotIn('code',r)
        self.assertEqual(self.http('/pathway.js')[0],200)

    def test_v8_memo_privacy(self):
        self.login('student','learner','teacher')
        p=dict(course='css',video='box')
        note=self.api('student','memo_add',**p,point=8.5,body='測試私密筆記')['items'][0]
        self.assertEqual(self.api('learner','memo_list',**p)['items'],[])
        self.api('teacher','memo_list',403,**p)
        self.api('learner','memo_delete',404,**p,id=note['id'])
        self.assertEqual(self.api('student','memo_list',**p)['items'][0]['point'],8.5)
        self.assertNotIn('測試私密筆記',json.dumps(self.api('teacher','gradebook',course='css'),ensure_ascii=False))
        self.assertEqual(self.api('student','memo_delete',**p,id=note['id'])['items'],[])

    def test_v8_memo_validation(self):
        self.login('student','learner')
        self.api('learner','memo_list',403,course='html',video='semantic')
        self.api('student','memo_add',404,course='html',video='box',body='x',point=0)
        for t,b in [(-1,'a'),(1,''),(0,' '*3),(3,'a'*501),(True,'a')]:
            self.api('student','memo_add',400,course='html',video='semantic',body=b,point=t)

    def test_v8_gradebook(self):
        self.login('student','teacher','admin')
        self.api('student','gradebook',403,course='css')
        p=dict(course='css',video='box',code=dict(html='privatecode',css='',js=''))
        self.api('student','lab_save',rev=0,**p)
        grades=self.api('teacher','gradebook',course='css')['items']
        self.assertEqual(len(grades),4)
        self.assertTrue(all(r['status']=='unsubmitted' for r in grades))
        w=self.api('student','lab_submit',rev=1,**p)
        self.api('teacher','lab_review',id=w['id'],course='css',status='returned',feedback='請修改')
        self.api('student','lab_submit',rev=2,**p)
        self.api('admin','gradebook',403,course='css')
        grades=self.api('teacher','gradebook',course='css')['items']
        self.assertNotIn('privatecode',str(grades))
        self.assertEqual([(r['attempt'],r['status']) for r in grades if r['work']],[(2,'pending')])


    def test_v17_entry_guide_and_install(self):
        self.assertEqual(self.http('/guide.mp4',headers={'Range':'bytes=0-15'})[0],206)
        manifest=json.loads(self.http('/manifest.webmanifest')[2])
        for ico in manifest['icons']:self.assertEqual(self.http(ico['src'])[2][:4],b'\x89PNG')
        self.assertIn('進入示範教室',self.http('/offline.html')[2].decode())
        self.assertIn('分層提示',self.http('/campus.js')[2].decode())
        self.assertIn('/offline.html',self.http('/sw.js')[2].decode())
        self.assertEqual(self.http('/media/video/box?course=css')[0],401)

    def test_v17_quiz_retake_due_and_benchmark(self):
        self.login('teacher','student','learner')
        def call(w,k,status=200,**p):return self.api(w,'campus_'+k,status,course='css',**p)
        t=call('student','state')['tasks'][0]
        self.assertNotIn('correct',t)
        right=call('teacher','state')['tasks'][0]['correct']
        call('student','answer',id=t['id'],choice=(right+1)%3)
        call('student','answer',id=t['id'],choice=right)
        s=call('teacher','state')['stats'][0]
        self.assertEqual((s['first'],s['latest'],s['learners'],s['tries']),(0,1,1,2))
        self.assertEqual(call('learner','state')['history'],[])
        new=dict(title='新題',q='哪一個是標記語言？',options=['HTML','CSS'],correct=0,hint='結構與樣式',due=1)
        call('student','add',403,**new)
        task=call('teacher','add',**new)['id']
        call('student','answer',409,id=task,choice=0)
        self.assertTrue(call('teacher','benchmark')['rows'])
        self.assertEqual(call('student','hint',id=t['id'],level=3)['video'],t['video'])

    def test_v17_overlap_seek_and_draft_import(self):
        self.login('teacher','student')
        k={'course':'css','video':'box','duration':24,'position':23}
        self.api('student','position',**k,ranges=[[22,23],[22,23]])
        def watched():return next(r for r in self.api('teacher','progress',course='css')['rows'] if r['id']=='student')['watched']
        self.assertEqual(watched(),0)
        self.api('student','position',**k,ranges=[[0,19],[18,21]])
        self.assertEqual(watched(),1)
        p=dict(course='css',video='box',code=dict(html='<p>作品</p>',css='',js=''))
        self.api('student','campus_import',**p)
        self.api('student','campus_import',409,**p)
        self.assertEqual(self.api('student','lab',course='css',video='box')['draft']['code'],p['code'])

    def test_v17_private_team_and_replies(self):
        self.login('teacher','student','learner')
        def run(w,k,n=200,**p):return self.api(w,'campus_'+k,n,course='css',**p)
        team=run('student','group',title='響應式專題')['id']
        post=run('student','post',team=team,body='組內草稿')['id']
        self.assertFalse(run('learner','state')['posts'])
        run('learner','post',403,parent=post,body='回覆')
        run('learner','join',team=team,join=True)
        run('learner','post',parent=post,body='建議加大按鈕')
        self.assertEqual(len(run('teacher','state')['posts']),2)
        run('learner','join',team=team,join=False)
        self.assertFalse(run('learner','state')['posts'])
        run('teacher','moderate',id=post)
        self.assertFalse(run('student','state')['posts'])
        self.api('learner','campus_state',403,course='html')

    def test_v17_portfolio_consent_and_withdraw(self):
        self.login('teacher','student','learner')
        course={'course':'css'}
        code={'html':'<main>作品</main>','css':'','js':''}
        w=self.api('student','lab_submit',**course,video='box',rev=0,code=code)['id']
        self.api('student','campus_share',403,**course,work=w,body='我的作品')
        self.api('teacher','lab_review',**course,id=w,status='approved',grade=90,feedback='間距清楚',rubric=[3,4,3])
        self.api('learner','campus_share',403,**course,work=w,body='別人的作品')
        shared=self.api('student','campus_share',**course,work=w,body='我的版本')['id']
        self.assertEqual(self.api('learner','campus_project',**course,id=shared)['code'],code)
        self.assertEqual(self.api('student','campus_portfolio',**course,selected=[w])['items'][0]['id'],w)
        self.assertFalse(self.api('learner','campus_portfolio',**course,selected=[w])['items'])
        self.api('student','campus_withdraw',**course,id=shared)
        self.api('learner','campus_project',404,**course,id=shared)

    def test_v17_brief_snapshots_and_rubric(self):
        self.login('teacher','student','learner')
        def call(w,k,n=200,**p):return self.api(w,'campus_brief_'+k,n,course='css',**p)
        spec=dict(title='設計書店首頁',brief='加入主選單和手機版。',criteria=['布局','鍵盤導覽'])
        tid=call('teacher','add',**spec)['id']
        p=dict(id=tid,code=dict(html='<main>書店</main>',css='',js=''),reflection='先處理手機版導覽')
        work=call('student','submit',**p)['id']
        call('learner','open',403,id=work)
        call('student','submit',409,**p)
        g=call('teacher','review',id=work,status='returned',scores=[2,2],feedback='請補焦點')['grade']
        self.assertEqual(g,50)
        p['code']=dict(html='<main>新版書店</main>',css=':focus{outline:solid}',js='')
        w2=call('student','submit',**p)['id']
        self.assertNotEqual(call('teacher','open',id=work)['code'],call('teacher','open',id=w2)['code'])
        call('teacher','review',id=w2,status='approved',scores=[4,4],feedback='通過')
        self.assertEqual(call('student','list')['items'][0]['works'][0]['grade'],100)
        expired=call('teacher','add',**spec,due=1)['id']
        p['id']=expired;call('student','submit',409,**p)

    def test_v17_storyboard_decision_and_external_upload_scope(self):
        self.login('teacher','student')
        p={'course':'html'}
        q=self.api('teacher','studio',**p)['topics'][0]
        sid=self.api('teacher','freeze',topic=q['id'],**p)['script']
        self.api('teacher','generate',script=sid,**p)
        d=dict(id=sid,version=1,remark='請補充原文',stage='returned')
        self.api('student','campus_script',403,**p,**d)
        self.api('teacher','campus_script',**p,**d)
        args=dict(script=sid,disclose=True,consent=True)
        self.api('teacher','submit_asset',409,**p,**args)
        d.update(stage='approved',remark='分鏡可製作')
        self.api('teacher','campus_script',**p,**d)
        self.api('teacher','submit_asset',**p,**args)
        h=self.api('teacher','studio',**p)['scripts'][0]['asset']
        self.api('teacher','campus_youtube',409,**p,id=h['id'],version=1,confirm=True)
        self.api('teacher','review',decision='approved',version=1,script=sid,**p)
        with patch.dict(os.environ,{'FF_YT_REFRESH_TOKEN':''}):
            self.api('teacher','campus_youtube',503,**p,id=h['id'],version=1,confirm=True)
        self.api('student','campus_youtube',403,**p,id=h['id'],version=1,confirm=True)

if __name__=='__main__':
    unittest.main()
