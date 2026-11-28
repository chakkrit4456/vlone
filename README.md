# VLONE — ร้านสตรีทแวร์ (โปรเจคจบ)

เว็บร้านค้าออนไลน์ที่ใช้ชำระเงินได้จริงผ่าน **Stripe Test Mode** (ไม่มีการตัดเงินจริง)

## ฟีเจอร์
- หน้าแรก / หน้ารวมสินค้า (กรองตามหมวด) / หน้าสินค้า (เลือกไซซ์ จำนวน) / ตะกร้า
- ชำระเงินผ่าน Stripe Checkout → ยืนยันผลกับ Stripe → บันทึกออเดอร์ + ตัดสต็อกในฐานข้อมูล
- Webhook `checkout.session.completed` (ตัวเลือกเสริม)
- หลังบ้าน `/admin.html` ดูออเดอร์และยอดขาย, เพิ่ม/แก้ไขสินค้า
- ฐานข้อมูล SQLite ในตัว Node (`node:sqlite`) ไฟล์อยู่ที่ `data/zlone.db`

## วิธีรัน
1. สมัคร Stripe ฟรีที่ https://dashboard.stripe.com/register (ไม่ต้องยืนยันธุรกิจ)
2. คัดลอก `.env.example` เป็น `.env` แล้วใส่ `STRIPE_SECRET_KEY=sk_test_...` จากหน้า Developers → API keys
3. รัน
   ```
   npm install
   npm start
   ```
4. เปิด http://localhost:3000

## บัตรทดสอบ
| บัตร | ผล |
|---|---|
| 4242 4242 4242 4242 | จ่ายสำเร็จ |
| 4000 0000 0000 0002 | บัตรถูกปฏิเสธ |
| 4000 0025 0000 3155 | ต้องยืนยัน 3D Secure |

วันหมดอายุใช้วันในอนาคต, CVC 3 หลักใดก็ได้

## Webhook (เสริม)
ติดตั้ง Stripe CLI แล้วรัน `stripe listen --forward-to localhost:3000/webhook`
นำค่า `whsec_...` ที่ได้ใส่ใน `STRIPE_WEBHOOK_SECRET`

## แอดมิน
http://localhost:3000/admin.html รหัสผ่านตาม `ADMIN_PASSWORD` ใน `.env` (ค่าเริ่มต้น `admin1234`)
