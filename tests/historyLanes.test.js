// (Kemal)
// History grafiğinin hesabı: buildLanes (src/ui/js/historyLanes.js) saf fonksiyon testleri
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const {
  buildLanes, laneStatus, worstStatus, groupByEpic, historyInsights, nodeColumn, segmentColumn,
} = require('../src/ui/js/historyLanes');
const { deriveRequirementStatus } = require('../src/services/status');

// Seed gibi: hepsi aynı dakikada, sıra tür ve id ile belirlenir
const T = '2026-12-12T10:00:00.000Z';
const ev = (type, id, extra = {}) => ({ type, id, at: T, requirementId: 'r1', title: id, ...extra });

describe('buildLanes (History graph)', () => {
  it('uses the same rule as the backend status', () => {
    const backend = { waiting_for_tests: ['none', 'wait'], failed: ['bad'], verified: ['ok'] };
    const cases = [[], ['not_run'], ['passed'], ['passed', 'not_run'], ['passed', 'failed']];
    for (const statuses of cases) {
      const fromBackend = deriveRequirementStatus(statuses.map((status) => ({ status })));
      assert.ok(backend[fromBackend].includes(laneStatus(statuses)), statuses.join(','));
    }
  });

  it('numbers events oldest first and starts a new segment when the status changes', () => {
    const { events, lanes, sprints, n } = buildLanes([
      // API sırası: yeniden eskiye
      ev('test_run', 'test_run:2', { at: '2026-12-12T10:02:00.000Z', testCaseId: 't1', status: 'passed' }),
      ev('test_run', 'test_run:1', { at: '2026-12-12T10:01:00.000Z', testCaseId: 't1', status: 'failed' }),
      ev('test_case_created', 'test_case:t1', { testCaseId: 't1' }),
      ev('requirement_created', 'requirement:r1', { requirement: { epicTitle: 'E', sprints: [] } }),
      ev('sprint_created', 'sprint:s1', { requirementId: null }),
    ]);
    assert.equal(n, 5);
    assert.deepEqual(events.map((e) => e.type),
      ['sprint_created', 'requirement_created', 'test_case_created', 'test_run', 'test_run']);
    assert.deepEqual(events.filter((e) => e.runNo).map((e) => e.runNo), [1, 2]);
    assert.equal(sprints.length, 1);
    assert.equal(lanes.length, 1);
    assert.equal(lanes[0].status, 'ok');
    assert.deepEqual(lanes[0].segments, [
      { from: 2, to: 3, status: 'none' },
      { from: 3, to: 4, status: 'wait' },
      { from: 4, to: 5, status: 'bad' },
      { from: 5, to: null, status: 'ok' },
    ]);
  });

  it('uses the latest run of each test', () => {
    const { lanes } = buildLanes([
      ev('requirement_created', 'requirement:r1'),
      ev('test_case_created', 'test_case:a', { testCaseId: 'a' }),
      ev('test_case_created', 'test_case:b', { testCaseId: 'b' }),
      ev('test_run', 'test_run:1', { at: '2026-12-12T10:01:00.000Z', testCaseId: 'a', status: 'passed' }),
      ev('test_run', 'test_run:2', { at: '2026-12-12T10:02:00.000Z', testCaseId: 'b', status: 'passed' }),
    ]);
    // a ve b'nin ikisi de geçti -> verified; sadece a geçtiğinde hâlâ sarı (wait)
    assert.deepEqual(lanes[0].segments.map((s) => s.status), ['none', 'wait', 'ok']);
  });

  it('groups requirements by epic with the worst status over time', () => {
    const created = (r, epic) => ({ type: 'requirement_created', id: `requirement:${r}`, at: T, requirementId: r, title: r, requirement: { epicTitle: epic, sprints: [] } });
    const tc = (r, t) => ({ type: 'test_case_created', id: `test_case:${t}`, at: T, requirementId: r, testCaseId: t, title: t });
    const run = (r, t, status, min) => ({ type: 'test_run', id: `test_run:${t}${min}`, at: `2026-12-12T10:0${min}:00.000Z`, requirementId: r, testCaseId: t, title: t, status });
    const { lanes } = buildLanes([
      created('a', 'Accounts'), created('b', 'Accounts'), created('c', 'Catalog'),
      tc('a', 'ta'), tc('b', 'tb'),
      run('a', 'ta', 'failed', 1), run('b', 'tb', 'passed', 2), run('a', 'ta', 'passed', 3),
    ]);
    const groups = groupByEpic(lanes);
    assert.deepEqual(groups.map((g) => [g.epic, g.lanes.length, g.status]), [['Accounts', 2, 'ok'], ['Catalog', 1, 'none']]);
    // Accounts: none -> wait (test var) -> bad (a failed) -> ok (a passed again)
    assert.deepEqual(groups[0].segments.map((s) => s.status), ['none', 'wait', 'bad', 'ok']);
    assert.equal(groups[0].runs.length, 3);
  });

  it('finds recovered requirements, failing latest runs and tests that never ran', () => {
    const model = buildLanes([
      ev('requirement_created', 'requirement:r1'),
      ev('test_case_created', 'test_case:a', { testCaseId: 'a' }),
      ev('test_case_created', 'test_case:b', { testCaseId: 'b' }),
      ev('test_run', 'test_run:1', { at: '2026-12-12T10:01:00.000Z', testCaseId: 'a', status: 'failed' }),
      ev('test_run', 'test_run:2', { at: '2026-12-12T10:02:00.000Z', testCaseId: 'a', status: 'passed' }),
      ev('requirement_created', 'requirement:r2', { requirementId: 'r2' }),
      ev('test_case_created', 'test_case:c', { requirementId: 'r2', testCaseId: 'c' }),
      ev('test_run', 'test_run:3', { at: '2026-12-12T10:03:00.000Z', requirementId: 'r2', testCaseId: 'c', status: 'failed' }),
    ]);
    const { recovered, lastFailed, neverRun } = historyInsights(model);
    // r1 never reaches verified (test b never ran), so it did not "recover"
    assert.equal(recovered.length, 0);
    assert.deepEqual(lastFailed.map((l) => l.id), ['r2']);
    assert.deepEqual(neverRun.map((x) => x.testCaseId), ['b']);

    const fixed = historyInsights(buildLanes([
      ev('requirement_created', 'requirement:r1'),
      ev('test_case_created', 'test_case:a', { testCaseId: 'a' }),
      ev('test_run', 'test_run:1', { at: '2026-12-12T10:01:00.000Z', testCaseId: 'a', status: 'failed' }),
      ev('test_run', 'test_run:2', { at: '2026-12-12T10:02:00.000Z', testCaseId: 'a', status: 'passed' }),
    ]));
    assert.deepEqual(fixed.recovered.map((r) => [r.lane.id, r.failedRun, r.passedRun]), [['r1', 1, 2]]);
  });

  it('picks the worst status for a closed epic and builds grid columns', () => {
    assert.equal(worstStatus(['ok', 'none', 'wait']), 'wait');
    assert.equal(worstStatus(['ok', 'bad']), 'bad');
    assert.equal(worstStatus(['ok', 'ok']), 'ok');
    assert.equal(nodeColumn(3), '6 / span 2');
    assert.equal(segmentColumn(2, 5), '5 / 11');
    assert.equal(segmentColumn(4, null), '9 / -1');
  });
});
