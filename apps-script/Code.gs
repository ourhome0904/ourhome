const LEDGER_SHEET_NAME = '거래 내역';
const LEDGER_HEADERS = ['id', 'type', 'title', 'amount', 'category', 'date', 'person', 'memo', 'createdAt'];
const LEDGER_ID_PROPERTY = 'OURHOME_SPREADSHEET_ID';
const LEDGER_OWNER_PROPERTY = 'OURHOME_OWNER_EMAIL';

function doGet(e) {
  const props = PropertiesService.getScriptProperties();
  const template = HtmlService.createTemplateFromFile('Bridge');
  template.parentOrigin = props.getProperty('OURHOME_APP_ORIGIN') || 'https://ourhome0904.github.io';
  const requestedChannel = String((e && e.parameter && e.parameter.bridgeChannel) || '');
  template.bridgeChannel = /^[A-Za-z0-9-]{1,100}$/.test(requestedChannel) ? requestedChannel : '';
  return template.evaluate()
    .setTitle('우리집 — 함께 쓰는 가계부')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

// Apps Script 편집기에서 한 번 실행해 전용 스프레드시트를 만들고 초기화합니다.
function setup() {
  const props = PropertiesService.getScriptProperties();
  const caller = (Session.getEffectiveUser().getEmail() || Session.getActiveUser().getEmail()).trim().toLowerCase();
  const owner = (props.getProperty(LEDGER_OWNER_PROPERTY) || '').trim().toLowerCase();
  if (!caller) throw new Error('Google 계정을 확인할 수 없어요. 소유자 계정의 Apps Script 편집기에서 실행해 주세요.');
  if (owner && caller !== owner) throw new Error('가계부 소유자 계정으로 Apps Script 편집기에서 실행해 주세요.');
  if (!owner) props.setProperty(LEDGER_OWNER_PROPERTY, caller);
  if (!props.getProperty('OURHOME_ALLOWED_EMAILS')) props.setProperty('OURHOME_ALLOWED_EMAILS', caller);
  let id = props.getProperty(LEDGER_ID_PROPERTY);
  let ss;
  if (id) {
    ss = SpreadsheetApp.openById(id);
  } else {
    ss = SpreadsheetApp.create('우리집 가계부');
    props.setProperty(LEDGER_ID_PROPERTY, ss.getId());
  }
  let sheet = ss.getSheetByName(LEDGER_SHEET_NAME);
  if (!sheet) sheet = ss.insertSheet(LEDGER_SHEET_NAME);
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, LEDGER_HEADERS.length).setValues([LEDGER_HEADERS]);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, LEDGER_HEADERS.length).setFontWeight('bold').setBackground('#eef4ed');
    sheet.setColumnWidth(1, 250);
    sheet.setColumnWidths(2, LEDGER_HEADERS.length - 1, 130);
  }
  return { id: ss.getId(), url: ss.getUrl() };
}

function getLedgerSheet_() {
  const id = PropertiesService.getScriptProperties().getProperty(LEDGER_ID_PROPERTY);
  if (!id) throw new Error('먼저 Apps Script 편집기에서 setup()을 한 번 실행해 주세요.');
  const ss = SpreadsheetApp.openById(id);
  const sheet = ss.getSheetByName(LEDGER_SHEET_NAME);
  if (!sheet) throw new Error('시트 탭을 찾지 못했어요. setup()을 다시 실행해 주세요.');
  return sheet;
}

function apiRequest(accessToken, action, payload) {
  const email = verifyGoogleAccessToken_(accessToken);
  const allowed = (PropertiesService.getScriptProperties().getProperty('OURHOME_ALLOWED_EMAILS') || '')
    .split(',').map(value => value.trim().toLowerCase()).filter(Boolean);
  if (!allowed.includes(email)) throw new Error('이 Google 계정은 가계부 사용 권한이 없어요. 소유자에게 등록을 요청해 주세요.');
  if (action === 'listTransactions') return listTransactions_();
  if (action === 'addTransaction') return addTransaction_(payload);
  if (action === 'deleteTransaction') return deleteTransaction_(payload);
  throw new Error('지원하지 않는 요청입니다.');
}

function verifyGoogleAccessToken_(accessToken) {
  if (!accessToken || String(accessToken).length > 10000) throw new Error('Google 로그인이 만료됐어요. 다시 로그인해 주세요.');
  const response = UrlFetchApp.fetch('https://openidconnect.googleapis.com/v1/userinfo', {
    headers: { Authorization: 'Bearer ' + accessToken }, muteHttpExceptions: true
  });
  if (response.getResponseCode() !== 200) throw new Error('Google 로그인이 만료됐거나 유효하지 않아요. 다시 로그인해 주세요.');
  const identity = JSON.parse(response.getContentText());
  if (String(identity.email_verified).toLowerCase() !== 'true' || !identity.sub) throw new Error('Google 계정을 확인하지 못했어요. 다시 로그인해 주세요.');
  return String(identity.email || '').trim().toLowerCase();
}

function listTransactions_() {
  const sheet = getLedgerSheet_();
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];
  return sheet.getRange(2, 1, lastRow - 1, LEDGER_HEADERS.length).getDisplayValues()
    .filter(row => row[0])
    .map(row => ({
      id: row[0], type: row[1], title: row[2], amount: Number(String(row[3]).replace(/,/g, '')),
      category: row[4], date: row[5], person: row[6], memo: row[7], createdAt: row[8]
    }));
}

function addTransaction_(input) {
  if (!input || !['income', 'expense'].includes(input.type)) throw new Error('수입 또는 지출 유형을 확인해 주세요.');
  const amount = Number(input.amount);
  const date = String(input.date || '');
  if (!Number.isFinite(amount) || amount <= 0 || amount > 100000000000) throw new Error('금액을 확인해 주세요.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('날짜를 확인해 주세요.');
  const title = String(input.title || '').trim().slice(0, 60);
  const category = String(input.category || '').trim().slice(0, 30);
  const person = String(input.person || '').trim().slice(0, 30);
  const memo = String(input.memo || '').trim().slice(0, 100);
  if (!title || !category || !person) throw new Error('내역, 카테고리, 기록한 사람을 확인해 주세요.');
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const id = Utilities.getUuid();
    getLedgerSheet_().appendRow([id, input.type, title, amount, category, date, person, memo, new Date().toISOString()]);
    return { id };
  } finally {
    lock.releaseLock();
  }
}

function deleteTransaction_(id) {
  const target = String(id || '');
  if (!target) throw new Error('삭제할 내역을 찾지 못했어요.');
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheet = getLedgerSheet_();
    const lastRow = sheet.getLastRow();
    if (lastRow < 2) return { deleted: false };
    const ids = sheet.getRange(2, 1, lastRow - 1, 1).getDisplayValues().flat();
    const index = ids.indexOf(target);
    if (index < 0) return { deleted: false };
    sheet.deleteRow(index + 2);
    return { deleted: true };
  } finally {
    lock.releaseLock();
  }
}
