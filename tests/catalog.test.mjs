import { test } from 'node:test';
import assert from 'node:assert/strict';
import { auditCatalog, checkRecords } from '../tools/check-catalog.mjs';

const lead = {
  id: 'new-find',
  title: 'New find',
  platform: 'Apple II',
  category: 'Other',
  source: 'Example magazine, July 1986, printed page 40',
  url: 'https://example.org/issues/1986-07',
  description: 'Another printing mentioned in a reader letter.',
  status: 'wait',
  permission: 'catalog'
};
const assess = fields => checkRecords([['new-find.json', { ...lead, ...fields }]]);
test('catalog and archive agree', () => {
  const result = auditCatalog();
  assert.deepEqual(result.errors, []);
  assert.ok(result.count > 0);
});
test('a source reference alone is enough for a lead', () => {
  assert.deepEqual(assess({}), []);
  assert.deepEqual(assess({ programHashes: [] }), []);
  assert.ok(assess({ diskMatch: true }).length);
  assert.ok(assess({ data: 'unapproved payload' }).length);
});
test('a new record must match its file name, and other editions can use the same title', () => {
  assert.ok(assess({ id: 'other-edition' }).length);
  const a = ['new-find.json', lead], b = ['newer-edition.json', { ...lead, id: 'newer-edition' }];
  assert.deepEqual(checkRecords([a,b]), []);
  assert.ok(checkRecords([a,a]).some(s => s.includes('Duplicate id')));
});
test('the order of components does not hide an identical edition', () => {
  const hashes = ['f'.repeat(64), 'a'.repeat(64)];
  const errors = checkRecords([
    ['new-find.json', { ...lead, programHashes: hashes }],
    ['other.json', { ...lead, id: 'other', programHashes: [...hashes].reverse() }]
  ]);
  assert.ok(errors.some(s => s.includes('Identical file set')));
  assert.ok(assess({ programHashes: ['not a digest'] }).length);
  assert.ok(assess({ programHashes: hashes, edition: 'e'.repeat(64) }).length);
});
test('public sources have usable HTTPS links and no credentials', () => {
  for (const url of ['file:///private/paper.pdf','javascript:alert(1)','https://name:secret@example.org','https://127.0.0.1']) {
    assert.ok(assess({ url }).length);
  }
});
test('claims about testing and permission need evidence', () => {
  const programHashes = ['c'.repeat(64)];
  assert.ok(assess({ permission: 'public-domain' }).length);
  assert.ok(assess({ programHashes, status: 'tested' }).length);
  const example = { status: 'archive', permission:'redistributable', trial: 'Compared both printings.', programHashes };
  assert.ok(assess(example).length);
  assert.deepEqual(assess({ ...example, notice: 'Example notice', evidence: lead.url }), []);
});
test('page highlights fit the original image', () => {
  const page = { publication: lead.source, area:[[0, .2, .4, .8]], page:2, link:lead.url, caption:'Left side' };
  assert.deepEqual(assess({ pageRefs: [page], barcodeCount:1 }), []);
  assert.ok(assess({ pageRefs: [page], barcodeCount:3 }).length);
  assert.ok(assess({ pageRefs: [{ ...page, image: 'unapproved scan' }] }).length);
  assert.ok(assess({ pageRefs: [{...page,area:[[0, .3, .4, .8]]}] }).length);
});
