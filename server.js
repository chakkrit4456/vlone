import dotenv from 'dotenv';
import express from 'express';
dotenv.config({ path: new URL('./.env', import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1') });
import Stripe from 'stripe';
import { db } from './db.js';
import { productSvg } from './svg.js';

const PORT = process.env.PORT || 3000;
const BASE_URL = process.env.BASE_URL || `http://localhost:${PORT}`;
const key = process.env.STRIPE_SECRET_KEY || '';
if (key.startsWith('sk_live_')) {
  console.error('ห้ามใช้ live key — โปรเจคนี้ใช้ Stripe Test Mode เท่านั้น (sk_test_...)');
  process.exit(1);
}
const stripe = key.startsWith('sk_test_') ? new Stripe(key) : null;
if (!stripe) console.warn('⚠ ยังไม่ได้ใส่ STRIPE_SECRET_KEY ใน .env — ระบบชำระเงินจะยังใช้ไม่ได้');

const app = express();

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
  if (event.type === 'checkout.session.completed') markPaid(event.data.object);
  res.json({ received: true });
});

app.use(express.json());
app.use(express.static(new URL('./public', import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1')));

// ---------- helpers ----------
function markPaid(session) {
  if (session.payment_status !== 'paid') return;
  const order = db.prepare('SELECT * FROM orders WHERE stripe_session=?').get(session.id);
  if (!order || order.status === 'paid') return;
  const d = session.customer_details || {};
  const a = d.address || {};
  const address = [a.line1, a.line2, a.city, a.state, a.postal_code, a.country].filter(Boolean).join(', ');
  db.prepare('UPDATE orders SET status=?, email=?, name=?, address=? WHERE id=?')
    .run('paid', d.email || null, d.name || null, address, order.id);
  const items = db.prepare('SELECT * FROM order_items WHERE order_id=?').all(order.id);
  const dec = db.prepare('UPDATE products SET stock = MAX(stock - ?, 0) WHERE id=?');
  items.forEach((i) => dec.run(i.qty, i.product_id));
}

const auth = (req, res, next) =>
  req.headers['x-admin-password'] === (process.env.ADMIN_PASSWORD || 'admin1234') ? next() : res.status(401).json({ error: 'unauthorized' });

// ---------- public API ----------
app.get('/api/products', (req, res) => {
  const { category, q, sort } = req.query;
  let sql = 'SELECT * FROM products WHERE active=1';
  const args = [];
  if (category) { sql += ' AND category=?'; args.push(category); }
  if (q) {
    // รองรับคำค้นภาษาไทยสำหรับหมวดหมู่
    const thCat = { 'ฮู้ด': 'hoodie', 'เสื้อยืด': 'tee', 'เสื้อ': 'tee', 'กางเกง': 'bottom', 'หมวก': 'accessory', 'คาร์โก้': 'cargo' };
    const key = Object.keys(thCat).find((k) => q.includes(k));
    const l = `%${q}%`, k2 = key ? `%${thCat[key]}%` : l;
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
  const cart = Array.isArray(req.body.items) ? req.body.items : [];
  if (!cart.length) return res.status(400).json({ error: 'ตะกร้าว่าง' });

  const lines = [];
  for (const c of cart) {
    const p = db.prepare('SELECT * FROM products WHERE id=? AND active=1').get(c.id);
    const qty = Math.max(1, Math.min(10, parseInt(c.qty, 10) || 1));
    if (!p) return res.status(400).json({ error: 'ไม่พบสินค้า' });
    if (!p.sizes.split(',').includes(c.size)) return res.status(400).json({ error: `ไซซ์ไม่ถูกต้อง: ${p.name}` });
    if (p.stock < qty) return res.status(400).json({ error: `สินค้าไม่พอ: ${p.name}` });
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
      locale: req.body.lang === 'en' ? 'en' : 'th',
      success_url: `${BASE_URL}/success.html?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${BASE_URL}/cart.html`,
    });
    const r = db.prepare('INSERT INTO orders (stripe_session,total) VALUES (?,?)').run(session.id, total);
    const ins = db.prepare('INSERT INTO order_items (order_id,product_id,name,size,qty,price) VALUES (?,?,?,?,?,?)');
    lines.forEach((l) => ins.run(r.lastInsertRowid, l.p.id, l.p.name, l.size, l.qty, l.p.price));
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
    res.json(order);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

// ---------- admin API ----------
app.get('/api/admin/orders', auth, (req, res) => {
  const orders = db.prepare('SELECT * FROM orders ORDER BY id DESC').all();
  const items = db.prepare('SELECT * FROM order_items WHERE order_id=?');
  res.json(orders.map((o) => ({ ...o, items: items.all(o.id) })));
});
app.get('/api/admin/products', auth, (req, res) => res.json(db.prepare('SELECT * FROM products ORDER BY id').all()));
app.post('/api/admin/products', auth, (req, res) => {
  const b = req.body;
  const r = db.prepare('INSERT INTO products (name,category,price,description,color,accent,sizes,stock) VALUES (?,?,?,?,?,?,?,?)')
    .run(b.name, b.category || 'tee', +b.price || 0, b.description || '', b.color || '#111111', b.accent || '#e63946', b.sizes || 'S,M,L,XL', +b.stock || 0);
  res.json({ id: Number(r.lastInsertRowid) });
});
app.put('/api/admin/products/:id', auth, (req, res) => {
  const b = req.body;
  db.prepare('UPDATE products SET name=?,category=?,price=?,description=?,color=?,accent=?,sizes=?,stock=?,active=? WHERE id=?')
    .run(b.name, b.category, +b.price, b.description, b.color, b.accent, b.sizes, +b.stock, b.active ? 1 : 0, req.params.id);
  res.json({ ok: true });
});

app.listen(PORT, () => console.log(`VLONE running at ${BASE_URL}`));
