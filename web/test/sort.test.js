import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { compareItems, groupByWorkstream } from '../src/sort.js';

const titles = (list) => list.map((i) => i.title);

describe('tile sorting', () => {
  it('sorts by priority, then by deadline', () => {
    const items = [
      { title: 'P2 early', priority: 2, deadline: '2030-01-01' },
      { title: 'P0 late', priority: 0, deadline: '2030-06-01' },
      { title: 'P0 early', priority: 0, deadline: '2030-02-01' },
      { title: 'P1', priority: 1, deadline: '2030-03-01' },
    ];
    assert.deepEqual(titles(items.sort(compareItems)), ['P0 early', 'P0 late', 'P1', 'P2 early']);
  });

  it('puts items without a deadline after dated items of the same priority', () => {
    const items = [
      { title: 'No date', priority: 1, deadline: null },
      { title: 'Dated', priority: 1, deadline: '2031-01-01' },
    ];
    assert.deepEqual(titles(items.sort(compareItems)), ['Dated', 'No date']);
  });

  it('puts items without a published priority last', () => {
    const items = [{ title: 'Unknown' }, { title: 'P3', priority: 3 }];
    assert.deepEqual(titles(items.sort(compareItems)), ['P3', 'Unknown']);
  });

  it('groups by workstream alphabetically with "Other" last, each group sorted', () => {
    const groups = groupByWorkstream([
      { title: 'b2', workstream: 'Beta', priority: 2 },
      { title: 'none', priority: 0 },
      { title: 'a1', workstream: 'Alpha', priority: 1 },
      { title: 'b0', workstream: 'Beta', priority: 0 },
    ]);
    assert.deepEqual(groups.map((g) => g.workstream), ['Alpha', 'Beta', 'Other']);
    assert.deepEqual(titles(groups[1].items), ['b0', 'b2']);
  });
});
