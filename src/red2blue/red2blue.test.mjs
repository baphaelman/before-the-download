import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import archive from '../../archive/red2blue.json' with { type: 'json' };
import { convert, inspectConversion, maxInput } from './index.js';

const expectedDigest = 'ab860f14250d9c32333325bd0a11a9dbc96bc0436ff9ed01885e90f7d68ef6d0';

test('the ROM-free exhibit contains the July and August 1986 BYTE version', () => {
  const program = Buffer.from(archive.data, 'base64');
  assert.equal(program.length, 562);
  assert.equal(archive.sha256, expectedDigest);
  assert.equal(createHash('sha256').update(program).digest('hex'), expectedDigest);
});

test('the guest prompts for two files and terminates with a DOS EOF', () => {
  const r = inspectConversion(new Uint8Array());
  assert.deepEqual(r.prompts, ['Source Filename:', 'Destination Filename:']);
  assert.deepEqual(r.reads, [0]);
  assert.deepEqual(r.writes, [1]);
  assert.deepEqual(r.output, Uint8Array.of(26));
  assert.equal(r.steps, 678);
});

test('Apple high-bit text, including a high-bit CR, becomes DOS text', () => {
  const input = Uint8Array.from('HELLO\rWORLD', ch => ch.charCodeAt(0) | 0x80);
  const snapshot = input.slice();
  assert.deepEqual(convert(input), new TextEncoder().encode('HELLO\r\nWORLD\x1a'));
  assert.deepEqual(input, snapshot);
});

test('existing newlines and embedded EOF bytes are preserved as data', () => {
  assert.deepEqual(
    convert(Uint8Array.of(0x8d, 10, 0x1a, 0x9a, 0x80, 0x0d, 0x0d)),
    Uint8Array.of(13, 10, 10, 26, 26, 0, 13, 10, 13, 10, 26),
  );
});

test('all possible bytes are checked against the companion instructions', () => {
  const input = Uint8Array.from({ length: 256 }, (_, n) => n);
  const r = inspectConversion(input);
  assert.deepEqual(r.output, Uint8Array.from(Array.from(input, n => n & 127)
    .flatMap(n => n === 13 ? [13, 10] : [n]).concat(26)));
  assert.deepEqual(r.reads, [128, 128, 0]);
  assert.deepEqual(r.writes, [129, 129, 1]);
});

test('an exact block, a partial block and a pair of adjoining returns', () => {
  const input = new Uint8Array(129).fill(0xc1);
  input.set([13, 0x8d], 127);
  const r = inspectConversion(input);
  assert.deepEqual(r.reads, [128, 1]);
  assert.deepEqual(r.writes, [129, 2, 1]);
  assert.deepEqual(r.output.slice(127), Uint8Array.of(13, 10, 13, 10, 26));
});

test('maximum expansion fits inside the simulated buffer and steps are bounded', () => {
  const r = inspectConversion(new Uint8Array(maxInput).fill(0x8d));
  assert.equal(r.output.length, 8193);
  assert.deepEqual(r.output.slice(0, -1), Uint8Array.from({length: 8192}, (_, i) => i % 2 ? 10 : 13));
  assert.equal(r.output.at(-1), 26);
  assert.equal(r.steps, 42406);
  assert.throws(() => convert(new Uint8Array(maxInput+1)), RangeError);
  assert.throws(() => convert('hello'), TypeError);
});
