import dotenv from 'dotenv';
import express from 'express';
dotenv.config({ path: new URL('./.env', import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1') });
import Stripe from 'stripe';
import { timingSafeEqual } from 'node:crypto';
import { db } from './db.js';
import { productSvg } from './svg.js';

const PORT = process.env.PORT || 3000;
const BASE_URL = process.env.BASE_URL || `http://localhost:${PORT}`;
const key = process.env.STRIPE_SECRET_KEY || '';
if (key.startsWith('sk_live_')) {
  console.error('ห้ามใช้ live key — โปรเจคนี้ใช้ Stripe Test Mode เท่านั้น (sk_test_...)');
  process.exit(1);
}
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'admin1234';
if (process.env.NODE_ENV === 'production' && ADMIN_PASSWORD === 'admin1234') {
  console.error('ตั้ง ADMIN_PASSWORD ใหม่ใน .env ก่อนเปิดใช้งานจริง (NODE_ENV=production)');
  process.exit(1);
}
const stripe = key.startsWith('sk_test_') ? new Stripe(key) : null;
if (!stripe) console.warn('⚠ ยังไม่ได้ใส่ STRIPE_SECRET_KEY ใน .env — ระบบชำระเงินจะยังใช้ไม่ได้');

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use((req, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
  });
  next();
});

// ---------- Webhook (ต้องอยู่ก่อน express.json) ----------
app.post('/webhook', express.raw({ type: 'application/json' }), (req, res) => {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!stripe || !secret) return res.status(400).send('webhook not configured');
  let event;
  try {
    event = stripe.webhooks.constructEvent(req.body, req.headers['stripe-signature'], secret);
  } catch (e) {
    return res.status(400).send(`Webhook Error: ${e.message}`);
  }
  const s = event.data.object;
  if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') markPaid(s);
  if (event.type === 'checkout.session.expired') {
    db.prepare("UPDATE orders SET status='expired', updated_at=datetime('now','localtime') WHERE stripe_session=? AND status='pending'").run(s.id);
  }
  res.json({ received: true });
});

app.use(express.json({ limit: '100kb' }));
app.use(express.static(new URL('./public', import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1')));

// ---------- helpers ----------
const orderNo = (id) => 'VL' + String(id).padStart(5, '0');
const STATUSES = ['pending', 'paid', 'shipped', 'delivered', 'cancelled', 'expired'];
const CATEGORIES = ['tee', 'hoodie', 'bottom', 'accessory'];

function tx(fn) {
  db.exec('BEGIN IMMEDIATE');
  try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; }
}

function markPaid(session) {
  if (session.payment_status !== 'paid') return;
  const d = session.customer_details || {};
  const sh = session.shipping_details || session.collected_information?.shipping_details || {};
  const a = sh.address || d.address || {};
  const address = [a.line1, a.line2, a.city, a.state, a.postal_code, a.country].filter(Boolean).join(', ');
  // ทรานแซกชันเดียว: ถ้าถูกเรียกซ้ำ (webhook + หน้า success) จะตัดสต็อกแค่ครั้งเดียว
  tx(() => {
    const order = db.prepare('SELECT * FROM orders WHERE stripe_session=?').get(session.id);
    if (!order || !['pending', 'expired'].includes(order.status)) return;
    db.prepare("UPDATE orders SET status='paid', email=?, name=?, address=?, updated_at=datetime('now','localtime') WHERE id=?")
      .run(d.email || null, sh.name || d.name || null, address, order.id);
    const dec = db.prepare('UPDATE products SET stock = MAX(stock - ?, 0) WHERE id=?');
    db.prepare('SELECT * FROM order_items WHERE order_id=?').all(order.id).forEach((i) => dec.run(i.qty, i.product_id));
  });
}

// ออเดอร์ที่ค้างจ่ายเกิน 24 ชม. ถือว่าหมดอายุ
const expireOld = () =>
  db.prepare("UPDATE orders SET status='expired', updated_at=datetime('now','localtime') WHERE status='pending' AND created_at < datetime('now','localtime','-1 day')").run();

const pwBuf = Buffer.from(ADMIN_PASSWORD);
const auth = (req, res, next) => {
  const got = Buffer.from(String(req.headers['x-admin-password'] || ''));
  got.length === pwBuf.length && timingSafeEqual(got, pwBuf) ? next() : res.status(401).json({ error: 'unauthorized' });
};

// ---------- public API ----------
app.get('/api/health', (req, res) => res.json({ ok: true, stripe: !!stripe, webhook: !!process.env.STRIPE_WEBHOOK_SECRET }));

app.get('/api/products', (req, res) => {
  const { category, q, sort } = req.query;
  let sql = 'SELECT * FROM products WHERE active=1';
  const args = [];
  if (category) { sql += ' AND category=?'; args.push(String(category)); }
  if (q) {
    const qs = String(q);
    // รองรับคำค้นภาษาไทยสำหรับหมวดหมู่
    const thCat = { 'ฮู้ด': 'hoodie', 'เสื้อยืด': 'tee', 'เสื้อ': 'tee', 'กางเกง': 'bottom', 'หมวก': 'accessory', 'คาร์โก้': 'cargo' };
    const k = Object.keys(thCat).find((x) => qs.includes(x));
    const l = `%${qs}%`, k2 = k ? `%${thCat[k]}%` : l;
    sql += ' AND (name LIKE ? OR description LIKE ? OR description_en LIKE ? OR category LIKE ? OR name LIKE ? OR category LIKE ?)';
    args.push(l, l, l, l, k2, k2);
  }
  sql += sort === 'price_asc' ? ' ORDER BY price ASC' : sort === 'price_desc' ? ' ORDER BY price DESC' : ' ORDER BY id DESC';
  res.json(db.prepare(sql).all(...args));
});

app.get('/api/products/:id', (req, res) => {
  const p = db.prepare('SELECT * FROM products WHERE id=? AND active=1').get(req.params.id);
  p ? res.json(p) : res.status(404).json({ error: 'not found' });
});

app.get('/img/:id.svg', (req, res) => {
  const p = db.prepare('SELECT * FROM products WHERE id=?').get(req.params.id);
  if (!p) return res.status(404).end();
  res.type('image/svg+xml').send(productSvg(p, req.query.v === 'back'));
});

app.post('/api/checkout', async (req, res) => {
  if (!stripe) return res.status(500).json({ error: 'ยังไม่ได้ตั้งค่า Stripe test key ในไฟล์ .env' });
  const cart = Array.isArray(req.body.items) ? req.body.items.slice(0, 30) : [];
  if (!cart.length) return res.status(400).json({ error: 'ตะกร้าว่าง' });

  const lines = [];
  const need = {};
  for (const c of cart) {
    const p = db.prepare('SELECT * FROM products WHERE id=? AND active=1').get(c.id);
    const qty = Math.max(1, Math.min(10, parseInt(c.qty, 10) || 1));
    if (!p) return res.status(400).json({ error: 'ไม่พบสินค้า' });
    if (!p.sizes.split(',').includes(c.size)) return res.status(400).json({ error: `ไซซ์ไม่ถูกต้อง: ${p.name}` });
    need[p.id] = (need[p.id] || 0) + qty;
    if (p.stock < need[p.id]) return res.status(400).json({ error: `สินค้าไม่พอ: ${p.name} (เหลือ ${p.stock})` });
    lines.push({ p, qty, size: c.size });
  }
  const total = lines.reduce((s, l) => s + l.p.price * l.qty, 0);

  try {
    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      payment_method_types: ['card'],
      line_items: lines.map((l) => ({
        quantity: l.qty,
        price_data: {
          currency: 'thb',
          unit_amount: l.p.price * 100,
          product_data: { name: `${l.p.name} (${l.size})` },
        },
      })),
      shipping_address_collection: { allowed_countries: ['TH'] },
      phone_number_collection: { enabled: true },
      locale: req.body.lang === 'en' ? 'en' : 'th',
      expires_at: Math.floor(Date.now() / 1000) + 60 * 60, // ลิงก์ชำระเงินหมดอายุใน 1 ชม.
      success_url: `${BASE_URL}/success.html?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${BASE_URL}/cart.html`,
    });
    tx(() => {
      const r = db.prepare('INSERT INTO orders (stripe_session,total) VALUES (?,?)').run(session.id, total);
      const ins = db.prepare('INSERT INTO order_items (order_id,product_id,name,size,qty,price) VALUES (?,?,?,?,?,?)');
      lines.forEach((l) => ins.run(r.lastInsertRowid, l.p.id, l.p.name, l.size, l.qty, l.p.price));
    });
    res.json({ url: session.url });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: e.message });
  }
});

// ยืนยันผลที่หน้า success (ใช้ได้แม้ไม่ได้ตั้ง webhook)
app.get('/api/orders/by-session/:sid', async (req, res) => {
  if (!stripe) return res.status(500).json({ error: 'stripe not configured' });
  try {
    const session = await stripe.checkout.sessions.retrieve(req.params.sid);
    markPaid(session);
    const order = db.prepare('SELECT * FROM orders WHERE stripe_session=?').get(session.id);
    if (!order) return res.status(404).json({ error: 'not found' });
    order.items = db.prepare('SELECT * FROM order_items WHERE order_id=?').all(order.id);
    order.no = orderNo(order.id);
    res.json(order);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

// ติดตามคำสั่งซื้อ: ต้องรู้ทั้งเลขออเดอร์และอีเมลที่ใช้ชำระเงิน
app.get('/api/orders/lookup', (req, res) => {
  const id = parseInt(String(req.query.id || '').trim().replace(/^#?VL/i, ''), 10);
  const email = String(req.query.email || '').trim().toLowerCase();
  if (!id || !email) return res.status(400).json({ error: 'missing' });
  const o = db.prepare('SELECT id,total,status,tracking,created_at,updated_at,email FROM orders WHERE id=?').get(id);
  if (!o || (o.email || '').toLowerCase() !== email) return res.status(404).json({ error: 'not found' });
  delete o.email;
  o.no = orderNo(o.id);
  o.items = db.prepare('SELECT name,size,qty,price FROM order_items WHERE order_id=?').all(o.id);
  res.json(o);
});

// ---------- admin API ----------
function listOrders(status) {
  expireOld();
  const orders = status
    ? db.prepare('SELECT * FROM orders WHERE status=? ORDER BY id DESC').all(status)
    : db.prepare('SELECT * FROM orders ORDER BY id DESC').all();
  const items = db.prepare('SELECT * FROM order_items WHERE order_id=?');
  return orders.map((o) => ({ ...o, no: orderNo(o.id), items: items.all(o.id) }));
}
app.get('/api/admin/orders', auth, (req, res) => res.json(listOrders(STATUSES.includes(req.query.status) ? req.query.status : null)));

app.get('/api/admin/orders.csv', auth, (req, res) => {
  const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const rows = [['order', 'date', 'status', 'name', 'email', 'address', 'items', 'total_thb', 'tracking']];
  listOrders().forEach((o) => rows.push([o.no, o.created_at, o.status, o.name, o.email, o.address,
    o.items.map((i) => `${i.name} (${i.size}) x${i.qty}`).join('; '), o.total, o.tracking]));
  res.type('text/csv; charset=utf-8').attachment('vlone-orders.csv').send('﻿' + rows.map((r) => r.map(q).join(',')).join('\r\n'));
});

app.put('/api/admin/orders/:id', auth, (req, res) => {
  const o = db.prepare('SELECT * FROM orders WHERE id=?').get(req.params.id);
  if (!o) return res.status(404).json({ error: 'not found' });
  const status = STATUSES.includes(req.body.status) ? req.body.status : o.status;
  if (['pending', 'expired', 'cancelled'].includes(o.status) && ['paid', 'shipped', 'delivered'].includes(status))
    return res.status(400).json({ error: 'ออเดอร์นี้ยังไม่ได้ชำระเงิน' });
  const tracking = String(req.body.tracking ?? o.tracking ?? '').trim().slice(0, 80);
  tx(() => {
    // ยกเลิกออเดอร์ที่จ่ายแล้ว → คืนสต็อก (การคืนเงินทำใน Stripe Dashboard)
    if (status === 'cancelled' && ['paid', 'shipped', 'delivered'].includes(o.status)) {
      const inc = db.prepare('UPDATE products SET stock = stock + ? WHERE id=?');
      db.prepare('SELECT * FROM order_items WHERE order_id=?').all(o.id).forEach((i) => inc.run(i.qty, i.product_id));
    }
    db.prepare("UPDATE orders SET status=?, tracking=?, updated_at=datetime('now','localtime') WHERE id=?").run(status, tracking, o.id);
  });
  res.json({ ok: true });
});

app.get('/api/admin/summary', auth, (req, res) => {
  expireOld();
  const sold = "status IN ('paid','shipped','delivered')";
  res.json({
    revenue: db.prepare(`SELECT COALESCE(SUM(total),0) AS v FROM orders WHERE ${sold}`).get().v,
    orders: db.prepare(`SELECT COUNT(*) AS v FROM orders WHERE ${sold}`).get().v,
    today: db.prepare(`SELECT COUNT(*) AS v FROM orders WHERE ${sold} AND date(created_at)=date('now','localtime')`).get().v,
    toShip: db.prepare("SELECT COUNT(*) AS v FROM orders WHERE status='paid'").get().v,
    lowStock: db.prepare('SELECT id,name,stock FROM products WHERE active=1 AND stock<=3 ORDER BY stock').all(),
  });
});

function productInput(b) {
  const name = String(b.name || '').trim().slice(0, 80);
  const price = parseInt(b.price, 10), stock = parseInt(b.stock, 10);
  const hex = (v, d) => (/^#[0-9a-f]{6}$/i.test(v) ? v : d);
  const sizes = String(b.sizes || 'S,M,L,XL').split(',').map((x) => x.trim().toUpperCase()).filter(Boolean).join(',');
  if (!name) return { error: 'กรุณาใส่ชื่อสินค้า' };
  if (!(price > 0) || price > 1e6) return { error: 'ราคาไม่ถูกต้อง' };
  if (!(stock >= 0) || stock > 1e5) return { error: 'สต็อกไม่ถูกต้อง' };
  if (!CATEGORIES.includes(b.category)) return { error: 'หมวดหมู่ไม่ถูกต้อง' };
  if (!sizes) return { error: 'กรุณาใส่ไซซ์' };
  return { v: [name, b.category, price, String(b.description || '').slice(0, 500), String(b.description_en || '').slice(0, 500),
    hex(b.color, '#111111'), hex(b.accent, '#e63946'), sizes, stock] };
}
app.get('/api/admin/products', auth, (req, res) => res.json(db.prepare('SELECT * FROM products ORDER BY id').all()));
app.post('/api/admin/products', auth, (req, res) => {
  const p = productInput(req.body);
  if (p.error) return res.status(400).json(p);
  const r = db.prepare('INSERT INTO products (name,category,price,description,description_en,color,accent,sizes,stock) VALUES (?,?,?,?,?,?,?,?,?)').run(...p.v);
  res.json({ id: Number(r.lastInsertRowid) });
});
app.put('/api/admin/products/:id', auth, (req, res) => {
  const p = productInput(req.body);
  if (p.error) return res.status(400).json(p);
  const r = db.prepare('UPDATE products SET name=?,category=?,price=?,description=?,description_en=?,color=?,accent=?,sizes=?,stock=?,active=? WHERE id=?')
    .run(...p.v, req.body.active ? 1 : 0, req.params.id);
  r.changes ? res.json({ ok: true }) : res.status(404).json({ error: 'not found' });
});
// ลบแบบซ่อน (ออเดอร์เก่ายังอ้างอิงสินค้าได้)
app.delete('/api/admin/products/:id', auth, (req, res) => {
  db.prepare('UPDATE products SET active=0 WHERE id=?').run(req.params.id);
  res.json({ ok: true });
});

app.use('/api', (req, res) => res.status(404).json({ error: 'not found' }));
app.use((err, req, res, next) => {
  console.error(err);
  res.status(err.status || 500).json({ error: err.type === 'entity.parse.failed' ? 'invalid json' : 'server error' });
});

app.listen(PORT, () => console.log(`VLONE running at ${BASE_URL}`));
