// ============================================
// huay-webhook.js - เสียบเข้ากับ server.js เดิมใน repo line-huay-webhook1
// วางไฟล์นี้ไว้ข้างๆ server.js แล้วเพิ่ม 2 บรรทัดใน server.js:
//   const huayWebhook = require('./huay-webhook');
//   app.use('/webhook', huayWebhook);
// ห้ามลบโค้ดเดิมของ goldSignal ออก
// ============================================
const express = require('express');
const router = express.Router();
router.use(express.json());

// --- แยกเลขหวยจากข้อความ LINE ---
function parseHuayText(text, senderName) {
  const lines = String(text || '').split('\n').map(s => s.trim()).filter(Boolean);
  let seller = senderName || '';
  const entries = [];
  const errors = [];
  for (const line of lines) {
    if (!/\d/.test(line)) {
      if (!seller && !/^(ยอด|ส่งเลข|หวย)/.test(line)) seller = line;
      continue;
    }
    const m = line.match(/^(\d{2,3})\s+(.+)$/);
    if (!m) { errors.push(line); continue; }
    const num = m[1], rest = m[2];
    const isKlub = /กลับ/.test(rest);
    const nums = (rest.match(/\d+/g) || []).map(Number);
    if (num.length === 2) {
      let top = 0, bottom = 0;
      if (rest.includes('*')) {
        const p = rest.replace(/[^0-9*]/g, '').split('*');
        top = Number(p[0]) || 0; bottom = Number(p[1]) || 0;
      } else if (nums.length >= 2) { top = nums[0]; bottom = nums[1]; }
      else if (nums.length === 1) { top = nums[0]; bottom = top; }
      entries.push({ number: num, type: 'two', top, bottom });
    } else {
      let straight = 0, tod = 0;
      const todM = rest.match(/โต๊ด\s*(\d+)(\*(\d+))?/);
      const strM = rest.match(/ตรง\s*(\d+)(\*(\d+))?/);
      if (todM || strM) {
        if (strM) straight = Number(strM[1]) * (Number(strM[3]) || 1);
        if (todM) tod = Number(todM[1]) * (Number(todM[3]) || 1);
      } else if (isKlub) {
        const p = rest.replace(/[^0-9*]/g, '').split('*');
        tod = (Number(p[0]) || 0) * (Number(p[1]) || 1);
      } else if (rest.includes('*')) {
        const p = rest.replace(/[^0-9*]/g, '').split('*');
        straight = Number(p[0]) || 0; tod = Number(p[1]) || 0;
      } else if (nums.length >= 2) { straight = nums[0]; tod = nums[1]; }
      else if (nums.length === 1) { straight = nums[0]; tod = straight; }
      entries.push({ number: num, type: 'three', straight, tod });
    }
  }
  return { seller, entries, errors };
}

// เก็บ Queue ไว้ในหน่วยความจำ (เว็บรับหวยมาดึงไป)
// GET /webhook/queue -> ดูคิวรอตรวจสอบ
// POST /webhook/queue/:id/approve -> แอดมินอนุมัติ (เว็บเรียก)
const queue = [];
router.get('/queue', (req, res) => res.json({ count: queue.length, queue }));
router.get('/health', (req, res) => res.status(200).json({ ok: true, queue: queue.length }));

// --- Webhook หลัก: LINE ยิงมาที่นี่ ต้องตอบ 200 เสมอ ---
router.post('/', (req, res) => {
  res.status(200).send('OK'); // ตอบก่อน อย่าให้ LINE รอ = แก้ 401/Verify ไม่ผ่าน
  try {
    const events = req.body.events || [];
    for (const ev of events) {
      if (ev.type !== 'message' || ev.message.type !== 'text') continue;
      const text = ev.message.text || '';
      const parsed = parseHuayText(text, '');
      if (!parsed.entries.length) { console.log('[HUAY] ข้าม ไม่ใช่ยอด:', text); continue; }
      const item = {
        id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
        source: 'LINE', sellerName: parsed.seller || 'ไม่ระบุชื่อ',
        lineUserId: ev.source?.userId || '',
        rawText: text, entries: parsed.entries, errors: parsed.errors,
        receivedAt: new Date().toISOString(), status: 'waiting'
      };
      queue.unshift(item);
      console.log('[HUAY] รับยอดเข้า Queue:', JSON.stringify(item));
    }
  } catch (e) { console.error('[HUAY] webhook error:', e); }
});

router.get('/', (req, res) => res.status(200).send('OK - HUAY Webhook พร้อมแล้ว'));
module.exports = router;
module.exports.parseHuayText = parseHuayText;
