import { Store, Bus, emit } from './store.js';
import { MapView } from './map.js';
import { Timeline } from './timeline.js';
import { LineChart } from './lineChart.js';
import { BarChart } from './barChart.js';
import { allCodesOf, getVal, fmt } from './utils.js';

/**
 * Build index from main time series data
 */
function buildIndexFromJSON(data) {
  const index = new Map();
  const times = new Set();
  const cats = new Set();

  for (const [level, areas] of Object.entries(data)) {
    for (const [compositeKey, info] of Object.entries(areas)) {
      const code = info.area_code;
      const cat = info.category;
      for (const row of info.series) {
        const key = `${level}|${code}|${cat}|${row.time}`;
        index.set(key, +row.value);
        times.add(row.time);
        cats.add(cat);
        Store.code2name.set(`${level}|${code}`, info.area_name);
        Store.name2code.set(`${level}|${info.area_name}`, code);
      }
    }
  }

  Store.index = index;
  Store.times = Array.from(times).sort((a, b) => a.localeCompare(b));
  Store.categories = Array.from(cats);
}

/**
 * Merge hierarchy data (subcategories) into existing index
 */
function buildIndexFromHierarchyData(hierarchyData) {
  const timeSeries = hierarchyData.time_series;
  let addedCount = 0;
  const newCats = new Set();
  
  for (const [level, areas] of Object.entries(timeSeries)) {
    for (const [compositeKey, info] of Object.entries(areas)) {
      const code = info.area_code;
      const cat = info.category;
      
      // Add category to set
      if (cat && !Store.categories.includes(cat)) {
        newCats.add(cat);
      }
      
      for (const row of info.series) {
        const key = `${level}|${code}|${cat}|${row.time}`;
        
        // Only add if not exists (avoid overwriting main data)
        if (!Store.index.has(key)) {
          Store.index.set(key, +row.value);
          addedCount++;
        }
        
        // Update mappings
        Store.code2name.set(`${level}|${code}`, info.area_name);
        Store.name2code.set(`${level}|${info.area_name}`, code);
      }
    }
  }
  
  // Add new categories
  if (newCats.size > 0) {
    Store.categories = [...Store.categories, ...Array.from(newCats)];
  }
  
  console.log(`  • Added ${addedCount} subcategory data points`);
  console.log(`  • Total categories: ${Store.categories.length}`);
  
  return addedCount;
}

/**
 * Build national cache for quick lookups
 */
function buildNationalCache() {
  const nationalCache = new Map();
  Store.categories.forEach(cat => {
    Store.times.forEach(time => {
      const val = getVal('National', '0000', cat, time);
      if (val != null) {
        nationalCache.set(`${cat}|${time}`, val);
      }
    });
  });
  Store.nationalCache = nationalCache;
}

function updateNationalComparisonState() {
  const showNationalCheckbox = document.getElementById('show-national-comparison');
  if (showNationalCheckbox) {
    if (Store.level === 'Division') {
      showNationalCheckbox.disabled = true;
      showNationalCheckbox.checked = false;
      Store.showNationalComparison = false;
      const label = showNationalCheckbox.parentElement;
      if (label) {
        label.style.opacity = '0.5';
        label.style.cursor = 'not-allowed';
      }
    } else {
      showNationalCheckbox.disabled = false;
      const label = showNationalCheckbox.parentElement;
      if (label) {
        label.style.opacity = '1';
        label.style.cursor = 'pointer';
      }
    }
  }
}

function updateResetFocusButton() {
  const resetBtn = document.getElementById('reset-focus');
  if (!resetBtn) return;
  
  if (Store.focusCode) {
    resetBtn.classList.add('visible');
  } else {
    resetBtn.classList.remove('visible');
  }
}

function initFilterPanel() {
  const toggleBtn = document.getElementById('filter-toggle-btn');
  const panel = document.getElementById('filter-panel');
  const closeBtn = document.getElementById('close-filter-btn');
  const applyBtn = document.getElementById('apply-filters-btn');
  if (!toggleBtn || !panel) return;

  toggleBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    panel.classList.toggle('collapsed');
  });

  if (closeBtn) {
    closeBtn.addEventListener('click', () => {
      panel.classList.add('collapsed');
    });
  }

  document.addEventListener('click', (e) => {
    if (!panel.contains(e.target) && !toggleBtn.contains(e.target)) {
      panel.classList.add('collapsed');
    }
  });

  const resetFocusBtn = document.getElementById('reset-focus');
  if (resetFocusBtn) {
    resetFocusBtn.addEventListener('click', () => {
      Store.focusCode = null;
      emit('focus:change', { code: null });
    });
  }

  const categoryCheckboxes = document.querySelectorAll('#category-checkboxes input[type="checkbox"]');
  const selectAllCheckbox = document.getElementById('select-all-categories');

  if (selectAllCheckbox) {
    selectAllCheckbox.addEventListener('change', (e) => {
      const isChecked = e.target.checked;
      categoryCheckboxes.forEach(cb => {
        cb.checked = isChecked;
      });
      updateFilterSummary();
    });
  }

  categoryCheckboxes.forEach(cb => {
    cb.addEventListener('change', () => {
      const allChecked = Array.from(categoryCheckboxes).every(checkbox => checkbox.checked);
      if (selectAllCheckbox) {
        selectAllCheckbox.checked = allChecked;
      }

      const checkedBoxes = document.querySelectorAll('#category-checkboxes input[type="checkbox"]:checked');
      if (checkedBoxes.length === 0) {
        cb.checked = true;
        alert('You must select at least one category.');
      }
      updateFilterSummary();
    });
  });

  if (applyBtn) {
    applyBtn.addEventListener('click', () => {
      applyFilters();
      panel.classList.add('collapsed');
    });
  }
  updateFilterSummary();
}

function updateFilterSummary() {
  const summaryEl = document.getElementById('filter-summary');
  if (!summaryEl) return;

  const selectedCategories = Array.from(
    document.querySelectorAll('#category-checkboxes input[type="checkbox"]:checked')
  ).map(cb => cb.value);

  const summary = selectedCategories.length === 1
    ? selectedCategories[0].substring(0, 12) + (selectedCategories[0].length > 12 ? '...' : '')
    : `${selectedCategories.length} selected`;

  summaryEl.textContent = summary;
}

function applyFilters() {
  Store.selectedCategories = Array.from(
    document.querySelectorAll('#category-checkboxes input[type="checkbox"]:checked')
  ).map(cb => cb.value);

  const levelRadio = document.querySelector('input[name="level"]:checked');
  if (levelRadio) {
    emit('level:change', { level: levelRadio.value });
  }

  const showNationalCheckbox = document.getElementById('show-national-comparison');
  if (showNationalCheckbox && Store.level !== 'Division') {
    Store.showNationalComparison = showNationalCheckbox.checked;
  }

  emit('filters:change', {
    categories: Store.selectedCategories,
    showNational: Store.showNationalComparison
  });
}

(async function init() {
  console.log('🚀 Initializing CPI Dashboard...');
  
  // Load main data files
  const dataPromises = [
    d3.json('data/cpi_time_series.json'),
    d3.json('data/cpi_hierarchy.json'),
    d3.json('data/region_mapping.json'),
    d3.json('data/division_mapping.json'),
    d3.json('data/us-states-10m.json')
  ];
  
  const [timeSeries, hierarchy, regionMap, divisionMap, statesTopo] = await Promise.all(dataPromises);

  // Store main data
  Store.data = timeSeries;
  Store.hierarchy = hierarchy;
  Store.regionMap = regionMap;
  Store.divisionMap = divisionMap;
  Store.statesTopo = statesTopo;

  // Build main index
  console.log('📊 Building main index...');
  buildIndexFromJSON(timeSeries);
  buildNationalCache();
  console.log(`  • Main categories: ${Store.categories.length}`);
  console.log(`  • Time periods: ${Store.times.length}`);
  
  // Try to load hierarchy data (optional, for drill-down)
  try {
    console.log('🔍 Loading hierarchy data...');
    const hierarchyData = await d3.json('data/cpi_hierarchy_data.json');
    Store.hierarchyData = hierarchyData;
    
    if (hierarchyData && hierarchyData.time_series) {
      const added = buildIndexFromHierarchyData(hierarchyData);
      buildNationalCache(); // Rebuild cache with new categories
      
      console.log('✓ Drill-down enabled!');
      console.log(`  • Hierarchy categories: ${Object.keys(hierarchyData.hierarchy).length}`);
    }
  } catch (e) {
    console.log('ℹ️  Hierarchy data not found - drill-down disabled');
    console.log('   (This is optional - main features still work)');
  }

  // Set initial time
  if (Store.times.length > 0) {
    Store.selectedQuarter = Store.times[Store.times.length - 1];
    console.log(`  • Initial time: ${Store.selectedQuarter}`);
  }

  // Initialize UI
  initFilterPanel();
  
  // Initialize visualizations
  const mapView = new MapView('#map');
  const timeline = new Timeline('#timeline');
  const lineChart = new LineChart('#linechart');
  const barChart = new BarChart('#barchart');

  // Initial render
  mapView.render();
  timeline.render();
  lineChart.render();
  barChart.render();

    // Accessibility toggle: Colorblind-friendly line styles
    const cbToggle = document.getElementById('colorblind-mode-toggle');
    if (cbToggle) {
        cbToggle.addEventListener('change', (e) => {
            Store.colorBlindMode = e.target.checked;
            lineChart.update(); // re-render with accessible or standard lines
        });
    }


    function renderLegend() {
    const legendEl = document.getElementById('map-legend');
    if (!legendEl) return;

    legendEl.innerHTML = '';

    const title = document.createElement('div');
    title.textContent = 'CPI Value Range by Category';
    title.className = 'legend-title';
    title.style.marginBottom = '12px';
    title.style.fontWeight = 'bold';
    legendEl.appendChild(title);

    const categories = Store.selectedCategories || [Store.selectedCategory];
    const displayCategories = categories.length <= 3 ? categories : [categories[0], '...'];

    displayCategories.forEach(cat => {
      if (cat === '...') {
        const more = document.createElement('div');
        more.textContent = `+ ${categories.length - 1} more categories`;
        more.style.fontSize = '11px';
        more.style.color = '#666';
        more.style.fontStyle = 'italic';
        more.style.marginTop = '8px';
        legendEl.appendChild(more);
        return;
      }

      const catContainer = document.createElement('div');
      catContainer.style.marginBottom = '12px';

      const catLabel = document.createElement('div');
      catLabel.textContent = cat;
      catLabel.style.fontSize = '12px';
      catLabel.style.fontWeight = '600';
      catLabel.style.color = '#333';
      catLabel.style.marginBottom = '4px';
      catContainer.appendChild(catLabel);

      const gradientBar = document.createElement('div');
      gradientBar.style.display = 'flex';
      gradientBar.style.height = '20px';
      gradientBar.style.borderRadius = '4px';
      gradientBar.style.overflow = 'hidden';
      gradientBar.style.border = '1px solid #ddd';

      const categoryColors = {
        'All Items': { light: '#e3f2fd', dark: '#1565c0' },
        'Food and beverages': { light: '#fff3e0', dark: '#e65100' },
        'Housing': { light: '#f3e5f5', dark: '#6a1b9a' },
        'Apparel': { light: '#fce4ec', dark: '#c2185b' },
        'Transportation': { light: '#e0f2f1', dark: '#00695c' },
        'Medical care': { light: '#ffebee', dark: '#c62828' },
        'Recreation': { light: '#e8f5e9', dark: '#2e7d32' },
        'Education and communication': { light: '#e1f5fe', dark: '#0277bd' },
        'Other goods and services': { light: '#fff9c4', dark: '#f57f17' }
      };

      const colors = categoryColors[cat] || { light: '#e0e0e0', dark: '#424242' };
      gradientBar.style.background = `linear-gradient(to right, ${colors.light}, ${colors.dark})`;
      catContainer.appendChild(gradientBar);

      const scaleLabels = document.createElement('div');
      scaleLabels.style.display = 'flex';
      scaleLabels.style.justifyContent = 'space-between';
      scaleLabels.style.fontSize = '10px';
      scaleLabels.style.color = '#666';
      scaleLabels.style.marginTop = '2px';

      scaleLabels.innerHTML = '<span>200</span><span>260</span><span>320</span>';
      catContainer.appendChild(scaleLabels);

      legendEl.appendChild(catContainer);
    });

    const note = document.createElement('div');
    note.textContent = 'Lighter colors = lower CPI values';
    note.style.fontSize = '10px';
    note.style.color = '#999';
    note.style.fontStyle = 'italic';
    note.style.marginTop = '8px';
    legendEl.appendChild(note);
  }

  renderLegend();

  // Event listeners
  Bus.addEventListener('time:change', e => {
    Store.selectedQuarter = e.detail.quarter;
    Store.selectedRange = null;
    mapView.update();
    lineChart.update();
    barChart.update();
  });

  Bus.addEventListener('time:range', e => {
    Store.selectedRange = e.detail.range;
    mapView.update();
    lineChart.update();
    barChart.update();
  });

  Bus.addEventListener('level:change', e => {
    Store.level = e.detail.level;
    Store.focusCode = null;
    updateNationalComparisonState();
    mapView.update();
    lineChart.update();
    barChart.update();
    renderLegend();
    updateResetFocusButton();
  });

  Bus.addEventListener('focus:change', e => {
    Store.focusCode = e.detail.code;
    lineChart.update();
    barChart.update();
    mapView.update();
    updateResetFocusButton();
  });

  Bus.addEventListener('filters:change', e => {
    mapView.update();
    lineChart.update();
    barChart.update();
    renderLegend();
  });

  const levelControls = document.getElementById('map-levels');
  if (levelControls) {
    const inputs = Array.from(levelControls.querySelectorAll('input[name="level"]'));
    const initial = inputs.find(i => i.checked);
    if (initial) emit('level:change', { level: initial.value });

    levelControls.addEventListener('click', (e) => {
      const target = e.target;
      if (target && target.name === 'level') {
        inputs.forEach(i => { if (i !== target) i.checked = false; });
        target.checked = true;
        emit('level:change', { level: target.value });
      }
    });
  }

  const levelRadios = document.querySelectorAll('input[name="level"]');
  if (levelRadios.length) {
    const active = Array.from(levelRadios).find(r => r.checked);
    if (active && active.value !== 'National') {
      emit('level:change', { level: active.value });
    } else {
      const divisionRadio = document.getElementById('level-division');
      if (divisionRadio) {
        divisionRadio.checked = true;
        emit('level:change', { level: 'Division' });
      }
    }

    levelRadios.forEach(radio => {
      radio.addEventListener('change', e => {
        if (e.target.checked) {
          emit('level:change', { level: e.target.value });
        }
      });
    });
  }

  const catSelect = document.getElementById('category-select');
  if (catSelect) {
    catSelect.addEventListener('change', e => {
      const selected = e.target.value;
      Store.selectedCategory = selected;
      mapView.update();
      lineChart.update();
      barChart.update();
    });
  }

  updateNationalComparisonState();
  updateResetFocusButton();
  
  console.log('✅ Dashboard initialized successfully!');
  if (Store.hierarchyData) {
    console.log('💡 Tip: Click on bar chart items to drill down into subcategories');
  }
})();