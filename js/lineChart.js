import { Store } from './store.js';
import { getAggregatedVal, getNationalAggregatedVal, quarterToDate } from './utils.js';

export class LineChart {
    constructor(sel) {
        this.el = d3.select(sel);
        this.m = { l: 70, r: 70, t: 40, b: 50 };

        this.updateDimensions();

        this.svg = this.el.append('svg')
            .attr('width', '100%')
            .attr('height', '100%')
            .style('display', 'block');

        this.g = this.svg.append('g')
            .attr('transform', `translate(${this.m.l},${this.m.t})`);

        this.x = d3.scaleTime().range([0, this.innerW]);
        this.y = d3.scaleLinear().range([this.innerH, 0]);

        // Color-blind friendly palette
        this.colorPalette = [
            '#0077BB',
            '#33BBEE',
            '#009988', // teal
            '#EE7733', // orange
            '#CC3311', // red
            '#EE3377', // magenta
            '#BBBBBB', // grey
            '#000000'  // black
        ];

        // Original palette for default mode
        this.defaultPalette = [
            '#5B8FF9',
            '#5AD8A6',
            '#F6BD16',
            '#E8684A',
            '#6DC8EC',
            '#9270CA',
            '#FF9D4D',
            '#269A99',
            '#FF99C3'
        ];

        this.activePalette = this.defaultPalette;

        this.dashPatterns = [
            'none',       // solid
            '8,4',        // long dash
            '2,3',        // short dash
            '8,4,2,4',    // dash-dot
            '2,2',        // dotted
            '10,2,2,2',   // long dash-dot
            '6,3,2,3',    // dash-dot-dot
            '12,3'        // very long dash
        ];

        this.symbolTypes = [
            d3.symbolCircle,
            d3.symbolSquare,
            d3.symbolTriangle,
            d3.symbolDiamond,
            d3.symbolCross,
            d3.symbolStar
        ];

        this.pointSize = 40;

        // Handle resize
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
            this.y.range([this.innerH, 0]);
        }
    }

    getCategoryColor(category, index) {
        return this.activePalette[index % this.activePalette.length];
    }

    render() {
        this.update();
    }

    showNoData(message = 'No data available', subtitle = 'Please select a region or category') {
        this.g.selectAll('*').remove();

        const centerX = this.w / 2 - this.m.l - 20;
        const centerY = this.h / 4 - this.m.t + 25;

        const noDataGroup = this.g.append('g')
            .attr('class', 'no-data-group')
            .attr('transform', `translate(${centerX}, ${centerY})`)
            .style('opacity', 0);

        const defs = this.svg.select('defs').empty()
            ? this.svg.append('defs')
            : this.svg.select('defs');

        defs.select('#no-data-gradient').remove();

        const gradient = defs.append('radialGradient')
            .attr('id', 'no-data-gradient');

        gradient.append('stop')
            .attr('offset', '0%')
            .attr('stop-color', '#5B8FF9')
            .attr('stop-opacity', 1);

        gradient.append('stop')
            .attr('offset', '100%')
            .attr('stop-color', '#5B8FF9')
            .attr('stop-opacity', 0);

        noDataGroup.append('circle')
            .attr('r', 50)
            .attr('fill', 'url(#no-data-gradient)')
            .attr('opacity', 0.1);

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
            .text('📈');

        noDataGroup.append('text')
            .attr('x', 0)
            .attr('y', 75)
            .attr('text-anchor', 'middle')
            .attr('font-size', '16px')
            .attr('font-weight', '600')
            .attr('fill', '#333')
            .text(message);

        noDataGroup.append('text')
            .attr('x', 0)
            .attr('y', 98)
            .attr('text-anchor', 'middle')
            .attr('font-size', '13px')
            .attr('fill', '#888')
            .text(subtitle);

        noDataGroup.transition()
            .duration(500)
            .style('opacity', 1);
    }

    update() {
        const { level, focusCode, times } = Store;
        const useAccessibleLines = !!Store.colorBlindMode;
        this.activePalette = useAccessibleLines ? this.colorPalette : this.defaultPalette;

        const categories = Store.selectedCategories || [Store.selectedCategory];

        this.updateDimensions();

        if (!times?.length || !focusCode) {
            this.showNoData('No data available', 'Please select a region to view trends');
            return;
        }

        this.g.selectAll('*').remove();

        // Build series
        const allSeriesData = categories.map((cat, catIndex) => {
            const data = times.map(t => {
                const v = getAggregatedVal(level, focusCode, [cat], t);
                return v != null ? { t, date: quarterToDate(t), v, cat } : null;
            }).filter(Boolean);

            return {
                category: cat,
                index: catIndex,
                data,
                color: this.getCategoryColor(cat, catIndex),
                dash: useAccessibleLines
                    ? this.dashPatterns[catIndex % this.dashPatterns.length]
                    : 'none',
                symbolType: useAccessibleLines
                    ? this.symbolTypes[catIndex % this.symbolTypes.length]
                    : d3.symbolCircle
            };
        }).filter(s => s.data.length > 0);

        // National comparison data
        let nationalData = [];
        if (Store.showNationalComparison && level !== 'Division') {
            nationalData = times.map(t => {
                const v = getNationalAggregatedVal(categories, t);
                return v != null ? { t, date: quarterToDate(t), v } : null;
            }).filter(Boolean);
        }

        if (!allSeriesData.length) {
            this.showNoData('No data available', 'Try selecting different categories');
            return;
        }

        const allDataPoints = allSeriesData.flatMap(s => s.data);
        const allData = [...allDataPoints, ...nationalData];

        this.x.domain(d3.extent(allData, d => d.date));
        const [minVal, maxVal] = d3.extent(allData, d => d.v);
        this.y.domain([minVal * 0.98, maxVal * 1.02]);

        const xAxis = d3.axisBottom(this.x)
            .ticks(d3.timeYear.every(1))
            .tickFormat(d3.timeFormat('%Y'));
        const yAxis = d3.axisLeft(this.y).ticks(5);

        this.g.append('g')
            .attr('class', 'x-axis')
            .attr('transform', `translate(0,${this.innerH})`)
            .call(xAxis);

        this.g.append('g')
            .attr('class', 'y-axis')
            .call(yAxis);

        const line = d3.line()
            .x(d => this.x(d.date))
            .y(d => this.y(d.v))
            .curve(d3.curveMonotoneX);

        // National comparison line
        if (nationalData.length > 0 && Store.showNationalComparison) {
            this.g.append('path')
                .datum(nationalData)
                .attr('class', 'national-comparison-line')
                .attr('fill', 'none')
                .attr('stroke', '#ff7f0e')
                .attr('stroke-width', 2)
                .attr('stroke-dasharray', '5,5')
                .attr('d', line);

            const lastNational = nationalData[nationalData.length - 1];
            this.g.append('text')
                .attr('class', 'national-comparison-label')
                .attr('x', this.x(lastNational.date) + 5)
                .attr('y', this.y(lastNational.v))
                .attr('font-size', 10)
                .attr('fill', '#ff7f0e')
                .text('National');
        }

        // Series lines + points
        allSeriesData.forEach(series => {
            const categoryClass = series.category
                .replace(/\s+/g, '-')
                .replace(/[^a-zA-Z0-9-]/g, '');

            // Line with dash pattern
            this.g.append('path')
                .datum(series.data)
                .attr('class', `line-${categoryClass}`)
                .attr('fill', 'none')
                .attr('stroke', series.color)
                .attr('stroke-width', 2.5)
                .attr('stroke-dasharray', series.dash || 'none')
                .attr('d', line);

            if (useAccessibleLines) {
                // Symbol points in accessible mode
                const symbol = d3.symbol()
                    .type(series.symbolType || d3.symbolCircle)
                    .size(this.pointSize);

                this.g.selectAll(`path.point-${categoryClass}`)
                    .data(series.data)
                    .join('path')
                    .attr('class', `point point-${categoryClass}`)
                    .attr('d', symbol)
                    .attr('transform', d => `translate(${this.x(d.date)}, ${this.y(d.v)})`)
                    .attr('fill', series.color)
                    .attr('stroke', '#fff')
                    .attr('stroke-width', 0.8)
                    .append('title')
                    .text(d => `${series.category}\n${d.t}: ${d3.format('.2f')(d.v)}`);
            } else {
                // Simple circles in default mode
                this.g.selectAll(`circle.point-${categoryClass}`)
                    .data(series.data)
                    .join('circle')
                    .attr('class', `point point-${categoryClass}`)
                    .attr('r', 3)
                    .attr('cx', d => this.x(d.date))
                    .attr('cy', d => this.y(d.v))
                    .attr('fill', series.color)
                    .append('title')
                    .text(d => `${series.category}\n${d.t}: ${d3.format('.2f')(d.v)}`);
            }
        });

        // Shared tooltip
        let tooltip = d3.select('body').select('.chart-tooltip');
        if (tooltip.empty()) {
            tooltip = d3.select('body')
                .append('div')
                .attr('class', 'chart-tooltip')
                .style('position', 'absolute')
                .style('background', 'rgba(255,255,255,0.9)')
                .style('border', '1px solid #ccc')
                .style('border-radius', '4px')
                .style('padding', '5px 8px')
                .style('font-size', '12px')
                .style('color', '#333')
                .style('pointer-events', 'none')
                .style('display', 'none');
        }

        // Hover interactions – fully reversible now
        this.g.selectAll('.point')
            .on('mouseover', function (event, d) {
                const series = allSeriesData.find(s => s.data.includes(d));
                if (!series) return;

                const sel = d3.select(this);
                const tag = this.tagName.toLowerCase();

                if (tag === 'circle') {
                    // Default mode: enlarge + orange
                    sel
                        .attr('r', 6)
                        .attr('fill', 'orange');
                } else {
                    // Accessible mode: stronger stroke
                    sel
                        .attr('stroke', 'orange')
                        .attr('stroke-width', 2);
                }

                let tooltipHtml = `<strong>${d.t}</strong><br>`;
                if (categories.length > 1) {
                    tooltipHtml += `<span style="color: ${series.color}">${series.category}</span><br>`;
                }
                tooltipHtml += `Value: ${d3.format('.2f')(d.v)}`;

                tooltip
                    .style('display', 'block')
                    .html(tooltipHtml);
            })
            .on('mousemove', function (event) {
                tooltip
                    .style('left', (event.pageX + 12) + 'px')
                    .style('top', (event.pageY - 20) + 'px');
            })
            .on('mouseout', function (event, d) {
                const series = allSeriesData.find(s => s.data.includes(d));
                if (!series) return;

                const sel = d3.select(this);
                const tag = this.tagName.toLowerCase();

                if (tag === 'circle') {
                    // Revert default mode styling
                    sel
                        .attr('r', 3)
                        .attr('fill', series.color)
                        .attr('stroke', 'none');
                } else {
                    // Revert accessible mode styling
                    sel
                        .attr('stroke', '#fff')
                        .attr('stroke-width', 0.8);
                }

                tooltip.style('display', 'none');
            });

        // Range shading or current-quarter highlight
        if (Store.selectedRange) {
            allSeriesData.forEach(series => {
                const rangeData = series.data.filter(d =>
                    d.t >= Store.selectedRange.start && d.t <= Store.selectedRange.end
                );

                if (rangeData.length > 0) {
                    const area = d3.area()
                        .x(d => this.x(d.date))
                        .y0(this.innerH)
                        .y1(d => this.y(d.v))
                        .curve(d3.curveMonotoneX);

                    this.g.append('path')
                        .datum(rangeData)
                        .attr('fill', series.color)
                        .attr('fill-opacity', 0.15)
                        .attr('d', area);

                    const startPoint = rangeData[0];
                    const endPoint = rangeData[rangeData.length - 1];

                    [startPoint, endPoint].forEach(point => {
                        this.g.append('circle')
                            .attr('r', 5)
                            .attr('cx', this.x(point.date))
                            .attr('cy', this.y(point.v))
                            .attr('fill', series.color)
                            .attr('stroke', '#fff')
                            .attr('stroke-width', 2);
                    });

                    const avgValue = d3.mean(rangeData, d => d.v);
                    if (avgValue != null && categories.length === 1) {
                        this.g.append('line')
                            .attr('x1', this.x(startPoint.date))
                            .attr('x2', this.x(endPoint.date))
                            .attr('y1', this.y(avgValue))
                            .attr('y2', this.y(avgValue))
                            .attr('stroke', '#ff6b6b')
                            .attr('stroke-width', 2)
                            .attr('stroke-dasharray', '3,3');

                        this.g.append('text')
                            .attr('x', this.x(endPoint.date) + 5)
                            .attr('y', this.y(avgValue))
                            .attr('font-size', 11)
                            .attr('fill', '#ff6b6b')
                            .attr('font-weight', 600)
                            .text(`Avg: ${d3.format('.2f')(avgValue)}`);
                    }
                }
            });
        } else {
            const current = Store.selectedQuarter;
            allSeriesData.forEach(series => {
                const currentVal = series.data.find(d => d.t === current);
                if (currentVal) {
                    this.g.append('circle')
                        .attr('r', 5)
                        .attr('cx', this.x(currentVal.date))
                        .attr('cy', this.y(currentVal.v))
                        .attr('fill', 'orange')
                        .attr('stroke', '#222')
                        .attr('stroke-width', 1.5);
                }
            });
        }

        // Legend with matching line style + symbol
        if (categories.length > 1) {
            const legend = this.g.append('g')
                .attr('class', 'legend')
                .attr('transform', `translate(5, 5)`);

            allSeriesData.forEach((series, i) => {
                const legendRow = legend.append('g')
                    .attr('class', `legend-item legend-item-${i}`)
                    .attr('transform', `translate(0, ${i * 16})`)
                    .style('cursor', 'pointer')
                    .on('click', function () {
                        const isActive = d3.select(this).classed('inactive');
                        d3.select(this).classed('inactive', !isActive);

                        const categoryClass = series.category
                            .replace(/\s+/g, '-')
                            .replace(/[^a-zA-Z0-9-]/g, '');
                        const targetLine = d3.select(`path.line-${categoryClass}`);
                        const targetPoints = d3.selectAll(`.point-${categoryClass}`);

                        if (isActive) {
                            targetLine.transition().duration(300).style('opacity', 1);
                            targetPoints.transition().duration(300).style('opacity', 1);
                            d3.select(this).select('text').transition().duration(300).style('opacity', 1);
                            d3.select(this).selectAll('.legend-color, .legend-symbol')
                                .transition().duration(300).style('opacity', 1);
                        } else {
                            targetLine.transition().duration(300).style('opacity', 0.1);
                            targetPoints.transition().duration(300).style('opacity', 0.1);
                            d3.select(this).select('text').transition().duration(300).style('opacity', 0.4);
                            d3.select(this).selectAll('.legend-color, .legend-symbol')
                                .transition().duration(300).style('opacity', 0.3);
                        }
                    })
                    .on('mouseenter', function () {
                        if (!d3.select(this).classed('inactive')) {
                            const categoryClass = series.category
                                .replace(/\s+/g, '-')
                                .replace(/[^a-zA-Z0-9-]/g, '');
                            d3.select(`path.line-${categoryClass}`).attr('stroke-width', 4);
                            d3.selectAll(`.point-${categoryClass}`).attr('stroke-width', 1.5);

                            d3.select(this).select('rect.legend-highlight')
                                .transition().duration(200)
                                .style('opacity', 0.1);
                        }
                    })
                    .on('mouseleave', function () {
                        const categoryClass = series.category
                            .replace(/\s+/g, '-')
                            .replace(/[^a-zA-Z0-9-]/g, '');
                        d3.select(`path.line-${categoryClass}`).attr('stroke-width', 2.5);
                        d3.selectAll(`.point-${categoryClass}`).attr('stroke-width', 0.8);

                        d3.select(this).select('rect.legend-highlight')
                            .transition().duration(200)
                            .style('opacity', 0);
                    });

                legendRow.append('rect')
                    .attr('class', 'legend-highlight')
                    .attr('x', -2)
                    .attr('y', -8)
                    .attr('width', 170)
                    .attr('height', 16)
                    .attr('fill', series.color)
                    .attr('rx', 3)
                    .style('opacity', 0);

                legendRow.append('line')
                    .attr('class', 'legend-color')
                    .attr('x1', 0)
                    .attr('y1', 0)
                    .attr('x2', 18)
                    .attr('y2', 0)
                    .attr('stroke', series.color)
                    .attr('stroke-width', 2)
                    .attr('stroke-dasharray', series.dash || 'none');

                // Symbol sample
                const legendSymbol = d3.symbol()
                    .type(series.symbolType || d3.symbolCircle)
                    .size(this.pointSize);

                legendRow.append('path')
                    .attr('class', 'legend-symbol')
                    .attr('d', legendSymbol)
                    .attr('transform', 'translate(9, 0)')
                    .attr('fill', series.color)
                    .attr('stroke', '#fff')
                    .attr('stroke-width', 0.8);

                const label = series.category.length > 20
                    ? series.category.substring(0, 18) + '...'
                    : series.category;

                legendRow.append('text')
                    .attr('x', 22)
                    .attr('y', 3)
                    .attr('font-size', 10)
                    .attr('fill', '#333')
                    .attr('font-weight', '500')
                    .text(label)
                    .append('title')
                    .text(series.category);
            });

            const legendBox = legend.node().getBBox();
            const legendBg = legend.insert('rect', ':first-child')
                .attr('x', legendBox.x -2 )
                .attr('y', legendBox.y - 2)
                .attr('width', legendBox.width + 8)
                .attr('height', legendBox.height + 4)
                .attr('fill', 'rgba(255,255,255,0.65)')
                .attr('stroke', 'rgba(200,200,200,0.6)')
                .attr('stroke-width', 0.8)
                .attr('rx', 5)
                .style('pointer-events', 'none'); // don't block chart hover

            // Subtle fade when not hovered
            legend
                .style('opacity', 0.6)
                .style('transition', 'opacity 0.25s ease');
            legend
                .on('mouseenter', () => legend.style('opacity', 1))
                .on('mouseleave', () => legend.style('opacity', 0.6));
        }

        // End markers
        if (categories.length > 1) {
            allSeriesData.forEach(series => {
                if (series.data.length > 0) {
                    const lastPoint = series.data[series.data.length - 1];

                    this.g.append('circle')
                        .attr('r', 4)
                        .attr('cx', this.x(lastPoint.date))
                        .attr('cy', this.y(lastPoint.v))
                        .attr('fill', series.color)
                        .attr('stroke', '#fff')
                        .attr('stroke-width', 2);
                }
            });
        }

        // Title
        const areaName = Store.code2name.get(`${level}|${focusCode}`) || focusCode;
        let title = areaName;
        if (categories.length === 1) {
            title += ` – ${categories[0]}`;
        } else {
            title += ` – ${categories.length} Categories`;
        }
        if (Store.selectedRange) {
            title += ` (${Store.selectedRange.start} to ${Store.selectedRange.end})`;
        }

        this.g.append('text')
            .attr('x', this.innerW / 2)
            .attr('y', -20)
            .attr('text-anchor', 'middle')
            .attr('font-weight', 'bold')
            .attr('font-size', 14)
            .attr('fill', '#fff')
            .text(title);
    }

    destroy() {
        if (this._onResize) {
            window.removeEventListener('resize', this._onResize);
        }
    }
}
