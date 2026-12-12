/**
 * Content API — หลังบ้านเว็บไซต์ งานห้องผ่าตัดและวิสัญญี
 * โรงพยาบาลสมเด็จพระยุพราชหล่มเก่า
 *
 * หน้าที่: อ่านข้อมูลจาก Google Sheet แล้วส่งออกเป็น JSON ให้เว็บไซต์ (GitHub Pages)
 * รองรับ JSONP (?callback=ชื่อฟังก์ชัน) เพื่อให้เว็บ static เรียกข้ามโดเมนได้
 *
 * วิธีตั้งค่าครั้งแรก (ดูรายละเอียดใน README.md):
 *   1) เปิด https://script.google.com > New project
 *   2) สร้างไฟล์ Code.gs (วางไฟล์นี้) และ Seed.gs (วางไฟล์ Seed.gs)
 *   3) Run > setupContentSheet  (อนุญาตสิทธิ์ครั้งแรก) — ระบบจะสร้างชีตให้อัตโนมัติ
 *      * ถ้าต้องการใช้ชีตที่มีอยู่แล้ว ให้ผูกสคริปต์กับชีตนั้น หรือวาง ID ใน CONTENT_SHEET_ID
 *   4) Deploy > New deployment > Web app
 *        Execute as = Me, Who has access = Anyone
 *   5) คัดลอก URL ที่ลงท้าย /exec ไปวางในตัวแปร CONTENT_API_URL ใน index.html
 *
 * การแก้ข้อมูลหลังจากนี้: แก้ในชีตแล้วรีเฟรชเว็บได้ทันที (ไม่ต้อง deploy ใหม่)
 * ห้ามใส่ข้อมูลผู้ป่วย/ชื่อ/HN หรือลิงก์เอกสารสิทธิ์เฉพาะบุคคลในชีตนี้ เพราะเว็บอ่านแบบสาธารณะ
 */

/** ถ้าเว้นว่าง จะใช้ค่าที่ setupContentSheet บันทึกไว้ใน Script properties */
var CONTENT_SHEET_ID = '';

/**
 * ถ้าต้องการวาง ID เองโดยไม่ใช้ Script properties ให้ใส่ตรงนี้ เช่น
 * var CONTENT_SHEET_ID = '1AbCdEf...';
 */
var PROP_SHEET_ID = 'CONTENT_SHEET_ID';
var SHEET_TITLE = 'หลังบ้านเว็บไซต์ OR';

var TABS = {
  site: 'site',
  content: 'content',
  news: 'news',
  groups: 'procedure_groups',
  procedures: 'procedures'
};

var HEADERS = {
  site: ['key', 'ค่า', 'หมายเหตุ'],
  content: ['key', 'ข้อความ', 'หมายเหตุ'],
  news: ['วันที่', 'หัวข้อ', 'รายละเอียด', 'ลิงก์รูป', 'ลิงก์เพิ่มเติม', 'แสดง'],
  groups: ['key', 'ชื่อหมวด', 'แสดง'],
  procedures: ['หมวด (key)', 'key', 'ชื่อหัตถการ', 'เตรียมตัวก่อนผ่าตัด', 'ดูแลหลังผ่าตัด', 'อาการเตือนเพิ่ม', 'รูปภาพ', 'อินโฟกราฟิก', 'วิดีโอ', 'แสดง']
};

/** ค่าเริ่มต้นของข้อความหน้าเว็บ (ใช้ตอนสร้างชีตครั้งแรก) */
var CONTENT_DEFAULTS = {
  'welcome.hello': 'ยินดีต้อนรับ',
  'home.slogan': 'ปลอดภัย มาตรฐาน ใส่ใจทุกขั้นตอนการผ่าตัด',
  'home.intro1': 'ยินดีต้อนรับสู่เว็บไซต์ {unit} {hospital} เราให้บริการผ่าตัดและการระงับความรู้สึกโดยทีมศัลยแพทย์ วิสัญญีแพทย์ และพยาบาลวิชาชีพ ด้วยความมุ่งมั่นให้ผู้ป่วยปลอดภัยในทุกขั้นตอน ตั้งแต่การเตรียมตัวก่อนผ่าตัดจนถึงการดูแลหลังผ่าตัด',
  'home.intro2': 'ผู้รับบริการสามารถศึกษาคู่มือการเตรียมตัวและการปฏิบัติตัวได้จากเมนู ศูนย์ความรู้ และติดต่อสอบถามเจ้าหน้าที่ได้ที่เมนู ติดต่อเรา',
  'home.video': '',
  'about.vision': 'เป็นหน่วยงานที่ให้บริการผ่าตัดและระงับความรู้สึกอย่างมีคุณภาพ ปลอดภัย ได้มาตรฐาน และเป็นที่ไว้วางใจของผู้รับบริการ',
  'about.mission': 'ให้บริการผ่าตัดและระงับความรู้สึกที่มีคุณภาพ ปลอดภัย ตามมาตรฐานวิชาชีพ\nพัฒนาคุณภาพและความปลอดภัยของผู้ป่วยอย่างต่อเนื่อง\nพัฒนาศักยภาพบุคลากรและนำเทคโนโลยีที่เหมาะสมมาใช้\nสร้างความพึงพอใจและความไว้วางใจของผู้รับบริการและญาติ\nบริหารจัดการทรัพยากรอย่างคุ้มค่า โปร่งใส และตรวจสอบได้',
  'about.orgNote': 'แผนผังนี้แสดงตำแหน่งและสายการบังคับบัญชาเบื้องต้น รายชื่อผู้บริหารและแผนผังฉบับสมบูรณ์สามารถสอบถามได้ที่หน่วยงาน',
  'about.orgImage': '',
  'about.orgList': '',
  'about.qualityIntro': 'หน่วยงานดำเนินงานโดยยึดมาตรฐานความปลอดภัยของผู้ป่วย (Patient Safety Goals) และพัฒนาคุณภาพอย่างต่อเนื่อง เช่น',
  'about.quality': 'การระบุตัวผู้ป่วยและการทำ Time Out ก่อนเริ่มผ่าตัด\nการป้องกันการติดเชื้อบริเวณแผลผ่าตัด\nการบริหารยาและสารน้ำอย่างปลอดภัย\nการเฝ้าระวังและดูแลผู้ป่วยระหว่างและหลังการระงับความรู้สึก\nการบันทึกข้อมูลและทบทวนเหตุการณ์เพื่อป้องกันการเกิดซ้ำ',
  'services.scope': 'ผ่าตัดผู้ป่วยนอก ผู้ป่วยใน และรับส่งต่อผู้ป่วย\nผ่าตัดตามแผนและผ่าตัดฉุกเฉิน\nระงับความรู้สึกแบบทั่วไป (General anesthesia)\nระงับความรู้สึกเฉพาะส่วนหรือบล็อกเส้นประสาท (Regional anesthesia)\nให้ยาสงบประสาทร่วมกับการระงับความรู้สึก (Sedation)\nประเมินความพร้อมและวางแผนก่อนผ่าตัด (Pre-anesthesia evaluation)\nดูแลผู้ป่วยในห้องพักฟื้นหลังผ่าตัด (PACU)\nให้คำปรึกษาการระงับความรู้สึกสำหรับผู้ป่วยเฉพาะราย',
  'services.scopeNote': 'ประเภทการผ่าตัดขึ้นอยู่กับสาขาที่โรงพยาบาลเปิดให้บริการ สอบถามเพิ่มเติมได้ที่หน่วยงาน',
  'knowledge.note': 'เนื้อหาด้านล่างเป็นแนวทางทั่วไป ผู้ป่วยแต่ละรายอาจได้รับคำแนะนำแตกต่างกัน ควรปฏิบัติตามคำสั่งของแพทย์และทีมรักษา',
  'knowledge.footNote': 'เนื้อหาส่วนนี้เป็นฉบับร่างเพื่อให้ทีมวิชาการตรวจทาน ผู้ป่วยแต่ละรายอาจได้รับคำแนะนำแตกต่างกัน ควรปฏิบัติตามคำสั่งของแพทย์และทีมรักษาเป็นหลัก',
  'download.intro': 'เอกสารทางวิชาการสำหรับบุคลากรโรงพยาบาล (CNPG, WI และแบบฟอร์ม) เปิดดูผ่านโฟลเดอร์ Google Drive ของงานห้องผ่าตัดและวิสัญญี',
  'download.note': 'ต้องเข้าสู่ระบบด้วยบัญชี Google ที่ได้รับสิทธิ์แชร์โฟลเดอร์เท่านั้น หากเปิดแล้วขึ้น "ขอสิทธิ์เข้าถึง" กรุณาติดต่อผู้ดูแลระบบ',
  'reports.intro': 'ระบบรายงานสำหรับบุคลากรและผู้บริหารหน่วยงาน ใช้ชื่อผู้ใช้และรหัสผ่านที่ผู้ดูแลระบบกำหนด (แยกจากระบบดาวน์โหลดเอกสาร)',
  'reports.note': 'ข้อมูลรายงานเป็นข้อมูลภายใน ห้ามเผยแพร่ต่อสาธารณะ — ระบบนี้ไม่มีชื่อหรือ HN ผู้ป่วย',
  'reports.list': 'Dashboard OR\nDashboard Hospital Staff\nOperations\nAnesthesia\nProductivity & Staff\nTemperature'
};

/* =============================== Web App =============================== */

function doGet(e) {
  var data;
  try {
    data = buildContent_();
  } catch (err) {
    data = {
      ok: false,
      error: String((err && err.message) || err),
      site: {},
      content: {},
      news: [],
      groups: [],
      procedures: []
    };
  }
  return output_(data, e);
}

/** ส่งออก JSON หรือ JSONP ตามพารามิเตอร์ callback */
function output_(data, e) {
  var p = (e && e.parameter) || {};
  var cb = String(p.callback || '').trim();
  var body = JSON.stringify(data);
  if (cb && /^[A-Za-z_$][A-Za-z0-9_$.]*$/.test(cb)) {
    return ContentService.createTextOutput(cb + '(' + body + ');')
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService.createTextOutput(body).setMimeType(ContentService.MimeType.JSON);
}

function buildContent_() {
  var ss = openContentSheet_();
  var shSite = ss.getSheetByName(TABS.site);
  var shContent = ss.getSheetByName(TABS.content);
  var shNews = ss.getSheetByName(TABS.news);
  var shGroups = ss.getSheetByName(TABS.groups);
  var shProcedures = ss.getSheetByName(TABS.procedures);

  return {
    ok: true,
    updated: new Date().toISOString(),
    site: keyValue_(shSite),
    content: keyValue_(shContent),
    news: news_(shNews),
    groups: groups_(shGroups),
    procedures: procedures_(shProcedures),
    available: {
      site: !!shSite,
      content: !!shContent,
      news: !!shNews,
      groups: !!shGroups,
      procedures: !!shProcedures
    }
  };
}

/* =============================== การอ่านชีต =============================== */

function openContentSheet_() {
  var id = String(CONTENT_SHEET_ID || '').trim();
  if (!id) {
    id = String(PropertiesService.getScriptProperties().getProperty(PROP_SHEET_ID) || '').trim();
  }
  if (id) return SpreadsheetApp.openById(id);

  var active = SpreadsheetApp.getActiveSpreadsheet();
  if (active) return active;

  throw new Error('ยังไม่ได้ตั้งค่าชีต: กรุณารันฟังก์ชัน setupContentSheet ใน Apps Script ก่อน');
}

/** อ่านตารางเป็น array ของแถว (ข้ามหัวตารางและแถวว่าง) */
function table_(sh) {
  if (!sh) return [];
  var values = sh.getDataRange().getDisplayValues();
  if (values.length < 2) return [];
  var rows = [];
  for (var r = 1; r < values.length; r++) {
    var row = [];
    var any = false;
    for (var c = 0; c < values[r].length; c++) {
      var t = String(values[r][c] == null ? '' : values[r][c]).replace(/\u00a0/g, ' ').trim();
      row.push(t);
      if (t) any = true;
    }
    if (any) rows.push(row);
  }
  return rows;
}

function keyValue_(sh) {
  var out = {};
  table_(sh).forEach(function (r) {
    var k = String(r[0] || '').trim();
    if (!k || k.charAt(0) === '#') return;
    out[k] = String(r[1] == null ? '' : r[1]);
  });
  return out;
}

function news_(sh) {
  var out = [];
  table_(sh).forEach(function (r) {
    if (hidden_(r[5])) return;
    var title = r[1] || '';
    var text = r[2] || '';
    if (!title && !text) return;
    out.push({
      date: r[0] || '',
      title: title,
      text: text,
      image: r[3] || '',
      link: r[4] || ''
    });
  });
  return out;
}

function groups_(sh) {
  var out = [];
  table_(sh).forEach(function (r) {
    var key = r[0] || '';
    var name = r[1] || '';
    if (!key || !name || hidden_(r[2])) return;
    out.push({ key: key, name: name });
  });
  return out;
}

function procedures_(sh) {
  var out = [];
  table_(sh).forEach(function (r, i) {
    var group = r[0] || '';
    var name = r[2] || '';
    if (!group || !name || hidden_(r[9])) return;
    out.push({
      group: group,
      key: r[1] || ('item-' + (i + 1)),
      name: name,
      pre: lines_(r[3]),
      post: lines_(r[4]),
      warn: lines_(r[5]),
      photo: r[6] || '',
      info: r[7] || '',
      video: r[8] || ''
    });
  });
  return out;
}

/** แปลงข้อความหลายบรรทัดในเซลล์เป็นรายการ (ขึ้นบรรทัดใหม่ในชีต = 1 ข้อ) */
function lines_(text) {
  var s = String(text == null ? '' : text).replace(/\r\n?/g, '\n');
  var out = [];
  s.split('\n').forEach(function (x) {
    var v = x.replace(/^\s*[-•*]\s*/, '').trim();
    if (v) out.push(v);
  });
  return out;
}

/** ค่าในคอลัมน์ "แสดง": เว้นว่าง = แสดง, ถ้าอยากซ่อนให้พิมพ์ FALSE/ซ่อน */
function hidden_(v) {
  var s = String(v == null ? '' : v).trim().toLowerCase();
  return s === 'false' || s === '0' || s === 'no' || s === 'hide' ||
    s === 'ซ่อน' || s === 'ไม่' || s === 'น';
}

/* =============================== สร้างชีต =============================== */

/**
 * สร้าง/เตรียมชีตหลังบ้านให้พร้อมใช้ (รันครั้งเดียว)
 * - ถ้าไม่มีชีต จะสร้างไฟล์ใหม่ชื่อ "หลังบ้านเว็บไซต์ OR"
 * - สร้างแท็บที่ยังไม่มี และใส่ข้อมูลตัวอย่างเฉพาะแท็บที่ยังว่าง
 * - บันทึก ID ชีตไว้ใน Script properties เพื่อให้ doGet ใช้งานได้
 */
function setupContentSheet() {
  // ใช้ชีตเดิมถ้าเคยตั้งค่าไว้แล้ว (กันการสร้างชีตซ้ำเมื่อรันหลายครั้ง)
  var ss = null;
  var id = String(CONTENT_SHEET_ID || '').trim();
  if (!id) {
    id = String(PropertiesService.getScriptProperties().getProperty(PROP_SHEET_ID) || '').trim();
  }
  if (id) {
    try {
      ss = SpreadsheetApp.openById(id);
    } catch (err) {
      ss = null;
    }
  }
  if (!ss) ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) ss = SpreadsheetApp.create(SHEET_TITLE);

  PropertiesService.getScriptProperties().setProperty(PROP_SHEET_ID, ss.getId());

  ensureTab_(ss, TABS.site, HEADERS.site, seedSite_());
  ensureTab_(ss, TABS.content, HEADERS.content, seedContent_());
  ensureTab_(ss, TABS.news, HEADERS.news, seedNews_());
  ensureTab_(ss, TABS.groups, HEADERS.groups, seedGroups_());
  ensureTab_(ss, TABS.procedures, HEADERS.procedures, seedProcedures_());

  // ลบแท็บว่างเริ่มต้น (Sheet1) ถ้ามีแท็บอื่นแล้ว
  var first = ss.getSheetByName('Sheet1');
  if (first && ss.getSheets().length > 1 && first.getLastRow() === 0) {
    ss.deleteSheet(first);
  }

  var url = ss.getUrl();
  Logger.log('✅ ชีตหลังบ้านพร้อมใช้: ' + url);
  Logger.log('ขั้นต่อไป: Deploy > New deployment > Web app (Execute as = Me, access = Anyone)');
  return url;
}

function ensureTab_(ss, name, headers, rows) {
  var sh = ss.getSheetByName(name);
  if (!sh) sh = ss.insertSheet(name);

  var isEmpty = sh.getLastRow() === 0 ||
    String(sh.getRange(1, 1).getValue()).trim() === '';
  if (!isEmpty) return sh;

  sh.getRange(1, 1, 1, headers.length).setValues([headers]);
  if (rows && rows.length) {
    sh.getRange(2, 1, rows.length, headers.length).setValues(rows);
  }
  sh.getRange(1, 1, 1, headers.length)
    .setFontWeight('bold')
    .setBackground('#e6f4f8')
    .setVerticalAlignment('middle');
  sh.setFrozenRows(1);
  sh.autoResizeColumns(1, Math.min(headers.length, 6));
  sh.setColumnWidth(headers.length, 90);
  return sh;
}

function seedSite_() {
  var rows = [];
  Object.keys(SEED_SITE).forEach(function (k) {
    rows.push([k, String(SEED_SITE[k]), '']);
  });
  return rows;
}

function seedContent_() {
  var rows = [];
  Object.keys(CONTENT_DEFAULTS).forEach(function (k) {
    rows.push([k, String(CONTENT_DEFAULTS[k]), '']);
  });
  return rows;
}

function seedNews_() {
  return SEED_NEWS.map(function (n) {
    return [n.date || '', n.title || '', n.text || '', n.image || '', n.link || '', 'TRUE'];
  });
}

function seedGroups_() {
  return SEED_GROUPS.map(function (g) {
    return [g.key, g.name, 'TRUE'];
  });
}

function seedProcedures_() {
  var rows = [];
  SEED_GROUPS.forEach(function (g) {
    (g.items || []).forEach(function (p) {
      rows.push([
        g.key,
        p.key,
        p.name,
        (p.pre || []).join('\n'),
        (p.post || []).join('\n'),
        (p.warn || []).join('\n'),
        (p.media && p.media.photo) || '',
        (p.media && p.media.info) || '',
        (p.media && p.media.video) || '',
        'TRUE'
      ]);
    });
  });
  return rows;
}

/**
 * ตรวจข้อมูลในชีตแบบเห็นผลในหน้าจอ Apps Script (ไม่ส่งออกเว็บ)
 * ใช้หลังแก้ชีตเพื่อดูว่าอ่านได้กี่รายการ
 */
function checkContent() {
  var d;
  try {
    d = buildContent_();
  } catch (err) {
    var msgErr = 'ผิดพลาด: ' + String((err && err.message) || err);
    Logger.log(msgErr);
    return msgErr;
  }
  var msg = [
    'สถานะ: ' + (d.ok ? 'ปกติ' : 'ผิดพลาด: ' + d.error),
    'site: ' + Object.keys(d.site).length + ' ค่า',
    'content: ' + Object.keys(d.content).length + ' ค่า',
    'news: ' + d.news.length + ' ข่าว',
    'groups: ' + d.groups.length + ' หมวด',
    'procedures: ' + d.procedures.length + ' หัตถการ'
  ].join('\n');
  Logger.log(msg);
  return msg;
}
