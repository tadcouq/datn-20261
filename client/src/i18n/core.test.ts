import assert from 'node:assert/strict';
import { it } from 'node:test';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import ts from 'typescript';
import english from './en.json';
import { getLocale, resolveLanguage, setLanguageValue, t } from './core';

it('switches language and date locale, retaining source text for unknown messages', () => {
  try {
    setLanguageValue('en');
    assert.equal(t('Cài đặt'), 'Settings');
    assert.equal(getLocale(), 'en-US');
    assert.equal(t('not in catalog'), 'not in catalog');
    assert.equal(t('Ảnh đã được gửi vào {0}.', { 0: 'My $& class {1}' }), 'The photo was sent to My $& class {1}.');
    setLanguageValue('vi');
    assert.equal(t('Cài đặt'), 'Cài đặt');
    assert.equal(getLocale(), 'vi-VN');
    assert.equal(resolveLanguage('unsupported'), 'vi');
  } finally { setLanguageValue('vi'); }
});
it('preserves every interpolation placeholder in the English catalog', () => {
  const placeholders = (value: string) => [...value.matchAll(/\{\w+\}/g)].map((match) => match[0]).sort();
  for (const [source, target] of Object.entries(english)) {
    assert.ok(target.trim().length > 0, source);
    assert.deepEqual(placeholders(target), placeholders(source), source);
  }
});
it('provides English translations for all literal message keys used by the app', () => {
  const root = fileURLToPath(new URL('../../', import.meta.url));
  const catalog = english as Record<string, string>;
  function walk(directory: string) {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const file = join(directory, entry.name);
      if (entry.isDirectory()) { walk(file); continue; }
      if (!/\.tsx?$/.test(file) || file.endsWith('.test.ts')) continue;
      const sf = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
      function visit(node: ts.Node) {
        if (ts.isCallExpression(node) && node.expression.getText(sf) === 't' && node.arguments[0] && ts.isStringLiteralLike(node.arguments[0])) {
          assert.ok(Object.hasOwn(catalog, node.arguments[0].text), `${file}: missing ${node.arguments[0].text}`);
        }
        ts.forEachChild(node, visit);
      }
      visit(sf);
    }
  }
  walk(join(root, 'app'));
  walk(join(root, 'src'));
});
