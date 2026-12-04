'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { listMigrations, migrate } = require('../migrate');

/** Records the SQL it is given instead of running it. */
function fakeClient(applied = []) {
  const queries = [];
  return {
    queries,
    async query(sql) {
      queries.push(sql);
      return { rows: sql.startsWith('SELECT name') ? applied.map((name) => ({ name })) : [] };
    },
  };
}

test('migrations are numbered and run in order', () => {
  const names = listMigrations();
  assert.ok(names.length > 0);
  names.forEach((name) => assert.match(name, /^\d{3}_[a-z0-9_]+\.sql$/));
  assert.equal(new Set(names.map((name) => name.slice(0, 3))).size, names.length);
});

test('an empty database gets every migration', async () => {
  const client = fakeClient();
  const log = [];
  await migrate(client, (line) => log.push(line));
  assert.deepEqual(log, listMigrations().map((name) => `applied ${name}`));
});

test('applied migrations are not run again', async () => {
  const client = fakeClient(listMigrations());
  await migrate(client, () => assert.fail('nothing should be applied'));
  assert.ok(!client.queries.includes('BEGIN'));
});

test('a failing migration is rolled back', async () => {
  const client = fakeClient();
  const query = client.query;
  client.query = async (sql) => {
    if (sql.includes('CREATE TABLE users')) throw new Error('bad sql');
    return query(sql);
  };
  await assert.rejects(migrate(client, () => {}), /bad sql/);
  assert.ok(client.queries.includes('ROLLBACK'));
});
