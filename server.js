// server.js - เปิด CORS ให้เว็บดึงได้จากทุกโดเมน (แก้ Failed to fetch)
const express = require('express');
const app = express();

// --- CORS ต้องอยู่บนสุด ก่อนทุก route ---
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  if (req.method === 'OPTIONS') return res.status(200).end();
  next();
});
app.use(express.json());

const huayWebhook = require('./Huay-Webhook');
app.use('/webhook', huayWebhook);
app.use('/webhook-huay', huayWebhook);

app.get('/', (req, res) => res.status(200).send('OK - HUAY Webhook พร้อมแล้ว'));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log('HUAY Webhook พร้อมที่ port ' + PORT));
