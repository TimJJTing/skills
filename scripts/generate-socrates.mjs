import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';

const { values: { check } } = parseArgs({ options: { check: { type: 'boolean' } } });
const root = join(import.meta.dirname, '..');
const read = path => readFileSync(join(root, path), 'utf8').replaceAll('\r\n', '\n');
const source = name => read('src/socrates/' + name + '.md').trimEnd();

const glossary = read('skills/thinking/GLOSSARY.md');
const definitions = new Map();
for (const [, term, definition] of glossary.matchAll(/^\*\*(.+?)\*\*:\n(.+)$/gm)) {
  definitions.set(term, definition);
}

const terms = [
  'Problem', 'Goal', 'Notion', 'Fact', 'Assumption', 'Reason', 'Knowledge',
  'Limit', 'Real limit', 'Chosen limit', 'Inherited limit', 'Framed question',
  'Condition', 'Relation', 'Method', 'Application', 'Layer', 'Journey', 'Move',
  'Dive', 'Climb',
].map(term => {
  if (!definitions.has(term)) throw new Error('Missing glossary term: ' + term);
  const indent = term.endsWith(' limit') ? '  ' : '';
  return indent + '- **' + term + '**: ' + definitions.get(term);
}).join('\n');

function insert(template, marker, content) {
  const parts = template.split(marker);
  if (parts.length !== 2) throw new Error('Expected exactly one ' + marker);
  return parts.join(content);
}

const asks = source('asks');
const steps = [...asks.matchAll(/^### (\d+\. .+)$/gm)].map(([, title]) => title + '.');
if (!steps.length) throw new Error('Missing interview steps in asks.md');

const termsSection = '## Terms\n\n' + terms +
  '\n\nExplain a term in a few words the first time you use it with the person.';
const report = source('report');
const templates = {
  'socrates-asks': asks,
  'socrates-wraps-up': insert(source('wraps-up'), '{{steps}}', steps.join('\n')),
};

for (const [name, template] of Object.entries(templates)) {
  const path = 'skills/thinking/' + name + '/SKILL.md';
  const output = insert(template, '{{terms}}', termsSection) + '\n\n' + report + '\n';
  if (existsSync(join(root, path)) && read(path) === output) continue;
  if (check) {
    console.error(path + ' is out of date. Run node scripts/generate-socrates.mjs');
    process.exitCode = 1;
  } else {
    writeFileSync(join(root, path), output);
  }
}
