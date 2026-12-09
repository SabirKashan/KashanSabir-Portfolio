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

  /** Bullets of the "# <heading>" section, up to the next top-level heading. */
  const bulletsOf = (heading) => {
    const re = new RegExp(`^#\\s+${heading}\\s*$`, 'm');
    const start = body.search(re);
    if (start < 0) return null;
    const section = body.slice(start + 1);
    const nextH1 = section.search(/^#\s+/m);
    return (nextH1 >= 0 ? section.slice(0, nextH1) : section)
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l.startsWith('- '))
      .map((l) => l.slice(2).trim())
      .filter(Boolean);
  };

  const en = bulletsOf('Script');
  if (!en || !en.length) throw new Error(`No "- " narration lines found under "# Script" in ${file}`);

  // Urdu is optional, but if it is there it must pair 1:1 — a caption drifting one line
  // out of step with the voice is worse than no Urdu at all, so this fails loudly.
  const ur = bulletsOf('Script \\(Urdu\\)');
  if (ur && ur.length !== en.length)
    throw new Error(
      `${file}: "# Script" has ${en.length} lines but "# Script (Urdu)" has ${ur.length}. ` +
      `They must pair one to one.`);

  const strip = (t) => t.replace(/\*\*(.+?)\*\*/g, '$1').trim();
  const phrases = en.map((text, i) => ({
    text, plain: strip(text),
    ...(ur ? { textUr: ur[i], plainUr: strip(ur[i]) } : {}),
  }));

  return { meta, phrases, hasUrdu: !!ur, file };
}

export const spokenWords = (phrases) => phrases.reduce((n, p) => n + p.plain.split(/\s+/).length, 0);
