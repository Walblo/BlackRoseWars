import { parseCSV, numeric, filterSpells, summarize } from './model.mjs?v=4';

const get = id => document.getElementById(id);
const make = (tag, value, className) => {
  const node = document.createElement(tag);
  if (value !== undefined) node.textContent = value;
  if (className) node.className = className;
  return node;
};
const chosen = id => new Set([...get(id).querySelectorAll('input:checked')].map(input => input.value));
const effectFilters = ['damage', 'element', 'target', 'type'];
const localImages = new Map();
const cardImageTypes = ['image/png', 'image/jpeg', 'image/webp'];
const supplementalScans = new Set([
  'a-burning-world', 'burning-the-sky', 'cursed-lantern', 'natural-invocation'
]);
let previewImageUrl;
const integer = new Intl.NumberFormat();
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
  box.replaceChildren(make('p', [spell.deck, spell.expansion, spell.copies === null ? 'Copies unknown' : spell.copies + ' copies'].join(' · '), 'hint'));
  const controls = make('div', undefined, 'preview-controls');
  const flip = make('button', 'Flip card', 'secondary');
  flip.type = 'button';
  flip.hidden = true;
  flip.setAttribute('aria-pressed', 'false');
  const picker = make('input');
  picker.type = 'file';
  picker.accept = cardImageTypes.join(',');
  picker.setAttribute('aria-label', 'Choose an image for ' + spell.title);
  const imageStatus = make('p', undefined, 'hint');
  imageStatus.setAttribute('role', 'status');
  controls.append(flip, picker);
  box.append(controls, imageStatus);
  const image = make('img', undefined, 'local-card-image');
  image.alt = spell.title + ' card';
  image.hidden = true;
  box.append(image);
  flip.addEventListener('click', () => {
    flip.setAttribute('aria-pressed', String(image.classList.toggle('is-flipped')));
  });
  image.addEventListener('load', () => {
    image.hidden = false;
    image.classList.remove('is-flipped');
    flip.setAttribute('aria-pressed', 'false');
    flip.hidden = false;
  });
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
  function showImage(file) {
    if (previewImageUrl) URL.revokeObjectURL(previewImageUrl);
    previewImageUrl = URL.createObjectURL(file);
    image.src = previewImageUrl;
    image.hidden = false;
    imageStatus.textContent = '';
  }
  image.addEventListener('error', () => {
    image.hidden = true;
    flip.hidden = true;
    imageStatus.textContent = 'The card image could not be loaded.';
  });
  picker.addEventListener('change', () => {
    const file = picker.files[0];
    if (!file) return;
    if (cardImageTypes.includes(file.type)) {
      localImages.set(spell.spell_id, file);
      showImage(file);
    } else imageStatus.textContent = 'Choose a PNG, JPEG, or WebP image.';
    picker.value = '';
  });
  const file = localImages.get(spell.spell_id);
  if (file) showImage(file);
  else {
    const scan = spell.spell_id.slice(6);
    const numberedScan = /^spell-\d{3}-\d{2}$/.test(spell.spell_id);
    if (numberedScan || supplementalScans.has(scan)) {
      image.src = numberedScan && document.querySelector('meta[name="local-card-library"]')
        ? './local-cards/' + scan + '.png'
        : './card-images/' + scan + '.webp';
      image.hidden = false;
    } else imageStatus.textContent = 'No scan is available for this spell.';
  }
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
    annotations: [{ text: 'No matching cards', showarrow: false, x: .5, y: .5, xref: 'paper', yref: 'paper' }]
  }, charts);
}

function refresh() {
  const mage = mages.find(entry => entry.mage_id === get('mage').value);
  renderMage(mage);
  pool = filterSpells(spells, {
    decks: chosen('decks'), expansions: chosen('expansions'), mageId: mage?.mage_id,
    ...Object.fromEntries(effectFilters.map(id => [id, get(id).value]))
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
  const byDeck = Object.create(null), types = Object.create(null);
  for (const spell of pool) {
    byDeck[spell.deck] = (byDeck[spell.deck] ?? 0) + (spell.copies ?? 0);
    for (const effect of spell.matchingEffects) {
      const type = effect.type || 'Unknown';
      types[type] = (types[type] ?? 0) + 1;
    }
  }
  plotBars('school-chart', byDeck, '#dc8099');
  plotBars('type-chart', types, '#d6ad78');
  table.clear().rows.add(pool).draw();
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
      deckId: row.school_id || row.category,
      deck: schools.get(row.school_id) || (row.category === 'forgotten' ? 'Forgotten spells' : 'Personal spells'),
      character: mages.find(mage => mage.mage_id === row.mage_id)?.mage_name || '',
      expansion: expansions.get(row.expansion_id) || 'Unknown',
      types: [...new Set(effects.map(e => e.type).filter(Boolean))].join(' / ') || '—',
      elements: [...new Set(effects.map(e => e.element).filter(Boolean))].join(' / ') || '—' };
  });
  spellById = new Map(spells.map(spell => [spell.spell_id, spell]));
  const alphabetical = ([, a], [, b]) => a.localeCompare(b);
  fillChecklist('decks', [...schools, ['custom', 'Personal spells'], ['forgotten', 'Forgotten spells']].sort(alphabetical));
  const effects = spells.flatMap(spell => spell.effects);
  for (const filter of effectFilters) {
    const values = [...new Set(effects.map(effect => effect[filter]).filter(value => value !== '' && value !== null))];
    values.sort(filter === 'damage' ? (a, b) => a - b : (a, b) => a.localeCompare(b));
    for (const value of values) get(filter).add(new Option(String(value), String(value)));
  }
  const spellProducts = new Set(spells.map(spell => spell.expansion_id));
  fillChecklist('expansions', [...expansions].filter(([id]) => spellProducts.has(id)).sort(alphabetical));
  for (const mage of mages) get('mage').add(new Option(mage.mage_name, mage.mage_id));

  const textRenderer = DataTable.render.text();
  // Keep the headings and data in the same asset across deployments.
  get('spell-table').replaceChildren();
  table = new DataTable('#spell-table', {
    pageLength: 10, order: [[0, 'asc']],
    language: { search: 'Search cards', emptyTable: 'No spells match these filters' },
    columns: [
      { title: 'Spell', data: 'title', render: (title, type, spell) => {
        if (type !== 'display') return title;
        const button = make('button', title, 'card-link');
        button.type = 'button';
        button.addEventListener('click', () => preview(spell));
        return button;
      }},
      ...Object.entries({ deck: 'Deck', character: 'Character', expansion: 'Expansion', types: 'Type', elements: 'Element' })
        .map(([data, title]) => ({ title, data, render: textRenderer })),
      { title: 'Base damage', ...panelColumn(effect => String(effect.damage ?? '—'), true) },
      { title: 'Targeting', ...panelColumn(targeting) },
      { title: 'Copies', data: 'copies', render: (value, type) => type === 'display' ? value ?? '—' : value ?? -1 }
    ]
  });
  for (const id of ['decks', 'expansions', 'mage', ...effectFilters]) get(id).addEventListener('change', refresh);
  for (const button of document.querySelectorAll('[data-list]')) button.addEventListener('click', () => {
    for (const input of get(button.dataset.list).querySelectorAll('input')) input.checked = button.dataset.value === 'true';
    refresh();
  });
  get('card-images').addEventListener('change', event => {
    for (const file of event.target.files) {
      if (!cardImageTypes.includes(file.type)) continue;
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
    for (const id of ['decks', 'expansions']) for (const input of get(id).querySelectorAll('input')) input.checked = true;
    for (const id of ['mage', ...effectFilters]) get(id).value = '';
    table.search('').order([[0, 'asc']]);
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
