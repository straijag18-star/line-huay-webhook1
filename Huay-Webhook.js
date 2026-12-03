// ============================================
// Huay-Webhook.js - ฉบับแก้แล้ว
// เอาไฟล์นี้ไปทับไฟล์ Huay-Webhook.js เก่าใน repo line-huay-webhook1 ได้เลย
// แก้แล้ว: 108 50*6 = โต๊ด 50 x 6 = 300 (ไม่ใช่ ตรง 50 / โต๊ด 6)
// ============================================
const express = require('express');
const router = express.Router();
router.use(express.json());

const huayQueue = [];

function isHuayMessage(text) {
  if (!text) return false;
  return /^\s*\d{2,3}\s+.*\d/.test(text) || /\n\s*\d{2,3}\s+.*\d/.test(text);
}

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
    const num = m[1];
    const rest = m[2];
    const isKlub = /กลับ/.test(rest);
    const nums = (rest.match(/\d+/g) || []).map(Number);

    if (num.length === 2) {
      // สองตัว: บน ล่าง เช่น 58 50*50
      let top = 0, bottom = 0;
      if (rest.includes('*')) {
        const p = rest.replace(/[^0-9*]/g, '').split('*');
        top = Number(p[0]) || 0;
        bottom = Number(p[1]) || 0;
      } else if (nums.length >= 2) {
        top = nums[0]; bottom = nums[1];
      } else if (nums.length === 1) {
        top = nums[0]; bottom = top;
      }
      entries.push({ number: num, type: 'two', top, bottom });
    } else {
      // สามตัว: ตรง โต๊ด
      let straight = 0, tod = 0;
      const todM = rest.match(/โต๊ด\s*(\d+)(\*(\d+))?/);
      const strM = rest.match(/ตรง\s*(\d+)(\*(\d+))?/);

      if (todM || strM) {
        // แบบชัดสุด: 108 ตรง 50 โต๊ด 30
        if (strM) straight = Number(strM[1]) * (Number(strM[3]) || 1);
        if (todM) tod = Number(todM[1]) * (Number(todM[3]) || 1);
      } else if (isKlub) {
        // 108 50*6 กลับ = โต๊ด 50 x 6 = 300
        const p = rest.replace(/[^0-9*]/g, '').split('*');
        tod = (Number(p[0]) || 0) * (Number(p[1]) || 1);
      } else if (rest.includes('*')) {
        // ===== จุดที่แก้ =====
        const p = rest.replace(/[^0-9*]/g, '').split('*');
        const a = Number(p[0]) || 0;
        const b = Number(p[1]) || 0;
        if (b <= 6) {
          // 108 50*6 = โต๊ด 50 x 6 = 300
          // เพราะตัวคูณกลับมีแค่ 1-6 เท่านั้น
          straight = 0;
          tod = a * b;
        } else {
          // 108 50*50 = ตรง 50 โต๊ด 50
          straight = a;
          tod = b;
        }
      } else if (nums.length >= 2) {
        straight = nums[0]; tod = nums[1];
      } else if (nums.length === 1) {
        straight = nums[0]; tod = straight;
      }
      entries.push({ number: num, type: 'three', straight, tod });
    }
  }
  return { seller, entries, errors };
}

// ดูคิว
router.get('/queue', (req, res) => res.json({ count: huayQueue.length, queue: huayQueue }));
router.get('/health', (req, res) => res.status(200).json({ ok: true, queue: huayQueue.length }));

// Webhook รับจาก LINE - ตอบ 200 เสมอ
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
      huayQueue.unshift({
        id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
        source: 'LINE',
        sellerName: parsed.seller || 'ไม่ระบุชื่อ',
        lineUserId: ev.source?.userId || '',
        rawText: text,
        entries: parsed.entries,
        errors: parsed.errors,
        receivedAt: new Date().toISOString(),
        status: 'waiting'
      });
      console.log('[HUAY] รับยอดเข้า Queue:', text);
    }
  } catch (e) {
    console.error('[HUAY] webhook error:', e);
  }
});

router.get('/', (req, res) => res.status(200).send('OK - HUAY Webhook พร้อมแล้ว'));

module.exports = router;
