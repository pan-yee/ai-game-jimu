// Canvas equivalents of rally.css. All hit regions and geometry use logical pixels.
export const ink = '#10274c',
  sun = '#ffdc32',
  aqua = '#46ddff',
  cream = '#fff9df';
type Icon =
  'flag' | 'trophy' | 'settings' | 'arrow' | 'back' | 'center' | 'brick' | 'spring' | 'wide' | 'heart' | 'pause' | 'check';
type Button = { x: number; y: number; w: number; h: number; tap: (id?: number) => void };
type Paint = string | CanvasGradient;

export class RallyPaint {
  u = 1;
  buttons: Button[] = [];
  constructor(readonly c: CanvasRenderingContext2D) {}

  hit(x: number, y: number, w: number, h: number, tap: Button['tap']) {
    this.buttons.push({ x, y, w, h, tap });
  }
  tap(x: number, y: number, id?: number) {
    const btn = this.buttons.find((b) => Math.abs(x - b.x) <= b.w / 2 && Math.abs(y - b.y) <= b.h / 2);
    if (btn) btn.tap(id);
    return !!btn;
  }

  gradient(x: number, y: number, dx: number, dy: number, a: string, b: string): Paint {
    if (!this.c.createLinearGradient) return a;
    const g = this.c.createLinearGradient(x, y, x + dx, y + dy);
    g.addColorStop(0, a);
    g.addColorStop(1, b);
    return g;
  }

  rect(x: number, y: number, w: number, h: number, color: Paint, radius = 10) {
    if (w <= 0 || h <= 0) return;
    const c = this.c,
      a = x - w / 2,
      b = y - h / 2,
      r = Math.min(radius * this.u, h / 2, w / 2);
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(a + r, b);
    c.lineTo(a + w - r, b);
    c.quadraticCurveTo(a + w, b, a + w, b + r);
    c.lineTo(a + w, b + h - r);
    c.quadraticCurveTo(a + w, b + h, a + w - r, b + h);
    c.lineTo(a + r, b + h);
    c.quadraticCurveTo(a, b + h, a, b + h - r);
    c.lineTo(a, b + r);
    c.quadraticCurveTo(a, b, a + r, b);
    c.fill();
  }

  text(value: string, x: number, y: number, size: number, color = '#fff', stroke = 0, maxWidth?: number) {
    const c = this.c;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = 'bold ' + Math.round(size * this.u) + 'px sans-serif';
    if (stroke && c.strokeText) {
      c.lineJoin = 'round';
      c.lineWidth = stroke * this.u;
      c.strokeStyle = ink;
      c.strokeText(value, x, y);
    }
    c.fillStyle = color;
    if (maxWidth && c.measureText && c.measureText(value).width > maxWidth) c.fillText(value, x, y, maxWidth);
    else c.fillText(value, x, y);
  }

  badge(x: number, y: number, w: number, h: number, color = ink, edge = '#fff', r = 13) {
    const u = this.u;
    this.rect(x, y + 3 * u, w, h, '#17315a70', r);
    this.rect(x, y, w, h, edge, r);
    this.rect(x, y, w - 4 * u, h - 4 * u, color, r - 2);
  }

  face(x: number, y: number, w: number, h: number, style: 'gold' | 'blue' | 'dark' = 'gold', active = false) {
    const [hi, base, rim] =
      style === 'gold'
        ? ['#ffe956', '#ffc222', '#cb7706']
        : style === 'blue'
          ? ['#6eeaff', '#0dbbf8', '#0470ca']
          : ['#305886', '#18345c', '#091e40'];
    const u = this.u,
      r = Math.min((h / u) * 0.34, 16);
    if (active) this.rect(x, y + u, w + 9 * u, h + 10 * u, '#fff', r + 5);
    this.rect(x, y + 6 * u, w, h, 'rgba(0,22,56,.23)', r);
    this.rect(x, y + 1.5 * u, w, h + 3 * u, ink, r);
    this.rect(x, y, w - 5 * u, h - 5 * u, rim, r - 2);
    this.rect(x, y - 2 * u, w - 5 * u, h - 9 * u, style === 'dark' ? '#9bb8df' : '#fff9d5', r - 2);
    this.rect(x, y - u, w - 5 * u, h - 11 * u, this.gradient(x, y - h / 2, 0, h, hi, base), r - 2);
  }

  button(
    label: string,
    x: number,
    y: number,
    w: number,
    h: number,
    tap: () => void,
    style: 'gold' | 'blue' | 'dark' = 'gold',
    size = 17,
    icon?: Icon,
  ) {
    this.face(x, y, w, h, style);
    const color = style === 'dark' ? '#fff' : ink;
    const tail = icon === 'arrow';
    const d = size * this.u;
    const ty = y - this.u;
    if (icon) this.icon(icon, x + (tail ? 1 : -1) * (label.length / 2 + 0.24) * d, ty, 1.2 * d, color);
    this.text(
      label,
      x + (icon ? (tail ? -0.76 : 0.76) * d : 0),
      ty,
      size,
      color,
      0,
      w - 16 * this.u - (icon ? 1.5 * d : 0),
    );
    this.hit(x, y, w, h, tap);
  }

  // 24-unit paths match the browser controls, without Path2D or a font icon dependency.
  icon(name: Icon, x: number, y: number, width: number, color = '#fff') {
    const c = this.c;
    if (!c.stroke) return;
    c.save();
    c.translate(x, y);
    c.scale(width / 24, width / 24);
    c.lineCap = c.lineJoin = 'round';
    c.strokeStyle = c.fillStyle = color;
    c.lineWidth = 2.4;
    const line = (...pts: number[]) => {
      c.beginPath();
      c.moveTo(pts[0], pts[1]);
      for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
      c.stroke();
    };
    switch (name) {
      case 'center':
        c.lineWidth = 3;
        line(-10, -6, -5, 0, -10, 6);
        line(10, -6, 5, 0, 10, 6);
        line(0, -9, 0, 9);
        break;
      case 'back':
      case 'arrow':
        if (name === 'back') c.rotate(Math.PI);
        c.lineWidth = 3.6;
        line(-8, 0, 8, 0);
        line(2, -6, 8, 0, 2, 6);
        break;
      case 'pause':
        line(-4, -7, -4, 7);
        line(4, -7, 4, 7);
        break;
      case 'check':
        line(-8, 0, -2, 6, 8, -6);
        break;
      case 'brick':
        line(-10, -3, 0, -8, 10, -3, 0, 2, -10, -3, -10, 4, 0, 9, 10, 4, 10, -3);
        line(0, 2, 0, 9);
        line(-3, -3, -2, -4);
        line(2, -4, 3, -5);
        break;
      case 'spring':
        line(-9, -9, 9, -9);
        line(-9, 9, 9, 9);
        line(-7, 5, 7, 1, -7, -2, 7, -6);
        break;
      case 'wide':
        for (const radius of [10, 5]) {
          c.beginPath();
          for (let j = 0; j <= 24; j++)
            c.lineTo(radius * Math.cos((Math.PI * j) / 12), radius * Math.sin((Math.PI * j) / 12));
          c.stroke();
        }
        for (let j = 0; j < 4; j++) {
          line(0, -10, 0, -7);
          c.rotate(Math.PI / 2);
        }
        break;
      case 'heart':
        c.beginPath();
        c.moveTo(0, 10);
        c.lineTo(-9, 1);
        c.quadraticCurveTo(-13, -5, -8, -8);
        c.quadraticCurveTo(-4, -11, 0, -6);
        c.quadraticCurveTo(4, -11, 8, -8);
        c.quadraticCurveTo(13, -5, 9, 1);
        c.fill();
        break;
      case 'flag':
        line(-8, 9, -8, -8);
        c.beginPath();
        c.moveTo(-8, -8);
        c.quadraticCurveTo(-5, -11, 0, -8);
        c.quadraticCurveTo(5, -5, 9, -9);
        c.lineTo(9, 2);
        c.quadraticCurveTo(4, 6, 0, 3);
        c.quadraticCurveTo(-4, 0, -8, 3);
        c.fill();
        break;
      case 'trophy':
        line(-6, -7, -10, -7, -9, -2, -5, 0);
        line(6, -7, 10, -7, 9, -2, 5, 0);
        c.beginPath();
        c.moveTo(-6, -9);
        c.lineTo(6, -9);
        c.lineTo(6, -3);
        c.quadraticCurveTo(6, 3, 0, 3);
        c.quadraticCurveTo(-6, 3, -6, -3);
        c.lineTo(-6, -9);
        c.stroke();
        line(0, 3, 0, 8);
        line(-4, 9, 4, 9);
        break;
      case 'settings':
        for (const [a, b] of [
          [-2, -7],
          [4, 0],
          [-4, 7],
        ]) {
          line(-9, b, 9, b);
          c.fillRect(a - 2, b - 3, 5, 6);
        }
        break;
    }
    c.restore();
  }

  checkers(x: number, y: number, size: number) {
    const c = this.c;
    c.save();
    c.translate(x, y);
    c.transform?.(1, 0, -0.3, 1, 0, 0);
    this.rect(0, this.u, size * 1.53 + 4 * this.u, size + 6 * this.u, ink, 4);
    for (let j = 0; j < 4; j++)
      for (let i = 0; i < 6; i++) {
        if ((i + j) % 2 === 0) {
          c.fillStyle = '#fff';
          c.fillRect(((i - 3) * size) / 4, ((j - 2) * size) / 4, size / 4, size / 4);
        }
      }
    c.restore();
  }
}
