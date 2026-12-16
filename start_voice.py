"""Optional speech launcher. Installation runs only with --install."""
import argparse
import os
from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parent
VENV = ROOT / '.voice'
PYTHON = VENV / ('Scripts/python.exe' if os.name == 'nt' else 'bin/python')

def main():
    parser = argparse.ArgumentParser(description='FocusFlow AI 本機語音辨識')
    parser.add_argument('--install', action='store_true', help='另建虛擬環境，從套件來源安裝 faster-whisper')
    parser.add_argument('--check', action='store_true', help='只檢查能否匯入語音套件，不下載模型')
    parser.add_argument('--no-browser', action='store_true', help='啟動時不開啟瀏覽器')
    args = parser.parse_args()
    if args.install:
        if not PYTHON.is_file():
            subprocess.run([sys.executable, '-m', 'venv', str(VENV)], check=True)
        subprocess.run([str(PYTHON), '-m', 'pip', 'install', 'faster-whisper'], check=True)
    python = str(PYTHON) if PYTHON.is_file() else sys.executable
    result = subprocess.run([python, '-c', 'from faster_whisper import WhisperModel'], capture_output=True)
    if result.returncode:
        print('尚無可用的 Faster-Whisper。請以 Python 3.10 以上執行 start_voice.py --install，或改用一般啟動檔。', file=sys.stderr)
        return 1
    print('語音套件已就緒。首次處理語音時可能下載模型。', flush=True)
    if args.check:
        return 0
    command = [python, str(ROOT / 'server.py')]
    if args.no_browser:
        command.append('--no-browser')
    return subprocess.call(command, cwd=ROOT, env=dict(os.environ, FF_STT='1', PYTHONDONTWRITEBYTECODE='1'))

if __name__ == '__main__':
    try:
        sys.exit(main())
    except subprocess.CalledProcessError:
        sys.exit('套件安裝未完成。請確認 Python 版本與網路，仍可用一般啟動檔開啟本機版。')
    except KeyboardInterrupt:
        pass
