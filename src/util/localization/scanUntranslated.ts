import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

export const LANGS_26 = [
  'en', 'bn', 'hi', 'id', 'ja', 'kk', 'km', 'ko', 'ky', 'lo', 'mn', 'ms', 'my',
  'ne', 'pt', 'ru', 'si', 'ta', 'tet', 'th', 'tl', 'ur', 'uz', 'vi', 'zh-hans', 'zh-hant',
] as const;

export const SHIPPED_18 = [
  'bn', 'hi', 'ja', 'km', 'ky', 'lo', 'mn', 'my', 'ne',
  'pt', 'si', 'ta', 'tet', 'th', 'tl', 'ur', 'uz', 'vi',
] as const;

export const FILL_7 = ['id', 'kk', 'ko', 'ms', 'ru', 'zh-hans', 'zh-hant'] as const;

export const LANGS_25 = LANGS_26.filter((code) => code !== 'en');

const PLURAL_SUFFIXES = [
  '_zero', '_one', '_two', '_few', '_many', '_other',
  '_any', '_0', '_1', '_2', '_3_10',
  '#zero', '#one', '#two', '#few', '#many', '#other',
];
const SKIP_DIRS = new Set(['node_modules', '__fixtures__', '__mocks__', '__tests__', 'dist', 'build']);
// Dev/test screens are not shipped to end users
const SKIP_REL_PREFIXES = ['src/components/test/'];
const SKIP_FILE_RE = /(\.test|\.spec|\.d)\.(ts|tsx)$/;

const UI_ATTRS = new Set(['ariaLabel', 'aria-label', 'title', 'placeholder', 'label', 'alt']);
const LANG_PROP_NAMES = new Set(['ariaLabelLang', 'titleLang', 'placeholderLang', 'labelLang', 'altLang']);
const DIALOG_CALLS = new Set(['showNotification', 'confirmDialog', 'showDialog', 'openDialog']);
const DIALOG_PROPS = new Set(['message', 'title', 'text', 'confirmLabel', 'description', 'header']);

const BRAND_EXACT = new Set([
  'Telegram', 'Telegram Premium', 'Telegram Stars', 'Telegram Passport',
  'Telegram Desktop', 'Telegram Web', 'Telegram Web A', 'Telegram Web K',
  'Telegram Bot', 'Telegram API', 'Telegram Business', 'Telegram Ads',
  'Fragment', 'TON', 'Toncoin', 'QR', 'URL', 'URI', 'ID', 'IP', 'TCP', 'UDP',
  'HTTP', 'HTTPS', 'WebSocket', 'WebRTC', 'SSL', 'TLS', 'HEX', 'RGB', 'RGBA',
  'HSL', 'HSV', 'CMYK', 'PNG', 'JPG', 'JPEG', 'GIF', 'WEBP', 'SVG', 'MP4',
  'MP3', 'OGG', 'WEBM', 'PDF', 'ZIP', 'JSON', 'XML', 'HTML', 'CSS', 'JS', 'TS',
  'API', 'SDK', 'FAQ', 'SMS', 'OTP', '2FA', 'PIN', 'BIC', 'IBAN', 'CVV', 'CVC',
  'FPS', 'HD', '4K', 'SD', 'UI', 'UX', 'OS', 'iOS', 'Android', 'macOS',
  'Windows', 'Linux', 'Chrome', 'Firefox', 'Safari', 'Edge', 'Opera',
  'Emoji', 'GIFs', 'Stickers', 'Markdown', 'LaTeX', 'HTML5', 'UTF-8',
  'OK', 'N/A', 'AM', 'PM', 'UTC', 'GMT', 'KB', 'MB', 'GB', 'TB', 'B',
  'px', 'ms', 'sec', 'min', 'hr', 'dpi', 'Hz', 'kHz', 'kbps', 'Mbps', 'Gbps',
]);

const ENGLISH_WORD_RE = /[A-Za-z]{2,}/;
const NON_UI_RE = /^(https?:\/\/|mailto:|tg:\/\/|data:|blob:|\/|\\|\.\/|\.\.\/|#[0-9a-fA-F]{3,8}$|[a-z0-9-]+(\.[a-z0-9-]+)+\/\S*$|[a-z]+\/[a-z0-9.+-]+$|[\d\s.,:;!?+\-*/=%()[\]{}<>@#$^&|~`"'\\_]+$|[a-z][a-z0-9_]*(-[a-z0-9_]+)+$|[a-z][a-zA-Z0-9]*\.[a-zA-Z0-9._-]+$|[A-Z][A-Z0-9_]{2,}$|[a-z]+_[a-z0-9_]+$)/;

export type DictKind = 'new' | 'old';

export interface HardcodedFinding {
  id: string;
  kind: 'hardcoded';
  detail: string;
  file: string;
  line: number;
  text: string;
  occurrences?: number;
}

export interface MissingKeyFinding {
  id: string;
  kind: 'missing_key';
  dict: DictKind;
  detail: string;
  file: string;
  line: number;
  key: string;
  english: string;
  missingLanguages: string[];
  officialLanguages: string[];
}

export type ScanFinding = HardcodedFinding | MissingKeyFinding;

export interface AllowlistEntry {
  id: string;
  kind: 'hardcoded' | 'missing_key';
  dict?: DictKind;
  category: 2 | 3 | 4;
  file: string;
  line: number;
  textOrKey: string;
  reason: string;
  evidence?: string;
}

export interface AllowlistFile {
  schemaVersion: number;
  description?: string;
  category2_missing_translation: AllowlistEntry[];
  category3_hidden_or_dev: AllowlistEntry[];
  category4_non_translatable: AllowlistEntry[];
}

export interface OfficialKeyIndexFile {
  schemaVersion: number;
  sources: string[];
  common: string[];
  langs: Record<string, string[]>;
  weba?: Record<string, string[]>;
}

export interface LocalizationPacks {
  fallbackRaw: Record<string, string>;
  fallbackKeys: Set<string>;
  bcgramKeys: Record<string, Set<string>>;
  fillKeys: Record<string, Set<string>>;
  oldKeys: Record<string, Set<string>>;
  officialWebaKeys: Record<string, Set<string>>;
  officialKeyIndex: Record<string, Set<string>>;
}

export interface ScanOptions {
  repoRoot: string;
  srcDir?: string;
  officialPacksDir?: string;
}

export interface ScanResult {
  filesScanned: number;
  hardcoded: HardcodedFinding[];
  missingKeys: MissingKeyFinding[];
}

export interface EvaluationResult {
  newHardcoded: HardcodedFinding[];
  newMissingKeys: MissingKeyFinding[];
  resolvedAllowlistIds: string[];
}

function parseStringsContent(content: string): Record<string, string> {
  const result: Record<string, string> = {};
  const lines = content.split(/;\r?\n?/);
  for (const line of lines) {
    if (!line.startsWith('"')) continue;
    let isEscaped = false;
    let isInsideString = false;
    let sepIndex: number | undefined;
    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i];
      if (ch === '\\') {
        isEscaped = !isEscaped;
        continue;
      }
      if (ch === '"' && !isEscaped) {
        isInsideString = !isInsideString;
        continue;
      }
      if (ch === '=' && !isInsideString) {
        sepIndex = i;
        break;
      }
      isEscaped = false;
    }
    if (sepIndex === undefined || sepIndex >= line.length - 1) continue;
    try {
      const key = JSON.parse(line.slice(0, sepIndex).trim()) as string;
      const value = JSON.parse(line.slice(sepIndex + 1).trim()) as string;
      if (key && value) result[key] = value;
    } catch {
      // ignore malformed lines
    }
  }
  return result;
}

function toBaseKeySetFromIterable(iterable: Iterable<string>): Set<string> {
  const keys = new Set<string>();
  for (const key of iterable) {
    keys.add(key);
    for (const suffix of PLURAL_SUFFIXES) {
      if (key.endsWith(suffix)) {
        const base = key.slice(0, -suffix.length);
        if (base) keys.add(base);
        break;
      }
    }
  }
  return keys;
}

function toBaseKeySet(record: Record<string, unknown>): Set<string> {
  return toBaseKeySetFromIterable(Object.keys(record));
}

function loadOfficialKeyIndex(repoRoot: string): {
  officialKeyIndex: Record<string, Set<string>>;
  officialWebaIndex: Record<string, Set<string>>;
} {
  const indexPath = path.join(repoRoot, 'src', 'util', 'localization', 'officialKeyIndex.json');
  if (!fs.existsSync(indexPath)) return { officialKeyIndex: {}, officialWebaIndex: {} };
  const raw = JSON.parse(fs.readFileSync(indexPath, 'utf8')) as OfficialKeyIndexFile;
  const commonBase = toBaseKeySetFromIterable(raw.common ?? []);
  const officialKeyIndex: Record<string, Set<string>> = {};
  for (const [lang, extra] of Object.entries(raw.langs ?? {})) {
    const langSet = new Set<string>(commonBase);
    for (const key of toBaseKeySetFromIterable(extra)) {
      langSet.add(key);
    }
    officialKeyIndex[lang] = langSet;
  }
  const officialWebaIndex: Record<string, Set<string>> = {};
  for (const [lang, keys] of Object.entries(raw.weba ?? {})) {
    const baseKeys = toBaseKeySetFromIterable(keys);
    officialWebaIndex[lang] = baseKeys;
    const merged = officialKeyIndex[lang] ?? new Set<string>(commonBase);
    for (const key of baseKeys) {
      merged.add(key);
    }
    officialKeyIndex[lang] = merged;
  }
  return { officialKeyIndex, officialWebaIndex };
}

export function loadLocalizationPacks(repoRoot: string, officialPacksDir?: string): LocalizationPacks {
  const locDir = path.join(repoRoot, 'src', 'assets', 'localization');
  const fallbackRaw = parseStringsContent(fs.readFileSync(path.join(locDir, 'fallback.strings'), 'utf8'));
  const fallbackKeys = toBaseKeySet(fallbackRaw);

  const bcgramKeys: Record<string, Set<string>> = {};
  for (const code of SHIPPED_18) {
    const file = path.join(locDir, 'bcgram', `${code}.strings`);
    bcgramKeys[code] = fs.existsSync(file) ? toBaseKeySet(parseStringsContent(fs.readFileSync(file, 'utf8'))) : new Set();
  }

  const fillKeys: Record<string, Set<string>> = {};
  for (const code of FILL_7) {
    const file = path.join(locDir, 'bcgram-fill', `${code}.strings`);
    fillKeys[code] = fs.existsSync(file) ? toBaseKeySet(parseStringsContent(fs.readFileSync(file, 'utf8'))) : new Set();
  }

  const oldKeys: Record<string, Set<string>> = {};
  for (const code of LANGS_25) {
    const file = path.join(locDir, 'bcgram-old', `${code}.json`);
    oldKeys[code] = fs.existsSync(file)
      ? toBaseKeySet(JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, unknown>)
      : new Set();
  }

  const { officialKeyIndex, officialWebaIndex } = loadOfficialKeyIndex(repoRoot);
  const officialWebaKeys: Record<string, Set<string>> = { ...officialWebaIndex };
  if (officialPacksDir && fs.existsSync(officialPacksDir)) {
    for (const code of LANGS_26) {
      const file = path.join(officialPacksDir, `weba_${code}.json`);
      if (fs.existsSync(file)) {
        officialWebaKeys[code] = toBaseKeySet(JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, unknown>);
      }
    }
  }

  return {
    fallbackRaw, fallbackKeys, bcgramKeys, fillKeys, oldKeys, officialWebaKeys, officialKeyIndex,
  };
}

function checkNewKey(key: string, packs: LocalizationPacks): { missing: string[]; official: string[] } {
  const missing: string[] = [];
  const official: string[] = [];
  for (const lang of LANGS_26) {
    const inOff = Boolean(packs.officialWebaKeys[lang]?.has(key));
    if (inOff) official.push(lang);
    if (lang === 'en') {
      if (!packs.fallbackKeys.has(key)) missing.push(lang);
    } else if ((SHIPPED_18 as readonly string[]).includes(lang)) {
      if (!packs.bcgramKeys[lang]?.has(key)) missing.push(lang);
    } else {
      const inFill = Boolean(packs.fillKeys[lang]?.has(key));
      if (!inFill && !inOff) missing.push(lang);
    }
  }
  return { missing, official };
}

function checkOldKey(key: string, packs: LocalizationPacks): { missing: string[]; official: string[] } {
  const missing: string[] = [];
  const official: string[] = [];
  for (const lang of LANGS_25) {
    const inOld = Boolean(packs.oldKeys[lang]?.has(key));
    const inOff = Boolean(packs.officialWebaKeys[lang]?.has(key))
      || Boolean(packs.officialKeyIndex[lang]?.has(key));
    if (inOff) official.push(lang);
    if (!inOld && !inOff) missing.push(lang);
  }
  return { missing, official };
}

function looksLikeEnglishUi(raw: string): boolean {
  const s = raw.trim();
  if (s.length < 2 || BRAND_EXACT.has(s)) return false;
  // Ignore symbol-only HTML entities such as &bull; and &minus;
  const withoutEntities = s.replace(/&[a-zA-Z]+;|&#\d+;|&#x[0-9a-fA-F]+;/g, '').trim();
  if (!ENGLISH_WORD_RE.test(withoutEntities) || NON_UI_RE.test(s)) return false;
  if (s.includes('${') && !s.includes(' ')) return false;
  if (!s.includes(' ') && /^[a-z]+[A-Z][A-Za-z0-9]*$/.test(s)) return false;
  if (/\bas\s+[A-Z]\w*/.test(s)) return false;
  const cleaned = withoutEntities.replace(/\$\{[^}]*\}|\{[^}]*\}|%\d?\$?[sdf@]/g, '').trim();
  if (!ENGLISH_WORD_RE.test(cleaned)) return false;
  if (/^[A-Z][A-Za-z0-9]+(\.[A-Za-z0-9_]+)+$/.test(s)) return false;
  if (/^[A-Z][a-z]+[A-Z][A-Za-z0-9]*$/.test(s) && !s.includes(' ')) return false;
  return true;
}

function walkSourceFiles(dir: string, repoRoot: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const rel = `${path.relative(repoRoot, fullPath).split(path.sep).join('/')}/`;
      if (!SKIP_DIRS.has(entry.name) && !SKIP_REL_PREFIXES.some((prefix) => rel.startsWith(prefix))) {
        walkSourceFiles(fullPath, repoRoot, out);
      }
    } else if (
      (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx'))
      && !SKIP_FILE_RE.test(entry.name)
    ) {
      out.push(fullPath);
    }
  }
  return out;
}

function resolveLangBindingInScope(scopeNode: ts.Node, sf: ts.SourceFile): DictKind | undefined {
  if (ts.isFunctionLike(scopeNode)) {
    for (const param of scopeNode.parameters) {
      if (ts.isIdentifier(param.name) && param.name.text === 'lang' && param.type) {
        const typeText = param.type.getText(sf);
        if (/\bOldLangFn\b/.test(typeText)) return 'old';
        if (/\bLangFn\b/.test(typeText)) return 'new';
      }
      if (ts.isObjectBindingPattern(param.name) && param.type && ts.isTypeLiteralNode(param.type)) {
        for (const element of param.name.elements) {
          if (!ts.isIdentifier(element.name) || element.name.text !== 'lang') continue;
          const propName = element.propertyName ? element.propertyName.getText(sf) : element.name.text;
          for (const member of param.type.members) {
            if (ts.isPropertySignature(member) && member.name.getText(sf) === propName && member.type) {
              const typeText = member.type.getText(sf);
              if (/\bOldLangFn\b/.test(typeText)) return 'old';
              if (/\bLangFn\b/.test(typeText)) return 'new';
            }
          }
        }
      }
    }
  }

  const body: ts.Node | undefined = ts.isFunctionLike(scopeNode)
    ? (
      ts.isFunctionDeclaration(scopeNode)
      || ts.isFunctionExpression(scopeNode)
      || ts.isArrowFunction(scopeNode)
      || ts.isMethodDeclaration(scopeNode)
      || ts.isGetAccessorDeclaration(scopeNode)
      || ts.isSetAccessorDeclaration(scopeNode)
      || ts.isConstructorDeclaration(scopeNode)
        ? scopeNode.body
        : undefined
    )
    : scopeNode;
  if (!body) return undefined;

  const statements = ts.isBlock(body)
    ? body.statements
    : ts.isSourceFile(body)
      ? body.statements
      : undefined;
  if (!statements) return undefined;

  for (const stmt of statements) {
    if (!ts.isVariableStatement(stmt)) continue;
    for (const decl of stmt.declarationList.declarations) {
      if (ts.isIdentifier(decl.name) && decl.name.text === 'lang' && decl.initializer) {
        const initText = decl.initializer.getText(sf);
        if (initText.includes('useOldLang')) return 'old';
        if (initText.includes('useLang')) return 'new';
      }
    }
  }
  return undefined;
}

function getLangDictForNode(node: ts.Node, sf: ts.SourceFile): DictKind {
  let current: ts.Node | undefined = node.parent;
  while (current) {
    if (ts.isFunctionLike(current) || ts.isSourceFile(current)) {
      const resolved = resolveLangBindingInScope(current, sf);
      if (resolved) return resolved;
    }
    current = current.parent;
  }
  return 'new';
}

function extractStringCandidates(expr: ts.Expression, locals: Map<string, ts.Expression>, depth = 0): string[] {
  if (depth > 4) return [];
  if (ts.isStringLiteral(expr) || ts.isNoSubstitutionTemplateLiteral(expr)) {
    return [expr.text];
  }
  if (ts.isParenthesizedExpression(expr)) {
    return extractStringCandidates(expr.expression, locals, depth + 1);
  }
  if (ts.isConditionalExpression(expr)) {
    return [
      ...extractStringCandidates(expr.whenTrue, locals, depth + 1),
      ...extractStringCandidates(expr.whenFalse, locals, depth + 1),
    ];
  }
  if (
    ts.isBinaryExpression(expr)
    && (expr.operatorToken.kind === ts.SyntaxKind.BarBarToken
      || expr.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken)
  ) {
    return [
      ...extractStringCandidates(expr.left, locals, depth + 1),
      ...extractStringCandidates(expr.right, locals, depth + 1),
    ];
  }
  if (ts.isIdentifier(expr) && locals.has(expr.text)) {
    return extractStringCandidates(locals.get(expr.text)!, locals, depth + 1);
  }
  return [];
}

function getLine(sf: ts.SourceFile, node: ts.Node): number {
  return sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
}

export function scanUntranslated(options: ScanOptions): ScanResult {
  const { repoRoot, officialPacksDir } = options;
  const srcDir = options.srcDir ?? path.join(repoRoot, 'src');
  const packs = loadLocalizationPacks(repoRoot, officialPacksDir);
  const files = walkSourceFiles(srcDir, repoRoot).sort();

  const hardcodedMap = new Map<string, HardcodedFinding>();
  const missingKeysMap = new Map<string, MissingKeyFinding>();

  for (const filePath of files) {
    const rel = path.relative(repoRoot, filePath).split(path.sep).join('/');
    const code = fs.readFileSync(filePath, 'utf8');
    const scriptKind = filePath.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
    const sf = ts.createSourceFile(filePath, code, ts.ScriptTarget.Latest, true, scriptKind);
    const locals = new Map<string, ts.Expression>();

    const collectLocals = (node: ts.Node) => {
      if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) {
        locals.set(node.name.text, node.initializer);
      }
      ts.forEachChild(node, collectLocals);
    };
    collectLocals(sf);

    const pushHardcoded = (detail: string, node: ts.Node, text: string) => {
      const trimmed = text.trim();
      if (!looksLikeEnglishUi(trimmed)) return;
      const line = getLine(sf, node);
      const id = `hc:${rel}:${trimmed}`;
      const existing = hardcodedMap.get(id);
      if (existing) {
        existing.occurrences = (existing.occurrences ?? 1) + 1;
        return;
      }
      hardcodedMap.set(id, {
        id,
        kind: 'hardcoded',
        detail,
        file: rel,
        line,
        text: trimmed,
        occurrences: 1,
      });
    };

    const pushMissingKey = (dict: DictKind, detail: string, node: ts.Node, key: string) => {
      const check = dict === 'new' ? checkNewKey(key, packs) : checkOldKey(key, packs);
      if (check.missing.length === 0) return;
      const line = getLine(sf, node);
      const dedup = `${dict}:${key}:${rel}:${line}`;
      if (missingKeysMap.has(dedup)) return;
      missingKeysMap.set(dedup, {
        id: `key:${dict}:${key}`,
        kind: 'missing_key',
        dict,
        detail,
        file: rel,
        line,
        key,
        english: packs.fallbackRaw[key] ?? '',
        missingLanguages: check.missing,
        officialLanguages: check.official,
      });
    };

    const visit = (node: ts.Node) => {
      // JSX attributes
      if (ts.isJsxAttribute(node) && node.initializer) {
        const attrName = node.name.getText(sf);
        if (LANG_PROP_NAMES.has(attrName)) {
          if (ts.isStringLiteral(node.initializer)) {
            pushMissingKey('new', attrName, node, node.initializer.text);
          } else if (
            ts.isJsxExpression(node.initializer)
            && node.initializer.expression
          ) {
            for (const candidate of extractStringCandidates(node.initializer.expression, locals)) {
              pushMissingKey('new', attrName, node, candidate);
            }
          }
        } else if (UI_ATTRS.has(attrName)) {
          if (ts.isStringLiteral(node.initializer)) {
            pushHardcoded(attrName, node, node.initializer.text);
          } else if (
            ts.isJsxExpression(node.initializer)
            && node.initializer.expression
          ) {
            for (const candidate of extractStringCandidates(node.initializer.expression, locals)) {
              pushHardcoded(`${attrName} (expr)`, node, candidate);
            }
          }
        }
      }

      // JSX text
      if (ts.isJsxText(node)) {
        const text = node.getText(sf).replace(/\s+/g, ' ').trim();
        if (text && ENGLISH_WORD_RE.test(text)) {
          pushHardcoded('jsx-text', node, text);
        }
      }

      // Call expressions: lang(...), oldLang(...), useLangString(...), notifications/dialogs
      if (ts.isCallExpression(node)) {
        const callee = node.expression.getText(sf);
        const firstArg = node.arguments[0];

        if (callee === 'lang' || callee === 'useLangString') {
          if (firstArg && (ts.isStringLiteral(firstArg) || ts.isNoSubstitutionTemplateLiteral(firstArg))) {
            const dict: DictKind = callee === 'lang' ? getLangDictForNode(node, sf) : 'new';
            pushMissingKey(dict, callee, node, firstArg.text);
          }
        } else if (callee === 'oldLang') {
          if (firstArg && (ts.isStringLiteral(firstArg) || ts.isNoSubstitutionTemplateLiteral(firstArg))) {
            pushMissingKey('old', 'oldLang', node, firstArg.text);
          }
        } else if (DIALOG_CALLS.has(callee) && firstArg && ts.isObjectLiteralExpression(firstArg)) {
          for (const prop of firstArg.properties) {
            if (ts.isPropertyAssignment(prop) && ts.isIdentifier(prop.name) && DIALOG_PROPS.has(prop.name.text)) {
              for (const candidate of extractStringCandidates(prop.initializer, locals)) {
                pushHardcoded(`${callee}.${prop.name.text}`, prop, candidate);
              }
            }
          }
        }
      }

      ts.forEachChild(node, visit);
    };

    visit(sf);
  }

  return {
    filesScanned: files.length,
    hardcoded: Array.from(hardcodedMap.values()),
    missingKeys: Array.from(missingKeysMap.values()),
  };
}

export function loadAllowlist(allowlistPath: string): AllowlistFile {
  return JSON.parse(fs.readFileSync(allowlistPath, 'utf8')) as AllowlistFile;
}

export function evaluateScan(result: ScanResult, allowlist: AllowlistFile): EvaluationResult {
  const allAllowed = [
    ...allowlist.category2_missing_translation,
    ...allowlist.category3_hidden_or_dev,
    ...allowlist.category4_non_translatable,
  ];
  const allowedIds = new Set(allAllowed.map((entry) => entry.id));

  const seenIds = new Set<string>();
  const newHardcoded: HardcodedFinding[] = [];
  const newMissingKeys: MissingKeyFinding[] = [];

  for (const item of result.hardcoded) {
    seenIds.add(item.id);
    if (!allowedIds.has(item.id)) newHardcoded.push(item);
  }

  for (const item of result.missingKeys) {
    seenIds.add(item.id);
    if (!allowedIds.has(item.id)) newMissingKeys.push(item);
  }

  const resolvedAllowlistIds = allAllowed
    .filter((entry) => !seenIds.has(entry.id))
    .map((entry) => entry.id);

  return { newHardcoded, newMissingKeys, resolvedAllowlistIds };
}

if (typeof process !== 'undefined' && process.argv[1] && process.argv[1].endsWith('scanUntranslated.ts')) {
  const repoRoot = process.cwd();
  const officialIdx = process.argv.indexOf('--official-packs');
  const officialPacksDir = officialIdx >= 0 ? process.argv[officialIdx + 1] : process.env.OFFICIAL_PACKS_DIR;
  const allowlistPath = path.join(repoRoot, 'src', 'util', 'localization', 'untranslatedAllowlist.json');

  const result = scanUntranslated({ repoRoot, officialPacksDir });
  const allowlist = loadAllowlist(allowlistPath);
  const evaluation = evaluateScan(result, allowlist);

  // eslint-disable-next-line no-console
  console.log(JSON.stringify({
    filesScanned: result.filesScanned,
    hardcodedCount: result.hardcoded.length,
    missingKeyCount: result.missingKeys.length,
    newHardcoded: evaluation.newHardcoded,
    newMissingKeys: evaluation.newMissingKeys,
  }, null, 2));

  if (evaluation.newHardcoded.length > 0 || evaluation.newMissingKeys.length > 0) {
    process.exitCode = 1;
  }
}
