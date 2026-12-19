import test from "node:test";
import assert from "node:assert/strict";
import { selectFeaturedEdition } from "../src/components/read/readUtils.ts";

const makeArticle = (id, engagement = 1) => ({
  _id: id,
  title: `Article ${id}`,
  slug: `article-${id}`,
  author: {
    _id: `author-${id}`,
    name: `Author ${id}`,
    username: `author_${id}`
  },
  stats: {
    viewsCount: engagement,
    likesCount: engagement,
    bookmarksCount: 0
  },
  createdAt: "2026-09-01T00:00:00.000Z",
  updatedAt: "2026-09-01T00:00:00.000Z"
});

test("selectFeaturedEdition returns two leads and remaining top picks when 5 top articles exist", () => {
  const catalog = Array.from({ length: 9 }, (_, i) => makeArticle(String(i + 1), 10 - i));
  const top = catalog.slice(0, 5);

  const result = selectFeaturedEdition(top, catalog);

  assert.deepEqual(
    result.leads.map((item) => item._id),
    ["1", "2"]
  );
  assert.deepEqual(
    result.picks.map((item) => item._id),
    ["3", "4", "5"]
  );
  assert.deepEqual([...result.featuredIds], ["1", "2", "3", "4", "5"]);
});

test("selectFeaturedEdition shows two leads with empty picks when only 4 catalog essays exist", () => {
  const catalog = [makeArticle("1", 5), makeArticle("2", 4), makeArticle("3", 3), makeArticle("4", 2)];
  const result = selectFeaturedEdition(catalog, catalog);

  assert.deepEqual(
    result.leads.map((item) => item._id),
    ["1", "2"]
  );
  assert.equal(result.picks.length, 0);
  assert.deepEqual([...result.featuredIds], ["1", "2"]);
});

test("selectFeaturedEdition falls back to single horizontal lead when only 1 article can be featured", () => {
  const catalog = [makeArticle("1", 5), makeArticle("2", 0), makeArticle("3", 0)];
  const result = selectFeaturedEdition([catalog[0]], catalog);

  assert.deepEqual(
    result.leads.map((item) => item._id),
    ["1"]
  );
  assert.equal(result.picks.length, 0);
});

test("selectFeaturedEdition returns empty edition when catalog has 2 or fewer articles", () => {
  const catalog = [makeArticle("1", 5), makeArticle("2", 4)];
  const result = selectFeaturedEdition(catalog, catalog);

  assert.deepEqual(result.leads, []);
  assert.deepEqual(result.picks, []);
  assert.equal(result.featuredIds.size, 0);
});
