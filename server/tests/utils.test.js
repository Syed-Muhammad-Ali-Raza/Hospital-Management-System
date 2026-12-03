import test from 'node:test';
import assert from 'node:assert/strict';
import { buildOrderBy, getPagination, paginationMeta } from '../src/utils/pagination.js';
import { roundMoney, toInt, toNumber } from '../src/utils/ids.js';
import { toLikePattern } from '../src/utils/search.js';
import { monthSeries } from '../src/utils/date.js';

test('getPagination applies defaults and clamps unsafe values', () => {
  assert.deepEqual(getPagination({}), { page: 1, limit: 20, offset: 0 });
  assert.deepEqual(getPagination({ page: '3', limit: '10' }), { page: 3, limit: 10, offset: 20 });
  assert.deepEqual(getPagination({ page: '-2', limit: '9999' }), { page: 1, limit: 200, offset: 0 });
});

test('paginationMeta reports at least one page', () => {
  assert.deepEqual(paginationMeta(0, 1, 20), { total: 0, page: 1, limit: 20, totalPages: 1 });
  assert.deepEqual(paginationMeta(41, 3, 20), { total: 41, page: 3, limit: 20, totalPages: 3 });
});

test('buildOrderBy only accepts allow-listed columns', () => {
  assert.equal(buildOrderBy('name', 'asc', ['name'], 'created_at DESC'), 'name ASC');
  assert.equal(buildOrderBy('password_hash', 'asc', ['name'], 'created_at DESC'), 'created_at DESC');
  assert.equal(buildOrderBy('name', 'sideways', ['name'], 'created_at DESC', 'p.'), 'p.name DESC');
});

test('toLikePattern escapes SQL wildcards', () => {
  assert.equal(toLikePattern('  Ada  '), '%Ada%');
  assert.equal(toLikePattern('100%'), '%100\\%%');
  assert.equal(toLikePattern('a_b'), '%a\\_b%');
  assert.equal(toLikePattern('c\\d'), '%c\\\\d%');
});

test('numeric helpers coerce safely', () => {
  assert.equal(toInt('42'), 42);
  assert.equal(toInt('nope', 7), 7);
  assert.equal(toNumber('12.5'), 12.5);
  assert.equal(toNumber(undefined, 3), 3);
  assert.equal(roundMoney(10.005), 10.01);
  assert.equal(roundMoney('4.994'), 4.99);
});

test('monthSeries returns consecutive, unique months', () => {
  const series = monthSeries(6, new Date('2026-12-02T12:00:00Z'));
  assert.equal(series.length, 6);
  assert.equal(new Set(series.map((entry) => entry.key)).size, 6);
  assert.equal(series.at(-1).key, '2026-12');
  assert.match(series.at(-1).label, /Dec/);
});
