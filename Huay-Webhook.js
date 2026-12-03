// Huay-Webhook.js - ฉบับแก้แยกเลขแบบ Token (ส่งแบบเว้นวรรคก็ได้ ขึ้นบรรทัดใหม่ก็ได้)
// เอาไปทับไฟล์เก่าได้เลย
const express = require('express');
const router = express.Router();
router.use(express.json());
router.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Headers', 'Content-Type');
  res.header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  if (req.method === 'OPTIONS') return res.status(200).end();
  next();
});

const huayQueue = [];

function isHuayMessage(text){
  if(!text) return false;
  return /\d{2,3}\s+\d/.test(text);
}

// แยกเลขแบบ Token: เดินทีละคำ ไม่สนว่าจะขึ้นบรรทัดใหม่หรือเว้นวรรค
// ตัวอย่างที่รับได้ทั้งหมด:
// 75 50*50
// 75 50*50 57 50*50 98 100*100  (บรรทัดเดียวก็ได้)
// 108 50*6 กลับ
// 108 ตรง 50 โต๊ด 30
function parseHuayText(text, senderName){
  const raw = String(text || '');
  // แยกเป็นคำๆ โดยเว้นวรรคและขึ้นบรรทัดใหม่
  const tokens = raw.split(/[\s\n]+/).map(s=>s.trim()).filter(Boolean);
  let seller = senderName || '';
  const entries = [];
  const errors = [];
  let i = 0;
  // ถ้าคำแรกไม่ใช่เลข = ชื่อผู้ขาย
  if (tokens.length && !/^\d{2,3}$/.test(tokens[0]) && !/^\d+\*\d+$/.test(tokens[0])) {
    seller = tokens[0]; i = 1;
  }
  while (i < tokens.length) {
    const t = tokens[i];
    // ข้ามคำที่ไม่ใช่เลข
    if (!/^\d{2,3}$/.test(t)) { i++; continue; }
    const num = t;
    i++;
    if (i >= tokens.length) { errors.push(num); break; }
    // ดูคำถัดไปว่าเป็นยอดไหม
    let rest = tokens[i];
    // กรณี 108 ตรง 50 โต๊ด 30
    if (rest === 'ตรง' || rest === 'โต๊ด') {
      let straight = 0, tod = 0;
      while (i < tokens.length && (tokens[i]==='ตรง' || tokens[i]==='โต๊ด')) {
        const kind = tokens[i]; i++;
        if (i >= tokens.length) break;
        const v = tokens[i]; i++;
        const m = String(v).match(/^(\d+)(?:\*(\d+))?$/);
        if (!m) break;
        const val = Number(m[1]) * (Number(m[2]) || 1);
        if (kind === 'ตรง') straight = val; else tod = val;
      }
      entries.push({ number: num, type: 'three', straight, tod });
      continue;
    }
    // กรณีปกติ: ยอดเป็น 50*50 หรือ 50*6 หรือ 50
    if (!/^\d+(\*\d+)?$/.test(rest)) { errors.push(num + ' ' + rest); i++; continue; }
    i++;
    // ถัดไปมีคำว่า กลับ ไหม
    let isKlub = false;
    if (i < tokens.length && tokens[i] === 'กลับ') { isKlub = true; i++; }

    if (num.length === 2) {
      // สองตัว: 50*50 = บน 50 ล่าง 50, 50 = บน 50 ล่าง 50
      const parts = rest.split('*');
      const top = Number(parts[0]) || 0;
      const bottom = parts.length > 1 ? (Number(parts[1]) || 0) : top;
      entries.push({ number: num, type: 'two', top, bottom });
    } else {
      // สามตัว
      const parts = rest.split('*');
      const a = Number(parts[0]) || 0;
      const b = parts.length > 1 ? (Number(parts[1]) || 0) : null;
      let straight = 0, tod = 0;
      if (isKlub) {
        tod = a * (b ?? 1);
      } else if (b === null) {
        straight = a; tod = a;
      } else if (b <= 6) {
        // 108 50*6 = โต๊ด 300
        tod = a * b;
      } else {
        // 108 50*50 = ตรง 50 โต๊ด 50
        straight = a; tod = b;
      }
      entries.push({ number: num, type: 'three', straight, tod });
    }
  }
  return { seller, entries, errors };
}

router.get('/queue', (req, res) => res.json({ count: huayQueue.length, queue: huayQueue }));
router.post('/queue/clear', (req, res) => { huayQueue.length = 0; res.json({ ok: true }); });
router.get('/health', (req, res) => res.status(200).json({ ok: true, queue: huayQueue.length }));

router.post('/', (req, res) => {
  res.status(200).send('OK');
  try {
    const events = req.body.events || [];
    for (const ev of events) {
      if (ev.type !== 'message' || ev.message.type !== 'text') continue;
      const text = ev.message.text || '';
      if (!isHuayMessage(text)) continue;
      const parsed = parseHuayText(text, '');
      if (!parsed.entries.length) continue;
      // กัน LINE ยิงซ้ำ: ถ้าข้อความเดิมเพิ่งเข้ามาใน 5 วิที่แล้ว ข้าม
      const dup = huayQueue.find(q => q.rawText === text && Date.now() - new Date(q.receivedAt).getTime() < 5000);
      if (dup) continue;
      huayQueue.unshift({
        id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
        source: 'LINE', sellerName: parsed.seller || 'ไม่ระบุชื่อ',
        lineUserId: ev.source?.userId || '', rawText: text,
        entries: parsed.entries, errors: parsed.errors,
        receivedAt: new Date().toISOString(), status: 'waiting'
      });
      console.log('[HUAY] รับยอด:', text);
    }
  } catch (e) { console.error(e); }
});
router.get('/', (req, res) => res.status(200).send('OK - HUAY Webhook พร้อมแล้ว'));
module.exports = router;
