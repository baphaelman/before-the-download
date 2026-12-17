// RED2BLUE for the Paper Programs exhibit. This module has one fixed program.
// It never loads executable input. The public API takes the *contents* of the
// source text file only. All addresses are offsets in one simulated segment.
import archive from '../../archive/red2blue.json' with { type: 'json' };

const stamp = 'ab860f14250d9c32333325bd0a11a9dbc96bc0436ff9ed01885e90f7d68ef6d0';
const program = Uint8Array.from(atob(archive.data), c => c.charCodeAt(0));
const [AX, CX, DX, BX, BP, SI, DI] = [0, 1, 2, 3, 5, 6, 7];
const SOURCE = 5, DESTINATION = 6;
export const maxInput = 4096;

function check(condition) {
  if (!condition) throw Error('The archived RED2BLUE program stopped unexpectedly.');
}

export function convert(bytes) {
  return inspectConversion(bytes).output;
}

// The two file prompts are answered with virtual filenames. The original
// 8086 program itself transforms the input and writes the end-of-file byte.
export function inspectConversion(bytes) {
  if (!(bytes instanceof Uint8Array)) throw TypeError('Expected a byte array.');
  if (bytes.length > maxInput) throw RangeError('Try a sample of at most 4,096 bytes.');
  check(program.length === 562 && archive.sha256 === stamp);

  // Only addresses touched by the original are allocated. The stack is
  // separate. x86 COM programs start at offset 0100h in their segment.
  const mem = new Uint8Array(0x431), reg = new Uint16Array(8), stack = [];
  mem.set(program, 0x100);
  let ip = 0x100, zero = false, carry = false;
  const output = [], reads = [], writes = [], prompts = [];
  let cursor = 0, terminal = '', created = false, closed = false;
  const fetch = () => { check(ip >= 0x100 && ip < 0x25c); return mem[ip++]; };
  const word = () => fetch() | (fetch() << 8);
  const relative = () => { const x = fetch(); return x < 128 ? x : x - 256; };
  const byte = code => (reg[code & 3] >>> (code >= 4 ? 8 : 0)) & 255;
  function setByte(code, value) {
    const i = code & 3;
    reg[i] = code < 4 ? (reg[i] & 0xff00) | (value & 255) : (reg[i] & 255) | (value << 8);
  }
  function store(address, value) {
    check(address >= 0x25c && address < mem.length);
    mem[address] = value;
  }
  function storeWord(address, value) {
    store(address, value); store(address + 1, value >>> 8);
  }
  function compare(a, b) { zero = a === b; carry = a < b; }
  function pop() { check(stack.length); return stack.pop(); }
  function filename() {
    const offset = reg[DX], end = mem.indexOf(0, offset);
    check(end > offset && end - offset < 32);
    return String.fromCharCode(...mem.subarray(offset, end));
  }
  function interrupt(vector) {
    const ah = byte(4);
    if (vector === 0x10) { // BIOS text screen
      if (ah === 15) { reg[AX] = 0x5003; setByte(7, 0); }
      else if (ah === 14) terminal += String.fromCharCode(byte(0));
      else check(ah === 2 || ah === 6); // cursor position, clear screen
      return;
    }
    check(vector === 0x21);
    const dx = reg[DX], size = reg[CX];
    carry = false;
    switch (ah) {
      case 0x0a: { // DOS buffered keyboard input
        check(prompts.length < 2);
        const name = prompts.length === 0 ? 'FROM.TXT' : 'TO.TXT';
        check(name.length < mem[dx]);
        prompts.push(terminal.trim()); terminal = '';
        store(dx + 1, name.length);
        for (let j = 0; j < name.length; j++) store(dx + 2 + j, name.charCodeAt(j));
        store(dx + 2 + name.length, 13);
        break;
      }
      case 0x3d: { // DOS open, including a probe for an existing destination
        const name = filename();
        if (name === 'FROM.TXT') reg[AX] = SOURCE;
        else { check(name === 'TO.TXT' && !created); carry = true; reg[AX] = 2; }
        break;
      }
      case 0x3c: // DOS create
        check(filename() === 'TO.TXT' && !created);
        created = true; reg[AX] = DESTINATION; break;
      case 0x3f: { // DOS read into the utility's buffer
        check(reg[BX] === SOURCE && dx === 0x331 && size <= 128);
        const part = bytes.subarray(cursor, cursor + size);
        mem.set(part, dx); cursor += part.length;
        reg[AX] = part.length; reads.push(part.length); break;
      }
      case 0x40: // DOS write from the utility's buffer, including its EOF constant
        check(reg[BX] === DESTINATION && created && !closed);
        check((dx >= 0x331 && dx + size <= mem.length) || (dx === 0x2ac && size === 1));
        check(output.length + size <= bytes.length * 2 + 1);
        output.push(...mem.subarray(dx, dx + size));
        reg[AX] = size; writes.push(size); break;
      case 0x3e: // DOS close
        check(created && reg[BX] === DESTINATION);
        closed = true; reg[AX] = 0; break;
      default: check(false);
    }
  }

  // Decode only the instruction forms used on the normal two-file path.
  // Only ZF and CF are read by the conditional branches in this program.
  for (let steps = 1; steps <= 100000; steps++) {
    check(stack.length <= 24);
    const op = fetch();
    if (op >= 0xb0 && op <= 0xb7) { setByte(op & 7, fetch()); continue; }
    if (op >= 0xb8 && op <= 0xbf) { reg[op & 7] = word(); continue; }
    switch (op) {
      case 0xe8: { const delta = word(); stack.push(ip); ip = (ip + delta) & 0xffff; break; }
      case 0xc3: ip = pop(); break;
      case 0x50: case 0x55: case 0x57: stack.push(reg[op & 7]); break;
      case 0x59: case 0x5d: reg[op & 7] = pop(); break;
      case 0x45: zero = ++reg[BP] === 0; break;
      case 0x4e: case 0x4f: zero = --reg[op & 7] === 0; break;
      case 0x8a: {
        const form = fetch();
        if (form === 0x3e) setByte(7, mem[word()]);
        else if (form === 0x46) setByte(0, mem[reg[BP] + relative()]);
        else if (form === 0x84) setByte(0, mem[reg[SI] + word()]);
        else check(false);
        break;
      }
      case 0x88: {
        const form = fetch();
        if (form === 0x05) store(reg[DI], byte(0));
        else if (form === 0x3e) store(word(), byte(7));
        else if (form === 0x62) store(reg[BP] + reg[SI] + relative(), byte(4));
        else check(false);
        break;
      }
      case 0x8b: {
        const form = fetch();
        if (form === 0x1e) { const a = word(); reg[BX] = mem[a] | (mem[a+1] << 8); }
        else { check([0xc8, 0xf1, 0xd7, 0xea, 0xf0].includes(form)); reg[(form >> 3) & 7] = reg[form & 7]; }
        break;
      }
      case 0xa3: storeWord(word(), reg[AX]); break;
      case 0xc7: check(fetch() === 5); storeWord(reg[DI], word()); break;
      case 0x2b: check(fetch() === 0xcf); compare(reg[CX], reg[DI]); reg[CX] -= reg[DI]; break;
      case 0x33: check(fetch() === 0xc9); reg[CX] = 0; carry = false; zero = true; break;
      case 0x32: check(fetch() === 0xe4); setByte(4, 0); carry = false; zero = true; break;
      case 0x0a: case 0x0b:
        check(fetch() === 0xc0); zero = (op === 0x0a ? byte(0) : reg[AX]) === 0; carry = false; break;
      case 0x24: setByte(0, byte(0) & fetch()); zero = byte(0) === 0; carry = false; break;
      case 0x3c: compare(byte(0), fetch()); break;
      case 0x3a: check(fetch() === 0xc4); compare(byte(0), byte(4)); break;
      case 0x81: check(fetch() === 0xf9); compare(reg[CX], word()); break;
      case 0xe2: {
        const delta = relative();
        reg[CX]--; if (reg[CX] !== 0) ip += delta; break;
      }
      case 0x72: case 0x73: case 0x74: case 0x75: case 0xeb: {
        const delta = relative();
        if (op === 0xeb || (op === 0x72 && carry) || (op === 0x73 && !carry) ||
            (op === 0x74 && zero) || (op === 0x75 && !zero)) ip += delta;
        break;
      }
      case 0xcd: {
        const vector = fetch();
        if (vector === 0x20) {
          check(closed && cursor === bytes.length && !stack.length);
          return {output: Uint8Array.from(output), steps, reads, writes, prompts};
        }
        interrupt(vector); break;
      }
      default: check(false);
    }
  }
  throw Error('RED2BLUE exceeded the instruction budget.');
}
