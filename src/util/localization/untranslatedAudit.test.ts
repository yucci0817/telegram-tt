import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import {
  evaluateScan,
  loadAllowlist,
  scanUntranslated,
} from './scanUntranslated';

const REPO_ROOT = path.resolve(__dirname, '..', '..', '..');
const ALLOWLIST_PATH = path.join(__dirname, 'untranslatedAllowlist.json');
const OFFICIAL_PACKS_DIR = process.env.OFFICIAL_PACKS_DIR;

function createFixtureRepo(sampleTsx: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'loc-audit-'));
  const locDir = path.join(dir, 'src', 'assets', 'localization');
  fs.mkdirSync(path.join(locDir, 'bcgram'), { recursive: true });
  fs.mkdirSync(path.join(locDir, 'bcgram-fill'), { recursive: true });
  fs.mkdirSync(path.join(locDir, 'bcgram-old'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'src', 'components'), { recursive: true });

  fs.writeFileSync(path.join(locDir, 'fallback.strings'), '"ExistingKey" = "Hello";\n', 'utf8');
  fs.writeFileSync(path.join(dir, 'src', 'components', 'Sample.tsx'), sampleTsx, 'utf8');
  return dir;
}

describe('untranslated UI and missing-key audit', () => {
  it('includes a valid key-only officialKeyIndex.json', () => {
    const indexPath = path.join(__dirname, 'officialKeyIndex.json');
    expect(fs.existsSync(indexPath)).toBe(true);
    const parsed = JSON.parse(fs.readFileSync(indexPath, 'utf8')) as {
      schemaVersion: number;
      sources: string[];
      common: string[];
      langs: Record<string, string[]>;
      weba?: Record<string, string[]>;
    };
    expect(parsed.schemaVersion).toBe(1);
    expect(parsed.sources).toEqual(['android', 'ios', 'tdesktop', 'macos', 'weba']);
    expect(parsed.common.length).toBeGreaterThan(0);
    expect(Object.keys(parsed.langs).length).toBeGreaterThan(0);
    expect(Object.keys(parsed.weba ?? {}).length).toBeGreaterThan(0);
  });

  it('has code evidence on every hidden/developer allowlist entry', () => {
    const allowlist = loadAllowlist(ALLOWLIST_PATH);
    allowlist.category3_hidden_or_dev.forEach((entry) => {
      expect(entry.evidence, `missing evidence for ${entry.id}`).toBeTruthy();
    });
  });

  it('reports no new hardcoded English strings or missing keys beyond the allowlist', () => {
    const allowlist = loadAllowlist(ALLOWLIST_PATH);
    const result = scanUntranslated({
      repoRoot: REPO_ROOT,
      officialPacksDir: OFFICIAL_PACKS_DIR,
    });
    const evaluation = evaluateScan(result, allowlist);

    expect(evaluation.newHardcoded, 'unexpected hardcoded English UI strings').toEqual([]);
    expect(evaluation.newMissingKeys, 'unexpected missing localization keys').toEqual([]);
  });

  it('fails when a new hardcoded English label is introduced', () => {
    const tmp = createFixtureRepo('export function Sample() { return <button ariaLabel="Untranslated test button" />; }\n');
    try {
      const result = scanUntranslated({ repoRoot: tmp });
      const evaluation = evaluateScan(result, {
        schemaVersion: 1,
        category2_missing_translation: [],
        category3_hidden_or_dev: [],
        category4_non_translatable: [],
      });
      expect(evaluation.newHardcoded.length).toBeGreaterThan(0);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('fails when a localization key is missing or deleted', () => {
    const tmp = createFixtureRepo('export function Sample({ lang }: any) { return <button ariaLabel={lang("DeletedTestKey")} />; }\n');
    try {
      const result = scanUntranslated({ repoRoot: tmp });
      const evaluation = evaluateScan(result, {
        schemaVersion: 1,
        category2_missing_translation: [],
        category3_hidden_or_dev: [],
        category4_non_translatable: [],
      });
      expect(evaluation.newMissingKeys.some((item) => item.key === 'DeletedTestKey')).toBe(true);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});
