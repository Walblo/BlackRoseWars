import { parseCSV, numeric, buildPool, summarize, drawDistribution } from './model.mjs';

const get = id => document.getElementById(id);
const make = (tag, value, className) => {
  const node = document.createElement(tag);
  if (value !== undefined) node.textContent = value;
  if (className) node.className = className;
  return node;
};
const chosen = id => new Set([...get(id).querySelectorAll('input:checked')].map(input => input.value));
const targetIds = new Set();
const localImages = new Map();
let previewImageUrl;
const integer = new Intl.NumberFormat();
const percentage = new Intl.NumberFormat(undefined, { style: 'percent', maximumFractionDigits: 4 });
const charts = { responsive: true, displayModeBar: false };
const layout = {
  paper_bgcolor: 'transparent', plot_bgcolor: 'transparent',
  font: { color: '#e3d2dc', family: 'system-ui', size: 12 },
  margin: { l: 52, r: 12, t: 12, b: 52 },
  xaxis: { automargin: true, gridcolor: '#483748' },
  yaxis: { automargin: true, gridcolor: '#483748', rangemode: 'tozero' }
};
let pool = [], spells, schools, expansions, mages, table, spellById;

async function load(name) {
  const response = await fetch('./data/' + name + '.csv');
  if (!response.ok) throw new Error(name + ' dataset returned HTTP ' + response.status);
  return parseCSV(await response.text());
}

function fillChecklist(id, values) {
  get(id).replaceChildren(...values.map(([key, name]) => {
    const label = make('label', undefined, 'choice');
    const input = make('input');
    input.type = 'checkbox'; input.value = key; input.checked = true;
    label.append(input, document.createTextNode(name));
    return label;
  }));
}

function renderMage(mage) {
  const box = get('mage-info');
  box.hidden = !mage;
  box.replaceChildren();
  if (!mage) return;
  const personal = spellById.get(mage.personal_spell_id);
  if (personal) {
    const button = make('button', 'Personal spell · ' + personal.title, 'card-link');
    button.type = 'button';
    button.addEventListener('click', () => preview(personal));
    box.append(button);
  } else box.append(make('p', 'No personal spell recorded.'));
  const stats = ['health', 'hand_limit', 'movement', 'physical_attack'];
  const statNames = ['Health', 'Hand limit', 'Movement', 'Attack'];
  for (const [prefix, label] of [['standard','Standard'], ['asymmetric','Asymmetric'], ['alternate', mage.alternate_form || 'Alternate']]) {
    const items = stats.flatMap((stat, i) => mage[prefix + '_' + stat] === '' ? [] :
      [statNames[i] + ' ' + mage[prefix + '_' + stat]]);
    if (items.length) box.append(make('div', label + ' · ' + items.join(' · ')));
  }
  if (mage.favorite_schools_as_printed) box.append(make('div', 'Favorite schools · ' + mage.favorite_schools_as_printed));
  if (mage.asymmetric_abilities) box.append(make('p', mage.asymmetric_abilities));
  if (mage.special_abilities) box.append(make('p', mage.special_abilities));
  if (mage.review_notes) box.append(make('div', mage.review_notes, 'hint'));
}

const panelLabel = (effect, index) => effect.label
  ? effect.label[0].toUpperCase() + effect.label.slice(1)
  : 'Panel ' + (index + 1);

function targeting(effect) {
  return [effect.target, effect.color && effect.color + ' room',
    effect.range !== null ? 'Range ' + effect.range : effect.rangeSymbol && 'Range ' + effect.rangeSymbol]
    .filter(Boolean).join(' · ') || 'Unspecified';
}

function panelColumn(value, numericSort = false) {
  return { data: 'effects', render: (effects, type) => {
    if (type === 'sort' || type === 'type') {
      if (numericSort) return Math.max(-1, ...effects.map(effect => effect.damage ?? -1));
      return effects.map(value).join(' ');
    }
    const lines = effects.map((effect, index) => [panelLabel(effect, index), value(effect)]);
    if (type !== 'display') return lines.map(line => line.join(' ')).join(' ');
    const cell = make('div', undefined, 'panel-cell');
    for (const [label, text] of lines) {
      const line = make('div');
      line.append(make('span', label, 'side-label'), document.createTextNode(text));
      cell.append(line);
    }
    return cell;
  }};
}

function preview(spell) {
  get('preview-title').textContent = spell.title;
  const box = get('preview-body');
  box.replaceChildren(make('p', [spell.school, spell.expansion, spell.copies === null ? 'Copies unknown' : spell.copies + ' copies'].join(' · '), 'hint'));
  const file = localImages.get(spell.spell_id);
  if (file) {
    const image = make('img', undefined, 'local-card-image');
    previewImageUrl = URL.createObjectURL(file);
    image.src = previewImageUrl;
    image.alt = spell.title + ' card';
    box.append(image);
  }
  box.append(make('p', 'Center instability · ' + (spell.instability ?? 'Unknown')));
  const cards = make('div', undefined, 'preview-cards');
  for (const [index, effect] of spell.effects.entries()) {
    const section = make('section', undefined, 'effect');
    const banner = make('div', undefined, 'card-banner');
    const sigil = make('span', index === 0 ? '✦' : '✧');
    sigil.setAttribute('aria-hidden', 'true');
    banner.append(sigil, make('h3', panelLabel(effect, index)));
    section.append(banner);
    const stats = make('dl', undefined, 'card-stats');
    for (const [label, text] of [['Base damage', effect.damage ?? 'See effect'], ['Targeting', targeting(effect)]]) {
      stats.append(make('dt', label), make('dd', text));
    }
    section.append(stats);
    const details = [effect.type, effect.element,
      effect.instability !== null && 'Effect instability ' + effect.instability].filter(Boolean);
    if (details.length) section.append(make('p', details.join(' · '), 'hint'));
    section.append(make('p', effect.summary || 'Effect summary unavailable.'));
    cards.append(section);
  }
  box.append(cards);
  if (spell.review_notes) box.append(make('p', spell.review_notes, 'hint'));
  box.append(make('p', 'Spell ID · ' + spell.spell_id, 'hint'));
  if (spell.source_filename) box.append(make('p', spell.source_filename + (spell.source_page ? ' · page ' + spell.source_page : ''), 'hint'));
  get('preview').showModal();
}

function plotBars(id, counts, color) {
  const entries = Object.entries(counts).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  Plotly.react(get(id), entries.length ? [{
    type: 'bar', x: entries.map(e => e[0]), y: entries.map(e => e[1]),
    marker: { color }, hovertemplate: '%{x}<br>%{y}<extra></extra>'
  }] : [], entries.length ? layout : {
    ...layout, xaxis: { visible: false }, yaxis: { visible: false },
    annotations: [{ text: 'The pool is empty', showarrow: false, x: .5, y: .5, xref: 'paper', yref: 'paper' }]
  }, charts);
}

function refreshOdds() {
  const { copies, missingCopies } = summarize(pool);
  const targetCount = pool.reduce((count, spell) => count + (targetIds.has(spell.spell_id) ? spell.copies ?? 0 : 0), 0);
  const draws = get('draws');
  const threshold = get('threshold');
  draws.max = copies;
  if (Number(draws.value) > copies) draws.value = copies;
  const prefix = integer.format(targetCount) + ' target copies in ' + integer.format(copies) + ' known copies.';
  const hidePlot = message => { get('odds').textContent = prefix + ' ' + message; Plotly.purge(get('odds-chart')); get('odds-chart').hidden = true; };
  if (missingCopies) return hidePlot('Draw odds are unavailable because pool copy counts are incomplete.');
  if (!copies) return hidePlot('Add cards to build a pool.');
  const n = draws.valueAsNumber;
  const k = threshold.valueAsNumber;
  if (!Number.isInteger(n) || n < 0 || !Number.isInteger(k) || k < 1) {
    return hidePlot('Enter a whole number of draws and a positive target threshold.');
  }
  const distribution = drawDistribution(copies, targetCount, n);
  const chance = Math.min(1, distribution.filter(entry => entry.hits >= k).reduce((sum, entry) => sum + entry.probability, 0));
  get('odds').textContent = prefix + ' Chance of at least ' + k + ' hit' + (k === 1 ? '' : 's') + ' in ' + n + ' draws · ' + percentage.format(chance);
  get('odds-chart').hidden = false;
  Plotly.react(get('odds-chart'), [{
    type: 'bar', x: distribution.map(entry => entry.hits), y: distribution.map(entry => entry.probability),
    marker: { color: distribution.map(entry => entry.hits >= k ? '#dc8099' : '#7c6890') },
    hovertemplate: '%{x} hits<br>%{y:.4%}<extra></extra>'
  }], { ...layout, xaxis: { ...layout.xaxis, title: { text: 'Target copies drawn' }, dtick: 1 },
    yaxis: { ...layout.yaxis, tickformat: '.0%' }
  }, charts);
}

function refresh() {
  const mage = mages.find(entry => entry.mage_id === get('mage').value);
  renderMage(mage);
  pool = buildPool(spells, {
    schools: chosen('schools'), expansions: chosen('expansions'),
    personal: get('personal').checked, personalId: mage?.personal_spell_id,
    forgotten: get('forgotten').checked
  });
  const stats = summarize(pool);
  const metrics = [
    [integer.format(stats.designs), 'Spell designs'],
    [integer.format(stats.copies), 'Known copies'],
    [integer.format(stats.marked), 'Instability-marked designs'],
    [stats.averageDamage === null ? '—' : stats.averageDamage.toFixed(2), 'Mean base damage · n=' + stats.damageSample]
  ];
  get('metrics').replaceChildren(...metrics.map(([value, label]) => {
    const node = make('div', undefined, 'metric');
    node.append(make('strong', value), make('span', label));
    return node;
  }));
  const bySchool = Object.create(null), types = Object.create(null);
  for (const spell of pool) {
    bySchool[spell.school] = (bySchool[spell.school] ?? 0) + (spell.copies ?? 0);
    for (const effect of spell.effects) {
      const type = effect.type || 'Unknown';
      types[type] = (types[type] ?? 0) + 1;
    }
  }
  plotBars('school-chart', bySchool, '#dc8099');
  plotBars('type-chart', types, '#d6ad78');
  table.clear().rows.add(pool).draw();
  refreshOdds();
}

async function start() {
  const [spellRows, schoolRows, mageRows, expansionRows] = await Promise.all(['spells','schools','mages','expansions'].map(load));
  if (!globalThis.DataTable || !globalThis.Plotly) throw new Error('DataTables or Plotly could not load.');
  schools = new Map(schoolRows.map(row => [row.school_id, row.school_name]));
  expansions = new Map(expansionRows.map(row => [row.expansion_id, row.expansion_name]));
  mages = mageRows.sort((a, b) => a.mage_name.localeCompare(b.mage_name));
  spells = spellRows.map(row => {
    const effects = [1, 2].map(i => {
      const key = field => row['orientation_' + i + '_' + field];
      return { label: key('orientation'), type: key('spell_type'), element: key('element'), target: key('target'),
        color: key('room_color'), range: numeric(key('range')), rangeSymbol: key('range_symbol'),
        damage: numeric(key('damage')), instability: numeric(key('effect_instability')), summary: key('effect') };
    });
    return { ...row, effects, copies: numeric(row.copies), instability: numeric(row.center_instability),
      title: row.spell_name || 'Unnamed spell · ' + row.spell_id,
      school: schools.get(row.school_id) || (row.category === 'forgotten' ? 'Forgotten' : 'Personal'),
      expansion: expansions.get(row.expansion_id) || 'Unknown',
      types: [...new Set(effects.map(e => e.type).filter(Boolean))].join(' / ') || '—',
      elements: [...new Set(effects.map(e => e.element).filter(Boolean))].join(' / ') || '—' };
  });
  spellById = new Map(spells.map(spell => [spell.spell_id, spell]));
  const alphabetical = ([, a], [, b]) => a.localeCompare(b);
  fillChecklist('schools', [...schools].sort(alphabetical));
  const spellProducts = new Set(spells.map(spell => spell.expansion_id));
  fillChecklist('expansions', [...expansions].filter(([id]) => spellProducts.has(id)).sort(alphabetical));
  for (const mage of mages) get('mage').add(new Option(mage.mage_name, mage.mage_id));

  const textRenderer = DataTable.render.text();
  // Keep the headings and data in the same asset across deployments.
  get('spell-table').replaceChildren();
  table = new DataTable('#spell-table', {
    pageLength: 10, order: [[1, 'asc']],
    language: { search: 'Search cards', emptyTable: 'No spells in this pool' },
    columns: [
      { title: 'Odds', data: null, orderable: false, searchable: false, render: (_, type, spell) => {
        if (type !== 'display') return '';
        const input = make('input');
        input.type = 'checkbox'; input.checked = targetIds.has(spell.spell_id);
        input.setAttribute('aria-label', 'Target ' + spell.title);
        input.addEventListener('change', () => {
          if (input.checked) targetIds.add(spell.spell_id); else targetIds.delete(spell.spell_id);
          refreshOdds();
        });
        return input;
      }},
      { title: 'Spell', data: 'title', render: (title, type, spell) => {
        if (type !== 'display') return title;
        const button = make('button', title, 'card-link');
        button.type = 'button';
        button.addEventListener('click', () => preview(spell));
        return button;
      }},
      ...Object.entries({ school: 'School / deck', expansion: 'Expansion', types: 'Type', elements: 'Element' })
        .map(([data, title]) => ({ title, data, render: textRenderer })),
      { title: 'Base damage', ...panelColumn(effect => String(effect.damage ?? '—'), true) },
      { title: 'Targeting', ...panelColumn(targeting) },
      { title: 'Copies', data: 'copies', render: (value, type) => type === 'display' ? value ?? '—' : value ?? -1 }
    ]
  });
  table.on('draw', () => {
    table.rows({page: 'current'}).every(function () {
      const checkbox = this.node().querySelector('input[type=checkbox]');
      if (checkbox) checkbox.checked = targetIds.has(this.data().spell_id);
    });
  });
  for (const id of ['schools','expansions','mage','personal','forgotten']) get(id).addEventListener('change', refresh);
  for (const id of ['draws','threshold']) get(id).addEventListener('input', refreshOdds);
  for (const button of document.querySelectorAll('[data-list]')) button.addEventListener('click', () => {
    for (const input of get(button.dataset.list).querySelectorAll('input')) input.checked = button.dataset.value === 'true';
    refresh();
  });
  get('clear-targets').addEventListener('click', () => {
    targetIds.clear(); table.draw(false); refreshOdds();
  });
  get('card-images').addEventListener('change', event => {
    for (const file of event.target.files) {
      if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) continue;
      const stem = file.name.replace(/\.[^.]+$/, '').toLowerCase();
      const id = stem.startsWith('spell-') ? stem : 'spell-' + stem;
      if (spellById.has(id)) localImages.set(id, file);
    }
    get('image-status').textContent = localImages.size
      ? localImages.size + ' card images available in this tab.'
      : 'No files matched a spell ID.';
    event.target.value = '';
  });
  get('preview').addEventListener('close', () => {
    if (previewImageUrl) URL.revokeObjectURL(previewImageUrl);
    previewImageUrl = undefined;
  });
  get('reset').addEventListener('click', () => {
    for (const id of ['schools','expansions']) for (const input of get(id).querySelectorAll('input')) input.checked = true;
    get('mage').value = ''; get('personal').checked = true; get('forgotten').checked = false;
    get('draws').value = 5; get('threshold').value = 1;
    targetIds.clear(); table.search('').order([[1, 'asc']]);
    refresh();
  });
  get('status').hidden = true;
  get('workspace').hidden = false;
  refresh();
}

start().catch(error => {
  get('status').hidden = false;
  get('status').className = 'error';
  get('status').textContent = 'The archive could not load. ' + error.message;
});
