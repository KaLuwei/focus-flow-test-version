#!/bin/bash
cd "$(dirname "$0")" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v python3 >/dev/null; then
  echo '請先安裝 Python 3.9 或以上版本，再重新開啟。'
  read -r -p '按 Enter 關閉。'
  exit 1
fi
PYTHONDONTWRITEBYTECODE=1 python3 server.py
read -r -p '按 Enter 關閉。'
