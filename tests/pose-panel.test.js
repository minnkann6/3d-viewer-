import assert from 'node:assert/strict';
import test from 'node:test';

class FakeElement {
  constructor(tag) {
    this.tagName = tag.toUpperCase();
    this.children = [];
    this.className = '';
    this.textContent = '';
    this.attributes = {};
    this.listeners = {};
    this.hidden = false;
    this.disabled = false;
    this.value = '';
    this.checked = false;
    this.options = [];
    this.classList = {
      _set: new Set(),
      add: (...names) => names.forEach(name => this.classList._set.add(name)),
      remove: (...names) => names.forEach(name => this.classList._set.delete(name)),
      toggle: (name, force) => {
        if (force === undefined) {
          if (this.classList._set.has(name)) this.classList._set.delete(name);
          else this.classList._set.add(name);
        } else if (force) this.classList._set.add(name);
        else this.classList._set.delete(name);
      }
    };
  }
  append(...nodes) { this.children.push(...nodes); }
  appendChild(node) { this.children.push(node); return node; }
  replaceChildren(...nodes) { this.children = [...nodes]; this.options = []; }
  setAttribute(name, value) { this.attributes[name] = String(value); }
  addEventListener(type, handler) { (this.listeners[type] ||= []).push(handler); }
  add(option) { this.options.push(option); this.children.push(option); }
}

function findByClass(node, className, found = []) {
  if (node && typeof node === 'object') {
    if (String(node.className || '').split(/\s+/).includes(className)) found.push(node);
    for (const child of node.children || []) findByClass(child, className, found);
  }
  return found;
}

test('createPosePanel returns callable setSpringCounts and aligns toggle rows label-first', async () => {
  const prevDocument = globalThis.document;
  const prevOption = globalThis.Option;
  globalThis.document = {
    createElement: tag => new FakeElement(tag),
    createTextNode: text => ({ textContent: text })
  };
  globalThis.Option = class FakeOption {
    constructor(text, value) { this.text = text; this.value = value; }
  };
  try {
    const { createPosePanel } = await import('../src/ui/pose-panel.js');
    const container = new FakeElement('div');
    const panel = createPosePanel(container, {
      onPreset() {},
      onTransform() {},
      onBoneSelect() {},
      onBoneRotation() {},
      onResetBone() {},
      onResetAll() {},
      onMirror() {},
      onCopyPose() {},
      onPhysicsChange() {},
      onPhysicsReset() {},
      onGizmoToggle() {},
      onGizmoMode() {}
    });
    assert.equal(typeof panel.setSpringCounts, 'function');
    panel.setSpringCounts({ hair: 4, skirt: 2, chest: 0, other: 1 });
    const [springCountEl] = findByClass(container, 'spring-count');
    assert.equal(springCountEl.textContent, '髪 4 / 裾 2 / その他 1');
    panel.setSpringCounts({});
    assert.equal(springCountEl.textContent, '揺れボーン未検出');

    const toggleRows = findByClass(container, 'toggle-row');
    assert.ok(toggleRows.length >= 6);
    for (const row of toggleRows) {
      assert.equal(row.children[0].tagName, 'SPAN');
      assert.equal(row.children[1].tagName, 'INPUT');
    }
  } finally {
    globalThis.document = prevDocument;
    globalThis.Option = prevOption;
  }
});
