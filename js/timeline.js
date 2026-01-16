import { Store, emit } from './store.js';
import { quarterToDate } from './utils.js';

export class Timeline {
    constructor(sel) {
        this.el = d3.select(sel);
        this.h = 90;
        this.m = { l: 40, r: 40, t: 12, b: 24 };

        this.updateWidth();

        this.svg = this.el.append('svg')
            .attr('width', this.w)
            .attr('height', this.h)
            .style('overflow', 'visible');

        this.g = this.svg.append('g')
            .attr('transform', `translate(${this.m.l},${this.m.t})`);

        this.innerW = this.w - this.m.l - this.m.r;
        this.innerH = this.h - this.m.t - this.m.b;

        this.x = d3.scaleTime().range([0, this.innerW]);

        // State for handles
        this.rangeMode = false;
        this.startIdx = null;
        this.endIdx = null;

        window.addEventListener('resize', () => this.debouncedResize());
    }

    updateWidth() {
        const bbox = this.el.node()?.getBoundingClientRect();
        this.w = Math.max(400, Math.floor(bbox?.width || window.innerWidth * 0.95));
    }

    debouncedResize() {
        clearTimeout(this._resizeTimeout);
        this._resizeTimeout = setTimeout(() => this.resizeAndRender(), 150);
    }

    resizeAndRender() {
        this.updateWidth();
        this.svg.attr('width', this.w);
        this.innerW = this.w - this.m.l - this.m.r;
        this.x.range([0, this.innerW]);
        this.render();
    }

    render() {
        const times = Store.times;
        if (!times?.length) return;

        const dates = times.map(t => quarterToDate(t));
        this.x.domain(d3.extent(dates));

        this.g.selectAll('*').remove();

        const trackY = this.innerH / 2;

        // X-axis (years)
        const xAxis = d3.axisBottom(this.x)
            .ticks(d3.timeYear.every(1))
            .tickFormat(d3.timeFormat('%Y'));

        this.g.append('g')
            .attr('class', 'x-axis')
            .attr('transform', `translate(0,${this.innerH})`)
            .call(xAxis);

        // Quarter ticks
        this.g.append('g')
            .attr('transform', `translate(0,${this.innerH})`)
            .call(
                d3.axisBottom(this.x)
                    .tickValues(dates)
                    .tickSize(4)
                    .tickFormat(() => '')
            )
            .selectAll('.tick line')
            .attr('stroke', '#d9dee6');

        // Track line
        this.g.append('line')
            .attr('class', 'timeline-track')
            .attr('x1', 0)
            .attr('x2', this.innerW)
            .attr('y1', trackY)
            .attr('y2', trackY)
            .attr('stroke', '#ccc')
            .attr('stroke-width', 3);

        // Range highlight
        const rangeHighlight = this.g.append('rect')
            .attr('class', 'range-highlight')
            .attr('y', trackY - 4)
            .attr('height', 8)
            .attr('fill', 'hsl(45, 90%, 60%)')
            .attr('opacity', 0.3)
            .style('display', 'none');

        const defs = this.svg.append('defs');
        defs.append('filter')
            .attr('id', 'btn-shadow')
            .attr('x', '-50%').attr('y', '-50%')
            .attr('width', '200%').attr('height', '200%')
            .append('feDropShadow')
            .attr('dx', 0).attr('dy', 1).attr('stdDeviation', 3)
            .attr('flood-color', '#000').attr('flood-opacity', 0.12);

        const btnX = Math.max(8, this.m.l - 90);
        const btnY = this.innerH - 65;

        const modeButton = this.g.append('g')
            .attr('class', 'mode-toggle')
            .attr('transform', `translate(${btnX}, ${btnY})`)
            .style('cursor', 'pointer')
            .style('outline', 'none')
            .attr('role', 'button')
            .attr('tabindex', 0)
            .attr('aria-label', 'Toggle timeline mode');

        const btnRect = modeButton.append('rect')
            .attr('width', 90)
            .attr('height', 28)
            .attr('rx', 14)
            .attr('fill', '#f8f9fa')
            .attr('stroke', '#ccc')
            .attr('stroke-width', 1)
            .attr('filter', 'url(#btn-shadow)')
            .style('transition', 'all 150ms ease');

        const indicator = modeButton.append('circle')
            .attr('cx', 16)
            .attr('cy', 14)
            .attr('r', 6)
            .attr('fill', 'hsl(45, 90%, 60%)')
            .style('transition', 'fill 150ms ease, cx 150ms ease');

        const modeText = modeButton.append('text')
            .attr('x', 45)
            .attr('y', 18)
            .attr('text-anchor', 'middle')
            .attr('font-size', 12)
            .attr('font-weight', 600)
            .attr('fill', '#333')
            .text(this.rangeMode ? 'Range' : 'Point');

        // Initialize handles
        const handle1 = this.g.append('circle')
            .attr('class', 'handle handle-1')
            .attr('r', 7)
            .attr('cy', trackY)
            .attr('fill', 'hsl(45, 90%, 60%)')
            .style('cursor', 'ew-resize');

        const handle2 = this.g.append('circle')
            .attr('class', 'handle handle-2')
            .attr('r', 7)
            .attr('cy', trackY)
            .attr('fill', 'hsl(45, 80%, 50%)')
            .style('cursor', 'ew-resize')
            .style('display', 'none');

        // Labels
        const labelGroup1 = this.g.append('g').attr('class', 'quarter-pill-1');
        const labelBg1 = labelGroup1.append('rect')
            .attr('rx', 6).attr('ry', 6)
            .attr('height', 22)
            .attr('fill', 'hsl(45, 90%, 60%)')
            .attr('opacity', 0.12);
        const labelText1 = labelGroup1.append('text')
            .attr('y', -10)
            .attr('dy', '-0.2em')
            .attr('text-anchor', 'middle')
            .attr('font-size', 12)
            .attr('fill', 'hsl(45, 90%, 60%)')
            .attr('font-weight', 600);

        const labelGroup2 = this.g.append('g').attr('class', 'quarter-pill-2');
        const labelBg2 = labelGroup2.append('rect')
            .attr('rx', 6).attr('ry', 6)
            .attr('height', 22)
            .attr('fill', 'hsl(45, 80%, 50%)')
            .attr('opacity', 0.12);
        const labelText2 = labelGroup2.append('text')
            .attr('y', -10)
            .attr('dy', '-0.2em')
            .attr('text-anchor', 'middle')
            .attr('font-size', 12)
            .attr('fill', 'hsl(45, 80%, 50%)')
            .attr('font-weight', 600);

        labelGroup2.style('display', 'none');

        const fmtQuarterTitle = (qstr) => {
            if (!qstr) return '';
            const [y, q] = qstr.split('-');
            return `${q} ${y}`;
        };

        // Initialize indices
        this.startIdx = times.length - 4; // Default range: last year
        this.endIdx = times.length - 1;

        const updateHandles = () => {
            if (this.rangeMode) {
                // Range mode
                const startX = this.x(quarterToDate(times[this.startIdx]));
                const endX = this.x(quarterToDate(times[this.endIdx]));

                handle1.attr('cx', startX);
                handle2.attr('cx', endX).style('display', 'block');

                // Update range highlight
                rangeHighlight
                    .attr('x', Math.min(startX, endX))
                    .attr('width', Math.abs(endX - startX))
                    .style('display', 'block');

                // Update labels
                const label1 = fmtQuarterTitle(times[this.startIdx]);
                const label2 = fmtQuarterTitle(times[this.endIdx]);

                labelText1.text(label1).attr('x', startX).attr('y', trackY - 14);
                const bbox1 = labelText1.node().getBBox();
                labelBg1.attr('x', bbox1.x - 8).attr('y', bbox1.y - 4).attr('width', bbox1.width + 16);

                labelText2.text(label2).attr('x', endX).attr('y', trackY - 14);
                const bbox2 = labelText2.node().getBBox();
                labelBg2.attr('x', bbox2.x - 8).attr('y', bbox2.y - 4).attr('width', bbox2.width + 16);
                labelGroup2.style('display', 'block');

                // Emit range event
                Store.selectedRange = {
                    start: times[Math.min(this.startIdx, this.endIdx)],
                    end: times[Math.max(this.startIdx, this.endIdx)]
                };
                emit('time:range', { range: Store.selectedRange });
            } else {
                // Single point mode
                const xPos = this.x(quarterToDate(times[this.endIdx]));
                handle1.attr('cx', xPos);
                handle2.style('display', 'none');
                rangeHighlight.style('display', 'none');
                labelGroup2.style('display', 'none');

                const label = fmtQuarterTitle(times[this.endIdx]);
                labelText1.text(label).attr('x', xPos).attr('y', trackY - 14);
                const bbox = labelText1.node().getBBox();
                labelBg1.attr('x', bbox.x - 8).attr('y', bbox.y - 4).attr('width', bbox.width + 16);

                Store.selectedQuarter = times[this.endIdx];
                Store.selectedRange = null;
                emit('time:change', { quarter: Store.selectedQuarter });
            }
        };

        // Mode toggle click
        modeButton.on('click', () => {
            this.rangeMode = !this.rangeMode;
            modeText.text(this.rangeMode ? 'Range' : 'Point');
            modeButton.select('rect')
                .attr('fill', this.rangeMode ? 'hsl(45, 90%, 85%)' : '#f0f0f0');
            updateHandles();
        });

        // Drag behavior for handle 1
        const drag1 = d3.drag().on('drag', (event) => {
            const px = Math.max(0, Math.min(this.innerW, event.x));
            const d = this.x.invert(px);
            const idx = d3.bisector(t => +quarterToDate(t)).center(times, +d);
            if (this.rangeMode) {
                this.startIdx = idx;
            } else {
                this.endIdx = idx;
            }
            updateHandles();
        });

        // Drag behavior for handle 2
        const drag2 = d3.drag().on('drag', (event) => {
            const px = Math.max(0, Math.min(this.innerW, event.x));
            const d = this.x.invert(px);
            this.endIdx = d3.bisector(t => +quarterToDate(t)).center(times, +d);
            updateHandles();
        });

        handle1.call(drag1);
        handle2.call(drag2);

        updateHandles();
    }
}