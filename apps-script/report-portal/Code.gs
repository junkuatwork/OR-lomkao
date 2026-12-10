/** หน้าเว็บรวม (Portal) — Operative Room โรงพยาบาลสมเด็จพระยุพราชหล่มเก่า
 *  เวอร์ชันนี้เพิ่ม:
 *   - บังคับเข้าสู่ระบบก่อนเปิด Dashboard/Report ทุกหน้า (เดิมเปิดได้โดยไม่ต้องล็อกอิน)
 *   - ไม่ส่ง URL ของแอปภายในให้ผู้ที่ยังไม่ล็อกอิน
 *   - รองรับผู้ดูแลระบบ (admin) มากกว่า 1 คน
 *
 *  ตั้งค่าครั้งแรก:
 *   1) วาง Web app URL (/exec) ของแต่ละแอปในตัวแปร URLS ด้านล่าง
 *   2) Project Settings > Script properties > เพิ่ม ADMIN_PASSWORD = รหัสผ่านของ admin (ชื่อผู้ใช้ admin)
 *   3) เพิ่ม APP_SECRET = ข้อความลับ (ตั้งค่าเดียวกับแอปปลายทาง pr/tp ด้วย) เพื่อให้แอปปลายทางตรวจลายเซ็นได้
 *   4) Deploy > New deployment > Web app: Execute as = Me, Who has access = Anyone
 *
 *  หมายเหตุ: URL ของทุกแอปอยู่ฝั่งเซิร์ฟเวอร์ จะส่งให้เฉพาะคนที่ login แล้ว
 */
var URLS = {
  pr: 'https://script.google.com/macros/s/AKfycby1CKbLnDBY06KMLH6X-GQucTX75_iV3ux_7oQGHLYL4Z37zJprNKNUp_vM2jLYMLf0Ig/exec',   // Operative Room (Productivity)
  st: 'https://script.google.com/macros/s/AKfycbw8JARpMPLD5aipBZoPnb0-vWmbB4p_iX87-mB_H61qjMoX9JXfkxnYimEe3G9njwA9HQ/exec',   // Stock OR
  ot: 'https://script.google.com/macros/s/AKfycbyPt5pLvIC2Z4ciwghv__8Aaw3jraUG-2JBK9SVaeI0mzjW8cqEAizhcq0ZSAS99Epn/exec',   // เบิกค่าตอบแทนนอกเวลา
  tp: 'https://script.google.com/macros/s/AKfycbxQTlujle-Cso-aGtntBcbZArW-PGqI1b1Vwl1H7PLdOx49tPjsXLv_iAl1IMxL7YDC/exec'    // บันทึกอุณหภูมิ
};
var SESSION_SEC = 21600;   // 6 ชั่วโมง

/** ชีตสรุปรายชื่อผู้ใช้ (สำเนาไว้อ่าน) — ใช้ไฟล์นี้เป็นค่าเริ่มต้น
 *  ถ้าต้องการเปลี่ยนภายหลัง ให้ตั้ง Script properties: USERS_SHEET_ID
 */
var USERS_SHEET = '1P8eCCjkpPedZc9YFeev80LVFdN0V4lCpKaa4jbjpTYI';

/** แบ่ง Portal เป็น 2 โหมด สำหรับแยกเป็น 2 แอป/2 ลิงก์
 *  report = Dashboard OR ... Temperature
 *  entry  = ลงข้อมูลเจ้าหน้าที่ / อุณหภูมิ / Stock OR / เบิกค่าตอบแทน
 */
var REPORT_PAGES = ['dashor', 'dashstaff', 'ops', 'anes', 'report', 'temp'];
var ENTRY_PAGES  = ['entry', 'tp', 'st', 'ot'];
var LAUNCH_PAGES = REPORT_PAGES.concat(ENTRY_PAGES);
var MODES = ['report', 'entry', 'all'];

function doGet(e) {
  var q = (e && e.parameter) || {};
  var page = String(q.page || '').toLowerCase();
  var mode = String(q.mode || '').toLowerCase();

  // ชื่อโหมดที่ยอมรับ (รองรับคำพ้อง)
  if (mode === 'reports') mode = 'report';
  if (mode === 'staff') mode = 'entry';
  if (MODES.indexOf(mode) < 0) mode = '';
  if (LAUNCH_PAGES.indexOf(page) < 0) page = '';

  // ถ้าไม่ได้ระบุโหมด แต่ระบุหน้า ให้เดาโหมดจากหน้านั้น
  if (!mode && page) mode = REPORT_PAGES.indexOf(page) >= 0 ? 'report' : 'entry';
  if (!mode) mode = 'all';

  // หน้าเริ่มต้นของแต่ละโหมด + กันหน้าไม่ตรงโหมด
  if (!page) page = mode === 'entry' ? 'entry' : 'dashor';
  if (mode === 'report' && REPORT_PAGES.indexOf(page) < 0) page = 'dashor';
  if (mode === 'entry' && ENTRY_PAGES.indexOf(page) < 0) page = 'entry';

  var t = HtmlService.createTemplateFromFile('Index');
  t.initialPage = page;
  t.initialMode = mode;
  return t.evaluate()
    .setTitle('Operative Room โรงพยาบาลสมเด็จพระยุพราชหล่มเก่า')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/** ไม่ส่งลิงก์ใด ๆ ให้ผู้ที่ยังไม่เข้าสู่ระบบ */
function getPublic() { return {}; }

function sha_(s) {
  return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8));
}
function users_() {
  var p = PropertiesService.getScriptProperties().getProperty('PORTAL_USERS');
  return p ? JSON.parse(p) : {};
}
function sess_(t, needAdmin) {
  var r = t && CacheService.getScriptCache().get('s_' + t);
  if (!r) throw new Error('SESSION_EXPIRED');
  var s = JSON.parse(r);
  if (needAdmin && s.role !== 'admin') throw new Error('เฉพาะผู้ดูแลระบบ (admin) เท่านั้น');
  return s;
}

function login(username, password) {
  username = String(username || '').trim().toLowerCase(); password = String(password || '');
  var cache = CacheService.getScriptCache(), fk = 'fail_' + username, fails = +(cache.get(fk) || 0);
  if (fails >= 5) throw new Error('ใส่รหัสผิดหลายครั้ง กรุณารอ 10 นาทีแล้วลองใหม่');
  var ok = false, name = '', role = '';
  if (username === 'admin') {
    var ap = PropertiesService.getScriptProperties().getProperty('ADMIN_PASSWORD');
    if (!ap) throw new Error('ยังไม่ได้ตั้งค่า ADMIN_PASSWORD ใน Script properties');
    ok = password === String(ap); name = 'ผู้ดูแลระบบ'; role = 'admin';
  } else {
    var u = users_()[username];
    if (u && sha_(u.salt + password) === u.hash) {
      ok = true; name = u.name;
      role = (u.role === 'admin') ? 'admin' : 'staff';   // ผู้ใช้เดิมที่ไม่มี role = staff
    }
  }
  if (!ok) { cache.put(fk, String(fails + 1), 600); throw new Error('ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง'); }
  cache.remove(fk);
  var t = Utilities.getUuid() + Utilities.getUuid();
  cache.put('s_' + t, JSON.stringify({ u: username, name: name, role: role }), SESSION_SEC);
  return { token: t, name: name, role: role, username: username };
}
function whoami(t) { var s = sess_(t); return { name: s.name, role: s.role, username: s.u }; }
function getPrivate(t) { sess_(t); return { pr: URLS.pr, st: URLS.st, ot: URLS.ot, tp: URLS.tp }; }
/** ลายเซ็น HMAC (ผู้ใช้ที่ login + เวลาหมดอายุ) ให้แอปปลายทางตรวจว่าเปิดมาจากหน้านี้จริง — ต้องตั้ง APP_SECRET */
function getSig(t) {
  var s = sess_(t);
  var secret = PropertiesService.getScriptProperties().getProperty('APP_SECRET');
  if (!secret) return { a: '', s: '' };
  var payload = JSON.stringify({ u: s.u, n: s.name, r: s.role, e: Date.now() + 12 * 3600 * 1000 });
  var a = Utilities.base64EncodeWebSafe(Utilities.newBlob(payload).getBytes());
  return { a: a, s: Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(a, secret)) };
}
function logout(t) { if (t) CacheService.getScriptCache().remove('s_' + t); return true; }

/** ผู้ใช้เปลี่ยนรหัสผ่านของตัวเอง (ต้องรู้รหัสเดิม) — admin เปลี่ยนที่ Script properties > ADMIN_PASSWORD */
function changePassword(username, oldPw, newPw) {
  username = String(username || '').trim().toLowerCase(); oldPw = String(oldPw || ''); newPw = String(newPw || '');
  if (username === 'admin') throw new Error('ผู้ดูแลระบบ (admin) เปลี่ยนรหัสที่ Project Settings > Script properties (ADMIN_PASSWORD)');
  if (newPw.length < 6) throw new Error('รหัสผ่านใหม่ต้องยาวอย่างน้อย 6 ตัวอักษร');
  if (newPw === oldPw) throw new Error('รหัสผ่านใหม่ต้องไม่ซ้ำกับรหัสเดิม');
  var cache = CacheService.getScriptCache(), fk = 'fail_' + username, fails = +(cache.get(fk) || 0);
  if (fails >= 5) throw new Error('ใส่รหัสผิดหลายครั้ง กรุณารอ 10 นาทีแล้วลองใหม่');
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var u = users_(), r = u[username];
    if (!r || sha_(r.salt + oldPw) !== r.hash) {
      cache.put(fk, String(fails + 1), 600);
      throw new Error('ชื่อผู้ใช้หรือรหัสผ่านเดิมไม่ถูกต้อง');
    }
    cache.remove(fk);
    var salt = Utilities.getUuid();
    u[username] = { name: r.name, salt: salt, hash: sha_(salt + newPw), role: r.role || 'staff', ts: Date.now() };
    PropertiesService.getScriptProperties().setProperty('PORTAL_USERS', JSON.stringify(u));
    trySyncUsers_();
    return { ok: true };
  } finally { lock.releaseLock(); }
}
function listUsers(t) {
  sess_(t, true);
  var u = users_();
  return Object.keys(u).sort().map(function (k) {
    return { username: k, name: u[k].name, role: (u[k].role === 'admin') ? 'admin' : 'staff' };
  });
}
/** เพิ่มผู้ใช้ หรือตั้งรหัสใหม่ (ถ้าชื่อผู้ใช้มีอยู่แล้ว) — กำหนด role ได้ */
function saveUser(t, p) {
  sess_(t, true);
  var un = String(p.username || '').trim().toLowerCase(), nm = String(p.name || '').trim() || un, pw = String(p.password || '');
  var role = (p.role === 'admin') ? 'admin' : 'staff';
  if (!/^[a-z][a-z0-9_.-]{2,19}$/.test(un) || un === 'admin') throw new Error('ชื่อผู้ใช้ใช้ a-z 0-9 _ . - ยาว 3–20 ตัว ขึ้นต้นด้วยตัวอักษร และห้ามใช้คำว่า admin');
  if (pw.length < 6) throw new Error('รหัสผ่านต้องยาวอย่างน้อย 6 ตัวอักษร');
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var u = users_(), salt = Utilities.getUuid();
    u[un] = { name: nm, salt: salt, hash: sha_(salt + pw), role: role, ts: Date.now() };
    PropertiesService.getScriptProperties().setProperty('PORTAL_USERS', JSON.stringify(u));
    trySyncUsers_();
    return { ok: true };
  } finally { lock.releaseLock(); }
}
/** เปลี่ยนสิทธิ์ผู้ใช้ โดยไม่ต้องตั้งรหัสใหม่ */
function setUserRole(t, username, role) {
  sess_(t, true);
  username = String(username || '').trim().toLowerCase();
  role = (role === 'admin') ? 'admin' : 'staff';
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var u = users_();
    if (!u[username]) throw new Error('ไม่พบผู้ใช้ ' + username);
    u[username].role = role;
    u[username].ts = Date.now();
    PropertiesService.getScriptProperties().setProperty('PORTAL_USERS', JSON.stringify(u));
    trySyncUsers_();
    return { ok: true };
  } finally { lock.releaseLock(); }
}
function deleteUser(t, username) {
  sess_(t, true);
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var u = users_(); delete u[String(username || '').toLowerCase()];
    PropertiesService.getScriptProperties().setProperty('PORTAL_USERS', JSON.stringify(u));
    trySyncUsers_();
    return { ok: true };
  } finally { lock.releaseLock(); }
}

/* ---------- ชีตสรุปรายชื่อผู้ใช้ (สำหรับผู้ดูแล) ----------
 * รายชื่อจริงเก็บใน Script properties (PORTAL_USERS) — ชีตนี้เป็น "สำเนาไว้ดู"
 * แก้ไข/เพิ่ม/ลบผู้ใช้ให้ทำที่เมนู "จัดการผู้ใช้" ใน Portal เท่านั้น
 */
function getUsersSheetUrl(t) {
  sess_(t, true);
  var ss = usersSheet_();
  syncUsersSheet_(ss);
  return ss.getUrl();
}

function usersSheet_() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty('USERS_SHEET_ID') || USERS_SHEET;
  if (id) {
    try {
      return SpreadsheetApp.openById(id);
    } catch (e) {
      /* ชีตถูกลบ/ย้าย/ไม่มีสิทธิ์ → สร้างใหม่ */
    }
  }
  var ss = SpreadsheetApp.create('รายชื่อผู้ใช้ Portal OR หล่มเก่า');
  props.setProperty('USERS_SHEET_ID', ss.getId());
  return ss;
}

function syncUsersSheet_(ss) {
  ss = ss || usersSheet_();
  var sh = ss.getSheetByName('รายชื่อ');
  if (!sh) {
    sh = ss.getSheets()[0];
    sh.setName('รายชื่อ');
  }
  var u = users_();
  var rows = [['ชื่อผู้ใช้', 'ชื่อที่แสดง', 'สิทธิ์', 'แก้ไขล่าสุด']];
  rows.push(['admin', 'ผู้ดูแลระบบ (ตั้งรหัสที่ ADMIN_PASSWORD)', 'admin', '']);
  Object.keys(u).sort().forEach(function (k) {
    rows.push([
      k,
      u[k].name || '',
      u[k].role === 'admin' ? 'admin' : 'staff',
      u[k].ts ? new Date(u[k].ts) : ''
    ]);
  });
  sh.clear();
  sh.getRange(1, 1, rows.length, 4).setValues(rows);
  sh.getRange(1, 1, 1, 4).setFontWeight('bold');
  sh.setFrozenRows(1);
  sh.autoResizeColumns(1, 4);
  return ss;
}

/** อัปเดตชีตอัตโนมัติเมื่อมีการแก้ผู้ใช้ (เฉพาะเมื่อเปิดชีตที่มีอยู่ได้) */
function trySyncUsers_() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty('USERS_SHEET_ID') || USERS_SHEET;
  if (!id) return;
  try {
    syncUsersSheet_(SpreadsheetApp.openById(id));
  } catch (e) {
    /* ไม่ให้กระทบการบันทึกผู้ใช้ */
  }
}
