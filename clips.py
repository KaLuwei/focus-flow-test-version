"""Create a portrait review copy from the selected, local evidence interval."""
import shutil
import subprocess
from storage import MEDIA, blobpath, uid, one, check, Problem

def create_clip(c, owner, evidence):
    exe = shutil.which('ffmpeg')
    check(exe, '請先安裝 FFmpeg，或上傳已完成的短片。', 503)
    source = one(c, 'select b.* from blobs b join videos v on v.blob=b.id where v.id=?', (evidence['video'],))
    check(source, '自動剪輯需要本機教材來源。')
    duration = min(60, evidence['end'] - evidence['start'])
    check(duration > 0, '此片段沒有可剪輯的時間範圍。')
    blob = uid()
    out = MEDIA / blob
    try:
        filters = 'scale=540:960:force_original_aspect_ratio=decrease:force_divisible_by=2,pad=540:960:(ow-iw)/2:(oh-ih)/2,setsar=1'
        subprocess.run([exe, '-nostdin', '-loglevel','error','-ss',str(evidence['start']),'-i',str(blobpath(source)),
                        '-t',str(duration),'-map','0:v:0','-map','0:a:0?','-vf',filters,'-c:v','libx264',
                        '-preset','veryfast','-pix_fmt','yuv420p','-c:a','aac','-movflags','+faststart',
                        '-f','mp4',str(out)],check=True,capture_output=True,timeout=90)
        check(out.is_file() and out.stat().st_size>1024,'來源長度不足或剪輯未產生有效影片。')
        c.execute('insert into blobs values(?,?,?,?,?,?)',(blob,owner,'教材直式精華.mp4','video/mp4',out.stat().st_size,blob))
        return blob
    except (subprocess.SubprocessError,OSError):
        out.unlink(missing_ok=True)
        raise Problem('FFmpeg 未完成轉檔，請確認原片可播放且支援 H.264，或改為上傳成品。',502)
    except Exception:
        out.unlink(missing_ok=True)
        raise
