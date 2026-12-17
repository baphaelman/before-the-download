// Apple II display state only. No address space, executable data or ROM.
// The first 40 lines of GR and the first 160 of HGR are visible in mixed
// mode. A host overlays the bottom four text rows on the same 4:3 screen.
export const palette = [
  [0,0,0],[227,30,96],[96,78,189],[255,68,253],[0,163,96],[156,156,156],[20,207,253],[208,195,255],
  [96,114,3],[255,106,60],[156,156,156],[255,160,208],[20,245,60],[208,221,141],[114,255,208],[255,255,255]
];

function within(n, limit) {
  if (!Number.isInteger(n) || n < 0 || n >= limit) throw new Error('Invalid graphics coordinate or color');
  return n;
}

// Seven data bits share a color phase bit. The four colored inks are
// alternating patterns, so repainting one dot can also change its neighbors.
export function renderHigh(page, image) {
  const bits = new Uint8Array(282);
  for (let y=0; y<192; y++) {
    for (let col=0; col<40; col++) {
      const b = page[y*40+col];
      for (let i=0; i<7; i++) bits[col*7+i+1] = (b >> i) & 1;
    }
    for (let x=0; x<280; x++) {
      const left = bits[x], right = bits[x+2], dot = bits[x+1];
      // Approximate composite video. Adjacent dots are white. A pair of
      // same-phase dots colors the space between them.
      let ink = 0;
      if (dot && (left || right)) ink = 15;
      else if (dot || (left && right)) {
        const phase = page[y*40+Math.floor(x/7)] & 128;
        const odd = (x + (dot ? 0 : 1)) & 1;
        ink = phase ? (odd ? 9 : 6) : (odd ? 12 : 3);
      }
      const [r,g,b] = palette[ink], p = (y*280+x)*4;
      image[p] = r;image[p+1] = g;image[p+2] = b;image[p+3] = 255;
    }
  }
}

export class Graphics {
  mode = 'text';
  mixed = false;
  dirty = false;
  // These buffers have logical row order. Neither is mapped into the guest.
  low = new Uint8Array(40*48);
  pages = [new Uint8Array(40*192),new Uint8Array(40*192)];
  display = 0;
  draw = 0;
  color = 0;
  hcolor = 0;
  x = 0;
  y = 0;
  cost = 0;
  filled = false;
  previous = new Uint8Array(40*192);
  previousMode = '';
  rotation = 0;
  scale = 1;
  shapeBase = 0;
  shapes = new Uint8Array(16);

  select(op) {
    this.dirty ||= op !== 'TEXT' || this.mode !== 'text';
    this.mixed = op === 'GR' || op === 'HGR';
    if (op === 'TEXT') this.mode = 'text';
    else if (op === 'GR') {
      this.mode = 'low';
      this.low.fill(0);
      this.color = 0;
    } else {
      this.mode = 'high';
      this.display = this.draw = +(op === 'HGR2');
      this.pages[this.draw].fill(0);
    }
  }

  // The guest can select a display, a drawing page, and a small vector
  // table. No pointer is ever dereferenced outside these dedicated buffers.
  control(address, value) {
    within(value,256);
    switch (address) {
      case 0xc052: case 0xc053:
        this.mixed = address === 0xc053;
        this.dirty = this.mode !== 'text';
        return;
      case 0xc054: case 0xc055:
        if (this.mode !== 'high') break;
        this.display = address - 0xc054;
        this.dirty = true;
        return;
      case 230:
        if (value !== 32 && value !== 64) break;
        this.draw = +(value === 64);
        return;
      case 232:
        this.shapeBase = (this.shapeBase & 0xff00) | value;
        return;
      case 233:
        this.shapeBase = (this.shapeBase & 255) | (value << 8);
        return;
      default: {
        const offset = address - this.shapeBase;
        if ((this.shapeBase === 768 || this.shapeBase === 7676) &&
            offset >= 0 && offset < this.shapes.length) {
          this.shapes[offset] = value;
          return;
        }
      }
    }
    throw new Error('Unsupported POKE');
  }

  setColor(c, high) {
    if (high) this.hcolor = within(c,8);
    else this.color = within(c,256) & 15;
  }

  scrn(x, y) {
    return this.low[within(y,48)*40 + within(x,40)];
  }

  line(x0, y0, x1=x0, y1=y0) {
    if (this.mode !== 'low') throw new Error('GR required before plotting');
    within(x0,40);within(x1,40);within(y0,48);within(y1,48);
    const step = x0 === x1 ? 40 : 1;
    const a = y0*40+x0, b = y1*40+x1;
    for (let p=Math.min(a,b); p<=Math.max(a,b); p+=step) {
      if (this.low[p] !== this.color) {
        this.low[p] = this.color;
        this.dirty = true;
      }
    }
  }

  hplot(x, y, join) {
    if (this.mode !== 'high') throw new Error('HGR or HGR2 required before plotting');
    within(x,280);within(y,192);
    let a = join ? this.x : x, b = join ? this.y : y;
    const dx = Math.abs(x-a), dy = Math.abs(y-b);
    const sx = Math.sign(x-a), sy = Math.sign(y-b);
    // The original rasterizer takes one horizontal OR vertical step each
    // time, including the extra corner pixels on 45-degree diagonals.
    let error = dx;
    this.cost += (dx+dy)/16;
    for (let i=0; i<=dx+dy; i++) {
      this.dot(a,b,false);
      if (error >= dy) {error -= dy;a += sx;}
      else {error += dx;b += sy;}
    }
    this.x = x;this.y = y;
  }

  dot(a,b,xor) {
    const page = this.pages[this.draw], c = this.hcolor;
    const addr = b*40+Math.floor(a/7), mask = 1 << (a%7);
    const bit = (c & (a & 1 ? 1 : 2)) ? mask : 0;
    const value = xor ? page[addr]^mask : (page[addr] & (127 ^ mask)) | bit | ((c&4) << 5);
    if (page[addr] !== value) {
      page[addr] = value;
      if (this.display === this.draw) this.dirty = true;
    }
  }

  fill() {
    if (this.mode !== 'high') throw new Error('High resolution required');
    const page = this.pages[this.draw], c = this.hcolor;
    const phase = (c&4) << 5;
    const even = phase | ((c&1) ? 42 : 0) | ((c&2) ? 85 : 0);
    const odd = phase | ((c&1) ? 85 : 0) | ((c&2) ? 42 : 0);
    for (let i=0; i<page.length; i+=2) {
      page[i] = even;page[i+1] = odd;
    }
    if (this.display === this.draw) this.filled = this.dirty = true;
    this.cost += 96;
  }

  shape(n,x,y,xor) {
    const table = this.shapes;
    if (this.mode !== 'high' || n < 1 || n > table[0] || n*2+1 >= table.length) {
      throw new Error('Unknown shape');
    }
    within(x,280);within(y,192);
    const scale = within(this.scale,256) || 256;
    const rotation = within(this.rotation,256);
    const angle = (rotation & 15) * Math.PI / 32;
    const forward = Math.round(256*Math.cos(angle)), sideways = Math.round(256*Math.sin(angle));
    const move = (direction, ink) => {
      if (ink) this.dot(x,y,xor);
      switch (direction & 3) {
        case 0: y = (y+191)%192;break;
        case 1: x = (x+1)%280;break;
        case 2: y = (y+1)%192;break;
        case 3: x = (x+279)%280;break;
      }
    };
    // A byte holds up to three vectors, each with two direction bits
    // and an optional pen-down bit. Each vector restarts both accumulators.
    const start = table[n*2] + 256*table[n*2+1];
    if (start < 2+table[0]*2) throw new Error('Invalid shape offset');
    for (let at=start; at<table.length; at++) {
      if (!table[at]) return;
      for (let word=table[at]; word; word>>=3) {
        const direction = (rotation>>4)+(word&3), ink = word & 4;
        let a=128, b=128;
        this.cost += scale/6;
        for (let i=0; i<scale; i++) {
          a+=forward;b+=sideways;
          if (a>=256) {a-=256;move(direction,ink);}
          if (b>=256) {b-=256;move(direction+1,ink);}
        }
      }
    }
    throw new Error('Shape exceeds the vector table');
  }

  frame() {
    this.dirty = false;
    if (this.mode === 'text') {
      this.previousMode = 'text';
      return null;
    }
    const high = this.mode === 'high';
    const visible = high ? this.pages[this.display] : this.low;
    const mode = this.mode + this.mixed;
    // A guest repeatedly clearing the same page is still a stalled guest.
    // Only present a new image when the visible display actually changes.
    if (mode === this.previousMode) {
      let i = 0;
      while (i < visible.length && this.previous[i] === visible[i]) i++;
      if (i === visible.length) return undefined;
    }
    this.previousMode = mode;
    this.previous.set(visible);
    const width = high ? 280 : 40, height = high ? 192 : 48;
    const rgba = new Uint8ClampedArray(width*height*4);
    if (high) renderHigh(this.pages[this.display],rgba);
    else {
      for (let i=0; i<this.low.length; i++) {
        rgba.set(palette[this.low[i]],i*4);
        rgba[i*4+3] = 255;
      }
    }
    return {width,height,rgba,mixed:this.mixed};
  }
}
