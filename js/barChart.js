import { Store } from './store.js';
import { getVal, getNationalVal, getDivisionMean } from './utils.js';

export class BarChart {
  constructor(sel) {
    this.el = d3.select(sel);
    this.m = { l: 70, r: 70, t: 60, b: 50 };

    this.updateDimensions();

    this.svg = this.el.append('svg')
      .attr('width', '100%')
      .attr('height', '100%')
      .style('display', 'block');

    this.g = this.svg.append('g')
      .attr('transform', `translate(${this.m.l},${this.m.t})`);

    this.x = d3.scaleLinear().range([0, this.innerW]);
    this.y = d3.scaleBand().range([0, this.innerH]).padding(0.12);

    this.colorPalette = [
      '#5B8FF9', '#5AD8A6', '#F6BD16', '#E8684A', '#6DC8EC',
      '#9270CA', '#FF9D4D', '#269A99', '#FF99C3'
    ];

    // Drill-down state
    this.currentCategory = null;
    this.categoryStack = [];

    this._resizeTimeout = null;
    this._onResize = () => {
      clearTimeout(this._resizeTimeout);
      this._resizeTimeout = setTimeout(() => {
        this.updateDimensions();
        this.update();
      }, 150);
    };
    window.addEventListener('resize', this._onResize);
  }

  updateDimensions() {
    const rect = this.el.node().getBoundingClientRect();
    this.w = Math.max(300, rect.width);
    this.h = Math.max(200, rect.height);
    this.innerW = this.w - this.m.l - this.m.r;
    this.innerH = this.h - this.m.t - this.m.b;

    if (this.x) {
      this.x.range([0, this.innerW]);
      this.y.range([0, this.innerH]);
    }
  }

  getCategoryColor(category, index) {
    return this.colorPalette[index % this.colorPalette.length];
  }

  formatCategoryLabel(cat) {
    if (cat === 'Education and Communication') {
      return 'Educ. Comm';
    }
    if (cat === 'Private transportation') {
        return 'Private Transp.';
    }
    if (cat === 'Household furnishings and operations') {
        return 'Household';
    }
    if (cat === 'Food away from home') {
        return "Food Away";
    }
    if (cat === 'Fuels and utilities') {
        return "Fuels & Utilities";
    }
      if (cat === "Meats, poultry, fish, and eggs") {
          return "Meats & Poultry";
      }
      if (cat === "Nonalcoholic beverages and beverage materials") {
          return "Non-Alc Bevs.";
      }
      if (cat === "Cereals and bakery products") {
          return "Cereal & Bakery";
      }
      if (cat === "Other food at home") {
          return "Other Food";
      }
      if (cat === "Fruits and vegetables") {
          return "Fruits & Veggies";
      }
      if (cat === "Rent of primary residence") {
          return "Rent (Primary)";
      }
      if (cat === "Owners' equivalent rent of residences") {
          return "Owner's Rent";
      }
      if (cat === "New and used motor vehicles") {
          return "New/Used Vehicles";
      }
      return cat;
  }

  /**
   * Get categories to display based on current drill-down state
   * FIXED: Now returns ALL selected categories when at top level
   */
  getCurrentCategories() {
    // If at top level, return all selected categories from Store
    if (!this.currentCategory) {
      const selectedCats = Store.selectedCategories || [Store.selectedCategory];
      return selectedCats;
    }

    // If drilled down, check hierarchy for children
    if (Store.hierarchyData && Store.hierarchyData.hierarchy) {
      const hierarchy = Store.hierarchyData.hierarchy;
      const categoryInfo = hierarchy[this.currentCategory];
      
      if (categoryInfo && categoryInfo.children) {
        const children = Object.keys(categoryInfo.children);
        // Return children if we have any
        if (children.length > 0) {
          return children;
        }
      }
    }

    // No children found - this is a leaf node, auto-navigate back
    // Return empty to trigger drillUp
    return [];
  }

  /**
   * Check if category can be drilled down
   * Now also checks if children have actual data at current level
   */
  canDrillDown(category) {
    if (!Store.hierarchyData || !Store.hierarchyData.hierarchy) return false;
    
    const hierarchy = Store.hierarchyData.hierarchy;
    const categoryInfo = hierarchy[category];
    
    if (!categoryInfo || !categoryInfo.children) return false;
    
    const children = Object.keys(categoryInfo.children);
    if (children.length === 0) return false;
    
    // Check if at least one child has data at current level
    const {level, focusCode, selectedQuarter: time} = Store;
    if (!focusCode || !time) return children.length > 0; // If no focus, assume drillable
    
    const hasDataChild = children.some(child => {
      const val = getVal(level, focusCode, child, time);
      return val != null;
    });
    
    return hasDataChild;
  }

  /**
   * Check if we have data for a category
   */
  hasDataForCategory(category, level, code, time) {
    const val = getVal(level, code, category, time);
    return val != null;
  }

  /**
   * Handle bar click - implements BLS-style interaction:
   * - Click to drill down if children exist
   * - Click on leaf node to go back up ONE level (not to root)
   * - Click on "All Items" does nothing (stays at top)
   */
  handleBarClick(category) {
    console.log(`[BarChart] Click on "${category}"`);
    console.log(`  currentCategory: "${this.currentCategory}"`);
    console.log(`  stack: [${this.categoryStack.map(s => s || 'null').join(', ')}]`);
    
    // "All Items" at top level - do nothing
    if (!this.currentCategory && category === 'All Items') {
      console.log(`  -> All Items at top, no action`);
      return;
    }

    // If category has children (can drill down), go deeper
    if (this.canDrillDown(category)) {
      console.log(`  -> Drilling down into "${category}"`);
      this.categoryStack.push(this.currentCategory);
      this.currentCategory = category;
      this.update();
      return;
    }

    // Leaf node clicked - go back up one level only
    // Only go back if we're actually drilled down
    if (this.currentCategory !== null) {
      console.log(`  -> Leaf node, going back up`);
      this.drillUp();
    }
  }

  /**
   * Go back to parent category (one level up)
   */
  drillUp() {
    console.log(`[BarChart] drillUp called`);
    console.log(`  before - currentCategory: "${this.currentCategory}", stack: [${this.categoryStack.map(s => s || 'null').join(', ')}]`);
    
    // Pop from stack to get parent
    if (this.categoryStack.length > 0) {
      this.currentCategory = this.categoryStack.pop();
    } else {
      // Stack is empty, go to top level
      this.currentCategory = null;
    }
    
    console.log(`  after - currentCategory: "${this.currentCategory}", stack: [${this.categoryStack.map(s => s || 'null').join(', ')}]`);
    this.update();
  }

  /**
   * Reset to top level
   */
  resetDrill() {
    this.currentCategory = null;
    this.categoryStack = [];
    this.update();
  }

  /**
   * Render breadcrumb navigation - simplified highlight style
   */
  renderBreadcrumb() {
    // Remove existing breadcrumb
    this.g.selectAll('.breadcrumb-group').remove();
    
    // Only show breadcrumb if we're drilled down
    if (!this.currentCategory) return;
    
    // Build full path from root to current
    const path = [];
    let current = this.currentCategory;
    
    // Work backwards through the stack to build the path
    const tempStack = [...this.categoryStack];
    while (tempStack.length > 0) {
      const parent = tempStack.pop();
      if (parent) {
        path.unshift(parent);
      }
    }
    path.push(this.currentCategory);
    
    const breadcrumbGroup = this.g.append('g')
      .attr('class', 'breadcrumb-group')
      .attr('transform', `translate(0, -35)`);
    
    // Breadcrumb trail with clickable items
    let xOffset = 0;
    const self = this;
    
    // Add "All" link to go back to root
    const allLink = breadcrumbGroup.append('g')
      .attr('class', 'breadcrumb-item')
      .style('cursor', 'pointer')
      .on('click', () => this.resetDrill());
    
    allLink.append('text')
      .attr('x', xOffset)
      .attr('y', 15)
      .attr('font-size', 12)
      .attr('fill', '#5B8FF9')
      .attr('font-weight', 400)
      .text('All');
    
    xOffset += 25;
    
    // Add path items
    path.forEach((cat, i) => {
      // Add separator
      breadcrumbGroup.append('text')
        .attr('x', xOffset)
        .attr('y', 15)
        .attr('font-size', 12)
        .attr('fill', '#999')
        .text(' › ');
      xOffset += 15;
      
      const isLast = i === path.length - 1;
      const displayName = cat.length > 15 ? cat.substring(0, 13) + '...' : cat;
      
      const crumbGroup = breadcrumbGroup.append('g')
        .attr('class', 'breadcrumb-item')
        .attr('transform', `translate(${xOffset}, 0)`);
      
      const crumb = crumbGroup.append('text')
        .attr('y', 15)
        .attr('font-size', 12)
        .attr('fill', isLast ? '#fff' : '#5B8FF9')
        .attr('font-weight', isLast ? 600 : 400)
        .text(displayName);
      
      // Make non-last items clickable to navigate back
      if (!isLast) {
        crumbGroup.style('cursor', 'pointer')
          .on('click', function() {
            // Find position in stack and truncate
            const targetIndex = self.categoryStack.indexOf(cat);
            if (targetIndex >= 0) {
              self.categoryStack = self.categoryStack.slice(0, targetIndex);
              self.currentCategory = cat;
            } else if (cat === path[0] && self.categoryStack[0] === null) {
              // First item after "All"
              self.categoryStack = [];
              self.currentCategory = cat;
            }
            self.update();
          })
          .on('mouseenter', function() {
            crumb.attr('text-decoration', 'underline');
          })
          .on('mouseleave', function() {
            crumb.attr('text-decoration', 'none');
          });
      }
      
      const bbox = crumb.node().getBBox();
      xOffset += bbox.width + 5;
    });
  }

  render() {
    this.update();
  }

  update() {
    const {level, focusCode, selectedQuarter: time, selectedRange} = Store;
    const categories = this.getCurrentCategories();

    this.updateDimensions();
    this.g.selectAll("*").remove();

    const currentTime = selectedRange ? selectedRange.end : time;

    // If categories is empty and we're drilled down, go back one level
    // This handles the case when clicking into a leaf node that has no children
    if ((!categories || categories.length === 0) && this.currentCategory !== null) {
      console.log(`[BarChart] No categories at "${this.currentCategory}", going back one level`);
      this.drillUp();
      return;
    }

    // Show "no data" state if basic requirements not met
    if (!time || !categories?.length || !focusCode) {
      this.showNoData();
      return;
    }

    // Render breadcrumb navigation
    this.renderBreadcrumb();

    // Prepare data pairs - FIXED: properly filter for available data
    const pairs = categories.map((cat, index) => {
      let v;
      if (selectedRange) {
        const times = Store.times.filter(t => t >= selectedRange.start && t <= selectedRange.end);
        const values = times.map(t => getVal(level, focusCode, cat, t)).filter(val => val != null);
        v = values.length > 0 ? d3.mean(values) : null;
      } else {
        v = getVal(level, focusCode, cat, currentTime);
      }

      // Skip categories without data
      if (v == null) return null;

      // Get national comparison value if enabled
      let comparisonV = null;
      if (Store.showNationalComparison && level !== 'Division') {
        if (selectedRange) {
          const times = Store.times.filter(t => t >= selectedRange.start && t <= selectedRange.end);
          const values = times.map(t => getNationalVal(cat, t)).filter(val => val != null);
          comparisonV = values.length > 0 ? d3.mean(values) : null;
        } else {
          comparisonV = getNationalVal(cat, currentTime);
        }
      }

      const canDrill = this.canDrillDown(cat);
      const isLeaf = !canDrill && this.currentCategory !== null;

      return {cat, v, comparisonV, colorIndex: index, canDrill, isLeaf};
    }).filter(Boolean).sort((a, b) => d3.descending(a.v, b.v));

    // If no data available
    if (!pairs.length) {
      // If we're drilled down and have no data, show a message but don't auto-navigate
      // Show no data - user can use breadcrumb to navigate back
      this.showNoData();
      return;
    }

    // Calculate average for division mean
    let avg;
    if (level === 'Division' && Store.useDivisionMean) {
      const allDivisions = ['New England', 'Middle Atlantic', 'East North Central', 'West North Central',
        'South Atlantic', 'East South Central', 'West South Central', 'Mountain', 'Pacific'];

      if (selectedRange) {
        const times = Store.times.filter(t => t >= selectedRange.start && t <= selectedRange.end);
        const values = [];
        times.forEach(t => {
          const mean = getDivisionMean(allDivisions, categories, t);
          if (mean != null) values.push(mean);
        });
        avg = values.length > 0 ? d3.mean(values) : d3.mean(pairs, d => d.v);
      } else {
        avg = getDivisionMean(allDivisions, categories, currentTime) || d3.mean(pairs, d => d.v);
      }
    } else {
      avg = d3.mean(pairs, d => d.v);
    }

    // Set scales
    const allValues = pairs.flatMap(d => [d.v, d.comparisonV].filter(v => v != null));
    this.x.domain([0, d3.max(allValues) * 1.05]);

    // Calculate bar height dynamically to fit all categories
    const maxBarHeight = 35;
    const minBarHeight = 20;
    const availableHeight = this.innerH;
    const calculatedBarHeight = Math.min(maxBarHeight, Math.max(minBarHeight, (availableHeight / pairs.length) * 0.85));
    
    const barAreaHeight = Math.min(this.innerH, pairs.length * (calculatedBarHeight + 5));
    const offsetY = Math.max(0, (this.innerH - barAreaHeight) / 2);

    this.y
      .domain(pairs.map(d => d.cat))
      .range([offsetY, offsetY + barAreaHeight])
      .padding(0.15);

    // Draw axes
    const xAxis = d3.axisBottom(this.x).ticks(5);
    const yAxis = d3.axisLeft(this.y)
      .tickFormat(cat => this.formatCategoryLabel(cat));

    this.g.append('g')
      .attr('class', 'x-axis')
      .attr('transform', `translate(0,${this.innerH})`)
      .call(xAxis);

    this.g.append('g')
      .attr('class', 'y-axis')
      .call(yAxis)
      .selectAll('text')
      .style('font-size', pairs.length > 8 ? '10px' : '11px');

    // Draw national comparison bars
    if (Store.showNationalComparison && level !== 'Division') {
      const comparisonBars = this.g.selectAll("rect.comparison-bar")
        .data(pairs.filter(d => d.comparisonV != null), d => d.cat);

      comparisonBars.join(
        enter => enter.append("rect")
          .attr("class", "comparison-bar")
          .attr("x", 0)
          .attr("y", d => this.y(d.cat))
          .attr("height", this.y.bandwidth())
          .attr("width", d => this.x(d.comparisonV))
          .attr("fill", "#ff7f0e")
          .attr("opacity", 0.3)
          .append("title")
          .text(d => `National: ${d3.format(".1f")(d.comparisonV)}`)
      );
    }

    // Draw division mean line
    if (level === 'Division' && Store.useDivisionMean) {
      this.g.append('line')
        .attr('class', 'mean-line')
        .attr('x1', this.x(avg))
        .attr('x2', this.x(avg))
        .attr('y1', 0)
        .attr('y2', this.innerH)
        .attr('stroke', '#ff6b6b')
        .attr('stroke-width', 2)
        .attr('stroke-dasharray', '5,5');

      this.g.append('text')
        .attr('x', this.x(avg))
        .attr('y', -5)
        .attr('text-anchor', 'middle')
        .attr('font-size', 10)
        .attr('fill', '#ff6b6b')
        .text(`Division Avg: ${d3.format('.1f')(avg)}`);
    }

    // Draw bars with BLS-style click interaction
    const self = this;
    const bars = this.g.selectAll("g.bar-group")
      .data(pairs, d => d.cat);

    bars.join(
      enter => {
        const barGroup = enter.append("g")
          .attr("class", "bar-group");

        // Main bar
        barGroup.append("rect")
          .attr("class", "bar")
          .attr("x", 0)
          .attr("y", d => this.y(d.cat))
          .attr("height", this.y.bandwidth())
          .attr("width", d => this.x(d.v))
          .attr("fill", d => this.getCategoryColor(d.cat, d.colorIndex))
          .attr("opacity", 0.85)
          .attr("rx", 2)
          .attr("ry", 2)
          .style("cursor", d => {
            // All Items at top level has no cursor change
            if (!self.currentCategory && d.cat === 'All Items') return 'default';
            // Everything else is clickable (either drill or back)
            return 'pointer';
          })
          .on("click", function(event, d) {
            self.handleBarClick(d.cat);
          })
          .on("mouseenter", function(event, d) {
            // Highlight on hover for clickable bars
            if (self.currentCategory || d.cat !== 'All Items') {
              d3.select(this)
                .attr("opacity", 1)
                .attr("stroke", "#333")
                .attr("stroke-width", 2);
            }
          })
          .on("mouseleave", function(event, d) {
            d3.select(this)
              .attr("opacity", 0.85)
              .attr("stroke", "none");
          })
          .append("title")
          .text(d => {
            let tooltip = `${d.cat}: ${d3.format(".1f")(d.v)}`;
            if (selectedRange) {
              tooltip += ` (Range Avg)`;
            }
            if (d.comparisonV != null) {
              const diff = d.v - d.comparisonV;
              const diffPercent = (diff / d.comparisonV * 100).toFixed(1);
              tooltip += `\nNational: ${d3.format(".1f")(d.comparisonV)} (${diffPercent >= 0 ? '+' : ''}${diffPercent}%)`;
            }
            if (level === 'Division' && Store.useDivisionMean) {
              const diff = d.v - avg;
              const diffPercent = (diff / avg * 100).toFixed(1);
              tooltip += `\nvs Division Mean: ${diffPercent >= 0 ? '+' : ''}${diffPercent}%`;
            }
            // Add interaction hint
            if (!self.currentCategory && d.cat === 'All Items') {
              // No hint for All Items at top
            } else if (d.canDrill) {
              tooltip += `\n\n🔍 Click to view subcategories`;
            } else if (d.isLeaf) {
              tooltip += `\n\n↩ Click to go back`;
            }
            return tooltip;
          });

        // Add drill indicator icon for categories with children
          barGroup.each(function(d) {
              if (d.canDrill && d.cat !== 'All Items') {  // Exclude All Items
                  const barG = d3.select(this);
                  const barWidth = self.x(d.v);

                  // Small chevron indicator
                  if (barWidth > 40) {
                      barG.append("text")
                          .attr("class", "drill-icon")
                          .attr("x", barWidth - 15)
                          .attr("y", self.y(d.cat) + self.y.bandwidth() / 2 + 4)
                          .attr("text-anchor", "middle")
                          .attr("font-size", 12)
                          .attr("fill", "#fff")
                          .attr("opacity", 0.8)
                          .text("›")
                          .style("pointer-events", "none");
                  }
              }
          });
      },
      update => update
        .transition().duration(600)
        .select("rect.bar")
        .attr("y", d => this.y(d.cat))
        .attr("height", this.y.bandwidth())
        .attr("width", d => this.x(d.v))
        .attr("fill", d => this.getCategoryColor(d.cat, d.colorIndex)),
      exit => exit.remove()
    );

    // Value labels
    const texts = this.g.selectAll("text.val")
      .data(pairs, d => d.cat);

    texts.join(
      enter => enter.append("text")
        .attr("class", "val")
        .attr("x", d => this.x(d.v) + 6)
        .attr("y", d => this.y(d.cat) + this.y.bandwidth() / 2 + 4)
        .text(d => d3.format(".1f")(d.v))
        .attr("fill", "#fff")
        .attr("font-size", pairs.length > 8 ? "10px" : "11px")
        .attr("font-weight", "600"),
      update => update
        .transition().duration(600)
        .attr("x", d => this.x(d.v) + 6)
        .attr("y", d => this.y(d.cat) + this.y.bandwidth() / 2 + 4)
        .text(d => d3.format(".1f")(d.v)),
      exit => exit.remove()
    );

    // Title
    const areaName = Store.code2name.get(`${level}|${focusCode}`) || focusCode;
    let title = `${areaName} — CPI`;
    
    if (this.currentCategory) {
      title += ` > ${this.currentCategory.length > 25 ? this.currentCategory.substring(0, 23) + '...' : this.currentCategory}`;
    } else {
      title += ` by Category`;
    }
    
    if (selectedRange) {
      title += ` (${selectedRange.start} to ${selectedRange.end})`;
    }

    const totalWidth = this.innerW + this.m.l + this.m.r;
    const titleX = totalWidth / 2 - this.m.l - (this.m.l - this.m.r) / 2;

    this.g.append('text')
      .attr('x', titleX)
      .attr('y', -40)
      .attr('text-anchor', 'middle')
      .attr('font-weight', 'bold')
      .attr('font-size', 14)
      .attr('fill', '#fff')
      .text(title);
  }

  showNoData() {
    this.g.selectAll('*').remove();
    this.updateDimensions();

    const centerX = this.w / 2 - this.m.l - 20;
    const centerY = this.h / 4 - this.m.t + 25;

    const noDataGroup = this.g.append('g')
      .attr('class', 'no-data-group')
      .attr('transform', `translate(${centerX}, ${centerY})`)
      .style('opacity', 0);

    noDataGroup.append('circle')
      .attr('r', 50)
      .attr('fill', 'url(#no-data-gradient-bar)')
      .attr('opacity', 0.1);

    const defs = this.svg.select('defs').empty() 
      ? this.svg.append('defs') 
      : this.svg.select('defs');
    
    const gradient = defs.append('radialGradient')
      .attr('id', 'no-data-gradient-bar');
    
    gradient.append('stop')
      .attr('offset', '0%')
      .attr('stop-color', '#5AD8A6')
      .attr('stop-opacity', 1);
    
    gradient.append('stop')
      .attr('offset', '100%')
      .attr('stop-color', '#5AD8A6')
      .attr('stop-opacity', 0);

    noDataGroup.append('circle')
      .attr('r', 45)
      .attr('fill', 'white')
      .attr('stroke', '#e0e0e0')
      .attr('stroke-width', 2)
      .style('filter', 'drop-shadow(0 2px 8px rgba(0,0,0,0.1))');

    noDataGroup.append('text')
      .attr('x', 0)
      .attr('y', 12)
      .attr('text-anchor', 'middle')
      .attr('font-size', '36px')
      .attr('opacity', 0.6)
      .text('📊');

    noDataGroup.append('text')
      .attr('x', 0)
      .attr('y', 75)
      .attr('text-anchor', 'middle')
      .attr('font-size', '16px')
      .attr('font-weight', '600')
      .attr('fill', '#333')
      .text('No data available');

    noDataGroup.append('text')
      .attr('x', 0)
      .attr('y', 98)
      .attr('text-anchor', 'middle')
      .attr('font-size', '13px')
      .attr('fill', '#888')
      .text('Please select a region to view breakdown');

    noDataGroup.transition()
      .duration(500)
      .style('opacity', 1);
  }

  destroy() {
    if (this._onResize) {
      window.removeEventListener('resize', this._onResize);
    }
  }
}