import { evaluateReleaseReadiness, type ReleaseTarget } from '../src/lib/release/envAudit';

const argTarget = process.argv.find((arg) => arg.startsWith('--target='))?.split('=')[1];
const target: ReleaseTarget = argTarget === 'staging' ? 'staging' : 'production';
const strictExit = process.argv.includes('--strict');

const report = evaluateReleaseReadiness(process.env, target);

console.log(`\n=== Release Readiness Audit (${report.target.toUpperCase()}) ===`);
console.log(`Canonical Base:      ${report.summary.canonicalBase}`);
console.log(`Prelaunch Mode:      ${report.summary.prelaunchMode ? 'ON (noindex)' : 'OFF (indexable)'}`);
console.log(`Deploy Hook:         ${report.summary.deployHookProvider ?? 'not configured'}`);
console.log(`Turnstile Required:  ${report.summary.turnstileRequired ? 'yes' : 'no'}`);
console.log(`Mux Video Ready:     ${report.summary.muxConfigured ? 'yes' : 'no'}`);

if (report.errors.length > 0) {
  console.log(`\nBlocking Errors (${report.errors.length}):`);
  for (const err of report.errors) {
    console.log(`  [ERROR] ${err.code}: ${err.message}`);
  }
}

if (report.warnings.length > 0) {
  console.log(`\nWarnings (${report.warnings.length}):`);
  for (const warn of report.warnings) {
    console.log(`  [WARN]  ${warn.code}: ${warn.message}`);
  }
}

console.log(
  `\nStatus: ${report.ready ? 'READY' : 'NOT READY FOR ' + report.target.toUpperCase()}\n`,
);

if (strictExit && !report.ready) {
  process.exit(1);
}
