import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ARTICLE_LOADING_TIMING,
  buildFeedLoadingKey,
  buildReadLoadingKey,
  createArticleLoadingController,
  deriveImmediateArticleLoadingSnapshot,
  selectGroundedTopics
} from '../src/components/articles/articleLoadingState.ts';
import { getErrorMessage, isTimeoutError } from '../src/utils/errors.ts';

function createFakeClock() {
  let now = 0;
  let nextId = 0;
  const tasks = new Map();

  const adapter = {
    setTimeout(callback, delayMs) {
      const id = ++nextId;
      tasks.set(id, { id, runAt: now + delayMs, callback });
      return id;
    },
    clearTimeout(handle) {
      tasks.delete(handle);
    }
  };

  const advanceBy = (ms) => {
    const target = now + ms;
    while (true) {
      let nextTask = null;
      for (const task of tasks.values()) {
        if (task.runAt <= target) {
          if (!nextTask || task.runAt < nextTask.runAt || (task.runAt === nextTask.runAt && task.id < nextTask.id)) {
            nextTask = task;
          }
        }
      }
      if (!nextTask) break;
      now = nextTask.runAt;
      tasks.delete(nextTask.id);
      nextTask.callback();
    }
    now = target;
  };

  return {
    adapter,
    advanceBy,
    pendingCount: () => tasks.size,
    rawTasks: () => [...tasks.values()]
  };
}

test('response in 200ms renders ready directly without skeleton or slow card', () => {
  const clock = createFakeClock();
  const seen = [];
  const controller = createArticleLoadingController((s) => seen.push(s.phase), clock.adapter);
  const queryKey = buildFeedLoadingKey({ userId: null, contentFilter: 'articles', feedSort: 'latest', page: 1 });

  controller.sync({ queryKey, isFetching: true, hasUsableData: false, hasError: false });
  assert.equal(controller.getSnapshot().phase, 'initial-pending');

  clock.advanceBy(200);
  assert.equal(controller.getSnapshot().phase, 'initial-pending');

  controller.sync({ queryKey, isFetching: false, hasUsableData: true, hasError: false });
  assert.equal(controller.getSnapshot().phase, 'ready');
  assert.equal(controller.getActiveTimerCount(), 0);
  assert.equal(clock.pendingCount(), 0);
  assert.deepEqual(seen, ['initial-pending', 'ready']);
});

test('response in 2.9s shows short skeleton after 250ms and never mounts slow-loading card', () => {
  const clock = createFakeClock();
  const seen = [];
  const controller = createArticleLoadingController((s) => seen.push(s.phase), clock.adapter);
  const queryKey = buildReadLoadingKey({ userId: 'user-1', query: '' });

  controller.sync({ queryKey, isFetching: true, hasUsableData: false, hasError: false });
  clock.advanceBy(249);
  assert.equal(controller.getSnapshot().phase, 'initial-pending');

  clock.advanceBy(1);
  assert.equal(controller.getSnapshot().phase, 'short-loading');

  clock.advanceBy(2650); // total 2900ms
  assert.equal(controller.getSnapshot().phase, 'short-loading');

  controller.sync({ queryKey, isFetching: false, hasUsableData: true, hasError: false });
  assert.equal(controller.getSnapshot().phase, 'ready');
  assert.equal(controller.getActiveTimerCount(), 0);
  assert.equal(clock.pendingCount(), 0);
  assert.deepEqual(seen, ['initial-pending', 'short-loading', 'ready']);
});

test('race around 3s: completed request invalidates queued 3s timer and synchronous derivation resolves ready', () => {
  const clock = createFakeClock();
  const seen = [];
  const controller = createArticleLoadingController((s) => seen.push(s.phase), clock.adapter);
  const queryKey = buildFeedLoadingKey({ userId: null, contentFilter: 'articles', feedSort: 'trending', page: 1 });

  controller.sync({ queryKey, isFetching: true, hasUsableData: false, hasError: false });
  clock.advanceBy(2999);
  assert.equal(controller.getSnapshot().phase, 'short-loading');

  // Capture queued timer callbacks before completion to simulate a queued same-tick callback
  const queuedCallbacks = clock.rawTasks().map((task) => task.callback);
  assert.equal(queuedCallbacks.length, 2);

  // Request completes at 2999ms
  controller.sync({ queryKey, isFetching: false, hasUsableData: true, hasError: false });
  assert.equal(controller.getSnapshot().phase, 'ready');

  // Even if an already-queued callback executes in the same tick, it must be ignored
  for (const cb of queuedCallbacks) cb();
  assert.equal(controller.getSnapshot().phase, 'ready');
  assert.ok(!seen.includes('slow-loading'));

  // Synchronous derivation also guarantees zero stale-frame slow card
  const derived = deriveImmediateArticleLoadingSnapshot(
    { queryKey, isFetching: false, hasUsableData: true, hasError: false },
    { phase: 'slow-loading', queryKey, isBackgroundRefreshing: false }
  );
  assert.equal(derived.phase, 'ready');
});

test('response in 5s enters slow-loading at 3s and transitions straight to ready when data arrives', () => {
  const clock = createFakeClock();
  const seen = [];
  const controller = createArticleLoadingController((s) => seen.push(s.phase), clock.adapter);
  const queryKey = buildFeedLoadingKey({ userId: 'u1', contentFilter: 'articles', feedSort: 'latest', page: 1 });

  controller.sync({ queryKey, isFetching: true, hasUsableData: false, hasError: false });
  clock.advanceBy(ARTICLE_LOADING_TIMING.slowWaitMs);
  assert.equal(controller.getSnapshot().phase, 'slow-loading');

  clock.advanceBy(2000); // total 5000ms
  assert.equal(controller.getSnapshot().phase, 'slow-loading');

  controller.sync({ queryKey, isFetching: false, hasUsableData: true, hasError: false });
  assert.equal(controller.getSnapshot().phase, 'ready');
  assert.equal(controller.getActiveTimerCount(), 0);
  assert.deepEqual(seen, ['initial-pending', 'short-loading', 'slow-loading', 'ready']);
});

test('response in 12s updates status to extended-loading at 10s then renders ready at 12s', () => {
  const clock = createFakeClock();
  const seen = [];
  const controller = createArticleLoadingController((s) => seen.push(s.phase), clock.adapter);
  const queryKey = buildReadLoadingKey({ userId: null, query: 'distributed systems' });

  controller.sync({ queryKey, isFetching: true, hasUsableData: false, hasError: false });
  clock.advanceBy(ARTICLE_LOADING_TIMING.extendedWaitMs);
  assert.equal(controller.getSnapshot().phase, 'extended-loading');

  clock.advanceBy(2000); // total 12000ms
  assert.equal(controller.getSnapshot().phase, 'extended-loading');

  controller.sync({ queryKey, isFetching: false, hasUsableData: true, hasError: false });
  assert.equal(controller.getSnapshot().phase, 'ready');
  assert.equal(controller.getActiveTimerCount(), 0);
  assert.deepEqual(seen, ['initial-pending', 'short-loading', 'slow-loading', 'extended-loading', 'ready']);
});

test('cached results + background refetch stay ready with isBackgroundRefreshing=true and zero timers', () => {
  const clock = createFakeClock();
  const controller = createArticleLoadingController(() => {}, clock.adapter);
  const queryKey = buildReadLoadingKey({ userId: 'u1', query: '' });

  controller.sync({ queryKey, isFetching: true, hasUsableData: true, hasError: false });
  assert.deepEqual(controller.getSnapshot(), {
    phase: 'ready',
    queryKey,
    isBackgroundRefreshing: true
  });
  assert.equal(controller.getActiveTimerCount(), 0);

  clock.advanceBy(15000);
  assert.equal(controller.getSnapshot().phase, 'ready');
});

test('error and timeout cancel timers, transition to error, and allow retry restart', () => {
  const clock = createFakeClock();
  const controller = createArticleLoadingController(() => {}, clock.adapter);
  const queryKey = buildFeedLoadingKey({ userId: null, contentFilter: 'articles', feedSort: 'latest', page: 1 });

  controller.sync({ queryKey, isFetching: true, hasUsableData: false, hasError: false });
  clock.advanceBy(3500);
  assert.equal(controller.getSnapshot().phase, 'slow-loading');

  // Timeout or server error arrives
  controller.sync({ queryKey, isFetching: false, hasUsableData: false, hasError: true });
  assert.equal(controller.getSnapshot().phase, 'error');
  assert.equal(controller.getActiveTimerCount(), 0);
  assert.equal(clock.pendingCount(), 0);

  // User clicks Retry: RTK Query sets isFetching=true while previous error may still exist
  controller.sync({ queryKey, isFetching: true, hasUsableData: false, hasError: true });
  assert.equal(controller.getSnapshot().phase, 'initial-pending');
  assert.equal(controller.getActiveTimerCount(), 3);

  clock.advanceBy(250);
  assert.equal(controller.getSnapshot().phase, 'short-loading');

  controller.sync({ queryKey, isFetching: false, hasUsableData: true, hasError: false });
  assert.equal(controller.getSnapshot().phase, 'ready');

  const timeoutErr = { status: 'TIMEOUT_ERROR', error: 'TimeoutError: signal timed out' };
  assert.equal(isTimeoutError(timeoutErr), true);
  assert.equal(getErrorMessage(timeoutErr), 'The request took too long to respond. Please try again.');
});

test('route, filter, account changes, rapid switching, and Strict Mode dispose cancel stale timers cleanly', () => {
  const clock = createFakeClock();
  const controller = createArticleLoadingController(() => {}, clock.adapter);

  const keyA = buildFeedLoadingKey({ userId: null, contentFilter: 'articles', feedSort: 'latest', page: 1 });
  const keyB = buildFeedLoadingKey({ userId: null, contentFilter: 'articles', feedSort: 'trending', page: 1 });
  const keyC = buildFeedLoadingKey({ userId: 'user-2', contentFilter: 'articles', feedSort: 'trending', page: 1 });

  // Start request A and advance to 2.8s
  controller.sync({ queryKey: keyA, isFetching: true, hasUsableData: false, hasError: false });
  const staleCallbacksA = clock.rawTasks().map((t) => t.callback);
  clock.advanceBy(2800);
  assert.equal(controller.getSnapshot().phase, 'short-loading');

  // Switch filter to B -> immediately resets to initial-pending and cancels A's timers
  controller.sync({ queryKey: keyB, isFetching: true, hasUsableData: false, hasError: false });
  assert.equal(controller.getSnapshot().phase, 'initial-pending');
  assert.equal(controller.getActiveTimerCount(), 3);

  // Synchronous derivation guarantees A's slow-loading cannot bleed into B even pre-effect
  assert.equal(
    deriveImmediateArticleLoadingSnapshot(
      { queryKey: keyB, isFetching: true, hasUsableData: false, hasError: false },
      { phase: 'slow-loading', queryKey: keyA, isBackgroundRefreshing: false }
    ).phase,
    'initial-pending'
  );

  // Even if A's old timer callback fired late, it cannot affect B
  for (const cb of staleCallbacksA) cb();
  assert.equal(controller.getSnapshot().phase, 'initial-pending');

  // Rapid account switch to keyC
  controller.sync({ queryKey: keyC, isFetching: true, hasUsableData: false, hasError: false });
  assert.equal(controller.getActiveTimerCount(), 3);

  // Strict Mode dispose -> remount -> sync leaves exactly 1 active timer set
  controller.dispose();
  assert.equal(controller.getActiveTimerCount(), 0);
  assert.equal(clock.pendingCount(), 0);

  controller.sync({ queryKey: keyC, isFetching: true, hasUsableData: false, hasError: false });
  assert.equal(controller.getActiveTimerCount(), 3);
  clock.advanceBy(3000);
  assert.equal(controller.getSnapshot().phase, 'slow-loading');

  // Unmount cleanup
  controller.dispose();
  assert.equal(controller.getActiveTimerCount(), 0);
  assert.equal(clock.pendingCount(), 0);
});

test('learning logs filter disables slow article card while keeping short skeleton and cleanup', () => {
  const clock = createFakeClock();
  const controller = createArticleLoadingController(() => {}, clock.adapter);
  const logsKey = buildFeedLoadingKey({ userId: null, contentFilter: 'logs', feedSort: 'latest', page: 1 });

  controller.sync({ queryKey: logsKey, isFetching: true, hasUsableData: false, hasError: false, enableSlowCard: false });
  assert.equal(controller.getActiveTimerCount(), 1);
  clock.advanceBy(250);
  assert.equal(controller.getSnapshot().phase, 'short-loading');
  clock.advanceBy(12000);
  assert.equal(controller.getSnapshot().phase, 'short-loading');
});

test('selectGroundedTopics returns empty list when no reliable topics are cached and deduplicates real tags', () => {
  assert.deepEqual(selectGroundedTopics({}), []);
  assert.deepEqual(
    selectGroundedTopics({
      trendingTags: [{ name: 'Unused', usageCount: 0 }],
      knowledgeAreas: [{ name: 'EmptyArea', articleCount: 0 }],
      articles: [{ tags: [] }]
    }),
    []
  );

  const topics = selectGroundedTopics({
    articles: [
      { tags: ['System Design', 'React', ''] },
      { tags: ['system design', 'TypeScript'] }
    ],
    trendingTags: [
      { name: 'React', usageCount: 5 },
      { name: 'Node.js', usageCount: 3 }
    ],
    knowledgeAreas: [
      { name: 'Backend', articleCount: 2 }
    ]
  });
  assert.deepEqual(topics, ['React', 'System Design', 'Node.js', 'Backend', 'TypeScript']);
});

test('timing thresholds and guest/signed-in query key scoping stay within specification', () => {
  assert.ok(ARTICLE_LOADING_TIMING.shortWaitMs >= 200 && ARTICLE_LOADING_TIMING.shortWaitMs <= 300);
  assert.equal(ARTICLE_LOADING_TIMING.slowWaitMs, 3000);
  assert.equal(ARTICLE_LOADING_TIMING.extendedWaitMs, 10000);
  assert.ok(ARTICLE_LOADING_TIMING.transitionMs >= 150 && ARTICLE_LOADING_TIMING.transitionMs <= 200);
  assert.ok(ARTICLE_LOADING_TIMING.requestTimeoutMs > 12000);

  const guestKey = buildFeedLoadingKey({ userId: null, contentFilter: 'articles', feedSort: 'latest', page: 1 });
  const signedInKey = buildFeedLoadingKey({ userId: 'u-42', contentFilter: 'articles', feedSort: 'latest', page: 1 });
  assert.notEqual(guestKey, signedInKey);

  const readGuest = buildReadLoadingKey({ userId: undefined, query: '  ai  ' });
  const readUser = buildReadLoadingKey({ userId: 'u-42', query: 'ai' });
  assert.notEqual(readGuest, readUser);
  assert.ok(readGuest.endsWith(':search:ai'));
});
