'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const appPath = path.resolve(__dirname, '../oneword/app.js');
const source = fs.readFileSync(appPath, 'utf8');
const declaration = source.match(/^function directRecordBody[^\n]*$/m)?.[0];
assert.ok(declaration, 'app.js must expose the pure directRecordBody helper');
const directRecordBody = vm.runInNewContext(`${declaration}\n;directRecordBody`);
const plain = value => JSON.parse(JSON.stringify(value));

const existingRecord = () => ({
  year: 2026,
  word: {ko: '돌아봄', en: 'reflection', meaning: '내가 지나온 길을 살피는 마음', source: 'custom'},
  reason: '한 해 동안 선택한 일들을 기억하려고',
  action: '미뤄 두었던 대화를 시작했다.',
  reflection: '나만 볼 수 있는 지난 한 해의 기록',
  isShared: false,
});

test('word-only save preserves existing details and private visibility', () => {
  const original = existingRecord();
  const result = plain(directRecordBody(original, '  돌아봄  ', false));
  assert.equal(result.word.ko, '돌아봄');
  assert.equal(result.word.en, original.word.en);
  assert.equal(result.word.meaning, original.word.meaning);
  assert.equal(result.word.source, 'custom');
  assert.equal(result.reason, original.reason);
  assert.equal(result.action, original.action);
  assert.equal(result.reflection, original.reflection);
  assert.equal(result.isShared, false, 'false must never fall back to the public default');
});

test('new word records supply blank optional fields and explicit sharing', () => {
  const result = plain(directRecordBody(undefined, '  희망  ', true));
  assert.equal(result.word.ko, '희망');
  assert.equal(result.word.en, '');
  assert.equal(result.word.meaning, '');
  assert.equal(result.reason, '');
  assert.equal(result.action, '');
  assert.equal(result.reflection, '');
  assert.equal(result.isShared, true);
  assert.equal(typeof result.isShared, 'boolean');
});

test('explicit private setting is supported for a new record', () => {
  const result = plain(directRecordBody(undefined, '평온', false));
  assert.equal(result.word.ko, '평온');
  assert.equal(result.isShared, false);
});

test('updating the quick word does not mutate either year or its nested word', () => {
  const past = existingRecord();
  const future = {
    year: 2027,
    word: {ko: '연결', en: '絆 · lien', meaning: '함께 살아가는 마음', source: 'custom'},
    reason: '사람들과 마음을 나누고 싶어서',
    action: '매주 한 사람에게 안부를 전하기',
    reflection: '새해의 개인적인 생각',
    isShared: true,
  };
  const state = {2026: past, 2027: future};
  const snapshot = plain(state);
  Object.freeze(past.word);
  Object.freeze(past);
  Object.freeze(future.word);
  Object.freeze(future);
  const nextPast = directRecordBody(past, ' 기억 ', false);
  const nextFuture = directRecordBody(future, ' 함께 ', true);
  assert.equal(nextPast.word.ko, '기억');
  assert.equal(nextFuture.word.ko, '함께');
  assert.notStrictEqual(nextPast, past);
  assert.notStrictEqual(nextPast.word, past.word);
  assert.notStrictEqual(nextFuture.word, future.word);
  assert.equal(nextPast.reflection, past.reflection);
  assert.equal(nextFuture.reflection, future.reflection);
  assert.equal(nextFuture.word.en, '絆 · lien');
  assert.deepEqual(plain(state), snapshot);
});

test('an explicit sharing update is respected while other details survive', () => {
  const original = existingRecord();
  const result = plain(directRecordBody(original, original.word.ko, true));
  assert.equal(result.isShared, true);
  assert.equal(result.word.meaning, original.word.meaning);
  assert.equal(result.reflection, original.reflection);
  assert.equal(original.isShared, false);
});

function deferred() {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return {promise, resolve, reject};
}

function directSaveHarness({refreshFails = false} = {}) {
  const saving = deferred();
  const refreshing = deferred();
  const word = {value: ' 배움 ', disabled: false, focus() {}};
  const share = {checked: false, disabled: false};
  const status = {textContent: ''};
  const submits = [{disabled: false}, {disabled: false}];
  const inputs = [word, share];
  const form = {
    elements: {word},
    querySelector(selector) {
      if (selector.includes('direct-share')) return share;
      if (selector.includes('direct-status')) return status;
      return undefined;
    },
    querySelectorAll(selector) {
      if (selector.includes('input')) return inputs;
      if (selector.includes('button')) return submits.slice(0, 1);
      return [];
    },
  };
  const sandbox = {
    directDrafts: {},
    directSavingYear: null,
    saveBusy: false,
    hasProfile: () => true,
    setYear() {},
    entry: () => ({reflection: ''}),
    directRecordBody,
    api: () => saving.promise,
    loadMine: async () => {
      await refreshing.promise;
      if (refreshFails) throw new Error('refresh unavailable');
    },
    renderSaved() {},
    toast() {},
    $: () => ({textContent: ''}),
    document: {
      querySelectorAll(selector) {
        if (selector.includes('input')) return inputs;
        if (selector.includes('button')) return submits;
        return [];
      },
      querySelector(selector) {
        if (selector.includes('direct-status')) return status;
        if (selector.includes('direct-word')) return word;
        if (selector.includes('direct-share')) return share;
        return undefined;
      },
    },
  };
  vm.createContext(sandbox);
  const saveDeclaration = source.match(/^async function saveDirect[^\n]*$/m)?.[0];
  assert.ok(saveDeclaration, 'app.js must include the direct-save handler');
  vm.runInContext(saveDeclaration, sandbox);
  return {sandbox, form, word, share, status, submits, saving, refreshing};
}

test('a pending save locks its inputs, keeps the other year draft, and waits for refresh', async () => {
  const h = directSaveHarness();
  const pending = h.sandbox.saveDirect(2026, h.form);
  assert.equal(h.word.disabled, true, 'prevent newer same-year edits being lost during a slow save');
  assert.equal(h.share.disabled, true, 'sharing is part of the submitted snapshot');
  assert.ok(h.submits.every(button => button.disabled));
  // The user may continue composing the other year while the first saves.
  h.sandbox.directDrafts[2027] = {ko: '다음 해의 새 초안', isShared: true};
  h.saving.resolve({});
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(h.sandbox.directDrafts[2026].ko, '배움', 'keep submitted draft until refresh succeeds');
  h.refreshing.resolve();
  await pending;
  assert.equal(h.sandbox.directDrafts[2026], undefined);
  assert.equal(h.sandbox.directDrafts[2027].ko, '다음 해의 새 초안');
  assert.equal(h.sandbox.directDrafts[2027].isShared, true);
  assert.equal(h.sandbox.saveBusy, false);
  assert.equal(h.sandbox.directSavingYear, null);
});

test('refresh failure retains the submitted draft and unlocks retry controls', async () => {
  const h = directSaveHarness({refreshFails: true});
  const pending = h.sandbox.saveDirect(2026, h.form);
  h.sandbox.directDrafts[2027] = {ko: '용기', isShared: true};
  h.saving.resolve({});
  h.refreshing.resolve();
  await pending;
  assert.equal(h.sandbox.directDrafts[2026].ko, '배움');
  assert.equal(h.sandbox.directDrafts[2026].isShared, false);
  assert.equal(h.sandbox.directDrafts[2027].ko, '용기');
  assert.equal(h.word.disabled, false);
  assert.equal(h.share.disabled, false);
  assert.ok(h.submits.every(button => !button.disabled));
  assert.match(h.status.textContent, /refresh unavailable/);
  assert.equal(h.sandbox.saveBusy, false);
  assert.equal(h.sandbox.directSavingYear, null);
});
