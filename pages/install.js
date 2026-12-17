(() => {
  'use strict';
  const standalone = window.matchMedia('(display-mode: standalone)');
  const root = document.documentElement;
  let pendingPrompt;
  function updateMode() {
    root.classList.toggle('installed-app', standalone.matches || navigator.standalone === true);
  }
  updateMode();
  standalone.addEventListener?.('change', updateMode);
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    pendingPrompt = event;
  });
  window.addEventListener('appinstalled', () => {
    pendingPrompt = null;
    root.classList.add('installed-app');
    document.getElementById('installHelp')?.close();
  });

  const guides = {
    'iPhone / iPad': ['用 Safari 開啟這個網址。', '點「分享」，選「加入主畫面」。', '如果有「以網頁 App 打開」選項，請開啟，再點「加入」。'],
    'Android': ['用 Chrome 開啟這個網址。', '點右上角的選單，選「加到主畫面」或「安裝應用程式」。', '點「安裝」後，從主畫面開啟。'],
    'Mac': ['用 Safari 開啟這個網址。', '在上方選單選「檔案」中的「加入 Dock」。', '按「加入」，即可從 Dock 啟動。'],
    'Windows': ['用 Chrome 或 Edge 開啟這個網址。', '點網址列中的安裝圖示，或從瀏覽器選單選擇安裝此網站。', '按「安裝」，即可從開始功能表啟動。']
  };
  function currentPlatform() {
    const ua = navigator.userAgent;
    if (/Android/i.test(ua)) return 'Android';
    if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'iPhone / iPad';
    if (/Macintosh/.test(ua)) return 'Mac';
    return 'Windows';
  }
  function showHelp() {
    const dialog = document.createElement('dialog');
    dialog.id = 'installHelp';
    dialog.setAttribute('aria-labelledby', 'installTitle');
    dialog.innerHTML = `
      <div class="install-head">
        <img src="./static/studio-small.png" width="48" height="48" alt="">
        <h2 id="installTitle">安裝 focus flow</h2>
        <form method="dialog"><button aria-label="關閉安裝說明">關閉</button></form>
      </div>
      <label>使用裝置<select aria-label="使用裝置"></select></label>
      <ol aria-live="polite"></ol>
      <div class="install-link">
        <input aria-label="App 網址" readonly>
        <button type="button">複製網址</button>
      </div>
      <p role="status"></p>`;
    const picker = dialog.querySelector('select');
    Object.keys(guides).forEach(name => picker.add(new Option(name, name)));
    picker.value = currentPlatform();
    function instructions() {
      const items = guides[picker.value].map(step => {
        const li = document.createElement('li');
        li.textContent = step;
        return li;
      });
      dialog.querySelector('ol').replaceChildren(...items);
    }
    picker.onchange = instructions;
    instructions();
    const link = dialog.querySelector('input');
    link.value = new URL('./', location.href).href;
    dialog.querySelector('.install-link button').onclick = async () => {
      const status = dialog.querySelector('[role=status]');
      try {
        await navigator.clipboard.writeText(link.value);
        status.textContent = '已複製網址，可貼到瀏覽器開啟。';
      } catch {
        link.focus();
        link.select();
        status.textContent = '請複製已選取的網址。';
      }
    };
    dialog.onclose = () => dialog.remove();
    document.body.append(dialog);
    dialog.showModal();
  }
  document.addEventListener('click', async event => {
    if (!event.target.closest('#installApp')) return;
    if (!pendingPrompt) return showHelp();
    const prompt = pendingPrompt;
    pendingPrompt = null;
    try {
      await prompt.prompt();
      await prompt.userChoice;
    } catch {
      showHelp();
    }
  });
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(error => console.warn('無法啟用快取', error));
    });
  }
})();
