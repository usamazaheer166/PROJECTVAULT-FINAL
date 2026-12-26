// Executes every migration in order on a fresh in-memory PostgreSQL (PGlite), then every
// supervisor/tests/sql/*.sql file, then validates the dev seed scripts. Exit code 1 on any failure.
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');            // supabase/
const read = (p) => readFileSync(p, 'utf8');
const sqlFiles = (dir) => readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();

const db = new PGlite();
const report = { migrations: [], tests: [], seed: [], assertions: { pass: 0, fail: 0 } };
let failed = false;

async function runFile(label, sql, bucket, { collect = false } = {}) {
  const notices = [];
  try {
    await db.exec(sql, { onNotice: (n) => notices.push(n.message) });
    const passes = notices.filter((m) => m.startsWith('PASS')).length;
    bucket.push({ file: label, ok: true, passes });
    report.assertions.pass += passes;
    console.log(`  ok   ${label}${collect ? `  (${passes} assertions)` : ''}`);
    return true;
  } catch (e) {
    failed = true;
    const passes = notices.filter((m) => m.startsWith('PASS')).length;
    report.assertions.pass += passes;
    report.assertions.fail += 1;
    bucket.push({ file: label, ok: false, passes, error: e.message });
    console.log(`  FAIL ${label}\n       ${e.message}`);
    try { await db.exec('rollback'); } catch { /* not in a transaction */ }
    return false;
  }
}

console.log('== harness ==');
await db.exec(read(join(here, '..', 'support', 'mock_supabase.sql')));

console.log('== migrations ==');
const migDir = join(root, 'migrations');
for (const f of sqlFiles(migDir)) {
  if (!(await runFile(f, read(join(migDir, f)), report.migrations))) break;
}
if (failed) { console.log('\nMigrations failed - aborting.'); process.exit(1); }

console.log('== test helpers ==');
await db.exec(read(join(here, '..', 'support', 'test_helpers.sql')));

console.log('== tests ==');
const testDir = join(root, 'tests', 'sql');
for (const f of sqlFiles(testDir)) await runFile(f, read(join(testDir, f)), report.tests, { collect: true });

console.log('== dev seed scripts ==');
const seedDir = join(root, 'seed');
await runFile('01_dev_reference_data.sql (twice = idempotent)',
  read(join(seedDir, '01_dev_reference_data.sql')) + '\n' + read(join(seedDir, '01_dev_reference_data.sql')), report.seed);
// Seed 02 needs real auth users; the runner creates throw-away ones inside a rolled-back transaction.
await runFile('02_dev_project_data.sql (with throw-away auth users, rolled back)',
  read(join(here, '..', 'support', 'seed_check.sql')).replaceAll('/*SEED02*/', () => read(join(seedDir, '02_dev_project_data.sql'))),
  report.seed, { collect: true });

writeFileSync(join(here, 'last-run.json'), JSON.stringify(report, null, 2));
console.log(`\nAssertions passed: ${report.assertions.pass}   failures: ${report.assertions.fail}`);
process.exit(failed ? 1 : 0);
