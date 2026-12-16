"""Offline maintenance. Stop the app before restoring or archiving uploaded media."""
import argparse,shutil,zipfile,tempfile
from storage import *
import vectors
def backup(dest):
    check((DATA/'focusflow.sqlite3').is_file(),'找不到資料庫，請先啟動系統')
    with tempfile.TemporaryDirectory() as td:
        snap=Path(td)/'focusflow.sqlite3'
        with closing(db()) as src,closing(sqlite3.connect(snap)) as out:src.backup(out)
        with zipfile.ZipFile(dest,'x',zipfile.ZIP_DEFLATED) as z:
            z.write(snap,snap.name)
            for f in MEDIA.glob('*'):
                if f.is_file():z.write(f,'media/'+f.name)
            if (DATA/'首次啟動帳號.txt').is_file():z.write(DATA/'首次啟動帳號.txt','首次啟動帳號.txt')
def restore(src,target):
    check(not target.exists(),'請指定不存在的新資料夾，保留原資料')
    target.parent.mkdir(exist_ok=True,parents=True)
    with tempfile.TemporaryDirectory(dir=target.parent) as temp:
        staged=Path(temp)/'restore';staged.mkdir()
        with zipfile.ZipFile(src) as z:
            for i in z.infolist():
                ok=i.filename in ('focusflow.sqlite3','首次啟動帳號.txt') or re.fullmatch(r'media/[0-9a-f]{32}',i.filename)
                check(ok,'備份包含非預期路徑');f=staged/i.filename;f.parent.mkdir(exist_ok=True)
                with z.open(i) as inp,f.open('xb') as out:shutil.copyfileobj(inp,out)
        check((staged/'focusflow.sqlite3').is_file(),'缺少資料庫')
        with closing(sqlite3.connect(staged/'focusflow.sqlite3')) as c:
            check(c.execute('pragma integrity_check').fetchone()[0]=='ok','資料庫未通過完整性檢查')
            for (id,) in c.execute("select id from blobs where path not like 'seed/%'"):check((staged/'media'/id).is_file(),'缺少媒體 '+id)
            c.execute('delete from sessions');c.execute('delete from resets');c.commit()
        staged.rename(target)
def main():
    p=argparse.ArgumentParser();sp=p.add_subparsers(dest='op',required=True)
    sp.add_parser('courses');sp.add_parser('backup').add_argument('zipfile')
    v=sp.add_parser('restore');v.add_argument('zipfile');v.add_argument('folder')
    v=sp.add_parser('index');v.add_argument('course')
    args=p.parse_args()
    if args.op=='backup':backup(Path(args.zipfile));print('備份完成')
    elif args.op=='restore':restore(Path(args.zipfile),Path(args.folder).resolve());print('驗證與還原完成。以 FOCUSFLOW_DATA 指向新資料夾啟動。')
    else:
        check((DATA/'focusflow.sqlite3').exists(),'請先啟動系統')
        with closing(db()) as c:
            if args.op=='courses':
                for k in many(c,'select id,title from courses'):print(k['id'],k['title'])
            else:print('已建立向量：',vectors.rebuild(c,args.course))
if __name__=='__main__':
    try:main()
    except Problem as e:raise SystemExit(e.msg)
