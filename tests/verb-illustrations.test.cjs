const test = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');

const root = join(__dirname, '..', 'verb');
const source = readFileSync(join(root, 'cards.js'), 'utf8');
const { cards, artPath } = vm.runInNewContext(source + ';({cards: VERBS, artPath: cardIllustrationPath})');

test('each of the 64 verbs has a different illustration file and image', () => {
  const paths = cards.map(artPath);
  assert.equal(paths.length, 64);
  assert.equal(new Set(paths).size, 64);
  const hashes = paths.map(path => createHash('sha256').update(readFileSync(join(root, path))).digest('hex'));
  assert.equal(new Set(hashes).size, 64);
});

test('personal cards keep their chosen theme illustration', () => {
  for (const theme of new Set(cards.map(card => card.art))) {
    const path = artPath({ id: '65', art: theme });
    assert.equal(path, 'assets/' + theme + '.png');
    assert.ok(readFileSync(join(root, path)).length > 0);
  }
});

test('each collection card has its own statement and separate reflection questions', () => {
  assert.equal(new Set(cards.map(card => card.description)).size, cards.length);
  for (const card of cards) {
    assert.ok(card.description.endsWith('.'));
    assert.ok(card.question.endsWith('?') && card.action.endsWith('?'));
  }
});
