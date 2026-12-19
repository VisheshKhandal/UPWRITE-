import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeStudioMetrics,
  countArticleWords,
  estimateReadMinutes,
  selectTopResonatingArticle,
  sortPublishedArticles
} from '../src/components/studio/studioUtils.ts';

const makeArticle = (overrides) => ({
  _id: 'a1',
  author: { _id: 'u1', name: 'Rajesh', username: 'rajesh', email: 'r@example.com' },
  title: 'Sample Article',
  slug: 'sample-article',
  content: 'word '.repeat(210),
  status: 'published',
  readingTimeMinutes: 2,
  stats: { viewsCount: 10, likesCount: 2, commentsCount: 1, bookmarksCount: 0, sharesCount: 1 },
  createdAt: '2026-12-10T10:00:00.000Z',
  publishedAt: '2026-12-10T10:00:00.000Z',
  ...overrides
});

test('studio metrics and word counts compute accurately from real article stats', () => {
  const words = countArticleWords('<p>Hello <strong>world</strong> from Upwrite</p>');
  assert.equal(words, 4);
  assert.equal(estimateReadMinutes(450), 2);

  const published = [
    makeArticle({ _id: 'a1', stats: { viewsCount: 100, likesCount: 10, commentsCount: 2, bookmarksCount: 1, sharesCount: 3 } }),
    makeArticle({ _id: 'a2', stats: { viewsCount: 250, likesCount: 5, commentsCount: 0, bookmarksCount: 0, sharesCount: 1 } })
  ];
  const drafts = [makeArticle({ _id: 'd1', status: 'draft' })];

  const metrics = computeStudioMetrics({
    published,
    drafts,
    inboxCount: 2,
    followersCount: 42
  });

  assert.equal(metrics.totalReads, 350);
  assert.equal(metrics.totalLikes, 15);
  assert.equal(metrics.totalShares, 4);
  assert.equal(metrics.totalComments, 2);
  assert.equal(metrics.totalEngagement, 21);
  assert.equal(metrics.publishedCount, 2);
  assert.equal(metrics.draftsCount, 1);
  assert.equal(metrics.inboxCount, 2);
  assert.equal(metrics.followersCount, 42);
});

test('selectTopResonatingArticle and sortPublishedArticles rank articles reliably', () => {
  const olderPopular = makeArticle({
    _id: 'pop',
    publishedAt: '2026-12-01T10:00:00.000Z',
    stats: { viewsCount: 300, likesCount: 12, commentsCount: 4, bookmarksCount: 0, sharesCount: 5 }
  });
  const newerSmall = makeArticle({
    _id: 'new',
    publishedAt: '2026-12-15T10:00:00.000Z',
    stats: { viewsCount: 40, likesCount: 1, commentsCount: 0, bookmarksCount: 0, sharesCount: 0 }
  });

  assert.equal(selectTopResonatingArticle([newerSmall, olderPopular])?._id, 'pop');
  assert.equal(selectTopResonatingArticle([]), null);

  assert.deepEqual(
    sortPublishedArticles([olderPopular, newerSmall], 'latest').map((a) => a._id),
    ['new', 'pop']
  );
  assert.deepEqual(
    sortPublishedArticles([newerSmall, olderPopular], 'most-read').map((a) => a._id),
    ['pop', 'new']
  );
});
