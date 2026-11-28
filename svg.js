// สร้างรูปสินค้าเป็น SVG (ไม่มีปัญหาลิขสิทธิ์)
const esc = (s) => String(s).replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));

const shapes = {
  tee: 'M150 90 L210 70 Q250 95 290 70 L350 90 L410 150 L365 190 L340 168 L340 420 L160 420 L160 168 L135 190 L90 150 Z',
  hoodie: 'M150 105 L205 80 Q215 40 250 38 Q285 40 295 80 L350 105 L405 300 L360 310 L340 200 L340 425 L160 425 L160 200 L140 310 L95 300 Z',
  bottom: 'M165 70 L335 70 L350 430 L275 430 L250 180 L225 430 L150 430 Z',
  accessory: 'M120 270 Q120 140 250 135 Q380 140 380 270 Z M120 270 L420 285 Q425 300 400 300 L120 290 Z',
};

export function productSvg(p, back = false) {
  const d = shapes[p.category] || shapes.tee;
  const text = back ? 'VLONE' : 'V';
  const size = back ? 46 : 90;
  const y = p.category === 'accessory' ? 235 : p.category === 'bottom' ? 140 : 255;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 500 500">
  <rect width="500" height="500" fill="#e9e9e9"/>
  <path d="${d}" fill="${esc(p.color)}" stroke="#00000022" stroke-width="2"/>
  ${p.category === 'hoodie' ? `<path d="M215 82 Q250 130 285 82" fill="none" stroke="#00000055" stroke-width="4"/><rect x="195" y="300" width="110" height="60" rx="8" fill="#00000022"/>` : ''}
  <text x="250" y="${y}" text-anchor="middle" font-family="Impact, Arial Black, sans-serif" font-size="${size}" fill="${esc(p.accent)}" letter-spacing="2">${text}</text>
</svg>`;
}
