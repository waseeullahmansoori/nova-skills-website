#!/usr/bin/env node
/**
 * Static guard for the homepage counselling form handler (Phase 06.6, NEW-P066-01).
 * A Phase 06.6 edit referenced the optional note before declaring it, so every valid
 * submission threw a ReferenceError before submitNovaForm ran and no lead was sent.
 * This check runs the handler's body in a sandbox with a fake DOM and asserts that a
 * valid Full Name + Mobile submission reaches submitNovaForm exactly once.
 */
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const vm = require('vm');

const src = fs.readFileSync(path.join(__dirname, '..', 'main.js'), 'utf8').replace(/\r\n/g, '\n');
const start = src.indexOf("const form = document.getElementById('counselling-form');");
assert(start > -1, 'counselling form handler found in main.js');
const fnStart = src.lastIndexOf('function ', start);
const end = src.indexOf('\nfunction showFormError', start);
assert(end > start, 'handler ends before showFormError');
const handlerSrc = src.slice(fnStart, end);
const fnName = (handlerSrc.match(/^function (\w+)/) || [])[1];
assert(fnName, 'handler function name');

let submitted = [];
let listener = null;
const fields = {
  'full-name': { value: 'Test Student', getAttribute() { return null; }, setAttribute() {}, removeAttribute() {}, closest() { return null; }, parentNode: { appendChild() {} }, addEventListener() {} },
  'phone': { value: '9876543210', getAttribute() { return null; }, setAttribute() {}, removeAttribute() {}, closest() { return null; }, parentNode: { appendChild() {} }, addEventListener() {} },
  'email': { value: '', getAttribute() { return null; }, setAttribute() {}, removeAttribute() {}, closest() { return null; }, parentNode: { appendChild() {} }, addEventListener() {} },
  'course-interest': { value: '', selectedIndex: 0, options: [{ text: 'Not Sure Yet — Help Me Choose' }] },
  'message': { value: 'Sandbox note' },
  'counselling-form': { addEventListener(type, fn) { if (type === 'submit') listener = fn; }, querySelector(sel) { return sel === '#counselling-submit' ? { disabled: false } : null; }, querySelectorAll() { return []; } },
};
const sandbox = {
  document: { getElementById: id => fields[id] || null, createElement: () => ({ setAttribute() {}, style: {} }) },
  window: {},
  console,
  submitNovaForm: async (opts) => { submitted.push(opts); return true; },
  showFormError: (id, msg) => { throw new Error('unexpected validation error on ' + id + ': ' + msg); },
  clearFormError: () => {},
};
sandbox.window = sandbox;
vm.createContext(sandbox);
vm.runInContext(handlerSrc + '\n' + fnName + '();', sandbox, { filename: 'main.js#' + fnName });
assert(typeof listener === 'function', 'submit listener registered');

(async () => {
  await listener({ preventDefault() {} });
  assert.strictEqual(submitted.length, 1, 'a valid Full Name + Mobile submission calls submitNovaForm exactly once');
  const d = submitted[0].data;
  assert.strictEqual(d.name, 'Test Student');
  assert.strictEqual(d.mobile, '9876543210');
  assert(/Not Sure/.test(d.course), 'empty course selection maps to "Not Sure — Help Me Choose"');
  assert(/Note: Sandbox note/.test(d.message), 'optional note is appended to the lead message');
  assert(!Object.keys(d).some(k => /^(ip|publicIP|public_ip)$/i.test(k)), 'no IP field in the homepage lead data');
  console.log('✅ homepage counselling form handler: valid submission reaches submitNovaForm once, note appended, no IP field');
})().catch(e => { console.error('❌ ' + e.message); process.exit(1); });
