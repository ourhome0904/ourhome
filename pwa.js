(() => {
  const CFG = window.OURHOME_CONFIG || {};
  const EXPENSE_CATEGORIES = ['식비','생활용품','주거·공과금','교통','건강·의료','문화·여가','쇼핑','반려동물','기타'];
  const INCOME_CATEGORIES = ['급여','용돈','부수입','이자·배당','환급','기타'];
  const COLORS = ['#83a98a','#e3b4a8','#d4bf88','#91a9bc','#baa4c4','#e5c691','#88b5ad','#ce9f9f','#abb29d'];
  const $ = id => document.getElementById(id);
  let currentMonth = new Date(); currentMonth = new Date(currentMonth.getFullYear(), currentMonth.getMonth(), 1);
  let rows = [], type = 'expense', authToken = null, oauthClient = null, bridgeOrigin = null, bridgeChannel = null, bridgeWindow = null, deferredInstallPrompt = null, toastTimer;
  const bridgeDiagnostics = { frame: '대기', origin: '없음', source: '없음', type: '없음', channel: '없음' };
  const pending = new Map();
  let resolveBridgeReady;
  const bridgeReady = new Promise(resolve => { resolveBridgeReady = resolve; });
  let gisAttempts = 0;
  const money = n => '₩' + Number(n || 0).toLocaleString('ko-KR');
  const dateKey = d => { const x = new Date(d); return `${x.getFullYear()}-${String(x.getMonth()+1).padStart(2,'0')}-${String(x.getDate()).padStart(2,'0')}`; };
  const validConfig = () => CFG.googleClientId && !CFG.googleClientId.includes('YOUR_') && CFG.appsScriptUrl && !CFG.appsScriptUrl.includes('YOUR_');
  const validBridgeOrigin = origin => {
    try { const u = new URL(origin); return u.protocol === 'https:' && (/^script\.google\.com$/.test(u.hostname) || /(^|[-.])script\.googleusercontent\.com$/.test(u.hostname)); }
    catch { return false; }
  };
  function showToast(message) { const t=$('toast'); t.textContent=message; t.classList.add('show'); clearTimeout(toastTimer); toastTimer=setTimeout(()=>t.classList.remove('show'),3000); }
  function setAuthMessage(message, error=false) { const el=$('authMessage'); el.textContent=message; el.classList.toggle('auth-error',error); }

  window.addEventListener('message', event => {
    const data = event.data || {};
    if (data.source === 'ourhome-gas-bridge' || validBridgeOrigin(event.origin)) {
      let originHost = event.origin || 'null';
      try { originHost = new URL(event.origin).hostname; } catch {}
      bridgeDiagnostics.origin = originHost;
      bridgeDiagnostics.source = data.source || '태그 없음';
      bridgeDiagnostics.type = data.type || '유형 없음';
      bridgeDiagnostics.channel = data.bridgeChannel === bridgeChannel ? '일치' : '불일치';
    }
    if (!validBridgeOrigin(event.origin)) return;
    if (data.source !== 'ourhome-gas-bridge' || !bridgeChannel || data.bridgeChannel !== bridgeChannel) return;
    if (data.type === 'ready') {
      if (!event.source || typeof event.source.postMessage !== 'function') return;
      bridgeOrigin = event.origin;
      bridgeWindow = event.source;
      if (resolveBridgeReady) resolveBridgeReady();
      return;
    }
    if (event.source !== bridgeWindow) return;
    const call = pending.get(data.requestId);
    if (!call) return;
    pending.delete(data.requestId); clearTimeout(call.timer);
    if (data.ok) call.resolve(data.value); else call.reject(new Error(data.error || 'Google Sheets 요청에 실패했어요.'));
  });

  async function callServer(action, payload) {
    if (!authToken) throw new Error('먼저 Google 계정으로 로그인해 주세요.');
    if (!CFG.appsScriptUrl || CFG.appsScriptUrl.includes('YOUR_')) throw new Error('Apps Script 배포 URL을 config.js에 입력해 주세요.');
    await Promise.race([bridgeReady,new Promise((_,reject)=>setTimeout(()=>reject(new Error(`Apps Script 연결을 불러오지 못했어요. 배포 URL과 iframe 접근 설정을 확인해 주세요. (진단: iframe ${bridgeDiagnostics.frame}, 도메인 ${bridgeDiagnostics.origin}, 메시지 ${bridgeDiagnostics.source}/${bridgeDiagnostics.type}, 채널 ${bridgeDiagnostics.channel})`)),20000))]);
    return new Promise((resolve,reject) => {
      const requestId = crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;
      const timer = setTimeout(()=>{pending.delete(requestId);reject(new Error('Apps Script 응답 시간이 초과됐어요.'));},20000);
      pending.set(requestId,{resolve,reject,timer});
      bridgeWindow.postMessage({source:'ourhome-pwa',bridgeChannel,type:'request',requestId,accessToken:authToken,action,payload},bridgeOrigin);
    });
  }
  function handleAuthToken(response) {
    if (!response || !response.access_token) { setAuthMessage('Google 로그인을 완료하지 못했어요. 다시 시도해 주세요.',true); return; }
    authToken = response.access_token;
    $('authGate').hidden = true;
    refresh();
  }
  function initGoogleSignIn() {
    if (!validConfig()) { setAuthMessage('배포 설정을 마치면 Google 로그인을 사용할 수 있어요.',true); return; }
    if (!window.google || !google.accounts || !google.accounts.oauth2) { if(gisAttempts++<40)setTimeout(initGoogleSignIn,250);else setAuthMessage('Google 로그인 서비스를 불러오지 못했어요. 인터넷 연결을 확인해 주세요.',true); return; }
    oauthClient = google.accounts.oauth2.initTokenClient({client_id:CFG.googleClientId,scope:'openid email',callback:handleAuthToken,error_callback:()=>setAuthMessage('Google 로그인을 진행하지 못했어요. 다시 시도해 주세요.',true)});
    $('googleConnectBtn').hidden=false;
    const bridgeUrl = new URL(CFG.appsScriptUrl);
    bridgeChannel = crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    bridgeUrl.searchParams.set('bridgeChannel', bridgeChannel);
    $('gasBridge').addEventListener('load', () => { bridgeDiagnostics.frame = '로드됨'; }, { once: true });
    $('gasBridge').addEventListener('error', () => { bridgeDiagnostics.frame = '로드 실패'; }, { once: true });
    $('gasBridge').src = bridgeUrl.toString();
  }

  function monthRows(date=currentMonth) { const key=`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}`; return rows.filter(r=>String(r.date).slice(0,7)===key); }
  function render() {
    $('monthTitle').textContent=`${currentMonth.getFullYear()}년 ${currentMonth.getMonth()+1}월`;
    const list=monthRows(), income=list.filter(r=>r.type==='income'), expense=list.filter(r=>r.type==='expense');
    const inc=income.reduce((a,r)=>a+Number(r.amount),0), exp=expense.reduce((a,r)=>a+Number(r.amount),0);
    $('balance').textContent=money(inc-exp); $('income').textContent=money(inc); $('expense').textContent=money(exp);
    $('incomeCount').textContent=`${income.length}건`; $('expenseCount').textContent=`${expense.length}건`;
    $('donutTotal').textContent=money(exp); renderDonut(expense,exp); renderBars(); renderTransactions(list);
  }
  function renderDonut(expense,total) {
    const sums={}; expense.forEach(r=>sums[r.category]=(sums[r.category]||0)+Number(r.amount));
    const items=Object.entries(sums).sort((a,b)=>b[1]-a[1]), legend=$('legend'); legend.replaceChildren();
    $('emptyChart').style.display=items.length?'none':'block'; legend.style.display=items.length?'grid':'none'; $('donut').style.display=items.length?'grid':'none';
    let start=0; const stops=[];
    items.forEach(([name,value],i)=>{const end=start+value/total*100;stops.push(`${COLORS[i%COLORS.length]} ${start}% ${end}%`);start=end;const item=document.createElement('div');item.className='legend-item';item.innerHTML='<i class="legend-dot"></i><span></span><b></b>';item.children[0].style.background=COLORS[i%COLORS.length];item.children[1].textContent=name;item.children[2].textContent=money(value);legend.append(item);});
    if(items.length) $('donut').style.background=`conic-gradient(${stops.join(',')})`;
  }
  function renderBars() {
    const chart=$('barChart'); chart.replaceChildren(); const months=[];
    for(let i=5;i>=0;i--) months.push(new Date(currentMonth.getFullYear(),currentMonth.getMonth()-i,1));
    const sums=months.map(m=>{const k=`${m.getFullYear()}-${String(m.getMonth()+1).padStart(2,'0')}`,a=rows.filter(r=>String(r.date).slice(0,7)===k);return {m,inc:a.filter(r=>r.type==='income').reduce((s,r)=>s+Number(r.amount),0),exp:a.filter(r=>r.type==='expense').reduce((s,r)=>s+Number(r.amount),0)};});
    const max=Math.max(1,...sums.flatMap(x=>[x.inc,x.exp]));
    sums.forEach(x=>{const g=document.createElement('div');g.className='bar-group';const a=document.createElement('i');a.className='bar';a.style.height=`${Math.max(2,x.inc/max*100)}%`;const b=document.createElement('i');b.className='bar expense-bar';b.style.height=`${Math.max(2,x.exp/max*100)}%`;const lab=document.createElement('span');lab.className='bar-month';lab.textContent=`${x.m.getMonth()+1}월`;g.append(a,b,lab);chart.append(g);});
  }
  function renderTransactions(list) {
    const body=$('transactionRows'); body.replaceChildren(); const sorted=[...list].sort((a,b)=>String(b.date).localeCompare(String(a.date))||String(b.createdAt).localeCompare(String(a.createdAt))).slice(0,6);
    $('emptyTransactions').style.display=sorted.length?'none':'flex'; $('transactionRows').closest('.table-wrap').style.display=sorted.length?'block':'none';
    sorted.forEach(r=>{const tr=document.createElement('tr');tr.className='transaction-row';const positive=r.type==='income';
      tr.innerHTML=`<td><div class="name-cell"><i class="tx-icon ${positive?'tx-income':'tx-expense'}">${positive?'↓':'↗'}</i><span></span></div></td><td><span class="category-pill"></span></td><td></td><td><div class="person-cell"><i class="person-dot"></i><span></span></div></td><td class="right ${positive?'positive':'negative'}"></td><td><button class="delete-row" title="내역 삭제" aria-label="내역 삭제">×</button></td>`;
      tr.querySelector('.name-cell span').textContent=r.title;tr.querySelector('.category-pill').textContent=r.category;tr.children[2].textContent=r.date;tr.querySelector('.person-dot').textContent=String(r.person||'나').slice(0,1);tr.querySelector('.person-cell span').textContent=r.person||'나';tr.children[4].textContent=`${positive?'+':'−'}${money(r.amount)}`;tr.querySelector('.delete-row').addEventListener('click',()=>removeRow(r.id));body.append(tr);
    });
  }
  async function refresh() {
    try { rows=await callServer('listTransactions'); if(!Array.isArray(rows))rows=[]; $('syncLabel').textContent='Google Sheets에 연결됨'; render(); }
    catch(e){$('syncLabel').textContent='시트 연결 오류';setAuthMessage(e.message||'시트에서 내역을 불러오지 못했어요.',true);$('authGate').hidden=false;}
  }
  async function removeRow(id) {
    if(!confirm('이 내역을 삭제할까요?'))return;
    try { await callServer('deleteTransaction',String(id)); await refresh(); showToast('내역을 삭제했어요.'); }
    catch(e){showToast(e.message||'삭제하지 못했어요.');}
  }
  function setType(next) { type=next;document.querySelectorAll('.type-option').forEach(b=>b.classList.toggle('selected',b.dataset.type===next));const sel=$('txCategory');sel.replaceChildren(...(next==='income'?INCOME_CATEGORIES:EXPENSE_CATEGORIES).map(v=>{const o=document.createElement('option');o.value=v;o.textContent=v;return o;}));$('txName').placeholder=next==='income'?'예: 월급, 환급':'예: 장보기, 외식'; }
  function openModal(){ $('transactionForm').reset();$('txDate').value=dateKey(new Date());$('txPerson').value='나';setType('expense');$('modalBackdrop').hidden=false;$('txName').focus(); }
  function closeModal(){ $('modalBackdrop').hidden=true; }

  $('addBtn').addEventListener('click',openModal);$('emptyAddBtn').addEventListener('click',openModal);$('closeModal').addEventListener('click',closeModal);$('cancelModal').addEventListener('click',closeModal);
  $('modalBackdrop').addEventListener('click',e=>{if(e.target===$('modalBackdrop'))closeModal();});
  document.querySelectorAll('.type-option').forEach(b=>b.addEventListener('click',()=>setType(b.dataset.type)));
  $('transactionForm').addEventListener('submit',async e=>{e.preventDefault();const item={type,title:$('txName').value.trim(),amount:Number($('txAmount').value),category:$('txCategory').value,date:$('txDate').value,person:$('txPerson').value,memo:$('txMemo').value.trim()};if(!item.title||!item.date||item.amount<=0){showToast('내역, 날짜, 금액을 확인해주세요.');return;}try{await callServer('addTransaction',item);closeModal();await refresh();showToast('Google Sheets에 기록했어요.');}catch(err){showToast(err.message||'저장하지 못했어요.');}});
  $('prevMonth').addEventListener('click',()=>{currentMonth=new Date(currentMonth.getFullYear(),currentMonth.getMonth()-1,1);render();});$('nextMonth').addEventListener('click',()=>{currentMonth=new Date(currentMonth.getFullYear(),currentMonth.getMonth()+1,1);render();});$('todayBtn').addEventListener('click',()=>{const d=new Date();currentMonth=new Date(d.getFullYear(),d.getMonth(),1);render();});
  $('viewAll').addEventListener('click',()=>showToast('최근 내역을 표시하고 있어요.'));$('categoryPeriod').addEventListener('click',()=>showToast('현재 선택된 달 기준이에요.'));
  document.querySelectorAll('.nav-item').forEach(b=>b.addEventListener('click',()=>{const view=b.dataset.view;if(view==='calendar'){showToast('공유 캘린더는 다음 단계에서 연결할게요.');return;}document.querySelectorAll('.nav-item').forEach(n=>n.classList.remove('active'));b.classList.add('active');$('crumb').textContent=b.textContent.trim().replace(/준비 중/,'');}));
  $('settingsBtn').addEventListener('click',()=>showToast('Google 계정과 Google Sheets에 연결되어 있어요.'));
  $('googleConnectBtn').addEventListener('click',()=>{if(!oauthClient){setAuthMessage('Google 로그인 설정을 불러오고 있어요.',true);return;}oauthClient.requestAccessToken({prompt:'select_account'});});

  window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();deferredInstallPrompt=event;$('installBtn').hidden=false;});
  $('installBtn').addEventListener('click',async()=>{if(!deferredInstallPrompt)return;deferredInstallPrompt.prompt();await deferredInstallPrompt.userChoice;deferredInstallPrompt=null;$('installBtn').hidden=true;});
  window.addEventListener('appinstalled',()=>{$('installBtn').hidden=true;showToast('우리집 앱을 설치했어요.');});
  if('serviceWorker' in navigator && location.protocol==='https:') navigator.serviceWorker.register('./service-worker.js').catch(()=>{});
  setType('expense'); initGoogleSignIn();
})();
