/** portal-auth-guard.gs — ตัวตรวจสิทธิ์สำหรับแอปปลายทาง (pr / tp)
 *
 *  วางไฟล์นี้ในโปรเจกต์ Apps Script ของแอปปลายทาง (เช่น โปรเจกต์ "Operative Room")
 *  แล้วแก้ doGet ให้ตรวจก่อนเสมอ:
 *
 *    function doGet(e) {
 *      var auth = portalAuth_(e);
 *      if (!auth.ok) return portalDenied_();
 *      // ... โค้ดเดิมของ doGet ...
 *    }
 *
 *  ถ้าเดิมเป็น function doGet() ให้เติม (e) ด้วย
 *
 *  ต้องตั้ง Script property ชื่อ APP_SECRET ในโปรเจกต์นี้
 *  ให้เป็นค่าเดียวกันกับ APP_SECRET ของโปรเจกต์ Portal (หน้าเว็บรวม)
 *  ถ้าไม่ตั้งหรือค่าไม่ตรง ทุกหน้าจะถูกปฏิเสธ (ปลอดภัยไว้ก่อน)
 */

/** URL ของหน้า Portal (หน้าเข้าสู่ระบบ) — ใช้ในหน้าปฏิเสธสิทธิ์ */
var PORTAL_URL = 'https://script.google.com/macros/s/AKfycbyhMO9K0rdtSOrOABN6BvefCvtgZdCedLj3lRTQAhMFsloBR_aJLyF0UG3yIDUIwNM_/exec';

/**
 * ตรวจลายเซ็น HMAC ที่ Portal ส่งมา (พารามิเตอร์ a = payload, s = signature)
 * @return {{ok:boolean, user?:Object, reason?:string}}
 */
function portalAuth_(e) {
  var secret = PropertiesService.getScriptProperties().getProperty('APP_SECRET');
  if (!secret) return { ok: false, reason: 'APP_SECRET_NOT_SET' };

  var p = (e && e.parameter) ? e.parameter : {};
  var a = p.a || '', s = p.s || '';
  if (!a || !s) return { ok: false, reason: 'NO_SIGNATURE' };

  var expect = Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(a, secret));
  if (expect !== s) return { ok: false, reason: 'BAD_SIGNATURE' };

  var payload;
  try {
    payload = JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(a)).getDataAsString());
  } catch (err) {
    return { ok: false, reason: 'BAD_PAYLOAD' };
  }
  if (!payload || !payload.e || payload.e < Date.now()) return { ok: false, reason: 'EXPIRED' };

  // กันการปลอมชื่อที่แสดง (who) ให้ตรงกับชื่อในลายเซ็น
  if (p.who && p.who !== payload.n) return { ok: false, reason: 'USER_MISMATCH' };

  return { ok: true, user: payload };
}

/** หน้าจอเมื่อไม่มีสิทธิ์ */
function portalDenied_() {
  var html = '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
    + '<base target="_top">'
    + '<div style="font-family:Sarabun,Tahoma,sans-serif;max-width:420px;margin:15vh auto;padding:24px;'
    + 'border:1px solid #e4e7ec;border-radius:16px;text-align:center;color:#1d2939;background:#fff">'
    + '<div style="font-size:40px">🔒</div>'
    + '<h2 style="margin:8px 0;color:#176b55">ต้องเข้าสู่ระบบ</h2>'
    + '<p style="color:#667085;line-height:1.6">กรุณาเข้าสู่ระบบที่หน้าหลักของระบบรายงานก่อนใช้งาน</p>'
    + '<a href="' + PORTAL_URL + '" style="display:inline-block;background:#1f8a6f;color:#fff;'
    + 'text-decoration:none;padding:10px 20px;border-radius:10px;font-weight:600">ไปหน้าเข้าสู่ระบบ</a>'
    + '</div>';
  return HtmlService.createHtmlOutput(html).setTitle('ต้องเข้าสู่ระบบ');
}
