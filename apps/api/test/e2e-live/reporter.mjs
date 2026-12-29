import { styleText } from 'node:util';

const RULE_WIDTH = 78;

function shouldUseColor(stream) {
  if (process.env.NO_COLOR) {
    return false;
  }
  return Boolean(stream?.isTTY);
}

function createPainter(stream) {
  const enabled = shouldUseColor(stream);
  return (format, text) => (enabled ? styleText(format, text, { validateStream: false }) : text);
}

function formatDuration(ms) {
  if (ms >= 1000) {
    return `${(ms / 1000).toFixed(2)}s`;
  }
  return `${ms}ms`;
}

export function createReporter({ title = 'E2E Runner', idWidth = 10 } = {}) {
  const paintOut = createPainter(process.stdout);
  const paintErr = createPainter(process.stderr);
  const rule = '─'.repeat(RULE_WIDTH);

  const results = [];
  const sections = new Map();
  let currentSection = 'General';
  let lastCheckAt = Date.now();

  function ensureSection(name) {
    if (!sections.has(name)) {
      sections.set(name, { name, passed: 0, failed: 0, durationMs: 0 });
    }
    return sections.get(name);
  }

  function header(meta = []) {
    console.log('');
    console.log(paintOut(['bold', 'cyan'], title));
    console.log(paintOut('dim', rule));
    const maxLabel = meta.reduce((max, [label]) => Math.max(max, label.length), 0);
    for (const [label, value] of meta) {
      console.log(paintOut('dim', `  ${label.padEnd(maxLabel)} : ${value}`));
    }
    lastCheckAt = Date.now();
  }

  function section(sectionTitle) {
    currentSection = sectionTitle;
    ensureSection(sectionTitle);
    lastCheckAt = Date.now();
    console.log('');
    console.log(paintOut(['bold', 'cyan'], sectionTitle));
    console.log(paintOut('dim', rule));
  }

  function check(id, name, pass, detail = '') {
    const now = Date.now();
    const durationMs = Math.max(0, now - lastCheckAt);
    lastCheckAt = now;

    const passed = Boolean(pass);
    const entry = ensureSection(currentSection);
    if (passed) {
      entry.passed += 1;
    } else {
      entry.failed += 1;
    }
    entry.durationMs += durationMs;

    results.push({ id, section: currentSection, name, pass: passed, detail, durationMs });

    const idCol = `[${id}]`.padEnd(idWidth);
    const timeCol = formatDuration(durationMs).padStart(6);

    if (passed) {
      const badge = paintOut(['bold', 'green'], 'PASS');
      const suffix = detail ? ` ${paintOut('dim', `| ${detail}`)}` : '';
      console.log(`${badge} ${paintOut('dim', idCol)} ${paintOut('dim', timeCol)}  ${name}${suffix}`);
    } else {
      const badge = paintOut(['bold', 'bgRed', 'white'], 'FAIL');
      const suffix = detail ? ` ${paintOut('yellow', `| ${detail}`)}` : '';
      console.log(`${badge} ${paintOut('red', idCol)} ${paintOut('yellow', timeCol)}  ${paintOut('red', name)}${suffix}`);
    }
  }

  function summary({ totalHttpRequests, runStartedAt }) {
    const passedCount = results.filter((r) => r.pass).length;
    const failedResults = results.filter((r) => !r.pass);
    const totalDurationSec = ((Date.now() - runStartedAt) / 1000).toFixed(2);
    const allPassed = results.length > 0 && failedResults.length === 0;

    console.log('');
    console.log(paintOut(allPassed ? 'green' : 'red', rule));
    const statusLabel = allPassed ? 'PASS' : 'FAIL';
    const bannerText = `${statusLabel}  ${title}: ${passedCount}/${results.length} PASS | ${failedResults.length} FAIL | ${totalHttpRequests} HTTP reqs | ${totalDurationSec}s`;
    console.log(paintOut(['bold', allPassed ? 'green' : 'red'], bannerText));
    console.log(paintOut(allPassed ? 'green' : 'red', rule));

    const sectionList = [...sections.values()];
    const maxSecName = sectionList.reduce((max, s) => Math.max(max, s.name.length), 0);
    const colWidth = Math.min(maxSecName, 60);
    const countEntries = sectionList.map((sec) => {
      const total = sec.passed + sec.failed;
      const raw =
        sec.failed === 0
          ? `${sec.passed}/${total} PASS`
          : `${sec.passed}/${total} PASS (${sec.failed} FAIL)`;
      return { sec, raw };
    });
    const maxCountWidth = countEntries.reduce((max, item) => Math.max(max, item.raw.length), 0);

    for (const { sec, raw } of countEntries) {
      const label =
        sec.name.length > colWidth ? `${sec.name.slice(0, colWidth - 3)}...` : sec.name.padEnd(colWidth);
      const paddedCount = raw.padEnd(maxCountWidth);
      const counts =
        sec.failed === 0 ? paintOut('green', paddedCount) : paintOut(['bold', 'red'], paddedCount);
      const dur = formatDuration(sec.durationMs).padStart(6);
      console.log(`  ${paintOut('dim', label)}  ${counts}  ${paintOut('dim', dur)}`);
    }

    if (results.length === 0) {
      console.error('');
      console.error(paintErr(['bold', 'red'], 'No checks were recorded (0/0).'));
      process.exitCode = 1;
      return;
    }

    if (!allPassed) {
      console.error('');
      console.error(paintErr(['bold', 'red'], `Failed checks (${failedResults.length}):`));
      for (const f of failedResults) {
        const detailText = f.detail ? ` ${paintErr('yellow', `| ${f.detail}`)}` : '';
        console.error(`  ${paintErr('red', `- [${f.id}] ${f.name}`)}${detailText}`);
      }
      process.exitCode = 1;
    }
  }

  function error(message) {
    console.error(`\n${paintErr(['bold', 'red'], '[ERROR]')} ${paintErr('red', message)}`);
  }

  function warn(message) {
    console.error(`${paintErr(['bold', 'yellow'], '[WARN]')} ${paintErr('dim', message)}`);
  }

  return { header, section, check, summary, error, warn };
}
