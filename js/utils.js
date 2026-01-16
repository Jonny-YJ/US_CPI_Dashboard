// === utils.js ===
import { Store } from './store.js';

// Quarter → month mapping
export const Q2M = { Q1: 1, Q2: 4, Q3: 7, Q4: 10 };

// Convert "YYYY-QX" to JS Date
export function quarterToDate(qstr) {
  if (!qstr) return new Date();
  const [y, q] = qstr.split('-');
  const m = Q2M[q] ?? 1;
  return new Date(+y, m - 1, 1);
}

// Build global index for fast lookup
export function buildIndex(rows) {
  const idx = new Map();
  const times = new Set();
  const cats = new Set();

  for (const r of rows) {
    const level = r.level || r.Level || 'Unknown';
    const code = r.area_code || r.code || r.AreaCode || r.area || '0000';
    const name = r.area_name || r.name || r.AreaName || 'Unknown';
    const cat = r.category || r.Category || 'All Items';
    const time = r.time || `${r.year}-${r.quarter}` || 'Unknown';
    const value = +r.value;

    const key = `${level}|${code}|${cat}|${time}`;
    if (!Number.isNaN(value)) idx.set(key, value);

    times.add(time);
    cats.add(cat);
    // code2name uses composite key to avoid overwriting
    if (!Store.code2name.has(`${level}|${code}`)) {
      Store.code2name.set(`${level}|${code}`, name);
    }
    // Also store name2code mapping
    if (!Store.name2code.has(`${level}|${name}`)) {
      Store.name2code.set(`${level}|${name}`, code);
    }
  }

  const sortedTimes = Array.from(times).sort((a, b) => quarterToDate(a) - quarterToDate(b));
  const categories = Array.from(cats);
  return { index: idx, times: sortedTimes, categories };
}

// Build a unique key for a value
export const key = (level, code, cat, time) => `${level}|${code}|${cat}|${time}`;

function resolveCode(level, codeOrName) {
  const k = `${level}|${codeOrName}`;
  if (Store.name2code?.has(k)) return Store.name2code.get(k);
  return codeOrName;
}

// Get a specific value
export function getVal(level, code, cat, time) {
  if (!Store.index || !time) return null;
  const c = resolveCode(level, code);
  return Store.index.get(`${level}|${c}|${cat}|${time}`) ?? null;
}

// Compute mean CPI for a level
export function meanFor(level, codes, cat, time) {
  if (!time) return null;
  const arr = [];
  for (const c of codes) {
    const v = getVal(level, c, cat, time);
    if (v != null && !Number.isNaN(v)) arr.push(v);
  }
  return arr.length ? d3.mean(arr) : null;
}

// Get Division mean specifically (for comparing divisions against each other)
export function getDivisionMean(divisions, categories, time) {
  if (!time || !categories || categories.length === 0) return null;
  
  const arr = [];
  for (const div of divisions) {
    // Get value for each category
    for (const cat of categories) {
      const v = getVal('Division', div, cat, time);
      if (v != null && !Number.isNaN(v)) arr.push(v);
    }
  }
  return arr.length ? d3.mean(arr) : null;
}

// Hierarchy traversal (used for drill-down)
export function childrenOf(levelOrCode) {
  // hierarchy example: { National:{'U.S. city average':{regions:{...}}} }
  const h = Store.hierarchy?.National?.['U.S. city average']?.regions;
  if (!h) return [];
  if (levelOrCode === 'National') return Object.keys(h);
  if (h[levelOrCode]?.divisions) return Object.keys(h[levelOrCode].divisions);
  return [];
}

// Retrieve readable name
export function nameOf(level, code) {
  return Store.code2name.get(`${level}|${code}`) || code;
}

// Collect all codes under a level
export function allCodesOf(level) {
  switch (level) {
    case 'Region': 
      return ['Northeast', 'Midwest', 'South', 'West'];
    case 'Division':
      return [
        'New England', 'Middle Atlantic', 
        'East North Central', 'West North Central',
        'South Atlantic', 'East South Central', 'West South Central',
        'Mountain', 'Pacific'
      ];
    case 'Metro':
      const metroCodes = [];
      for (const [key, name] of Store.code2name.entries()) {
        if (key.startsWith('Metro|')) {
          metroCodes.push(key.split('|')[1]);
        }
      }
      return metroCodes;
    default:
      return [];
  }
}

// Format helpers
export const fmt = {
  pct: d => (d >= 0 ? '+' : '') + d3.format('.1%')(d),
  num: d3.format('.2f'),
};

export function getNationalVal(cat, time) {
  if (!Store.nationalCache) return null;
  return Store.nationalCache.get(`${cat}|${time}`) ?? null;
}

// Get aggregated value for multiple categories
export function getAggregatedVal(level, code, categories, time) {
  if (!categories || categories.length === 0) return null;
  
  if (categories.length === 1) {
    return getVal(level, code, categories[0], time);
  }
  
  // Calculate average of multiple categories
  const values = categories
    .map(cat => getVal(level, code, cat, time))
    .filter(v => v != null && !Number.isNaN(v));
  
  return values.length > 0 ? d3.mean(values) : null;
}

// Get National aggregated value for multiple categories
export function getNationalAggregatedVal(categories, time) {
  if (!categories || categories.length === 0) return null;
  
  if (categories.length === 1) {
    return getNationalVal(categories[0], time);
  }
  
  const values = categories
    .map(cat => getNationalVal(cat, time))
    .filter(v => v != null && !Number.isNaN(v));
  
  return values.length > 0 ? d3.mean(values) : null;
}

// Get range aggregated value
export function getRangeAggregatedVal(level, code, categories, range) {
  if (!range || !range.start || !range.end) return null;
  
  const times = Store.times.filter(t => t >= range.start && t <= range.end);
  const values = [];
  
  for (const time of times) {
    const val = getAggregatedVal(level, code, categories, time);
    if (val != null) values.push(val);
  }
  
  return values.length > 0 ? d3.mean(values) : null;
}

// Compute mean for multiple categories
export function meanForMultipleCategories(level, codes, categories, time) {
  if (!time || !categories || categories.length === 0) return null;
  
  const arr = [];
  for (const c of codes) {
    const v = getAggregatedVal(level, c, categories, time);
    if (v != null && !Number.isNaN(v)) arr.push(v);
  }
  return arr.length ? d3.mean(arr) : null;
}

// Parse metro city names
export function parseMetroCities(metroName) {
  if (!metroName) return { main: '', others: [] };
  
  const cities = metroName.split('-').map(c => c.trim());
  return {
    main: cities[0] || '',
    others: cities.slice(1)
  };
}
