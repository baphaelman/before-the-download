// A small interpreter for length-prefixed Applesoft files.
// Commands come from a closed token table. Guest strings never become JS.
import {Graphics} from './graphics.js';
import {routeOutput} from '../printer/index.js';

const keywords = (
  'END FOR NEXT DATA INPUT DEL DIM READ GR TEXT PR# IN# CALL PLOT HLIN VLIN ' +
  'HGR2 HGR HCOLOR= HPLOT DRAW XDRAW HTAB HOME ROT= SCALE= SHLOAD TRACE ' +
  'NOTRACE NORMAL INVERSE FLASH COLOR= POP VTAB HIMEM: LOMEM: ONERR RESUME ' +
  'RECALL STORE SPEED= LET GOTO RUN IF RESTORE & GOSUB RETURN REM STOP ON ' +
  'WAIT LOAD SAVE DEF POKE PRINT CONT LIST CLEAR GET NEW TAB( TO FN SPC( THEN ' +
  'AT NOT STEP + - * / ^ AND OR > = < SGN INT ABS USR FRE SCRN( PDL POS SQR ' +
  'RND LOG EXP COS SIN TAN ATN PEEK LEN STR$ VAL ASC CHR$ LEFT$ RIGHT$ MID$'
).split(' ');

function check(condition, message = 'Unsupported BASIC syntax') {
  if (!condition) throw new Error(message);
}

function binaryLines(bytes) {
  check(bytes instanceof Uint8Array && bytes.length >= 9 && bytes.length <= 32768,
    'Choose a length-prefixed Applesoft BASIC file of at most 32 KiB.');
  const word = at => bytes[at] | bytes[at + 1] << 8;
  check(word(0) === bytes.length - 2, 'BASIC length mismatch');
  let offset = 2, last = -1;
  const lines = [];
  while (offset + 2 <= bytes.length && word(offset)) {
    const number = word(offset + 2);
    const end = bytes.indexOf(0, offset + 4);
    check(end >= 0 && end - offset <= 1024 && word(offset) === 2049 + end - 1 &&
      number > last && number <= 63999, 'Invalid Applesoft line link or number');
    const body = bytes.subarray(offset + 4, end);
    let listing = '', quoted = false, comment = false, literal = false;
    for (const byte of body) {
      if (!quoted && !comment && !literal && byte >= 128) {
        const kw = keywords[byte - 128];
        check(kw, 'Unknown Applesoft token');
        listing += ' ' + kw + ' ';
        comment = kw === 'REM';
        literal = kw === 'DATA';
      } else {
        if (byte === 34) quoted = !quoted;
        if (!quoted && byte === 58) literal = false;
        // Preserve printable text but do not forward terminal controls.
        listing += byte >= 32 && byte < 127 ? String.fromCharCode(byte) : ' ';
      }
    }
    lines.push({number, body, listing});
    last = number;
    offset = end + 1;
  }
  check(lines.length > 0 && offset + 2 <= bytes.length, 'Missing end marker');
  return lines;
}

/** A human-readable listing. Keep the original byte stream for preservation. */
export function detokenize(bytes) {
  return binaryLines(bytes).map(l => l.number + ' ' + l.listing.trimStart()).join('\n');
}

function fields(s) {
  const result = [];
  let start = 0, quote = false;
  for (let i = 0; i <= s.length; i++) {
    if (s[i] === '"') quote = !quote;
    if (i === s.length || (s[i] === ',' && !quote)) {
      result.push(s.slice(start, i).trim().replace(/^"(.*)"$/, '$1'));
      start = i + 1;
    }
  }
  return result;
}

// Parse the original tokens, not the formatted source listing. Colons in
// strings, remarks and unquoted DATA fields require different treatment.
function parse(bytes) {
  const code = [], labels = new Map(), data = [];
  for (const {number,body} of binaryLines(bytes)) {
    const base = code.length;
    labels.set(number, base);
    let part = [], pos = 0;
    const submit = () => {
      if (part.length) code.push({number, part, next: 0});
      part = [];
    };
    while (pos < body.length) {
      const byte = body[pos++];
      if (byte === 0xb2) break; // REM
      if (byte === 0x83) {
        let quote = false, s = '';
        while (pos < body.length && (body[pos] !== 58 || quote)) {
          if (body[pos] === 34) quote = !quote;
          s += String.fromCharCode(body[pos++]);
        }
        data.push(...fields(s));
        continue;
      }
      if (byte >= 128) {
        const op = keywords[byte - 128], pair = part.at(-1) + op;
        if (['<>', '>=', '<=', '=>', '=<', '><'].includes(pair)) {
          part.pop();
          part.push(pair === '=>' ? '>=' : pair === '=<' ? '<=' : pair === '><' ? '<>' : pair);
        } else part.push(op);
      } else if (byte === 58) {
        submit();
      } else if (byte === 34) {
        let s = '"';
        while (pos < body.length && body[pos] !== 34) s += String.fromCharCode(body[pos++]);
        if (pos < body.length) pos++;
        part.push(s);
      } else if (byte > 32) {
        let simple = String.fromCharCode(byte);
        if (/[A-Za-z0-9.]/.test(simple)) {
          const follow = /[A-Za-z]/.test(simple) ? /[A-Za-z0-9]/ : /[0-9.]/;
          while (pos < body.length && follow.test(String.fromCharCode(body[pos]))) {
            simple += String.fromCharCode(body[pos++]);
          }
          if (/[A-Za-z]/.test(simple[0]) && (body[pos] === 36 || body[pos] === 37)) {
            simple += String.fromCharCode(body[pos++]);
          } else if (/^[\d.]/.test(simple) && body[pos] === 69) {
            simple += 'E';pos++;
            if (body[pos] === 0xc8 || body[pos] === 0xc9) simple += keywords[body[pos++]-128];
            while (body[pos] >= 48 && body[pos] <= 57) simple += String.fromCharCode(body[pos++]);
          }
        }
        part.push(simple.toUpperCase());
      }
    }
    submit();
    for (let index = base; index < code.length; index++) code[index].next = code.length;
  }
  return {code, labels, data};
}

const ranks = new Map([
  ['OR',1], ['AND',2], ['=',4], ['<>',4], ['>',4], ['<',4], ['>=',4], ['<=',4],
  ['+',5], ['-',5], ['*',6], ['/',6], ['^',8]
]);
const funcs = new Set('SGN INT ABS SQR RND LOG EXP COS SIN TAN ATN LEN STR$ VAL ASC CHR$ LEFT$ RIGHT$ MID$'.split(' '));
const asNumber = v => {
  check(typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 1.71e38, 'Invalid or overflowing number');
  return v;
};
const safe = v => {
  if (typeof v === 'number') return asNumber(v);
  check(typeof v === 'string' && v.length < 256, 'String too long');
  return v;
};
function binary(op, a, b) {
  check(typeof a === typeof b, 'Type mismatch');
  switch (op) {
    case '=': return +(a === b);
    case '<>': return +(a !== b);
    case '>': return +(a > b);
    case '<': return +(a < b);
    case '>=': return +(a >= b);
    case '<=': return +(a <= b);
    case '+': return safe(a + b);
  }
  asNumber(a); asNumber(b);
  switch (op) {
    case '-': return a - b;
    case '*': return a * b;
    case '/': check(b !== 0, 'Division by zero'); return a / b;
    case '^': return a ** b;
    case 'AND': return +(!!a && !!b);
    case 'OR': return +(!!a || !!b);
    default: throw new Error('Unsupported operator');
  }
}

function format(v) {
  return typeof v === 'string' ? v : String(Number(v.toPrecision(9))).replace(/^(-?)0\./, '$1.');
}

// A stored Applesoft float has 32 significant binary digits. Keeping a
// fractional FOR counter in JS precision can add or lose the last stroke.
function loopNumber(value) {
  const size = Math.abs(asNumber(value));
  if (size < 2 ** -128) return 0;
  if (Number.isInteger(value) && size < 2 ** 32) return value;
  const scale = 2 ** (31 - Math.floor(Math.log2(size)));
  return Math.sign(value) * Math.round(size * scale) / scale;
}

function terminal(columns=40) {
  let x = 0, y = 0, top = 0, bottom = 24, left = 0, width = columns, reverse = false;
  const page = Array.from({length:24}, () => new Uint8Array(columns).fill(32));
  const wipe = (row, at=0) => page[row].fill(32,left+at,left+width);
  function newline() {
    x = 0;
    if (++y >= bottom) {
      for (let j=top; j<bottom-1; ++j) page[j].set(page[j+1].subarray(left,left+width),left);
      y = bottom-1;
      wipe(y);
    }
  }
  function write(raw) {
    for (const c of raw) {
      if (c === '\r' || c === '\n') newline();
      else if (c === '\b') {
        if (x > 0) x--;
        else if (y > top) {y--;x = width-1;}
      } else if (c >= ' ' && c <= '~') {
        page[y][left+x++] = c.charCodeAt(0) + (reverse ? 128 : 0);
        if (x >= width) newline();
      }
    }
  }
  return {
    write, newline,
    inverse(value){ reverse = value; },
    window(first){top = first;bottom = 24;left = x = 0;width = columns;y = 23;},
    margin(at,n){
      switch(at){
        case 32: check(n >= 0 && n < columns);left = n;width = Math.min(width,columns-left);x = Math.min(x,width-1);break;
        case 33: check(n > 0 && n + left <= columns);width = n;x = Math.min(x,width-1);break;
        case 34: check(n >= 0 && n < bottom);top = n;break;
        case 35: check(n > top && n <= 24);bottom = n;break;
        default: throw Error('Invalid text window');
      }
    },
    clear(){x = 0;y = top;for (let i=top;i<bottom;i++) wipe(i);},
    clearLine(){wipe(y,x);},
    clearEnd(){wipe(y,x);for (let i=y+1;i<bottom;i++) wipe(i);},
    horizontal(col){x = Math.max(0,Math.min(width-1,Math.trunc(col) - 1));},
    vertical(line){y = Math.max(0,Math.min(23,Math.trunc(line) - 1));},
    row(){return y;},column(){return x;},
    width(){return width;},
    render(cursor) {
      let text = '', inverse = '';
      for (let i=0;i<24;i++) {
        if (i) {text += '\n';inverse += '0';}
        for (let j=0;j<columns;j++) {
          const cell = page[i][j], caret = cursor && i === y && j === left+x;
          text += caret ? '█' : String.fromCharCode(cell & 127);
          inverse += !caret && cell >= 128 ? '1' : '0';
        }
      }
      return {text,inverse};
    }
  };
}

export function createMachine(bytes, devices) {
  const {code, labels, data} = parse(bytes);
  const mem = new Map(), bounds = new Map(), stack = [];
  const tty = devices.textCard ? devices.textCard(terminal(80),mem,data) : routeOutput(terminal(),devices);
  const graphics = new Graphics(), definitions = new Map();
  let index = 0, dataIndex = 0, tokens = [], pos = 0, waiting = null, typed = '';
  // In a polling lesson suspend before a keyboard read instead of burning
  // CPU while the latch is empty. Keep a pressed key until GET or C010.
  const polled = new Set();
  let idlePoll = false;
  let slow = 1, tone = null;
  let seed = Math.floor(Math.random() * 2147483647) || 1;
  let cells = 0, depth = 0, calls = 0, keyLatch = 0, breakTarget = null;
  const peek = () => tokens[pos];
  const take = () => tokens[pos++];
  const match = t => peek() === t && !!take();
  const requireToken = t => check(match(t));
  const numeric = () => asNumber(expression());
  const count = () => Math.trunc(numeric());
  function address() {
    const n = count();
    check(n >= -32768 && n < 65536, 'Invalid address');
    return n < 0 ? n + 65536 : n;
  }
  const go = line => {
    check(labels.has(line), 'Unknown line ' + line);
    index = labels.get(line);
  };
  const push = frame => { check(stack.length < 256, 'Stack limit exceeded');stack.push(frame); };
  const load = ref => mem.get(ref) ?? (ref.endsWith('$') ? '' : 0);
  function save(ref, val) {
    check(ref.endsWith('$') === (typeof val === 'string'), 'Type mismatch');
    check(mem.has(ref) || mem.size < 16384, 'Variable limit exceeded');
    mem.set(ref, ref.endsWith('%') ? Math.floor(asNumber(val)) : safe(val));
  }
  function args() {
    const values = [];
    do {
      check(values.length < 8);
      values.push(expression());
    } while (match(','));
    requireToken(')');
    return values;
  }
  function array(name, dims) {
    check(!bounds.has(name), 'Array already dimensioned');
    let length = 1;
    for (const dim of dims) {
      check(dim >= 0 && dim < 16384, 'Array dimension exceeds the limit');
      length *= dim + 1;
    }
    cells += length;
    check(cells <= 16384, 'Array limit exceeded');
    bounds.set(name,dims);
  }
  function reference(dim = false) {
    const raw = take();
    check(raw && /^[A-Z][A-Z0-9]*[%$]?$/.test(raw), 'Unsupported statement');
    const type = raw.match(/[%$]$/)?.[0] || '';
    const name = raw.replace(/[%$]$/, '').slice(0,2);
    const base = name + type;
    if (!match('(')) {check(!dim);return base;}
    const subs = args().map(v => Math.trunc(asNumber(v)));
    if (dim) {array(base,subs);return base;}
    if (!bounds.has(base)) array(base,subs.map(() => 10));
    const indices = bounds.get(base);
    check(subs.length === indices.length && subs.every((s,i) => s >= 0 && s <= indices[i]), 'Subscript out of bounds');
    return name + '(' + subs.join(',') + ')' + type;
  }
  function fn(f, values) {
    const [a,b,c] = values;
    switch (f) {
      case 'RND':
        asNumber(a);
        if (a < 0) seed = Math.max(1, Math.floor(-a % 2147483647));
        if (a !== 0) seed = seed * 16807 % 2147483647;
        return seed / 2147483647;
      case 'STR$':return format(asNumber(a));
      case 'CHR$':return String.fromCharCode(Math.trunc(asNumber(a)) & 127);
      case 'LEN': check(typeof a === 'string');return a.length;
      case 'VAL': check(typeof a === 'string');return parseFloat(a) || 0;
      case 'ASC': check(typeof a === 'string' && a.length > 0);return a.charCodeAt(0);
      case 'LEFT$': case 'RIGHT$': case 'MID$': {
        check(typeof a === 'string' && asNumber(b) >= 0);
        const n = Math.trunc(b);
        if (f === 'LEFT$') return a.slice(0,n);
        if (f === 'RIGHT$') return n ? a.slice(-n) : '';
        return a.slice(n-1, c === undefined ? undefined : n-1 + Math.trunc(asNumber(c)));
      }
      default: {
        const maths = {INT:Math.floor, SGN:Math.sign, ABS:Math.abs, SQR:Math.sqrt, LOG:Math.log,
          EXP:Math.exp, SIN:Math.sin, COS:Math.cos, TAN:Math.tan, ATN:Math.atan};
        return maths[f](asNumber(a));
      }
    }
  }
  function symbol() {
    const raw = take();
    check(/^[A-Z][A-Z0-9]*$/.test(raw), 'Expected a numeric name');
    return raw.slice(0,2);
  }
  function userFunction() {
    check(++calls <= 128, 'Function call limit exceeded');
    const def = definitions.get(symbol());
    check(def, 'Undefined function');
    requireToken('(');const arg = numeric();requireToken(')');
    const outer = tokens, next = pos, old = mem.get(def.param);
    save(def.param,arg);
    tokens = def.body;pos = 0;
    const result = numeric();
    check(pos === tokens.length);
    tokens = outer;pos = next;
    if (old === undefined) mem.delete(def.param);
    else mem.set(def.param,old);
    return result;
  }
  function expression(rank=0) {
    check(++depth < 48, 'Expression too deep');
    let v;
    if (match('(')) {v = expression();requireToken(')');}
    else if (match('-')) v = -asNumber(expression(7));
    else if (match('+')) v = expression(7);
    else if (match('NOT')) v = +!asNumber(expression(3));
    else if (match('FN')) v = userFunction();
    else if (match('SCRN(')) {
      const x = count();requireToken(',');v = graphics.scrn(x,count());requireToken(')');
    }
    else if (match('PDL')) {
      requireToken('(');const channel=count();requireToken(')');
      check(devices.paddles&&(channel===0||channel===1),'Paddle unavailable');
      v=devices.paddles.axis(channel);
    }
    else if (match('PEEK')) {
      requireToken('(');const port = address();requireToken(')');
      if(port===37)v=tty.row();
      else if(devices.paddles&&(port===0xc061||port===0xc062))v=devices.paddles.button(port-0xc061)?128:0;
      else{
        check(port === 0xc000 || devices.pollKeys && port === 0xc010, 'Unsupported PEEK');
        v = keyLatch;
      }
    }
    else if (funcs.has(peek())) {const f = take();requireToken('(');v = fn(f,args());}
    else if (peek()?.startsWith('"')) v = take().slice(1);
    else if (/^[.0-9]/.test(peek())) v = Number(take());
    else v = load(reference());
    safe(v);
    while ((ranks.get(peek()) || 0) > rank) {
      const op = take();
      v = safe(binary(op, v, expression(ranks.get(op))));
    }
    depth--;
    return v;
  }
  function print() {
    let skipBreak = false;
    while (pos < tokens.length) {
      skipBreak = true;
      if (match(';')) continue;
      if (match(',')) {
        const n = 16 - tty.column()%16;
        if (tty.column()+n >= tty.width()) tty.newline();
        else tty.write(' '.repeat(n));
        continue;
      }
      if (match('SPC(')) {
        tty.write(' '.repeat(Math.max(0,Math.min(255,count()))));requireToken(')');
      } else if (match('TAB(')) {
        const to = Math.max(0,Math.min(254,count()-1));requireToken(')');
        if (to < tty.column()) tty.newline();
        tty.write(' '.repeat(Math.max(0, to - tty.column())));
      } else tty.write(format(expression()));
      skipBreak = false;
    }
    if (!skipBreak) tty.newline();
  }
  function fromField(ref, entry) {
    if (ref.endsWith('$')) return entry;
    return /^[-+]?(?:\d+\.?\d*|\.\d+)(?:E[-+]?\d+)?$/i.test(entry) ? Number(entry) : NaN;
  }
  function beginInput(key, extended=false) {
    let prompt = extended ? '' : '?';
    if (!key && peek()?.startsWith('"')) {prompt = take().slice(1);requireToken(';');}
    const refs = [];
    do {refs.push(reference());} while (!key && match(','));
    if (!key && tty.reading?.()) {
      for(const ref of refs)save(ref,fromField(ref,tty.readField()));
      return;
    }
    if (!key){keyLatch &= 127;tty.write(prompt)}
    waiting = {refs,key,extended};
    typed = '';
    if (devices.pollKeys && key && keyLatch >= 128) {
      keyLatch &= 127;
      send(String.fromCharCode(keyLatch));
    }
  }
  function send(ch) {
    if (!waiting) return;
    if (waiting.poll) {
      polled.clear();
      if (ch === '\x03' && breakTarget !== null) go(breakTarget);
      else keyLatch = ch.charCodeAt(0) | 128;
      waiting = null;
      return;
    }
    if (waiting.key) {
      const ref = waiting.refs[0];
      const value = fromField(ref,ch);
      if (typeof value === 'number' && !Number.isFinite(value)) return;
      save(ref,value);waiting = null;
      return;
    }
    if (ch === '\b') {
      if (typed) {typed = typed.slice(0,-1);tty.write('\b \b');}
    } else if (ch === '\r') {
      tty.newline();
      const input = waiting.extended ? [typed] : fields(typed);
      typed = '';
      const values = waiting.refs.map((ref,i)=>fromField(ref,input[i] ?? ''));
      if (input.length < values.length || values.some(v=>typeof v === 'number' && !Number.isFinite(v))) {
        tty.write('?REENTER\r?');
        return;
      }
      values.forEach((v,i)=>save(waiting.refs[i],v));
      waiting = null;
    } else if (typed.length < 200) {
      tty.write(ch);typed += ch;
    }
  }
  function step() {
    if (index >= code.length) return;
    calls = 0;
    const line = code[index];
    // Color Demosoft waits for either paddle button before drawing.
    if(devices.paddles&&line.number===900&&!devices.paddles.pending()&&keyLatch<128){
      waiting={key:true,poll:true,number:900};return
    }
    if (!idlePoll && devices.pollKeys && (line.part.includes('PEEK') || line.part[0] === 'WAIT')) {
      if (keyLatch < 128 || polled.has(index)) {waiting = {key:true,poll:true,number:line.number};return;}
      polled.add(index);
    }
    idlePoll=false;
    index++;
    tokens = line.part;pos = 0;
    while (match('IF')) {
      const poll = peek() === 'PEEK';
      if (!numeric()) {index = line.next;return;}
      if (match('THEN')) {
        if (/^\d+$/.test(peek())) {
          // A same-line keyboard poll can sleep until a key arrives. A
          // one-off test during animation keeps running without blocking.
          const checkingKey = poll && tokens[pos-3] === '<' && tokens[pos-2] === '128';
          const target = count();
          if ((checkingKey||devices.paddles&&poll) && target === line.number) waiting = {key:true,poll:true,number:line.number};
          go(target);return;
        }
      } else check(peek() === 'GOTO');
    }
    const op = take();
    switch (op) {
      case 'END':case 'STOP':index = code.length;break;
      case 'NORMAL':case 'INVERSE':case 'FLASH':tty.inverse(op !== 'NORMAL');break;
      case 'SPEED=':slow = 1 + (255 - Math.max(0,Math.min(count(),255)))/52;break;
      case 'LIST': {
        const first = count();requireToken(',');const last = count();
        for (const line of detokenize(bytes).split('\n')) {
          const n = parseInt(line,10);
          if (n >= first && n <= last) {tty.write(line);tty.newline();}
        }
        break;
      }
      case 'HOME':tty.clear();break;
      case 'TEXT':graphics.select(op);tty.window(0);break;
      case 'GR':graphics.select(op);tty.window(20);break;
      case 'HGR':case 'HGR2':graphics.select(op);break;
      case 'COLOR=':case 'HCOLOR=':graphics.setColor(count(),op === 'HCOLOR=');break;
      case 'PLOT': {
        const x = count();requireToken(',');graphics.line(x,count());break;
      }
      case 'HLIN':case 'VLIN': {
        const a = count();requireToken(',');const b = count();requireToken('AT');const at = count();
        if (op === 'HLIN') graphics.line(a,at,b,at);
        else graphics.line(at,a,at,b);
        break;
      }
      case 'HPLOT': {
        let join = match('TO');
        do {
          const x = count();requireToken(',');graphics.hplot(x,count(),join);
          join = true;
        } while (match('TO'));
        break;
      }
      case 'SCALE=':graphics.scale = count();break;
      case 'ROT=':graphics.rotation = count();break;
      case 'DRAW':case 'XDRAW': {
        const n = count();requireToken('AT');const x = count();requireToken(',');
        graphics.shape(n,x,count(),op === 'XDRAW');
        break;
      }
      case 'CALL': {
        // Known screen operations or the isolated tone circuit only.
        const routine = address();
        if ((routine === 770 || routine === 768) && devices.speaker) tone = devices.speaker.play(routine);
        else if (routine === 65152 || routine === 65156) tty.inverse(routine === 65152);
        else if (routine === 64600) tty.clear();
        else if (routine === 64578) tty.clearEnd();
        else if (routine === 64668) tty.clearLine();
        else if (routine === 62454) graphics.fill();
        else {
          check(routine === 63538 && graphics.mode === 'low');
          graphics.low.fill(0);graphics.dirty = true;
        }
        break;
      }
      case 'ONERR':
        // Recognize the break handler used with a keyboard poll. Bounds
        // violations and unsupported operations always remain fatal.
        requireToken('GOTO');breakTarget = count();
        check(labels.has(breakTarget), 'Unknown break handler');
        break;
      case 'WAIT':
        check(devices.pollKeys && address() === 0xc000, 'Unsupported WAIT');
        requireToken(',');check(count() === 128, 'Unsupported keyboard mask');
        break;
      case 'POKE': {
        const at = address();requireToken(',');const value = count();
        // Brian's Theme clears its error flag and touches two switches
        // just before TEXT. These writes never reach any host memory.
        if(devices.brian&&value===0&&[216,0xc056,0xbffc].includes(at))break;
        if (at === 0xc010 || (devices.pollKeys && at === 0xc000)) keyLatch &= 127;
        else if (at >= 32 && at <= 35) tty.margin(at,value);
        else if (!devices.speaker?.write(at,value)) graphics.control(at,value);
        break;
      }
      case 'RUN':
        index = 0;
        // RUN with no argument restarts only the current BASIC program.
        // fall through
      case 'CLEAR':
        mem.clear();bounds.clear();definitions.clear();stack.length = cells = dataIndex = 0;
        break;
      case 'DEF': {
        requireToken('FN');const name = symbol();
        requireToken('(');const param = symbol();requireToken(')');requireToken('=');
        definitions.set(name,{param,body:tokens.slice(pos)});
        pos = tokens.length;
        break;
      }
      case 'HTAB':tty.horizontal(count());break;
      case 'VTAB':tty.vertical(count());break;
      case 'PRINT':print();break;
      case '&': {
        check(devices.textCard,'Unsupported extension');
        const action=take();
        if(action==='EXIT')break;
        check(action==='INPUT'||action==='GET','Unsupported input extension');
        beginInput(action==='GET',true);break;
      }
      case 'INPUT':case 'GET':beginInput(op === 'GET');break;
      case 'DIM':do {reference(true);} while(match(','));break;
      case 'RESTORE':dataIndex = 0;break;
      case 'READ':do {
        const ref = reference();
        check(dataIndex < data.length, 'Out of DATA');
        save(ref,fromField(ref,data[dataIndex++]));
      } while(match(','));break;
      case 'GOTO':case 'GOSUB':case 'ON': {
        let branch = op, selection = 1;
        if (op === 'ON') {selection = count();branch = take();check(['GOTO','GOSUB'].includes(branch));}
        const options = [];
        do {options.push(count());} while(match(','));
        if (selection > 0 && selection <= options.length) {
          if (branch === 'GOSUB') push({kind:'sub', index});
          go(options[selection-1]);
        }
        break;
      }
      case 'POP':
        while (stack.length && stack.at(-1).kind === 'for') stack.pop();
        check(stack.pop()?.kind === 'sub', 'Missing subroutine for POP');
        break;
      case 'RETURN': {
        while (stack.length && stack.at(-1).kind === 'for') stack.pop();
        check(stack.length, 'Return without a matching subroutine');
        index = stack.pop().index;
        break;
      }
      case 'FOR': {
        const ref = reference();
        requireToken('=');
        save(ref,loopNumber(numeric()));
        requireToken('TO');
        const limit = loopNumber(numeric());
        const stride = match('STEP') ? loopNumber(numeric()) : 1;
        for (let i = stack.length-1; i >= 0 && stack[i].kind === 'for'; i--) {
          if (stack[i].ref === ref) {stack.length = i;break;}
        }
        push({kind:'for',ref,limit,stride,index});
        break;
      }
      case 'NEXT':do {
        const ref = pos < tokens.length ? reference() : null;
        if (ref !== null) {
          while (stack.length && stack.at(-1).kind === 'for' && stack.at(-1).ref !== ref) stack.pop();
        }
        const top = stack.at(-1);
        check(top?.kind === 'for', 'NEXT without a matching FOR');
        const v = loopNumber(load(top.ref) + top.stride);
        save(top.ref,v);
        if (top.stride >= 0 ? v <= top.limit : v >= top.limit) {
          index = top.index;
          // Empty FOR/NEXT loops were a common way to leave text on screen.
          if (code[index] === line) return 1;
          return;
        }
        stack.pop();
      } while(match(','));break;
      default: {
        if (op !== 'LET') pos--;
        const ref = reference();
        requireToken('=');
        save(ref,expression());
      }
    }
    check(pos === tokens.length, 'Unexpected BASIC expression');
  }
  return {
    step,send,graphics,flush:tty.flush,
    timerLine:()=>waiting?.poll ? waiting.number : null,
    idleTick(){
      if(!waiting?.poll)return;
      keyLatch &= 127;polled.clear();waiting=null;idlePoll=true;
    },
    // Deliver edits to the real INPUT buffer. Only Return releases the
    // waiting instruction. Replacing a selection uses the same backspace
    // behavior as a physical key, including at a 40-column wrap.
    editLine(value,commit){
      const line=String(value).toUpperCase().split(/[\r\n]/,1)[0].replace(/[^\x20-\x7e]/g,'').slice(0,200);
      let common=0;
      while(common<typed.length&&typed[common]===line[common])common++;
      while(typed.length>common)send('\b');
      for(const c of line.slice(common))send(c);
      if(commit)send('\r')
    },
    tone:()=>tone,takeTone(){const pulse = tone;tone = null;return pulse;},
    pace:()=>slow,
    escape(){keyLatch = 155;},
    enter(){keyLatch = 141;},
    line:()=>waiting?.number??code[index-1]?.number,
    screen:()=>tty.render(!!waiting && !waiting.poll),
    mode:()=>tty.returning() ? 'done' : waiting ? (waiting.key ? 'key' : 'line') : index >= code.length ? 'done' : 'running'
  };
}

/**
 * Run a known program. All interpretation is bounded and cooperative.
 * No ROM, HTML injection, generated code, worker, disk or network interface.
 * Frames contain 24 lines of exactly 40 text cells with line separators.
 */
export function runBasic(bytes,{onScreen,onError,onGraphics,delayScale=1,printer=false,onPrint,onRun,pollKeys=false,pollClock=null,speaker,onTone,onDelay,paddles,brian=false}) {
  let m, timer, ended=false, pumping=false, queue='', remaining=450000, display='';
  let paused=false, speed=1;
  function stop() { ended=true;clearTimeout(timer);queue=''; }
  function finishError(error) {
    stop();
    const n=m?.line();
    onError(String(error.message || error)+(n ? ' at BASIC line '+n : ''));
  }
  function pump() {
    if (ended || paused) return;
    pumping=true;
    try {
      const start=performance.now(), deadline=start+5;
      const g=m.graphics;
      g.cost=0;g.filled=false;
      let steps=0, waits=0;
      while (++steps<1500 && performance.now()<deadline) {
        const status=m.mode();
        if (status==='done') break;
        if (status!=='running') {
          if (!queue) break;
          remaining=450000;
          m.send(queue[0]);queue=queue.slice(1);
        } else {
          check(--remaining>0,'The program took too long without input or a new picture');
          waits+=m.step()||0;
          if (m.tone()) break;
          // Pace actual drawing and empty delay loops independently of the
          // host's CPU. Let text calculations run at the original fast rate.
          if (delayScale > 0 && (waits >= 30*speed ||
              (g.mode !== 'text' && (steps+g.cost)*m.pace() >= 48*speed))) break;
        }
      }
      const status=m.mode();
      if (g.dirty && onGraphics) {
        const frame=g.frame();
        if (frame) remaining=450000;
        if (frame!==undefined) onGraphics(frame);
      }
      if (ended) return;
      const {text,inverse}=m.screen();
      // Report the exact waiting instruction even if consecutive questions
      // have identical text. A program can reuse the same INPUT prompt.
      const line=(status==='key'||status==='line') ? m.line() : undefined;
      const signature=text+inverse+status+(line??'');
      if (signature!==display) {
        display=signature;
        onScreen(text,status,inverse,line);
      }
      if (waits && onDelay) onDelay(waits);
      const pulse=m.takeTone();
      if (pulse && onTone) onTone(pulse,speed);
      if (pulse && paddles) remaining=450000;
      m.flush();
      if (ended || paused || status==='done') return;
      // A timed exercise must observe an empty keyboard too. Let the
      // original BASIC count those reads and decide when time expires.
      if(pollClock&&!queue&&m.timerLine()===pollClock.line){
        timer=setTimeout(()=>{
          if(paused||ended)return;
          if(!queue)m.idleTick();
          pump()
        },Math.max(0,pollClock.ms-(performance.now()-start)));
        return
      }
      if (status==='running' || queue) {
        // A single large vector can exceed the drawing budget. Account for
        // that work and allow some dwell time for whole-screen color fills.
        const drawMs=g.mode==='text' ? 0 : Math.max(16,(steps+g.cost)/(3*speed));
        const ms=Math.max(pulse ? 1000*pulse.seconds/speed : 0,g.filled ? 350 : 0,Math.min(160,drawMs),Math.min(48,waits*1.4/speed));
        timer=setTimeout(pump,Math.max(0,ms*delayScale-(performance.now()-start)));
      }
    } catch (err) {finishError(err);} finally {pumping=false;}
  }
  const task={
    editLine(value,commit=false){
      if(ended||paused||pumping||queue||!m||m.mode()!=='line')return false;
      clearTimeout(timer);remaining=450000;
      m.editLine(value,commit);pump();return true
    },
    send(keys) {
      if (ended || !m || m.mode()==='done') return;
      if (keys === '\x1b' && m.mode()==='running') {m.escape();return;}
      if (paddles&&keys==='\r'&&m.mode()==='running'){m.enter();return}
      queue=(queue+String(keys).slice(0,256).toUpperCase().replace(/\r\n?|\n/g,'\r')
        .replace(/[^\x20-\x7e\r\b\x03\x1b]/g,'')).slice(0,256);
      // Preserve the delay of runs already in progress.
      if (!paused && !pumping && m.mode()!=='running') {clearTimeout(timer);timer=setTimeout(pump,0);}
    },
    paddlePress(){
      if(!paddles||ended||!m||paused||pumping||m.timerLine()!==900)return;
      clearTimeout(timer);remaining=450000;m.idleTick();pump()
    },
    pause() {paused=true;clearTimeout(timer);},
    resume() {
      if (ended || !paused) return;
      paused=false;
      if (!pumping && (m.mode()==='running' || queue || pollClock&&m.timerLine()===pollClock.line)) timer=setTimeout(pump,0);
    },
    setSpeed(rate) {
      if (Number.isFinite(rate)) speed=Math.min(16,Math.max(0.25,rate));
    },
    stop, dispose:stop
  };
  try {m=createMachine(bytes,{printer,onPrint,onRun,pollKeys,speaker,paddles,brian});timer=setTimeout(pump,0);} catch(error){finishError(error);}
  return task;
}
