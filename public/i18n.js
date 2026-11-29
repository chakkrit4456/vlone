// ย้ายค่าที่บันทึกไว้จากชื่อเดิม (zlone_*) มาเป็น vlone_*
try { ["cart", "theme", "lang"].forEach((k) => { const o = localStorage.getItem("zlone_" + k); if (o !== null) { if (localStorage.getItem("vlone_" + k) === null) localStorage.setItem("vlone_" + k, o); localStorage.removeItem("zlone_" + k); } }); } catch {}
// ธีมสว่าง/มืด (ค่าเริ่มต้น: ตามระบบ)
(() => { let th = null; try { th = localStorage.getItem("vlone_theme"); } catch {} if (!th) th = matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"; document.documentElement.dataset.theme = th; })();
function toggleTheme() { const n = document.documentElement.dataset.theme === "dark" ? "light" : "dark"; document.documentElement.dataset.theme = n; try { localStorage.setItem("vlone_theme", n); } catch {} }
// ระบบสองภาษา (ค่าเริ่มต้นภาษาไทย)
const I18N = {
  th: {
    ticker: ['จัดส่งฟรีทั่วประเทศ', 'คอลเลกชัน 01 วางขายแล้ว', 'ลิมิเต็ดดรอป', 'ชำระเงินโหมดทดสอบ — โปรเจคจบ', 'ยืนหยัดด้วยตัวเอง'],
    shopAll: 'สินค้าทั้งหมด', tees: 'เสื้อยืด', hoodies: 'ฮู้ดดี้', bottoms: 'กางเกง', accessories: 'เครื่องประดับ', all: 'ทั้งหมด',
    search: 'ค้นหา', cart: 'ตะกร้า', close: 'ปิด', theme: 'สลับธีมสว่าง/มืด',
    searchPh: ['ค้นหา ฮู้ดดี้...', 'ค้นหา เสื้อยืด...', 'ค้นหา คาร์โก้...', 'ค้นหา หมวก...'],
    searchHint: 'กด ESC เพื่อปิด · กด / เพื่อเปิดค้นหาได้ทุกหน้า', popular: 'คำค้นยอดนิยม',
    noResult: (q) => `ไม่พบสินค้าที่ตรงกับ "${q}"`, results: (n) => `พบ ${n} รายการ`,
    yourCart: 'ตะกร้าของคุณ', cartEmpty: 'ตะกร้าว่าง', shopNow: 'เลือกซื้อสินค้า', remove: 'ลบ', subtotal: 'ยอดรวม', checkout: 'ชำระเงิน',
    size: 'ไซซ์', qty: 'จำนวน', price: 'ราคา', product: 'สินค้า', total: 'รวม',
    heroSub: 'คอลเลกชัน 01 — สร้างมาเพื่อยืนหยัดด้วยตัวเอง', scroll: 'เลื่อนลง',
    newArrivals: 'สินค้ามาใหม่', viewAll: 'ดูทั้งหมด →', category: 'หมวดหมู่',
    manifest: 'เราไม่เดินตามใคร <em>เราสวมใส่</em> สิ่งที่เราเป็น',
    products: (n) => `${n} รายการ`, newest: 'ใหม่ล่าสุด', priceAsc: 'ราคา ต่ำ → สูง', priceDesc: 'ราคา สูง → ต่ำ', none: 'ไม่มีสินค้า',
    viewProduct: 'ดูสินค้า', lowStock: 'ใกล้หมด', soldOut: 'สินค้าหมด', inStock: 'มีสินค้า', left: (n) => `เหลือ ${n} ชิ้นสุดท้าย`,
    addToCart: 'เพิ่มลงตะกร้า', pickSize: 'กรุณาเลือกไซซ์', added: (n) => `เพิ่ม ${n} ลงตะกร้าแล้ว`,
    description: 'รายละเอียดสินค้า', sizeGuide: 'ตารางไซซ์', shipping: 'การจัดส่งและคืนสินค้า',
    sizeGuideTxt: 'S อก 50 / ยาว 70 ซม. · M อก 54 / ยาว 72 · L อก 58 / ยาว 74 · XL อก 62 / ยาว 76 (ทรงโอเวอร์ไซซ์)',
    shippingTxt: 'จัดส่งฟรีทั่วประเทศภายใน 2–4 วันทำการ เปลี่ยนไซซ์ได้ภายใน 7 วัน (เว็บไซต์โปรเจคจบ — ไม่มีการจัดส่งจริง)',
    related: 'สินค้าที่คุณอาจชอบ', notFound: 'ไม่พบสินค้า', shop: 'ร้านค้า',
    testNote: '🧪 ระบบชำระเงินโหมดทดสอบ: ใช้บัตร <b>4242 4242 4242 4242</b> วันหมดอายุใดก็ได้ในอนาคต CVC 3 หลักใดก็ได้ — ไม่มีการตัดเงินจริง',
    redirecting: 'กำลังไปหน้าชำระเงิน...',
    checking: 'กำลังตรวจสอบการชำระเงิน...', thanks: 'ขอบคุณสำหรับคำสั่งซื้อ ✓', waiting: 'รอการชำระเงิน',
    orderNo: 'หมายเลขคำสั่งซื้อ', status: 'สถานะ', paid: 'ชำระแล้ว', pending: 'รอชำระ', continueShop: 'เลือกซื้อสินค้าต่อ',
    help: 'ช่วยเหลือ', returns: 'การคืนสินค้า', admin: 'ผู้ดูแลระบบ', newsletter: 'รับข่าวสาร', nlTxt: 'รับข่าวดรอปใหม่ก่อนใคร',
    email: 'อีเมล', join: 'สมัคร →', thanksNl: 'ขอบคุณที่สมัครรับข่าวสาร',
    trackOrder: 'ติดตามคำสั่งซื้อ', trackTxt: 'กรอกหมายเลขคำสั่งซื้อ (เช่น VL00001) และอีเมลที่ใช้ชำระเงิน', orderId: 'หมายเลขคำสั่งซื้อ', find: 'ค้นหา',
    orderNotFound: 'ไม่พบคำสั่งซื้อ — ตรวจสอบหมายเลขและอีเมลอีกครั้ง', trackingNo: 'เลขพัสดุ', orderedAt: 'สั่งซื้อเมื่อ',
    shipped: 'จัดส่งแล้ว', delivered: 'ได้รับสินค้าแล้ว', cancelled: 'ยกเลิก', expired: 'หมดอายุ',
    copy: 'VLONE — โปรเจคจบการศึกษา · ระบบชำระเงินใช้ STRIPE โหมดทดสอบ · ไม่มีการเรียกเก็บเงินจริง',
  },
  en: {
    ticker: ['FREE SHIPPING NATIONWIDE', 'COLLECTION 01 OUT NOW', 'LIMITED DROP', 'TEST-MODE CHECKOUT — FINAL YEAR PROJECT', 'STAND ALONE'],
    shopAll: 'Shop All', tees: 'Tees', hoodies: 'Hoodies', bottoms: 'Bottoms', accessories: 'Accessories', all: 'All',
    search: 'Search', cart: 'Cart', close: 'Close', theme: 'Toggle light/dark theme',
    searchPh: ['Search hoodies...', 'Search tees...', 'Search cargo...', 'Search caps...'],
    searchHint: 'Press ESC to close · press / to search from any page', popular: 'Popular searches',
    noResult: (q) => `No products match "${q}"`, results: (n) => `${n} results`,
    yourCart: 'Your cart', cartEmpty: 'Your cart is empty', shopNow: 'Shop now', remove: 'Remove', subtotal: 'Subtotal', checkout: 'Checkout',
    size: 'Size', qty: 'Qty', price: 'Price', product: 'Product', total: 'Total',
    heroSub: 'COLLECTION 01 — MADE TO STAND ALONE', scroll: 'Scroll',
    newArrivals: 'New Arrivals', viewAll: 'View all →', category: 'Category',
    manifest: "WE DON'T FOLLOW THE CROWD. <em>WE WEAR</em> WHAT WE MEAN.",
    products: (n) => `${n} products`, newest: 'Newest', priceAsc: 'Price low → high', priceDesc: 'Price high → low', none: 'No products',
    viewProduct: 'View product', lowStock: 'Low stock', soldOut: 'Sold out', inStock: 'In stock', left: (n) => `Only ${n} left`,
    addToCart: 'Add to cart', pickSize: 'Please select a size', added: (n) => `${n} added to cart`,
    description: 'Description', sizeGuide: 'Size guide', shipping: 'Shipping & returns',
    sizeGuideTxt: 'S chest 50 / length 70 cm · M 54 / 72 · L 58 / 74 · XL 62 / 76 (oversized fit)',
    shippingTxt: 'Free nationwide shipping in 2–4 business days. Size exchange within 7 days. (Final-year project — nothing is actually shipped.)',
    related: 'You may also like', notFound: 'Product not found', shop: 'Shop',
    testNote: '🧪 Test-mode payments: use card <b>4242 4242 4242 4242</b>, any future expiry date and any 3-digit CVC — no real money is charged.',
    redirecting: 'Redirecting to payment...',
    checking: 'Verifying payment...', thanks: 'Thank you ✓', waiting: 'Awaiting payment',
    orderNo: 'Order number', status: 'Status', paid: 'Paid', pending: 'Pending', continueShop: 'Continue shopping',
    help: 'Help', returns: 'Returns', admin: 'Admin', newsletter: 'Newsletter', nlTxt: 'Get new drops first',
    email: 'Email', join: 'Join →', thanksNl: 'Thanks for subscribing',
    trackOrder: 'Track order', trackTxt: 'Enter your order number (e.g. VL00001) and the email you paid with', orderId: 'Order number', find: 'Find',
    orderNotFound: 'Order not found — check the number and email', trackingNo: 'Tracking no.', orderedAt: 'Ordered',
    shipped: 'Shipped', delivered: 'Delivered', cancelled: 'Cancelled', expired: 'Expired',
    copy: 'VLONE — FINAL YEAR PROJECT · PAYMENTS RUN IN STRIPE TEST MODE · NO REAL MONEY IS CHARGED',
  },
};
let LANG = 'th';
try { LANG = localStorage.getItem('vlone_lang') || 'th'; } catch {}
if (!I18N[LANG]) LANG = 'th';
document.documentElement.lang = LANG;
const t = (k, ...a) => { const v = I18N[LANG][k] ?? I18N.th[k] ?? k; return typeof v === 'function' ? v(...a) : v; };
const desc = (p) => (LANG === 'en' && p.description_en) || p.description;
const catName = (c) => t({ tee: 'tees', hoodie: 'hoodies', bottom: 'bottoms', accessory: 'accessories' }[c] || 'all');
function setLang(l) { try { localStorage.setItem('vlone_lang', l); } catch {} location.reload(); }
// แปลข้อความคงที่ที่มี data-i18n
function applyI18n(root = document) {
  root.querySelectorAll('[data-i18n]').forEach((el) => { el.innerHTML = t(el.dataset.i18n); });
}
