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

export function matchesEffect(effect, { damage, element, target, type }) {
  return (!damage || (damage === 'unlisted' ? effect.damage === null : effect.damage === Number(damage))) &&
    (!element || effect.element === element) && (!target || effect.target === target) && (!type || effect.type === type);
}

export function filterSpells(spells, { decks, expansions, mageId, ...criteria }) {
  return spells.flatMap(spell => {
    if (!decks.has(spell.deckId) || !expansions.has(spell.expansion_id) || (mageId && spell.mage_id !== mageId)) return [];
    const matchingEffects = spell.effects.filter(effect => matchesEffect(effect, criteria));
    return matchingEffects.length ? [{ ...spell, matchingEffects }] : [];
  });
}

export function summarize(pool) {
  const copies = pool.reduce((sum, spell) => sum + (spell.copies ?? 0), 0);
  const damage = pool.flatMap(spell => spell.matchingEffects.map(effect => effect.damage)).filter(value => value !== null);
  return {
    copies, designs: pool.length,
    averageDamage: damage.length ? damage.reduce((sum, value) => sum + value, 0) / damage.length : null,
    damageSample: damage.length,
    marked: pool.filter(spell => spell.instability === 1).length
  };
}
