// server.js - ไฟล์เดียวจบ ไม่ต้องพึ่ง Huay-Webhook.js อีกแล้ว
// เอาไปทับ server.js เก่าใน repo ได้เลย แล้วลบ Huay-Webhook.js ทิ้งก็ได้
const express = require('express');
const app = express();

// ===== CORS ต้องอยู่บนสุด ก่อนทุกอย่าง =====
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  if (req.method === 'OPTIONS') return res.status(200).end();
  next();
});
app.use(express.json());

const huayQueue = [];

function isHuayMessage(text){ if(!text) return false; return /\d{2,3}\s+\d/.test(text); }

function parseHuayText(text, senderName){
  const tokens = String(text||'').split(/[\s\n]+/).map(s=>s.trim()).filter(Boolean);
  let seller = senderName||''; const entries=[]; const errors=[];
  let i=0;
  if(tokens.length && !/^\d{2,3}$/.test(tokens[0]) && !/^\d+[*+]\d+$/.test(tokens[0])){ seller=tokens[0]; i=1; }
  while(i<tokens.length){
    const t=tokens[i];
    if(!/^\d{2,3}$/.test(t)){ i++; continue; }
    const num=t; i++;
    if(i>=tokens.length){ errors.push(num); break; }
    let rest=tokens[i];
    if(rest==='ตรง'||rest==='โต๊ด'){
      let straight=0,tod=0;
      while(i<tokens.length && (tokens[i]==='ตรง'||tokens[i]==='โต๊ด')){
        const kind=tokens[i]; i++; if(i>=tokens.length) break;
        const v=tokens[i]; i++;
        const m=String(v).match(/^(\d+)(?:[*+](\d+))?$/); if(!m) break;
        const val=Number(m[1])*(Number(m[2])||1);
        if(kind==='ตรง') straight=val; else tod=val;
      }
      entries.push({number:num,type:'three',straight,tod}); continue;
    }
    if(!/^\d+([*+]\d+)?$/.test(rest)){ errors.push(num+' '+rest); i++; continue; }
    i++;
    let isKlub=false;
    if(i<tokens.length && tokens[i]==='กลับ'){ isKlub=true; i++; }
    if(num.length===2){
      const p=rest.split(/[*+]/); const top=Number(p[0])||0; const bottom=p.length>1?(Number(p[1])||0):top;
      entries.push({number:num,type:'two',top,bottom});
    } else {
      const p=rest.split(/[*+]/); const a=Number(p[0])||0; const b=p.length>1?(Number(p[1])||0):null;
      let straight=0,tod=0;
      if(isKlub){ tod=a*(b??1); }
      else if(b===null){ straight=a; tod=a; }
      else if(b<=6){ tod=a*b; }
      else { straight=a; tod=b; }
      entries.push({number:num,type:'three',straight,tod});
    }
  }
  return {seller,entries,errors};
}

// ===== Webhook รับจาก LINE =====
function huayHandler(req,res){
  // กัน CORS หลุด: ใส่ header ซ้ำตรงนี้อีกชั้น
  res.setHeader('Access-Control-Allow-Origin','*');
  if(req.method==='GET' && req.path==='/queue'){
    return res.json({count:huayQueue.length,queue:huayQueue});
  }
  if(req.method==='GET'){
    return res.status(200).send('OK - HUAY Webhook พร้อมแล้ว');
  }
  // POST จาก LINE
  res.status(200).send('OK');
  try{
    const events=req.body.events||[];
    for(const ev of events){
      if(ev.type!=='message'||ev.message.type!=='text') continue;
      const text=ev.message.text||'';
      if(!isHuayMessage(text)) continue;
      const parsed=parseHuayText(text,'');
      if(!parsed.entries.length) continue;
      const dup=huayQueue.find(q=>q.rawText===text && Date.now()-new Date(q.receivedAt).getTime()<5000);
      if(dup) continue;
      huayQueue.unshift({id:Date.now().toString(36)+Math.random().toString(36).slice(2,6),source:'LINE',sellerName:parsed.seller||'ไม่ระบุชื่อ',lineUserId:ev.source?.userId||'',rawText:text,entries:parsed.entries,errors:parsed.errors,receivedAt:new Date().toISOString(),status:'waiting'});
      console.log('[HUAY] รับยอด:',text);
    }
  }catch(e){ console.error(e); }
}

app.use('/webhook', huayHandler);
app.use('/webhook-huay', huayHandler);
app.get('/', (req,res)=>res.status(200).send('OK - HUAY Webhook พร้อมแล้ว'));

const PORT = process.env.PORT || 3000;
app.listen(PORT, ()=>console.log('HUAY Webhook พร้อมที่ port '+PORT));
