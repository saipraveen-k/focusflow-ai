// Runs without a database: the model calls are replaced.
process.env.JWT_SECRET = 'test-secret';
const { test, before, after } = require('node:test');
const assert = require('node:assert');
const express = require('express');
const jwt = require('jsonwebtoken');
const Notification = require('../models/Notification');
const User = require('../models/User');

const ME = '64b000000000000000000001';
const OTHER = '64b000000000000000000002';
let server, base, filter;

before(async () => {
  const list = { sort: () => list, limit: () => list, skip: () => list, select: async () => [] };
  Notification.find = (f) => { filter = f; return list; };
  Notification.findOne = async (f) => { filter = f; return null; };
  Notification.countDocuments = async () => 0;
  Notification.aggregate = async ([{ $match }, { $group }]) => {
    filter = $match;
    return $group._id === '$decision' ? [{ _id: 'SHOW', count: 3 }, { _id: 'BLOCK', count: 1 }] : [];
  };
  User.findById = async () => ({ stats: {}, currentActivity: 'work' });
  server = express().use(express.json()).use('/api/notifications', require('../routes/notifications')).listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}/api/notifications`;
});
after(() => server.close());

const headers = { Authorization: `Bearer ${jwt.sign({ userId: ME }, 'test-secret')}`, 'Content-Type': 'application/json' };

test('notifications need a signed-in user', async () => {
  assert.equal((await fetch(`${base}?userId=${OTHER}`)).status, 401);
});

test("asking for someone else's id returns your own notifications", async () => {
  const res = await fetch(`${base}?userId=${OTHER}`, { headers });
  assert.equal(res.status, 200);
  assert.equal(filter.userId, ME);
});

test('stats count each decision', async () => {
  const res = await fetch(`${base}/stats`, { headers });
  assert.equal(res.status, 200);
  const { stats } = await res.json();
  assert.equal(String(filter.userId), ME);
  assert.deepEqual([stats.total, stats.shown, stats.blocked], [4, 3, 1]);
});

test("feedback on someone else's notification is not found", async () => {
  const res = await fetch(`${base}/${OTHER}/feedback`, { method: 'POST', headers, body: '{"feedback":"correct"}' });
  assert.equal(res.status, 404);
  assert.equal(filter.userId, ME);
});
