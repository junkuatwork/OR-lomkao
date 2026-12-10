/**
 * ============================================================
 *  ระบบเอกสารบุคลากร — งานห้องผ่าตัดและวิสัญญี
 *  Google Apps Script Web App (ต้องเข้าสู่ระบบด้วยบัญชี Google)
 *
 *  วิธีใช้แบบเร็ว
 *  1) ใส่ FOLDER_ID ของโฟลเดอร์ Drive ที่เก็บเอกสาร (ดูวิธีเอา ID ใน README)
 *  2) ใส่ ALLOWED_EMAILS หรือ ALLOWED_SHEET_ID ว่าอนุญาตใครบ้าง
 *     (ALLOWED_DOMAIN ใช้เฉพาะกรณีอนุญาตทั้งองค์กร)
 *     - ใช้ Sheet จะเพิ่ม/ลบผู้ใช้ได้โดยไม่ต้อง deploy ใหม่
 *  3) Deploy > New deployment > Web app
 *     - Execute as: Me
 *     - Who has access: Anyone with Google account
 *       (ถ้าใช้ Google Workspace ของโรงพยาบาล เลือก Anyone within [องค์กร] ได้)
 *  4) คัดลอก URL ที่ลงท้าย /exec ไปใส่ SITE.staffUrl ใน index.html
 *
 *  หมายเหตุ: ไฟล์ในโฟลเดอร์ Drive ต้องแชร์ให้ผู้ใช้กลุ่มเดียวกันด้วย
 *  (หน้าเว็บนี้ทำหน้าที่ "ตรวจสิทธิ์ก่อนแสดงรายการ" เท่านั้น)
 * ============================================================
 */

var CONFIG = {
  TITLE: 'ระบบเอกสารบุคลากร | งานห้องผ่าตัดและวิสัญญี',
  ORG: 'งานห้องผ่าตัดและวิสัญญี โรงพยาบาลสมเด็จพระยุพราชหล่มเก่า',

  // ✅ ใส่แล้ว: โฟลเดอร์เอกสารบน Google Drive
  FOLDER_ID: '153CH0HAU1rpbgebCT26XNNabGB7V6F3s',

  // ⏳ ยังไม่ได้ตั้งค่า — ใส่ภายหลัง เช่น 'hospital.go.th' (ไม่มี @)
  ALLOWED_DOMAIN: '',

  // ✅ รายชื่อสำรองในโค้ด (ผู้ดูแล) — รายชื่อหลักอ่านจาก Sheet ด้านล่าง
  // เพิ่มรายบุคคลได้ทีละบรรทัด เช่น
  // 'somchai.w@hospital.go.th',
  // 'anesthesia.team@gmail.com'
  // หมายเหตุ: ต้องมี ALLOWED_DOMAIN, ALLOWED_EMAILS หรือ ALLOWED_SHEET_ID อย่างน้อย 1 อย่าง
  // ไม่อย่างนั้นจะยังไม่มีใครเปิดดูเอกสารได้
  ALLOWED_EMAILS: [
    // ผู้ดูแลระบบ (เข้าได้เสมอแม้ชีตมีปัญหา)
    'orlomkao@gmail.com',
    'junkuat.work@gmail.com'
  ],

  // ✅ ใส่แล้ว: Google Sheet ที่เก็บรายชื่อผู้มีสิทธิ์
  // อ่านอีเมลจากคอลัมน์ A ตั้งแต่แถวที่ 2 เป็นต้นไป
  // เพิ่ม/ลบชื่อใน Sheet ได้ทันทีโดยไม่ต้อง Deploy ใหม่
  ALLOWED_SHEET_ID: '1gEerNJe6iK78ZGKFs92KJkAM0ZVKkWdT_YffkO0saX4',

  // ชื่อแท็บ (sheet) ที่เก็บรายชื่อ — ถ้าไม่พบจะใช้แท็บแรกของไฟล์
  ALLOWED_SHEET_NAME: 'รายชื่อ',

  // ✅ ใส่แล้ว: อีเมลผู้ดูแล (แสดงในหน้า "ไม่มีสิทธิ์")
  CONTACT_EMAIL: 'orlomkao@gmail.com',

  // ไม่บังคับ: ถ้าต้องการบันทึกว่าใครเปิดดูเอกสารเมื่อไร
  // ใส่ ID ของ Google Sheet (สร้างใหม่ 1 ไฟล์) ระบบจะเขียน log ลงชีตแรก
  AUDIT_SHEET_ID: '',

  // แคชรายการไฟล์ (วินาที) — กดปุ่มรีเฟรชในหน้าเว็บเพื่อข้ามแคชได้
  CACHE_SECONDS: 300,

  // จำนวนไฟล์สูงสุดที่จะแสดง
  MAX_FILES: 300
};

/* ---------- Web App ---------- */

function doGet() {
  return HtmlService.createHtmlOutputFromFile('Staff')
    .setTitle(CONFIG.TITLE)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/* ---------- API ที่หน้าเว็บเรียก ---------- */

/** ตรวจสอบผู้ใช้ปัจจุบัน */
function api_session() {
  var email = getEmail_();
  return {
    email: email,
    allowed: isAllowed_(email),
    hasFolder: !!CONFIG.FOLDER_ID,
    hasRule: CONFIG.ALLOWED_EMAILS.length > 0 || !!CONFIG.ALLOWED_DOMAIN || !!CONFIG.ALLOWED_SHEET_ID,
    contact: CONFIG.CONTACT_EMAIL,
    org: CONFIG.ORG,
    title: CONFIG.TITLE
  };
}

/** คืนรายการเอกสาร (เฉพาะผู้มีสิทธิ์) */
function api_docs(forceRefresh) {
  var email = getEmail_();
  if (!isAllowed_(email)) {
    throw new Error('ไม่มีสิทธิ์เข้าถึงเอกสาร');
  }
  if (!CONFIG.FOLDER_ID) {
    throw new Error('ยังไม่ได้ตั้งค่า FOLDER_ID ใน Code.gs');
  }

  var docs = listDocs_(!!forceRefresh);
  logAccess_(email, 'open_docs');
  return docs;
}

/* ---------- ภายใน ---------- */

function getEmail_() {
  try {
    return String(Session.getActiveUser().getEmail() || '')
      .toLowerCase()
      .trim();
  } catch (e) {
    return '';
  }
}

function isAllowed_(email) {
  if (!email) return false;

  var list = CONFIG.ALLOWED_EMAILS.map(function (e) {
    return String(e).toLowerCase().trim();
  });
  if (list.indexOf(email) !== -1) return true;

  if (allowedFromSheet_().indexOf(email) !== -1) return true;

  var domain = String(CONFIG.ALLOWED_DOMAIN || '').toLowerCase().replace(/^@/, '').trim();
  if (!domain) return false;
  return email.slice(-(domain.length + 1)) === '@' + domain;
}

/** อ่านรายชื่ออีเมลจากคอลัมน์ A ของ Sheet (บรรทัด 2 เป็นต้นไป) */
function allowedFromSheet_() {
  if (!CONFIG.ALLOWED_SHEET_ID) return [];

  try {
    var ss = SpreadsheetApp.openById(CONFIG.ALLOWED_SHEET_ID);
    var sh = null;
    if (CONFIG.ALLOWED_SHEET_NAME) {
      sh = ss.getSheetByName(CONFIG.ALLOWED_SHEET_NAME);
    }
    if (!sh) sh = ss.getSheets()[0];
    var last = sh.getLastRow();
    if (last < 2) return [];

    var rows = sh.getRange(2, 1, last - 1, 1).getValues();
    var out = [];
    rows.forEach(function (row) {
      var email = String(row[0] || '').toLowerCase().trim();
      if (email.indexOf('@') > 0 && out.indexOf(email) === -1) out.push(email);
    });
    return out;
  } catch (e) {
    // ถ้าเปิด Sheet ไม่ได้ ให้ใช้เฉพาะรายชื่อที่เขียนในโค้ด
    return [];
  }
}

function listDocs_(forceRefresh) {
  var cache = CacheService.getScriptCache();
  var key = 'docs_' + CONFIG.FOLDER_ID + '_v1';

  if (!forceRefresh) {
    var hit = cache.get(key);
    if (hit) {
      try {
        return JSON.parse(hit);
      } catch (e) {
        /* แคชเสีย -> อ่านใหม่ */
      }
    }
  }

  var out = [];
  try {
    collectFiles_(DriveApp.getFolderById(CONFIG.FOLDER_ID), '', out, 0);
  } catch (e) {
    throw new Error('เปิดโฟลเดอร์ Drive ไม่ได้: ' + e.message);
  }

  out.sort(function (a, b) {
    return String(b.updated).localeCompare(String(a.updated));
  });

  try {
    cache.put(key, JSON.stringify(out), CONFIG.CACHE_SECONDS);
  } catch (e) {
    /* ข้อมูลใหญ่เกินแคช -> ข้าม */
  }
  return out;
}

function collectFiles_(folder, prefix, out, depth) {
  if (out.length >= CONFIG.MAX_FILES) return;

  var files = folder.getFiles();
  while (files.hasNext() && out.length < CONFIG.MAX_FILES) {
    var f = files.next();
    var size = 0;
    try {
      size = f.getSize();
    } catch (e) {
      size = 0;
    }
    out.push({
      id: f.getId(),
      name: prefix + f.getName(),
      url: f.getUrl(),
      mime: f.getMimeType(),
      size: size,
      updated: f.getLastUpdated().toISOString()
    });
  }

  if (depth >= 2) return; // รองรับโฟลเดอร์ย่อยได้ 2 ชั้น

  var subs = folder.getFolders();
  while (subs.hasNext() && out.length < CONFIG.MAX_FILES) {
    var sub = subs.next();
    collectFiles_(sub, prefix + sub.getName() + ' / ', out, depth + 1);
  }
}

function logAccess_(email, action) {
  if (!CONFIG.AUDIT_SHEET_ID) return;
  try {
    var sh = SpreadsheetApp.openById(CONFIG.AUDIT_SHEET_ID).getSheets()[0];
    sh.appendRow([new Date(), email, action]);
  } catch (e) {
    /* log ไม่สำเร็จไม่ควรทำให้หน้าเว็บพัง */
  }
}

/* ---------- ใช้ตอนติดตั้ง (ไม่บังคับ) ---------- */

/** ทดสอบว่าตั้งค่าโฟลเดอร์ถูกต้อง หรือเรียกจาก Editor แล้วดู Execution log */
function testFolder() {
  var docs = listDocs_(true);
  Logger.log('พบ %s ไฟล์', docs.length);
  docs.slice(0, 10).forEach(function (d) {
    Logger.log('- %s (%s)', d.name, d.mime);
  });
}

/** ดูอีเมลของผู้ที่กำลังรันสคริปต์ */
function whoAmI() {
  Logger.log(Session.getActiveUser().getEmail());
  Logger.log('allowed = %s', isAllowed_(getEmail_()));
}

/** ทดสอบสิทธิ์ของอีเมลหนึ่งราย — แก้ค่าด้านล่างแล้วกด Run */
function testAccess() {
  var email = 'f.kittima@gmail.com';
  Logger.log('ทดสอบ: %s → allowed = %s', email, isAllowed_(email));
  Logger.log('อีเมลที่อ่านได้จาก Sheet: %s', allowedFromSheet_().join(', ') || '(ว่าง)');
}

/** ตรวจรายชื่อที่อ่านได้จาก Sheet (เรียกจาก Editor แล้วดู Execution log) */
function testAllowlist() {
  Logger.log('ALLOWED_SHEET_ID = %s', CONFIG.ALLOWED_SHEET_ID);
  Logger.log('ALLOWED_SHEET_NAME = %s', CONFIG.ALLOWED_SHEET_NAME);

  if (CONFIG.ALLOWED_SHEET_ID) {
    try {
      var ss = SpreadsheetApp.openById(CONFIG.ALLOWED_SHEET_ID);
      Logger.log('ชื่อไฟล์: %s', ss.getName());
      ss.getSheets().forEach(function (sh) {
        Logger.log('แท็บ: "%s" (มี %s แถว)', sh.getName(), sh.getLastRow());
      });
      var used = (CONFIG.ALLOWED_SHEET_NAME && ss.getSheetByName(CONFIG.ALLOWED_SHEET_NAME)) || ss.getSheets()[0];
      Logger.log('แท็บที่ใช้จริง: "%s"', used.getName());
    } catch (e) {
      Logger.log('เปิด Sheet ไม่ได้: %s', e.message);
    }
  }

  var list = allowedFromSheet_();
  Logger.log('อีเมลจาก Sheet: %s รายการ', list.length);
  list.forEach(function (email) {
    Logger.log('- %s', email);
  });
  Logger.log('อีเมลในโค้ด: %s รายการ', CONFIG.ALLOWED_EMAILS.length);
}
