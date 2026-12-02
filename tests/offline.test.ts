import { readFileSync } from 'fs';
import { expect, test } from 'vitest';

// a host that sends "Vary: Origin" made every lookup in the offline copy miss, and the
// page came up blank offline: the service worker must look files up ignoring Vary
test('the service worker ignores Vary when it looks in its offline copy', () => {
  const sw = readFileSync('src/sw-template.js', 'utf8');
  const lookups = sw.match(/caches\s*\.match\([^)]*\)/g) ?? [];
  const multiline = sw.match(/\.match\(req,\s*\{[^}]*\}\)/g) ?? [];
  expect(lookups.length + multiline.length).toBeGreaterThan(0);
  for (const m of sw.match(/\.match\(req[^)]*\)/g) ?? []) expect(m).toMatch(/ignoreVary:\s*true/);
});
