import * as fs from 'fs';
import * as path from 'path';

/**
 * Guest-auth enforcement audit — statically scans every
 * *.controller.ts under src/ and verifies that EVERY
 * state-changing route (@Post/@Put/@Patch/@Delete/@All) is
 * protected by JwtAuthGuard or AdminGuard, either at class
 * level or on the method itself.
 *
 * This is a structural guarantee: a new mutation endpoint
 * added without a guard fails this suite immediately. It runs
 * without importing the controllers, so it is immune to ESM
 * dependency chains (@nestjs/jwt) in the Jest environment.
 *
 * Public-by-design exceptions are whitelisted by
 * "Controller.method" with a reason.
 */

const SRC_ROOT = path.join(__dirname, '..', '..');

/** Mutations that are intentionally reachable without a JWT. */
const PUBLIC_MUTATIONS = new Map<string, string>([
  ['AuthController.register', 'account registration'],
  ['AuthController.login', 'credential login'],
  ['AuthController.google', 'Google Identity Services sign-in'],
  // Token is the credential — emailed verification links must work
  // without a session. Heavily throttled; responses are generic.
  ['AuthController.confirmEmailVerification', 'email verification link redeem'],
]);

const MUTATION_RE = /^\s*@(Post|Put|Patch|Delete|All)\s*\(/;
const DECORATOR_RE = /^\s*@/;
const METHOD_RE =
  /^\s*(?:public\s+|private\s+|protected\s+|static\s+)?(?:async\s+)?([A-Za-z_]\w*)\s*\(/;
const CLASS_RE = /^\s*export\s+(?:default\s+)?class\s+(\w+)/;
const NON_METHODS = new Set([
  'constructor',
  'if',
  'for',
  'while',
  'switch',
  'catch',
  'return',
  'new',
]);

interface Route {
  controller: string;
  method: string;
  http: string;
  guarded: boolean;
  guardText: string;
}

function controllerFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...controllerFiles(p));
    else if (entry.name.endsWith('.controller.ts')) out.push(p);
  }
  return out;
}

function scanFile(file: string): Route[] {
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  const routes: Route[] = [];
  let controller = '';
  let classGuards = '';
  let pendingDecorators: string[] = [];
  let inClassHeader = true;

  const flush = (method: string) => {
    const block = [...classGuards.split('\n'), ...pendingDecorators].join('\n');
    const http = pendingDecorators
      .map((d) => d.match(MUTATION_RE))
      .find(Boolean);
    if (http) {
      routes.push({
        controller,
        method,
        http: http[1],
        guarded: /JwtAuthGuard|AdminGuard/.test(block),
        guardText: block,
      });
    }
    pendingDecorators = [];
  };

  for (const line of lines) {
    const classMatch = line.match(CLASS_RE);
    if (classMatch) {
      controller = classMatch[1];
      inClassHeader = false;
      pendingDecorators = [];
      continue;
    }
    if (inClassHeader && DECORATOR_RE.test(line)) {
      if (/@UseGuards\(/.test(line)) classGuards += line + '\n';
      continue;
    }
    if (DECORATOR_RE.test(line)) {
      pendingDecorators.push(line);
      continue;
    }
    if (!controller) continue;
    if (/^\s*(\/\/|\*|\/\*)/.test(line) || line.trim() === '') {
      // Keep pending decorators across comments/blank lines so
      // JSDoc between decorator and method does not break pairing.
      continue;
    }
    const methodMatch = line.match(METHOD_RE);
    if (methodMatch && !NON_METHODS.has(methodMatch[1])) {
      flush(methodMatch[1]);
    } else {
      pendingDecorators = [];
    }
  }
  return routes;
}

describe('guest auth enforcement (static audit)', () => {
  const routes = controllerFiles(SRC_ROOT).flatMap(scanFile);
  const mutations = routes.filter((r) =>
    ['Post', 'Put', 'Patch', 'Delete', 'All'].includes(r.http),
  );

  it('finds mutation routes to audit (sanity)', () => {
    expect(mutations.length).toBeGreaterThan(50);
  });

  it('every mutation route is guarded by JwtAuthGuard or AdminGuard', () => {
    const violations = mutations
      .filter(
        (r) =>
          !r.guarded &&
          !PUBLIC_MUTATIONS.has(`${r.controller}.${r.method}`),
      )
      .map((r) => `${r.controller}.${r.method} @${r.http}`);
    expect(violations).toEqual([]);
  });

  it('public mutation whitelist matches actual unguarded routes', () => {
    const unguarded = mutations
      .filter((r) => !r.guarded)
      .map((r) => `${r.controller}.${r.method}`)
      .sort();
    expect(unguarded).toEqual([...PUBLIC_MUTATIONS.keys()].sort());
  });

  it('admin category mutations require AdminGuard specifically', () => {
    const adminRoutes = routes.filter(
      (r) =>
        r.controller === 'CategoriesAdminController' &&
        ['Post', 'Put', 'Patch', 'Delete'].includes(r.http),
    );
    expect(adminRoutes.length).toBeGreaterThan(0);
    for (const r of adminRoutes) {
      expect(r.guardText).toContain('AdminGuard');
    }
  });
});
