'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');

const reportHtml = require(path.join(__dirname, 'report_html.js'));

const eventInfo = {
    eventName: 'cycles',
    eventCount: 100,
    processes: [{
        pid: 10,
        eventCount: 100,
        threads: [{
            tid: 20,
            eventCount: 100,
            libs: [{
                libId: 0,
                eventCount: 100,
                functions: [{ f: 0, c: [0, 60] }],
            }],
        }],
    }],
};

reportHtml.setRecordDataForTest({
    processNames: { 10: 'app' },
    threadNames: { 20: 'main' },
    libList: ['libapp.so'],
    functionMap: { 0: { f: 'run' } },
    sampleInfo: [eventInfo],
    sourceFiles: [],
});

function createChartView() {
    const view = Object.create(reportHtml.ChartView.prototype);
    view.div = {};
    view.eventInfo = eventInfo;
    view.processInfo = null;
    view.threadInfo = null;
    view.libInfo = null;
    view.chart = null;
    view.states = {
        SHOW_EVENT_INFO: 1,
        SHOW_PROCESS_INFO: 2,
        SHOW_THREAD_INFO: 3,
        SHOW_LIB_INFO: 4,
    };
    view.getSampleWeight = (eventCount) => `${eventCount} samples`;
    return view;
}

function installEchartsMock() {
    let clickHandler;
    let option;
    const chart = {
        dispose() {},
        on(eventName, handler) {
            assert.equal(eventName, 'click');
            clickHandler = handler;
        },
        setOption(value) {
            option = value;
        },
    };
    global.$ = () => ({
        appendTo() { return this; },
        css() { return this; },
        get() { return [{}]; },
        on() { return this; },
        text() { return this; },
    });
    global.echarts = {
        init() { return chart; },
    };
    return {
        chart,
        getClickHandler: () => clickHandler,
        getOption: () => option,
    };
}

test('getTableHtml preserves headers, column classes and formatted cells', () => {
    const html = reportHtml.getTableHtml(['Line', 'Code'], [['42', '<pre>x</pre>']],
        ['colForLine'], true, [0]);

    assert.match(html, /<th class="colForLine reportTableSticky" style="left: 0px">Line<\/th>/);
    assert.match(html, /class="tableCell colForLine boldTableCell reportTableSticky" style="left: 0px">42<\/td>/);
    assert.match(html, /<pre>x<\/pre>/);
});

test('pie chart option preserves legacy style and tooltip content', () => {
    const mock = installEchartsMock();
    const view = createChartView();
    view._drawPieChart();

    const option = mock.getOption();
    assert.deepEqual(option.color, reportHtml.LEGACY_GOOGLE_COLORS);
    assert.equal(option.backgroundColor, '#fff');
    assert.equal(option.title.show, false);
    assert.equal(option.legend.show, false);
    assert.equal(option.series[0].type, 'pie');
    assert.equal(option.series[0].top, 50);
    assert.equal(option.series[0].width, '100%');
    assert.equal(option.series[0].bottom, 0);
    assert.equal(option.series[0].radius, '65%');
    assert.deepEqual(option.series[0].center, ['50%', '55%']);
    assert.equal(option.series[0].label.formatter, '{d}%');
    assert.equal(option.series[0].labelLayout.hideOverlap, true);
    assert.equal(option.series[0].itemStyle.borderColor, '#fff');
    assert.match(option.tooltip.formatter({ data: option.series[0].data[0] }), /Process: 10 \(app\)/);
    assert.equal(typeof mock.getClickHandler(), 'function');
});

test('pie chart data represents every drill-down level', () => {
    const mock = installEchartsMock();
    const view = createChartView();

    view._drawPieChart();
    assert.equal(mock.getOption().series[0].data[0].name, 'Process: 10 (app)');

    view.processInfo = eventInfo.processes[0];
    view._drawPieChart();
    assert.equal(mock.getOption().series[0].data[0].name, 'Thread: 20 (main)');

    view.threadInfo = view.processInfo.threads[0];
    view._drawPieChart();
    assert.equal(mock.getOption().series[0].data[0].name, 'Library: libapp.so');

    view.libInfo = view.threadInfo.libs[0];
    view._drawPieChart();
    assert.equal(mock.getOption().series[0].data[0].name, 'Function: run');
    assert.deepEqual(view._pieChartClickData[0], {
        type: 'function',
        pid: 10,
        tid: 20,
        eventName: 'cycles',
        functionName: 'run',
        libraryName: 'libapp.so',
    });
});

test('pie chart clicks drill down and functions keep their navigation payload', () => {
    const view = createChartView();
    let drawCount = 0;
    view.draw = () => { drawCount += 1; };

    view._selectHandler(0);
    assert.equal(view.processInfo.pid, 10);
    view._selectHandler(0);
    assert.equal(view.threadInfo.tid, 20);
    view._selectHandler(0);
    assert.equal(view.libInfo.libId, 0);
    assert.equal(drawCount, 3);

    const clickData = { pid: 10, tid: 20, functionName: 'run', libraryName: 'libapp.so' };
    let receivedClickData;
    view._pieChartClickData = [clickData];
    view._handleTableRowClick = (value) => { receivedClickData = value; };
    view._selectHandler(0);
    assert.deepEqual(receivedClickData, clickData);

    view._selectHandler(undefined);
    assert.equal(drawCount, 3);
});

test('HTML legend clicks drill down without using ECharts legend selection', () => {
    const buttons = [];
    global.$ = (html) => {
        const element = {
            appendTo() { return this; },
            css() { return this; },
            on(eventName, handler) {
                assert.equal(eventName, 'click');
                this.clickHandler = handler;
                return this;
            },
            text() { return this; },
        };
        if (html.includes('reportPieLegendItem')) {
            buttons.push(element);
        }
        return element;
    };
    const view = createChartView();
    let selectedIndex;
    view._selectHandler = (index) => { selectedIndex = index; };

    view._drawPieLegend({}, [['Process: 10 (app)', 100]]);

    let stopped = false;
    buttons[0].clickHandler({ stopPropagation() { stopped = true; } });
    assert.equal(selectedIndex, 0);
    assert.equal(stopped, true);
});

test('pie click listener forwards the ECharts data index only for pie slices', () => {
    const mock = installEchartsMock();
    const view = createChartView();
    const selectedIndexes = [];
    view._selectHandler = (index) => { selectedIndexes.push(index); };
    view._drawPieChart();

    mock.getClickHandler()({ seriesType: 'pie', dataIndex: 0 });
    mock.getClickHandler()({ seriesType: 'bar', dataIndex: 0 });
    assert.deepEqual(selectedIndexes, [0]);
});

test('redraw disposes the previous ECharts instance', () => {
    const view = createChartView();
    let disposed = false;
    let emptied = false;
    view.chart = { dispose() { disposed = true; } };
    view.div = { empty() { emptied = true; } };
    view._drawTitle = () => {};
    view._drawPieChart = () => {};

    view.realDraw();
    assert.equal(disposed, true);
    assert.equal(emptied, true);
    assert.equal(view.chart, null);
});
