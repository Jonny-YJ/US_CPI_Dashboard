import { Store, emit } from './store.js';
import { getVal, getAggregatedVal, getNationalAggregatedVal, getDivisionMean, meanForMultipleCategories } from './utils.js';

export class MapView {
  constructor(sel) {
    this.el = d3.select(sel);
    const rect = this.el.node().getBoundingClientRect();
    this.w = Math.max(320, Math.floor(rect.width || 980));
    this.h = Math.max(300, Math.floor(rect.height || 600));

    this.proj = d3.geoAlbersUsa().translate([this.w / 2, this.h / 2]).scale(this.w * 1.2);
    this.path = d3.geoPath(this.proj);

    this.svg = this.el.append('svg')
      .attr('width', this.w)
      .attr('height', this.h)
      .attr('viewBox', `0 0 ${this.w} ${this.h}`)
      .attr('preserveAspectRatio', 'xMidYMid meet')
      .style('width', '100%')
      .style('height', '100%');

    this.gStates = this.svg.append('g').attr('class', 'states');
    this.gHighlight = this.svg.append('g').attr('class', 'highlight-group');
    this.gBorders = this.svg.append('g').attr('class', 'borders');
    this.gMetros = this.svg.append('g').attr('class', 'metros');
    this.gLegend = this.svg.append('g').attr('class', 'color-legend');

    this.stateAbbr = new Map();
    this.tooltip = d3.select('#map-tooltip');
    if (this.tooltip.empty()) {
      this.tooltip = d3.select('body').append('div')
        .attr('id', 'map-tooltip')
        .attr('class', 'map-tooltip');
    }

    // Add click handler to map background to reset focus
    this.svg.on('click', (event) => {
      // Only reset if clicking directly on the SVG background, not on map elements
      if (event.target === this.svg.node()) {
        Store.focusCode = null;
        emit('focus:change', { code: null });
      }
    });

    this._resizeTimeout = null;
    this._onResize = () => {
      clearTimeout(this._resizeTimeout);
      this._resizeTimeout = setTimeout(() => this.resizeAndUpdate(), 120);
    };
    window.addEventListener('resize', this._onResize);
  }

  resizeAndUpdate() {
    const rect = this.el.node().getBoundingClientRect();
    const newW = Math.max(320, Math.floor(rect.width || this.w));
    const newH = Math.max(300, Math.floor(rect.height || this.h));
    if (newW === this.w && newH === this.h) return;
    this.w = newW; this.h = newH;
    this.svg.attr('viewBox', `0 0 ${this.w} ${this.h}`);
    this.svg.style('width', '100%').style('height', '100%');
    this.proj.translate([this.w / 2, this.h / 2]).scale(this.w * 1.2);
    this.path = d3.geoPath(this.proj);

    if (this.stateSel) this.stateSel.attr('d', this.path);
    if (this.gMetros) {
      this.gMetros.selectAll('circle.metro')
        .attr('cx', d => {
          const coords = this.proj([d.lon, d.lat]);
          return coords ? coords[0] : 0;
        })
        .attr('cy', d => {
          const coords = this.proj([d.lon, d.lat]);
          return coords ? coords[1] : 0;
        });
    }
  }

  render() {
    const statesObj = Store.statesTopo.objects.states || Object.values(Store.statesTopo.objects)[0];
    const states = topojson.feature(Store.statesTopo, statesObj).features;

    const FIPS2ABBR = {
      "01": "AL", "02": "AK", "04": "AZ", "05": "AR", "06": "CA", "08": "CO", "09": "CT",
      "10": "DE", "11": "DC", "12": "FL", "13": "GA", "15": "HI", "16": "ID", "17": "IL",
      "18": "IN", "19": "IA", "20": "KS", "21": "KY", "22": "LA", "23": "ME", "24": "MD",
      "25": "MA", "26": "MI", "27": "MN", "28": "MS", "29": "MO", "30": "MT", "31": "NE",
      "32": "NV", "33": "NH", "34": "NJ", "35": "NM", "36": "NY", "37": "NC", "38": "ND",
      "39": "OH", "40": "OK", "41": "OR", "42": "PA", "44": "RI", "45": "SC", "46": "SD",
      "47": "TN", "48": "TX", "49": "UT", "50": "VT", "51": "VA", "53": "WA", "54": "WV",
      "55": "WI", "56": "WY"
    };
    states.forEach(f => this.stateAbbr.set(f.id, FIPS2ABBR[f.id]));

    this.stateSel = this.gStates.selectAll('path.state')
      .data(states)
      .join('path')
      .attr('class', 'state')
      .attr('d', this.path)
      .attr('stroke', '#999')
      .attr('stroke-width', 0.5)
      .attr('fill', '#f5f5f5');

    this.update();
  }

    renderColorLegend() {
        this.gLegend.selectAll('*').remove();

        const { level } = Store;
        if (!level) return;

        // Position legend further right and down (closer to Florida)
        const legendX = this.w - 180;  // Moved to the right (adjust this value as needed)
        const legendY = this.h - 95;  // Moved further down

        const legendWidth = 180;
        const legendHeight = 80;

        // Background
        this.gLegend.append('rect')
            .attr('x', legendX)
            .attr('y', legendY)
            .attr('width', legendWidth)
            .attr('height', legendHeight)
            .attr('fill', 'white')
            .attr('stroke', '#ccc')
            .attr('stroke-width', 1)
            .attr('rx', 4)
            .attr('opacity', 0.95);

        // Title
        this.gLegend.append('text')
            .attr('x', legendX + 10)
            .attr('y', legendY + 20)
            .attr('font-size', 12)
            .attr('font-weight', 'bold')
            .attr('fill', '#333')
            .text(`${level} - CPI Value`);

        // Gradient bar
        const gradientBarY = legendY + 30;
        const gradientBarHeight = 20;

        // Create gradient definition
        const gradientId = `legend-gradient-${level}`;
        const defs = this.svg.select('defs').empty()
            ? this.svg.append('defs')
            : this.svg.select('defs');

        defs.selectAll(`#${gradientId}`).remove();
        const gradient = defs.append('linearGradient')
            .attr('id', gradientId)
            .attr('x1', '0%')
            .attr('x2', '100%');

        const levelColors = {
            'Region': { light: '#a8d5ff', dark: '#003d82' },
            'Division': { light: '#ffc27a', dark: '#8b3500' },
            'Metro': { light: '#b8e6b8', dark: '#1b5e1f' }
        };

        const colors = levelColors[level] || { light: '#e0e0e0', dark: '#424242' };

        gradient.append('stop')
            .attr('offset', '0%')
            .attr('stop-color', colors.light);

        gradient.append('stop')
            .attr('offset', '100%')
            .attr('stop-color', colors.dark);

        // Draw gradient rectangle
        this.gLegend.append('rect')
            .attr('x', legendX + 10)
            .attr('y', gradientBarY)
            .attr('width', legendWidth - 20)
            .attr('height', gradientBarHeight)
            .attr('fill', `url(#${gradientId})`)
            .attr('stroke', '#999')
            .attr('stroke-width', 0.5);

        // Dynamic labels based on current color range
        const minVal = this.currentColorRange ? this.currentColorRange.min : 200;
        const maxVal = this.currentColorRange ? this.currentColorRange.max : 320;
        const midVal = (minVal + maxVal) / 2;

        this.gLegend.append('text')
            .attr('x', legendX + 10)
            .attr('y', gradientBarY + gradientBarHeight + 14)
            .attr('font-size', 10)
            .attr('fill', '#666')
            .text(d3.format('.0f')(minVal));

        this.gLegend.append('text')
            .attr('x', legendX + legendWidth - 30)
            .attr('y', gradientBarY + gradientBarHeight + 14)
            .attr('font-size', 10)
            .attr('fill', '#666')
            .text(d3.format('.0f')(maxVal));

        this.gLegend.append('text')
            .attr('x', legendX + legendWidth / 2)
            .attr('y', gradientBarY + gradientBarHeight + 14)
            .attr('font-size', 9)
            .attr('fill', '#666')
            .attr('text-anchor', 'middle')
            .text('Lower ← → Higher');
    }


    update() {
    const { level, selectedCategories, selectedQuarter: time, selectedRange, focusCode } = Store;
    const categories = selectedCategories || [Store.selectedCategory];
    if (!Store.statesTopo || (!time && !selectedRange)) return;

    const currentTime = selectedRange ? selectedRange.end : time;

    const regionOf = {};
    for (const [region, states] of Object.entries(Store.regionMap)) {
      for (const s of states) regionOf[s] = region;
    }
    const divisionOf = {};
    for (const [div, states] of Object.entries(Store.divisionMap)) {
      for (const s of states) divisionOf[s] = div;
    }

    // Clear metro circles if not in metro mode
    if (level !== 'Metro') {
      this.gMetros.selectAll('*').remove();
    }

    if (level === 'Region' || level === 'Division') {
      const mapping = (level === 'Region') ? regionOf : divisionOf;
      const groupNames = Array.from(new Set(Object.values(mapping)));

      // Calculate all values for the current time/range to determine dynamic color scale
      const allValues = [];
      groupNames.forEach(group => {
        let value;
        if (selectedRange) {
          value = this.getRangeAggregatedValue(level, group, categories, selectedRange);
        } else {
          value = getAggregatedVal(level, group, categories, currentTime);
        }
        if (value != null) {
          allValues.push(value);
        }
      });

      // Calculate dynamic min/max with some padding for better color distinction
      let minVal = d3.min(allValues);
      let maxVal = d3.max(allValues);
      
      // Add 5% padding to make color differences more visible
      const range = maxVal - minVal;
      const padding = range * 0.05;
      minVal = minVal - padding;
      maxVal = maxVal + padding;

      // Store the dynamic range for use in color scaling
      this.currentColorRange = { min: minVal, max: maxVal };

      // Calculate mean based on level
      let avg;
      if (level === 'Division' && Store.useDivisionMean) {
        if (selectedRange) {
          const times = Store.times.filter(t => t >= selectedRange.start && t <= selectedRange.end);
          const values = [];
          times.forEach(t => {
            const mean = getDivisionMean(groupNames, categories, t);
            if (mean != null) values.push(mean);
          });
          avg = values.length > 0 ? d3.mean(values) : null;
        } else {
          avg = getDivisionMean(groupNames, categories, currentTime);
        }
      } else {
        if (selectedRange) {
          const times = Store.times.filter(t => t >= selectedRange.start && t <= selectedRange.end);
          const values = [];
          times.forEach(t => {
            const mean = meanForMultipleCategories(level, groupNames, categories, t);
            if (mean != null) values.push(mean);
          });
          avg = values.length > 0 ? d3.mean(values) : null;
        } else {
          avg = meanForMultipleCategories(level, groupNames, categories, currentTime);
        }
      }

      this.stateSel
        .attr('fill', d => {
          const stateAbbr = this.stateAbbr.get(d.id);
          const group = mapping[stateAbbr];
          if (!group) return '#ddd';

          let value;
          if (selectedRange) {
            value = this.getRangeAggregatedValue(level, group, categories, selectedRange);
          } else {
            value = getAggregatedVal(level, group, categories, currentTime);
          }

          if (value == null) return '#ddd';
          return this.getSimplifiedColor(level, value);
        })
        .attr('opacity', d => {
          const stateAbbr = this.stateAbbr.get(d.id);
          const group = mapping[stateAbbr];
          
          // If no focus is set, all states are normal opacity
          if (!focusCode) return 1;
          
          // If this state belongs to the focused group, keep it highlighted
          if (group === focusCode) return 1;
          
          // Otherwise, fade it out
          return 0.25;
        })
        .attr('stroke', '#999')
        .attr('stroke-width', 0.5)
        .style('cursor', 'pointer')
        .on('click', (event, d) => {
          event.stopPropagation();
          const stateAbbr = this.stateAbbr.get(d.id);
          const group = mapping[stateAbbr];
          if (group) {
            // Toggle focus: if clicking the same group, unfocus; otherwise focus on new group
            if (Store.focusCode === group) {
              Store.focusCode = null;
              emit('focus:change', { code: null });
            } else {
              Store.focusCode = group;
              emit('focus:change', { code: group });
            }
          }
        })
        .on('mouseenter', (event, d) => {
          const stateAbbr = this.stateAbbr.get(d.id);
          this.showTooltipForState(event, stateAbbr, selectedRange);
        })
        .on('mouseleave', () => {
          this.hideTooltip();
        });

      // Draw region/division outline for focused area
      this.gBorders.selectAll('*').remove();
      
      if (focusCode) {
        // Get all states that belong to the focused group
        const focusedStates = this.stateSel.data()
          .filter(d => {
            const stateAbbr = this.stateAbbr.get(d.id);
            const group = mapping[stateAbbr];
            return group === focusCode;
          });

        if (focusedStates.length > 0) {
          // Merge the states into a single outline
          const mergedGeometry = this.mergeStates(focusedStates);
          
          // Draw the merged outline
          this.gBorders.append('path')
            .datum(mergedGeometry)
            .attr('d', this.path)
            .attr('fill', 'none')
            .attr('stroke', '#414141f1')
            .attr('stroke-width', 1)
            .attr('stroke-linejoin', 'round')
            .style('pointer-events', 'none');
        }
      }
      
      this.renderColorLegend();
      return;
    }

    // Metro level
    if (level !== 'Metro') return;

    this.stateSel
      .attr('fill', '#f5f5f5')
      .attr('opacity', 1)
      .attr('stroke', '#999')
      .attr('stroke-width', 0.5)
      .style('cursor', 'default')
      .on('click', null)
      .on('mouseenter', null)
      .on('mouseleave', null);

    const metroData = [];
    const metroCoords = {
      'S12A': { lat: 33.749, lon: -84.388, name: 'Atlanta-Sandy Springs-Roswell, GA' },
      'S12B': { lat: 42.331, lon: -83.046, name: 'Detroit-Warren-Dearborn, MI' },
      'S23A': { lat: 29.760, lon: -95.369, name: 'Houston-The Woodlands-Sugar Land, TX' },
      'S23B': { lat: 32.776, lon: -96.797, name: 'Dallas-Fort Worth-Arlington, TX' },
      'S35A': { lat: 37.774, lon: -122.419, name: 'San Francisco-Oakland-Hayward, CA' },
      'S35B': { lat: 34.052, lon: -118.244, name: 'Los Angeles-Long Beach-Anaheim, CA' },
      'S35C': { lat: 47.606, lon: -122.332, name: 'Seattle-Tacoma-Bellevue, WA' },
      'S35D': { lat: 32.715, lon: -117.161, name: 'San Diego-Carlsbad, CA' },
      'S35E': { lat: 33.448, lon: -112.074, name: 'Phoenix-Mesa-Scottsdale, AZ' },
      'S37A': { lat: 38.575, lon: -121.479, name: 'Riverside-San Bernardino-Ontario, CA' },
      'S49A': { lat: 40.712, lon: -74.006, name: 'New York-Newark-Jersey City, NY-NJ-PA' },
      'S49B': { lat: 39.952, lon: -75.165, name: 'Philadelphia-Camden-Wilmington, PA-NJ-DE-MD' },
      'S49E': { lat: 42.361, lon: -71.057, name: 'Boston-Cambridge-Newton, MA-NH' },
      'A210': { lat: 41.878, lon: -87.630, name: 'Chicago-Naperville-Elgin, IL-IN-WI' },
      'A212': { lat: 39.099, lon: -94.578, name: 'Kansas City, MO-KS' },
      'A213': { lat: 44.977, lon: -93.265, name: 'Minneapolis-St. Paul-Bloomington, MN-WI' },
      'A311': { lat: 38.907, lon: -77.037, name: 'Washington-Arlington-Alexandria, DC-VA-MD-WV' },
      'A316': { lat: 39.290, lon: -76.612, name: 'Baltimore-Columbia-Towson, MD' },
      'A425': { lat: 25.761, lon: -80.191, name: 'Miami-Fort Lauderdale-West Palm Beach, FL' },
      'A427': { lat: 28.538, lon: -81.379, name: 'Orlando-Kissimmee-Sanford, FL' },
      'A428': { lat: 27.950, lon: -82.458, name: 'Tampa-St. Petersburg-Clearwater, FL' }
    };

    const allMetroValues = [];
    for (const [metroCode, coords] of Object.entries(metroCoords)) {
      const metroName = coords.name;
      let value;
      if (selectedRange) {
        value = this.getRangeAggregatedValue('Metro', metroCode, categories, selectedRange);
      } else {
        value = getAggregatedVal('Metro', metroCode, categories, currentTime);
      }

      if (value != null) {
        allMetroValues.push(value);
        metroData.push({
          name: metroName,
          code: metroCode,
          ...coords,
          value: value
        });
      }
    }

    if (metroData.length === 0) return;

    // Calculate dynamic min/max for metro values
    let minVal = d3.min(allMetroValues);
    let maxVal = d3.max(allMetroValues);
    
    // Add 5% padding to make color differences more visible
    const range = maxVal - minVal;
    const padding = range * 0.05;
    minVal = minVal - padding;
    maxVal = maxVal + padding;

    // Store the dynamic range for use in color scaling
    this.currentColorRange = { min: minVal, max: maxVal };

    // Create circles for metros
    const metros = this.gMetros.selectAll('circle.metro')
      .data(metroData, d => d.code);

    metros.join(
      enter => enter.append('circle')
        .attr('class', 'metro')
        .attr('r', 8)
        .attr('cx', d => {
          const coords = this.proj([d.lon, d.lat]);
          return coords ? coords[0] : 0;
        })
        .attr('cy', d => {
          const coords = this.proj([d.lon, d.lat]);
          return coords ? coords[1] : 0;
        })
        .attr('fill', d => this.getSimplifiedColor('Metro', d.value))
        .attr('stroke', d => d.code === focusCode ? '#0d6efd' : '#333')
        .attr('stroke-width', d => d.code === focusCode ? 3 : 1.5)
        .attr('opacity', d => {
          // If no focus, all are normal opacity
          if (!focusCode) return 0.85;
          // If this is the focused metro, highlight it
          if (d.code === focusCode) return 1;
          // Otherwise fade it
          return 0.25;
        })
        .style('cursor', 'pointer')
        .on('click', (event, d) => {
          event.stopPropagation();
          // Toggle focus
          if (Store.focusCode === d.code) {
            Store.focusCode = null;
            emit('focus:change', { code: null });
          } else {
            Store.focusCode = d.code;
            emit('focus:change', { code: d.code });
          }
        })
        .on('mouseenter', (event, d) => {
          // Only change stroke on hover, don't transform
          d3.select(event.currentTarget)
            .attr('stroke', '#ff6b00')
            .attr('stroke-width', 3);
          this.showTooltipForMetro(event, d, selectedRange);
        })
        .on('mouseleave', (event, d) => {
          // Restore original stroke
          d3.select(event.currentTarget)
            .attr('stroke', d.code === focusCode ? '#0d6efd' : '#333')
            .attr('stroke-width', d.code === focusCode ? 3 : 1.5);
          this.hideTooltip();
        }),
      update => update
        .attr('cx', d => {
          const coords = this.proj([d.lon, d.lat]);
          return coords ? coords[0] : 0;
        })
        .attr('cy', d => {
          const coords = this.proj([d.lon, d.lat]);
          return coords ? coords[1] : 0;
        })
        .attr('fill', d => this.getSimplifiedColor('Metro', d.value))
        .attr('stroke', d => d.code === focusCode ? '#0d6efd' : '#333')
        .attr('stroke-width', d => d.code === focusCode ? 3 : 1.5)
        .attr('opacity', d => {
          if (!focusCode) return 0.85;
          if (d.code === focusCode) return 1;
          return 0.25;
        })
    );

    this.renderColorLegend();
  }

  getRangeAggregatedValue(level, code, categories, range) {
    if (!range) return null;

    const times = Store.times.filter(t => t >= range.start && t <= range.end);
    const values = times.map(t => getAggregatedVal(level, code, categories, t))
      .filter(v => v != null);

    return values.length > 0 ? d3.mean(values) : null;
  }

  showTooltipForMetro(event, metroData, selectedRange) {
    const categories = Store.selectedCategories || [Store.selectedCategory];

    let html = `<div class="tooltip-header">${metroData.name}</div>`;

    if (selectedRange) {
      html += `<div class="tooltip-row">
        <span class="tooltip-label">Range Avg:</span>
        <span class="tooltip-value">${d3.format('.2f')(metroData.value)}</span>
      </div>`;
    } else {
      html += `<div class="tooltip-row">
        <span class="tooltip-label">CPI Value:</span>
        <span class="tooltip-value">${d3.format('.2f')(metroData.value)}</span>
      </div>`;
    }

    if (categories.length > 1) {
      html += `<div class="tooltip-categories">
        ${categories.length} categories aggregated
      </div>`;
    }

    this.tooltip.html(html)
      .style('left', (event.pageX + 15) + 'px')
      .style('top', (event.pageY - 28) + 'px')
      .style('pointer-events', 'none')
      .classed('show', true);
  }

  showTooltipForState(event, stateAbbr, selectedRange) {
    const { level, selectedQuarter: time } = Store;
    const categories = Store.selectedCategories || [Store.selectedCategory];
    const currentTime = selectedRange ? selectedRange.end : time;

    let groupCode, groupName;

    if (level === 'Region') {
      for (const [region, states] of Object.entries(Store.regionMap)) {
        if (states.includes(stateAbbr)) {
          groupCode = region;
          groupName = region;
          break;
        }
      }
    } else if (level === 'Division') {
      for (const [div, states] of Object.entries(Store.divisionMap)) {
        if (states.includes(stateAbbr)) {
          groupCode = div;
          groupName = div;
          break;
        }
      }
    }

    if (!groupCode) return;

    let value;
    if (selectedRange) {
      value = this.getRangeAggregatedValue(level, groupCode, categories, selectedRange);
    } else {
      value = getAggregatedVal(level, groupCode, categories, currentTime);
    }

    if (value == null) return;

    this.showTooltip(event, { name: groupName, value }, selectedRange);
  }

  showTooltip(event, data, selectedRange) {
    const categories = Store.selectedCategories || [Store.selectedCategory];
    const time = Store.selectedQuarter;

    let html = `<div class="tooltip-header">${data.name}</div>`;

    if (selectedRange) {
      html += `<div class="tooltip-row">
        <span class="tooltip-label">Range Avg:</span>
        <span class="tooltip-value">${d3.format('.2f')(data.value)}</span>
      </div>`;
    } else {
      html += `<div class="tooltip-row">
        <span class="tooltip-label">CPI Value:</span>
        <span class="tooltip-value">${d3.format('.2f')(data.value)}</span>
      </div>`;
    }

    if (categories.length > 1) {
      html += `<div class="tooltip-categories">
        ${categories.length} categories aggregated
      </div>`;
    }

    if (Store.showNationalComparison && Store.level !== 'Division') {
      const nationalVal = getNationalAggregatedVal(categories, time);
      if (nationalVal != null) {
        const diff = data.value - nationalVal;
        const diffPercent = (diff / nationalVal) * 100;
        const diffClass = diff >= 0 ? 'positive' : 'negative';
        const diffSymbol = diff >= 0 ? '+' : '';

        html += `<div class="tooltip-comparison">
          <div class="tooltip-row">
            <span class="tooltip-label">vs National:</span>
            <span class="tooltip-diff ${diffClass}">
              ${diffSymbol}${d3.format('.1f')(diffPercent)}%
            </span>
          </div>
          <div class="tooltip-row">
            <span class="tooltip-label">National CPI:</span>
            <span class="tooltip-value">${d3.format('.2f')(nationalVal)}</span>
          </div>
        </div>`;
      }
    }

    this.tooltip.html(html)
      .style('left', (event.pageX + 15) + 'px')
      .style('top', (event.pageY - 28) + 'px')
      .classed('show', true);
  }

  hideTooltip() {
    this.tooltip.classed('show', false);
  }

  // SIMPLIFIED: One color scheme per level with dynamic range
  getSimplifiedColor(level, value) {
    const levelColors = {
      'Region': { light: '#a8d5ff', dark: '#003d82' },      // More contrast Blue
      'Division': { light: '#fabf8eff', dark: '#b34400ff' },    // More contrast Orange
      'Metro': { light: '#b8e6b8', dark: '#1b5e1f' }        // More contrast Green
    };

    const colors = levelColors[level] || { light: '#e0e0e0', dark: '#424242' };

    // Use dynamic range if available, otherwise fall back to default
    const minVal = this.currentColorRange ? this.currentColorRange.min : 200;
    const maxVal = this.currentColorRange ? this.currentColorRange.max : 320;
    
    const normalizedValue = Math.max(0, Math.min(1, (value - minVal) / (maxVal - minVal)));

    const colorScale = d3.interpolate(colors.light, colors.dark);
    return colorScale(normalizedValue);
  }

  mergeStates(features) {
    const geojson = {
      type: "FeatureCollection",
      features: features
    };
    return topojson.merge(
      Store.statesTopo,
      features.map(f => Store.statesTopo.objects.states.geometries.find(g => g.id === f.id))
    );
  }
}