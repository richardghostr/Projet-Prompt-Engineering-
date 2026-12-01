// Builds the submission ZIP in the format required by the project guide:
//
//   dist/<Group>.zip
//   └── <Group>/
//       ├── <Group>_Report_EN.pdf   from report/report-en.pdf
//       ├── <Group>_Report_FR.pdf   from report/report-fr.pdf
//       └── code.zip                runnable project + README, without node_modules or .env
//
// Usage: npm run package                       (group Group07, both reports from report/)
//        npm run package -- --group Other --report path/to/report.pdf   (one report instead)
// The PDFs are built by `npm run report` (XeLaTeX); this script only packs them.
// No dependency: the ZIP format is written by hand (deflate from node:zlib).
import { readFileSync, readdirSync, statSync, mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { basename, extname, join, relative, resolve, sep } from 'node:path';
import { parseArgs } from 'node:util';
import { crc32, deflateRawSync } from 'node:zlib';

const ROOT = join(import.meta.dirname, '..');

// What goes into code.zip.
const INCLUDE = [
  'README.md', 'package.json', 'package-lock.json', 'tsconfig.json', '.env.example', '.gitignore',
  'backend', 'frontend', 'scripts', 'docs', '.github',
  // report sources only (the PDFs go next to code.zip, not inside it)
  'report/preamble.tex', 'report/workflow.tex', 'report/report-en.tex', 'report/report-fr.tex',
];

const DEFAULT_GROUP = 'Group07';
// Reports packed by default: [source PDF, suffix in the ZIP, LaTeX source used for the freshness check]
const DEFAULT_REPORTS = [
  ['report/report-en.pdf', '_EN', 'report/report-en.tex'],
  ['report/report-fr.pdf', '_FR', 'report/report-fr.tex'],
] as const;
const REPORT_SOURCES = ['report/preamble.tex', 'report/workflow.tex'];
// Never packaged, wherever they appear.
const EXCLUDED_NAMES = new Set(['node_modules', '.env', '.git', 'dist', '.DS_Store']);

// ---------- minimal ZIP writer ----------

interface Entry { name: string; data: Buffer }

function dosDateTime(date: Date): { time: number; day: number } {
  return {
    time: (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2),
    day: ((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate(),
  };
}

export function buildZip(entries: Entry[], date = new Date()): Buffer {
  const { time, day } = dosDateTime(date);
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;

  for (const { name, data } of entries) {
    const fileName = Buffer.from(name, 'utf8');
    const compressed = deflateRawSync(data);
    const crc = crc32(data);

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); // local file header
    local.writeUInt16LE(20, 4); // version needed
    local.writeUInt16LE(0x0800, 6); // flag: UTF-8 names
    local.writeUInt16LE(8, 8); // deflate
    local.writeUInt16LE(time, 10);
    local.writeUInt16LE(day, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(fileName.length, 26);
    local.writeUInt16LE(0, 28);
    locals.push(local, fileName, compressed);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0); // central directory header
    central.writeUInt16LE(20, 4); // version made by
    central.writeUInt16LE(20, 6); // version needed
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(8, 10);
    central.writeUInt16LE(time, 12);
    central.writeUInt16LE(day, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(compressed.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(fileName.length, 28);
    central.writeUInt32LE(offset, 42); // other fields stay 0
    centrals.push(central, fileName);

    offset += local.length + fileName.length + compressed.length;
  }

  const centralSize = centrals.reduce((size, part) => size + part.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); // end of central directory
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralSize, 12);
  end.writeUInt32LE(offset, 16);

  return Buffer.concat([...locals, ...centrals, end]);
}

// ---------- collecting the project files ----------

function collect(path: string, files: string[]): void {
  if (EXCLUDED_NAMES.has(basename(path)) || path.endsWith('.zip')) return;
  if (statSync(path).isDirectory()) {
    for (const child of readdirSync(path).sort()) collect(join(path, child), files);
  } else {
    files.push(path);
  }
}

function projectEntries(prefix: string): Entry[] {
  const files: string[] = [];
  for (const item of INCLUDE) {
    const path = join(ROOT, item);
    if (existsSync(path)) collect(path, files);
  }
  return files.map((file) => ({
    name: `${prefix}/${relative(ROOT, file).split(sep).join('/')}`,
    data: readFileSync(file),
  }));
}

// ---------- main ----------

function fail(message: string): never {
  console.error(`package: ${message}`);
  process.exit(1);
}

const isMain = process.argv[1] !== undefined && resolve(process.argv[1]) === import.meta.filename;

if (isMain) {
  const { values } = parseArgs({
    options: { group: { type: 'string' }, report: { type: 'string' }, out: { type: 'string', default: 'dist' } },
  });

  const group = values.group ?? DEFAULT_GROUP;
  if (!/^[A-Za-z0-9_-]+$/.test(group)) fail('the group name may only contain letters, digits, - and _');

  const reports: Entry[] = [];
  if (values.report !== undefined) {
    const report = values.report;
    const reportExt = extname(report).toLowerCase();
    if (!['.pdf', '.docx'].includes(reportExt)) fail('the report must be a .pdf or .docx file');
    if (!existsSync(report)) fail(`report not found: ${report}`);
    reports.push({ name: `${group}/${group}_Report${reportExt}`, data: readFileSync(report) });
  } else {
    for (const [pdf, suffix, tex] of DEFAULT_REPORTS) {
      const path = join(ROOT, pdf);
      if (!existsSync(path)) fail(`${pdf} not found: run \`npm run report\` first (needs XeLaTeX)`);
      const built = statSync(path).mtimeMs;
      const stale = [tex, ...REPORT_SOURCES].filter((src) => statSync(join(ROOT, src)).mtimeMs > built);
      // only a warning: after a git clone, file dates do not reflect the build order
      if (stale.length > 0) console.warn(`warning: ${pdf} is older than ${stale.join(', ')} — run \`npm run report\` if you changed the report`);
      reports.push({ name: `${group}/${group}_Report${suffix}.pdf`, data: readFileSync(path) });
    }
  }

  // Guard: the example config must not carry a real endpoint or key.
  const example = readFileSync(join(ROOT, '.env.example'), 'utf8');
  if (/^SEPOLIA_RPC_URL=\S+/m.test(example)) fail('.env.example contains a Sepolia URL: remove it before packaging');

  const code = projectEntries('code');
  const codeZip = buildZip(code);
  const outer = buildZip([...reports, { name: `${group}/code.zip`, data: codeZip }]);

  const outDir = resolve(ROOT, values.out);
  mkdirSync(outDir, { recursive: true });
  const target = join(outDir, `${group}.zip`);
  writeFileSync(target, outer);

  for (const { name } of reports) console.log(`report: ${name}`);
  console.log(`code.zip: ${code.length} files, ${(codeZip.length / 1024).toFixed(1)} KiB`);
  console.log(`Written ${relative(ROOT, target)} (${(outer.length / 1024).toFixed(1)} KiB)`);
  console.log('Next: unzip it in an empty folder, follow the README, and check that npm test passes.');
}
