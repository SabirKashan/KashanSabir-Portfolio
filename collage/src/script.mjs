import fs from 'node:fs';
import path from 'node:path';
import { runDir, exists } from './util.mjs';

/**
 * Parse 01-script.md.
 * Narration lines are the `- ` bullets under the `# Script` heading only, so the
 * fact-check table underneath never leaks into the voiceover.
 */
export function parseScript(slug) {
  const file = path.join(runDir(slug), '01-script.md');
  if (!exists(file)) throw new Error(`No script yet: ${file}`);
  const raw = fs.readFileSync(file, 'utf8');

  const meta = {};
  const fm = /^---\n([\s\S]*?)\n---\n/.exec(raw);
  let body = raw;
  if (fm) {
    for (const line of fm[1].split('\n')) {
      const m = /^([A-Za-z_]+):\s*(.*)$/.exec(line.trim());
      if (m) meta[m[1]] = m[2].replace(/^["']|["']$/g, '');
    }
    body = raw.slice(fm[0].length);
  }

  // keep only the section between "# Script" and the next top-level heading
  const start = body.search(/^#\s+Script\s*$/m);
  const section = start >= 0 ? body.slice(start + 1) : body;
  const nextH1 = section.search(/^#\s+/m);
  const scriptBlock = nextH1 >= 0 ? section.slice(0, nextH1) : section;

  const phrases = scriptBlock
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.startsWith('- '))
    .map((l) => l.slice(2).trim())
    .filter(Boolean)
    .map((text) => ({ text, plain: text.replace(/\*\*(.+?)\*\*/g, '$1').trim() }));

  if (!phrases.length) throw new Error(`No "- " narration lines found in ${file}`);
  return { meta, phrases, file };
}

export const spokenWords = (phrases) => phrases.reduce((n, p) => n + p.plain.split(/\s+/).length, 0);
