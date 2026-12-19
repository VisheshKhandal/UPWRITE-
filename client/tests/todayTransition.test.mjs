import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyNavigation,
  consumePendingArticleNavigation,
  consumePendingCloseRestore,
  getArticleReturnContext,
  getRememberedScrollEntry,
  getRouteDomCommitVersion,
  isArticleReturningHighlightActive,
  notifyRouteDomCommitted,
  rememberScrollPosition,
  setArticleReturnContext,
  setPendingArticleNavigation,
  setPendingCloseRestore,
  triggerReturningArticleSettle,
  waitForRouteDomCommit,
  waitForRouteDomCommitAfter
} from '../src/motion/articleTransitionState.ts';
import {
  parseFeedSearchParams,
  updateFeedSearchParams
} from '../src/components/today/todayUtils.ts';

test('pending article navigation and return context isolate unique instanceId and scroll offset', () => {
  setPendingArticleNavigation({
    instanceId: 'article-open:mern-stack',
    articleId: 'art-1',
    slug: 'mern-stack',
    username: 'vishesh',
    mode: 'open',
    hasThumbnail: true,
    hasTitle: true,
    usingViewTransition: true,
    activatedAt: Date.now(),
    originPath: '/?type=articles&page=2',
    originScrollY: 420
  });
  setArticleReturnContext({
    instanceId: 'article-open:mern-stack',
    articleId: 'art-1',
    slug: 'mern-stack',
    username: 'vishesh',
    mode: 'open',
    originPath: '/?type=articles&page=2',
    originScrollY: 420,
    lastArticleHref: '/articles/vishesh/mern-stack',
    updatedAt: Date.now()
  });

  const consumed = consumePendingArticleNavigation('mern-stack');
  assert.equal(consumed?.originScrollY, 420);
  assert.equal(consumePendingArticleNavigation('mern-stack'), null);

  const returnCtx = getArticleReturnContext('mern-stack');
  assert.equal(returnCtx?.instanceId, 'article-open:mern-stack');
  assert.equal(returnCtx?.originPath, '/?type=articles&page=2');
  assert.equal(returnCtx?.originScrollY, 420);
});

test('rememberScrollPosition and pending close restore preserve exact feed position', () => {
  rememberScrollPosition({
    locationKey: 'hist-42',
    pathname: '/',
    search: '?type=logs',
    scrollY: 615,
    lastInstanceId: 'article-open:daily-habits',
    lastSlug: 'daily-habits'
  });

  const byKey = getRememberedScrollEntry('hist-42', '/', '?type=logs');
  assert.equal(byKey?.scrollY, 615);
  assert.equal(byKey?.lastInstanceId, 'article-open:daily-habits');
  assert.equal(byKey?.lastSlug, 'daily-habits');

  setPendingCloseRestore({
    instanceId: 'article-open:daily-habits',
    slug: 'daily-habits',
    originPath: '/?type=logs',
    originScrollY: 615,
    useSharedElements: true
  });
  const restore = consumePendingCloseRestore();
  assert.equal(restore?.originScrollY, 615);
  assert.equal(restore?.useSharedElements, true);
  assert.equal(consumePendingCloseRestore(), null);
});

test('returning article highlight scopes strictly to the originating instanceId', () => {
  triggerReturningArticleSettle({
    instanceId: 'article-open:react-19',
    slug: 'react-19'
  });

  assert.equal(isArticleReturningHighlightActive('article-open:react-19', 'react-19'), true);
  assert.equal(isArticleReturningHighlightActive('article-continue:react-19', 'react-19'), false);
});

test('waitForRouteDomCommit resolves immediately when notifyRouteDomCommitted fires', async () => {
  let resolved = false;
  const promise = waitForRouteDomCommit(500).then(() => {
    resolved = true;
  });
  assert.equal(resolved, false);
  notifyRouteDomCommitted();
  await promise;
  assert.equal(resolved, true);
});

test('route commit wait resolves when the commit happened before the transition callback', async () => {
  const version = getRouteDomCommitVersion();
  notifyRouteDomCommitted();
  await waitForRouteDomCommitAfter(version, 500);
});

test('classifyNavigation distinguishes Today param changes, sidebar routes, article opens, and POP', () => {
  assert.equal(
    classifyNavigation({
      prevPathname: '/',
      prevSearch: '',
      prevHash: '',
      nextPathname: '/today',
      nextSearch: '?type=syntheses',
      nextHash: '',
      navigationType: 'PUSH'
    }),
    'same-page-param'
  );
  assert.equal(
    classifyNavigation({
      prevPathname: '/',
      prevSearch: '',
      prevHash: '',
      nextPathname: '/library',
      nextSearch: '',
      nextHash: '',
      navigationType: 'PUSH'
    }),
    'new-page'
  );
  assert.equal(
    classifyNavigation({
      prevPathname: '/',
      prevSearch: '',
      prevHash: '',
      nextPathname: '/articles/vishesh/ai-reckoning',
      nextSearch: '',
      nextHash: '',
      navigationType: 'PUSH'
    }),
    'article-open'
  );
  assert.equal(
    classifyNavigation({
      prevPathname: '/articles/vishesh/ai-reckoning',
      prevSearch: '',
      prevHash: '',
      nextPathname: '/',
      nextSearch: '',
      nextHash: '',
      navigationType: 'POP'
    }),
    'pop'
  );
});

test('Today feed URL params parse and update cleanly across filters, sort, and page', () => {
  const initial = parseFeedSearchParams(new URLSearchParams('type=syntheses&feed=trending&page=3'));
  assert.equal(initial.contentFilter, 'syntheses');
  assert.equal(initial.feedSort, 'trending');
  assert.equal(initial.page, 3);

  const resetOnFilter = updateFeedSearchParams(new URLSearchParams('type=syntheses&feed=trending&page=3'), {
    contentFilter: 'logs'
  });
  assert.equal(resetOnFilter.get('type'), 'logs');
  assert.equal(resetOnFilter.get('feed'), 'trending');
  assert.equal(resetOnFilter.get('page'), null);
});
