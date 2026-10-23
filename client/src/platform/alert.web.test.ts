import assert from 'node:assert/strict';
import { it } from 'node:test';
import { Alert } from './alert.web';

it('web confirmation requires an explicit destructive choice and Escape cancels', () => {
  class Element {
    style = {};
    children: Element[] = [];
    textContent = '';
    onclick?: () => void;
    handlers = new Map<string, (event: { preventDefault(): void }) => void>();
    removed = false;
    focused = false;
    setAttribute() {}
    append(...children: Element[]) { this.children.push(...children); }
    addEventListener(name: string, callback: (event: { preventDefault(): void }) => void) { this.handlers.set(name, callback); }
    close() {}
    remove() { this.removed = true; }
    showModal() {}
    focus() { this.focused = true; }
  }
  const original = Object.getOwnPropertyDescriptor(globalThis, 'document');
  const body = new Element();
  const prior = new Element();
  Object.defineProperty(globalThis, 'document', { configurable: true, value: {
    body, activeElement: prior, createElement: () => new Element()
  } });
  let deleted = 0;
  let cancelled = 0;
  const buttons = [{ text: 'Cancel', style: 'cancel' as const, onPress: () => cancelled++ }, { text: 'Delete', style: 'destructive' as const, onPress: () => deleted++ }];
  try {
    Alert.alert('Delete?', '<script>user text</script>', buttons);
    const first = body.children[0]!;
    assert.equal(deleted, 0);
    assert.equal(first.children[1]!.textContent, '<script>user text</script>');
    assert.equal(first.children[2]!.children[0]!.focused, true);
    first.handlers.get('cancel')!({ preventDefault() {} });
    assert.equal(cancelled, 1);
    assert.equal(deleted, 0);
    assert.equal(first.removed, true);
    assert.equal(prior.focused, true);
    Alert.alert('Delete?', '', buttons);
    const second = body.children[1]!;
    second.children[2]!.children[1]!.onclick!();
    assert.equal(deleted, 1);
    assert.equal(second.removed, true);
  } finally {
    if (original) Object.defineProperty(globalThis, 'document', original);
    else Reflect.deleteProperty(globalThis, 'document');
  }
});
