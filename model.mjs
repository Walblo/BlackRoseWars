export function parseCSV(text) {
  const rows = [];
  let row = [], field = '', quoted = false;
  text = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"' && field === '') quoted = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\r' || c === '\n') {
      row.push(field); rows.push(row); row = []; field = '';
      if (c === '\r' && text[i + 1] === '\n') i++;
    } else field += c;
  }
  if (quoted) throw new Error('Unclosed CSV field');
  if (field || row.length) { row.push(field); rows.push(row); }
  const headers = rows.shift();
  if (!headers?.length) throw new Error('Empty dataset');
  return rows.filter(cells => cells.some(Boolean)).map(cells => {
    if (cells.length !== headers.length) throw new Error('Malformed CSV row');
    return Object.fromEntries(headers.map((name, i) => [name, cells[i]]));
  });
}

export function numeric(value) {
  return /^\d+$/.test(value ?? '') && Number.isSafeInteger(Number(value)) ? Number(value) : null;
}

export function buildPool(spells, { schools, expansions, personal, personalId, forgotten }) {
  return spells.filter(spell => expansions.has(spell.expansion_id) && (
    (spell.category === 'school' && schools.has(spell.school_id)) ||
    (spell.category === 'custom' && personal && spell.spell_id === personalId) ||
    (spell.category === 'forgotten' && forgotten)
  ));
}

export function summarize(pool) {
  const copies = pool.reduce((sum, spell) => sum + (spell.copies ?? 0), 0);
  const damage = pool.flatMap(spell => spell.effects.map(effect => effect.damage)).filter(value => value !== null);
  return {
    copies, designs: pool.length, missingCopies: pool.filter(spell => spell.copies === null).length,
    averageDamage: damage.length ? damage.reduce((sum, value) => sum + value, 0) / damage.length : null,
    damageSample: damage.length,
    marked: pool.filter(spell => spell.instability === 1).length
  };
}

function logChoose(n, k) {
  let value = 0;
  for (let i = 1; i <= Math.min(k, n - k); i++) value += Math.log((n + 1 - i) / i);
  return value;
}

export function drawDistribution(total, targets, draws) {
  if (![total, targets, draws].every(n => Number.isSafeInteger(n) && n >= 0) ||
      targets > total || draws > total) throw new RangeError('Invalid draw parameters');
  const distribution = [];
  const denominator = logChoose(total, draws);
  for (let hits = Math.max(0, draws - total + targets); hits <= Math.min(targets, draws); hits++) {
    const probability = Math.exp(logChoose(targets, hits) + logChoose(total - targets, draws - hits) - denominator);
    distribution.push({ hits, probability });
  }
  const sum = distribution.reduce((value, entry) => value + entry.probability, 0);
  return distribution.map(entry => ({ ...entry, probability: entry.probability / sum }));
}
