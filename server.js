// server.js - ลบเช็กทองออกแล้ว เหลือแค่รับเลขหวย
const express = require('express');
const app = express();
app.use(express.json());

const huayWebhook = require('./Huay-Webhook');
app.use('/webhook', huayWebhook);
app.use('/webhook-huay', huayWebhook);

app.get('/', (req, res) => res.status(200).send('OK - HUAY Webhook พร้อมแล้ว'));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log('HUAY Webhook พร้อมที่ port ' + PORT));
