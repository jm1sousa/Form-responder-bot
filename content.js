(function() {
  let isRunning = false, filledCount = 0, settings = {}, savedState = null, widget = null;

  const widgetCSS = `
    #formfiller-widget { position: fixed; top: 20px; right: 20px; width: 200px; background: linear-gradient(135deg, #1a1a2e 0%, #16213e 100%); border: 1px solid #374151; border-radius: 12px; padding: 12px; box-shadow: 0 10px 40px rgba(0,0,0,0.4); z-index: 999999; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #eaeaea; cursor: move; user-select: none; }
    #formfiller-widget .ff-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; padding-bottom: 8px; border-bottom: 1px solid #374151; }
    #formfiller-widget .ff-title { font-weight: 600; font-size: 13px; }
    #formfiller-widget .ff-status { font-size: 11px; padding: 2px 8px; border-radius: 10px; background: #6b7280; }
    #formfiller-widget .ff-status.running { background: #22c55e; }
    #formfiller-widget .ff-status.complete { background: #818cf8; }
    #formfiller-widget .ff-stats { text-align: center; font-size: 14px; margin-bottom: 10px; color: #9ca3af; }
    #formfiller-widget .ff-stats span { font-size: 24px; font-weight: 700; color: #818cf8; }
    #formfiller-widget .ff-controls { display: flex; gap: 8px; }
    #formfiller-widget .ff-btn { flex: 1; padding: 8px; border: none; border-radius: 6px; font-size: 12px; font-weight: 600; cursor: pointer; transition: all 0.2s; }
    #formfiller-widget .ff-btn:disabled { opacity: 0.5; cursor: not-allowed; }
    #formfiller-widget .ff-btn-start { background: #818cf8; color: white; }
    #formfiller-widget .ff-btn-start:hover:not(:disabled) { background: #6366f1; }
    #formfiller-widget .ff-btn-stop { background: #ef4444; color: white; }
    #formfiller-widget .ff-btn-stop:hover:not(:disabled) { background: #dc2626; }
    .formfiller-highlight { outline: 2px solid #818cf8 !important; outline-offset: 2px; }
    .formfiller-filled { background-color: rgba(129, 140, 248, 0.1) !important; }
  `;

  function createWidget() {
    if (widget) return;
    const style = document.createElement('style'); style.textContent = widgetCSS; document.head.appendChild(style);
    widget = document.createElement('div'); widget.id = 'formfiller-widget';
    widget.innerHTML = `<div class="ff-header"><span class="ff-title">🔧 FormFiller</span><span class="ff-status" id="ff-status">Parado</span></div><div class="ff-stats"><span id="ff-count">0</span> páginas</div><div class="ff-controls"><button id="ff-start" class="ff-btn ff-btn-start">▶ Iniciar</button><button id="ff-stop" class="ff-btn ff-btn-stop" disabled>⏹ Parar</button></div>`;
    document.body.appendChild(widget);
    makeDraggable(widget);
    document.getElementById('ff-start').addEventListener('click', () => { isRunning = true; filledCount = 0; clearState(); updateWidgetUI(true); runFormFiller(); });
    document.getElementById('ff-stop').addEventListener('click', stop);
    chrome.storage.local.get(['widgetPosition'], (d) => { if (d.widgetPosition) { widget.style.top = d.widgetPosition.top; widget.style.left = d.widgetPosition.left; widget.style.right = 'auto'; } });
  }

  function makeDraggable(el) {
    let isDragging = false, offsetX, offsetY;
    el.addEventListener('mousedown', (e) => { if (e.target.tagName === 'BUTTON') return; isDragging = true; offsetX = e.clientX - el.offsetLeft; offsetY = e.clientY - el.offsetTop; el.style.cursor = 'grabbing'; });
    document.addEventListener('mousemove', (e) => { if (!isDragging) return; e.preventDefault(); let x = Math.max(0, Math.min(e.clientX - offsetX, window.innerWidth - el.offsetWidth)); let y = Math.max(0, Math.min(e.clientY - offsetY, window.innerHeight - el.offsetHeight)); el.style.left = x + 'px'; el.style.top = y + 'px'; el.style.right = 'auto'; });
    document.addEventListener('mouseup', () => { if (isDragging) { isDragging = false; el.style.cursor = 'move'; chrome.storage.local.set({ widgetPosition: { top: el.style.top, left: el.style.left } }); } });
  }

  function updateWidgetUI(running, status = 'running') {
    const s = document.getElementById('ff-status'), c = document.getElementById('ff-count'), start = document.getElementById('ff-start'), stop = document.getElementById('ff-stop');
    if (!s) return; c.textContent = filledCount;
    if (running) { s.classList.add('running'); s.classList.remove('complete'); s.textContent = status === 'complete' ? 'Completo!' : status === 'waiting' ? 'A aguardar...' : 'A preencher...'; if (status === 'complete') { s.classList.remove('running'); s.classList.add('complete'); } start.disabled = true; stop.disabled = false; }
    else { s.classList.remove('running', 'complete'); s.textContent = 'Parado'; start.disabled = false; stop.disabled = true; }
  }

  const gen = {
    firstName: () => ['João','Maria','Pedro','Ana','Carlos','Sofia','Miguel','Beatriz','André','Catarina','Rui','Inês','Tiago','Marta','Bruno'][Math.floor(Math.random()*15)],
    lastName: () => ['Silva','Santos','Ferreira','Pereira','Oliveira','Costa','Rodrigues','Martins','Sousa','Fernandes','Gonçalves','Gomes','Lopes','Marques','Alves'][Math.floor(Math.random()*15)],
    fullName: () => `${gen.firstName()} ${gen.lastName()}`,
    email: () => `${gen.firstName().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')}.${gen.lastName().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')}@swordhealth.com`,
    phone: () => ['91','92','93','96'][Math.floor(Math.random()*4)] + Math.floor(Math.random()*10000000).toString().padStart(7,'0'),
    address: () => `${['Rua','Avenida','Travessa','Largo','Praça'][Math.floor(Math.random()*5)]} ${['da Liberdade','dos Combatentes','Principal','Nova','do Comércio'][Math.floor(Math.random()*5)]}, ${Math.floor(Math.random()*200)+1}`,
    city: () => ['Lisboa','Porto','Braga','Coimbra','Faro','Aveiro','Viseu','Leiria','Setúbal','Évora'][Math.floor(Math.random()*10)],
    postalCode: () => `${Math.floor(Math.random()*9000)+1000}-${Math.floor(Math.random()*900)+100}`,
    number: (min=1,max=100) => Math.floor(Math.random()*(max-min+1))+min,
    age: () => gen.number(18,65),
    sentence: () => ['Este é um texto de teste.','Resposta gerada automaticamente.','Conteúdo de exemplo.','Texto aleatório para testes.','Informação de teste.'][Math.floor(Math.random()*5)],
    paragraph: () => 'Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore.',
    date: () => `${gen.number(1970,2005)}-${gen.number(1,12).toString().padStart(2,'0')}-${gen.number(1,28).toString().padStart(2,'0')}`,
    company: () => ['Tech','Digital','Global','Smart','Pro'][Math.floor(Math.random()*5)] + ['Solutions','Systems','Corp','Labs','Services'][Math.floor(Math.random()*5)]
  };

  function getLabel(f) { if (f.id) { const l = document.querySelector(`label[for="${f.id}"]`); if (l) return l.textContent; } const p = f.closest('label'); if (p) return p.textContent; return f.getAttribute('aria-label') || ''; }

  function getValue(f) {
    const n = (f.name||'').toLowerCase(), id = (f.id||'').toLowerCase(), t = (f.type||'').toLowerCase(), ph = (f.placeholder||'').toLowerCase(), lb = getLabel(f).toLowerCase(), c = `${n} ${id} ${ph} ${lb}`;
    if (t === 'email' || c.includes('email')) return gen.email();
    if (t === 'tel' || c.includes('phone') || c.includes('telefone') || c.includes('telemóvel')) return gen.phone();
    if (c.includes('firstname') || c.includes('primeiro')) return gen.firstName();
    if (c.includes('lastname') || c.includes('apelido')) return gen.lastName();
    if (c.includes('name') || c.includes('nome')) return gen.fullName();
    if (c.includes('address') || c.includes('morada')) return gen.address();
    if (c.includes('city') || c.includes('cidade')) return gen.city();
    if (c.includes('postal') || c.includes('zip')) return gen.postalCode();
    if (c.includes('company') || c.includes('empresa')) return gen.company();
    if (c.includes('age') || c.includes('idade')) return gen.age().toString();
    if (t === 'date' || c.includes('birth') || c.includes('nascimento')) return gen.date();
    if (t === 'number') return gen.number(parseInt(f.min)||1, parseInt(f.max)||100).toString();
    if (f.tagName.toLowerCase() === 'textarea' || c.includes('message') || c.includes('mensagem')) return gen.paragraph();
    return gen.sentence();
  }

  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const isVisible = el => { if (!el) return false; const s = getComputedStyle(el); return s.display !== 'none' && s.visibility !== 'hidden' && s.opacity !== '0' && el.offsetParent !== null; };

  async function fillField(f) { const v = getValue(f); if (!v) return; f.focus(); f.dispatchEvent(new Event('focus',{bubbles:true})); f.value = ''; for (let i = 0; i < v.length; i++) { f.value = v.substring(0,i+1); f.dispatchEvent(new Event('input',{bubbles:true})); await sleep(20); } f.dispatchEvent(new Event('change',{bubbles:true})); f.blur(); }
  function fillSelect(s) { const opts = [...s.options].filter(o => o.value && !o.disabled); if (opts.length) { s.value = opts[Math.floor(Math.random()*opts.length)].value; s.dispatchEvent(new Event('change',{bubbles:true})); } }
  function fillCheckbox(c) { if (!c.checked) { c.checked = true; c.dispatchEvent(new Event('change',{bubbles:true})); c.dispatchEvent(new Event('click',{bubbles:true})); } }
  function fillRadio(radios) { if (radios.length) { const r = radios[Math.floor(Math.random()*radios.length)]; r.checked = true; r.dispatchEvent(new Event('change',{bubbles:true})); } }

  function findContinueBtn() {
    const texts = ['continuar','próximo','seguinte','avançar','continue','next','submit','enviar','confirmar'];
    for (const btn of document.querySelectorAll('button, input[type="submit"], [role="button"]')) {
      if (!isVisible(btn) || btn.disabled) continue;
      const txt = (btn.textContent || btn.value || '').toLowerCase();
      if (texts.some(t => txt.includes(t))) return btn;
    }
    return null;
  }

  function isFormComplete() { const txt = document.body.innerText.toLowerCase(); return ['obrigado','thank you','sucesso','success','concluído'].some(i => txt.includes(i)) && document.querySelectorAll('input:not([type="hidden"]),textarea,select').length === 0; }

  function saveState() { savedState = { url: location.href, filledCount, timestamp: Date.now() }; chrome.storage.local.set({ formFillerState: savedState }); }
  async function loadState() { return new Promise(r => chrome.storage.local.get(['formFillerState'], d => { savedState = d.formFillerState || null; r(savedState); })); }
  function clearState() { savedState = null; chrome.storage.local.remove(['formFillerState']); }
  function sendStats(status = 'running') { chrome.runtime.sendMessage({ type: 'statsUpdate', filledCount, status }); }

  async function fillPage() {
    if (!isRunning) return false;
    const inputs = document.querySelectorAll('input[type="text"],input[type="email"],input[type="tel"],input[type="number"],input[type="date"],input:not([type]),textarea');
    const selects = document.querySelectorAll('select');
    const checkboxes = document.querySelectorAll('input[type="checkbox"]');
    const radioGroups = {};
    document.querySelectorAll('input[type="radio"]').forEach(r => { if (!radioGroups[r.name]) radioGroups[r.name] = []; radioGroups[r.name].push(r); });
    let filled = false;
    for (const f of inputs) { if (!isRunning) return false; if (isVisible(f) && !f.disabled && !f.readOnly && !f.value) { await fillField(f); filled = true; await sleep(settings.delay || 300); } }
    for (const s of selects) { if (!isRunning) return false; if (isVisible(s) && !s.disabled && s.selectedIndex <= 0) { fillSelect(s); filled = true; await sleep(settings.delay || 300); } }
    for (const c of checkboxes) { if (!isRunning) return false; if (isVisible(c) && !c.disabled && !c.checked) { fillCheckbox(c); filled = true; await sleep(100); } }
    for (const name in radioGroups) { if (!isRunning) return false; const vis = radioGroups[name].filter(r => isVisible(r) && !r.disabled); if (vis.length && !vis.some(r => r.checked)) { fillRadio(vis); filled = true; await sleep(100); } }
    if (filled) { filledCount++; saveState(); sendStats(); }
    return filled;
  }

  async function runFormFiller() {
    if (!isRunning) return;
    sendStats('running');
    await fillPage();
    if (!isRunning) return;
    if (isFormComplete()) { sendStats('complete'); stop(); return; }
    const btn = findContinueBtn();
    if (btn) { await sleep(settings.submitDelay || 500); if (!isRunning) return; const url = location.href; btn.click(); await sleep(2000); if (!isRunning) return; if (location.href !== url) await new Promise(r => setTimeout(r, 1000)); if (isRunning) { await sleep(500); runFormFiller(); } }
    else { await sleep(1000); if (isFormComplete()) { sendStats('complete'); stop(); } else sendStats('waiting'); }
  }

  function stop() { isRunning = false; saveState(); updateWidgetUI(false); chrome.runtime.sendMessage({ type: 'stopped' }); }

  chrome.runtime.onMessage.addListener((msg, sender, respond) => {
    if (msg.action === 'start') { isRunning = true; settings = msg.settings || {}; if (msg.resume && savedState) filledCount = savedState.filledCount || 0; else { filledCount = 0; clearState(); } updateWidgetUI(true); runFormFiller(); }
    if (msg.action === 'stop') stop();
    if (msg.action === 'getState') respond({ hasState: !!savedState, state: savedState });
  });

  loadState().then(() => { console.log('FormFiller loaded'); createWidget(); });
})();
