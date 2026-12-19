import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
import test from 'node:test';
import assert from 'node:assert/strict';
import { highlightInput, noteInput, noteUpdate, progressInput } from '../src/validations/reader.validation.ts';
const article = '0123456789abcdef01234567';
test('notes accept only private visibility and update cannot change ownership or article', () => {
  assert.equal(noteInput.safeParse({article,body:'note',visibility:'public'}).success,false);
  assert.equal(noteInput.safeParse({article,body:'   '}).success,false);
  assert.deepEqual(noteUpdate.parse({body:' Updated ',user:article,article}),{body:'Updated'});
});
test('highlight and progress reject malformed data and preserve backward compatibility', () => {
  assert.equal(highlightInput.safeParse({article,text:'legacy quote'}).success,true);
  assert.equal(highlightInput.safeParse({article,text:'quote',startOffset:10,endOffset:2}).success,false);
  assert.equal(progressInput.safeParse({article,progressPercent:101}).success,false);
  assert.equal(progressInput.safeParse({article,progressPercent:40,lastScrollPosition:400}).success,true);
});
const { highlightsController, notesController, readingProgressController } = require('../src/controllers/learning.controller.ts');
const { ArticleModel } = require('../src/models/Article.ts');
const { HighlightModel } = require('../src/models/Highlight.ts');
const { ReaderNoteModel } = require('../src/models/ReaderNote.ts');
const { ReadingProgressModel } = require('../src/models/ReadingProgress.ts');
const user = '1123456789abcdef01234567';
const otherUser = '2123456789abcdef01234567';
const mockReadable = (document) => ({select:()=>({lean:async()=>document})});
const invoke = async (handler, body) => {
  let payload; let failure;
  const res={status(){return this;},json(value){payload=value;return this;}};
  await handler({body,user:{id:user},query:{},params:{}},res,error=>{failure=error;});
  return {payload,failure};
};
test('authenticated private note creation strips forged ownership and rejects another user highlight', async () => {
  const originalArticle=ArticleModel.findOne, originalExists=HighlightModel.exists, originalCreate=ReaderNoteModel.create;
  let created;
  try {
    ArticleModel.findOne=()=>mockReadable({status:'published',author:otherUser});
    HighlightModel.exists=async(filter)=>{assert.equal(filter.user,user);assert.equal(filter.article,article);return null;};
    ReaderNoteModel.create=async(input)=>{created=input;return input;};
    const denied=await invoke(notesController.create,{article,body:'Private',highlight:otherUser,user:otherUser});
    assert.equal(denied.failure.statusCode,404);assert.equal(created,undefined);
    const allowed=await invoke(notesController.create,{article,body:'Private',user:otherUser});
    assert.equal(allowed.failure,undefined);assert.equal(created.user,user);assert.equal(created.visibility,'private');
  } finally {ArticleModel.findOne=originalArticle;HighlightModel.exists=originalExists;ReaderNoteModel.create=originalCreate;}
});
test('unpublished articles reject another reader before writing highlights', async () => {
  const original=ArticleModel.findOne;
  try {ArticleModel.findOne=()=>mockReadable({status:'draft',author:otherUser});const result=await invoke(highlightsController.create,{article,text:'quote'});assert.equal(result.failure.statusCode,404);}
  finally {ArticleModel.findOne=original;}
});
test('stale progress races return the newer record without replacing it', async () => {
  const originalArticle=ArticleModel.findOne, originalUpdate=ReadingProgressModel.findOneAndUpdate, originalFind=ReadingProgressModel.findOne;
  try {
    ArticleModel.findOne=()=>mockReadable({status:'published',author:otherUser});
    ReadingProgressModel.findOneAndUpdate=async(filter)=>{assert.equal(filter.user,user);assert.equal(filter.$or[0].clientUpdatedAt.$lte,1000);throw Object.assign(Error('race'),{code:11000});};
    ReadingProgressModel.findOne=async()=>({progressPercent:80,clientUpdatedAt:2000});
    const result=await invoke(readingProgressController.upsert,{article,progressPercent:20,clientUpdatedAt:1000});
    assert.equal(result.failure,undefined);assert.equal(result.payload.data.progressPercent,80);
  } finally {ArticleModel.findOne=originalArticle;ReadingProgressModel.findOneAndUpdate=originalUpdate;ReadingProgressModel.findOne=originalFind;}
});

const { bookmarkToggleSchema, savedListQuerySchema } = require('../src/validations/interaction.validation.ts');
const { interactionService } = require('../src/services/interaction.service.ts');
const { BookmarkModel } = require('../src/models/Bookmark.ts');
const { CollectionModel } = require('../src/models/Collection.ts');
const { FollowModel } = require('../src/models/Follow.ts');

test('library highlights and notes list readable articles across reading and filter by search', async () => {
  const originalHighlightFind = HighlightModel.find;
  const originalNoteFind = ReaderNoteModel.find;
  try {
    HighlightModel.find = () => ({
      sort: () => ({
        limit: () => ({
          populate: () => ({
            lean: async () => [
              { _id: 'h1', text: 'Spaced repetition boosts memory', article: { _id: article, title: 'Memory Systems', status: 'published', author: { name: 'Asha' }, tags: ['learning'] } },
              { _id: 'h2', text: 'Secret draft quote', article: { _id: '3123456789abcdef01234567', title: 'Hidden', status: 'draft', author: otherUser } }
            ]
          })
        })
      })
    });
    const hlRes = await new Promise((resolve) => {
      let payload; let failure;
      highlightsController.byArticle(
        { body: {}, user: { id: user }, query: { q: 'memory' }, params: {} },
        { status() { return this; }, json(v) { payload = v; return this; } },
        (e) => { failure = e; }
      ).then(() => resolve({ payload, failure }));
    });
    assert.equal(hlRes.failure, undefined);
    assert.equal(hlRes.payload.data.length, 1);
    assert.equal(hlRes.payload.data[0]._id, 'h1');

    ReaderNoteModel.find = () => ({
      sort: () => ({
        limit: () => ({
          populate: () => ({
            populate: () => ({
              lean: async () => [
                { _id: 'n1', body: 'Review this weekly', highlight: { _id: 'h1', text: 'Spaced repetition', color: 'yellow' }, article: { _id: article, title: 'Memory Systems', status: 'published', author: { name: 'Asha' }, tags: ['learning'] } },
                { _id: 'n2', body: 'Other draft note', highlight: null, article: { _id: '3123456789abcdef01234567', title: 'Private Draft', status: 'draft', author: otherUser } }
              ]
            })
          })
        })
      })
    });
    const notesRes = await new Promise((resolve) => {
      let payload; let failure;
      notesController.byArticle(
        { body: {}, user: { id: user }, query: { q: 'repetition' }, params: {} },
        { status() { return this; }, json(v) { payload = v; return this; } },
        (e) => { failure = e; }
      ).then(() => resolve({ payload, failure }));
    });
    assert.equal(notesRes.failure, undefined);
    assert.equal(notesRes.payload.data.length, 1);
    assert.equal(notesRes.payload.data[0].highlight, 'h1');
    assert.equal(notesRes.payload.data[0].highlightQuote, 'Spaced repetition');
  } finally {
    HighlightModel.find = originalHighlightFind;
    ReaderNoteModel.find = originalNoteFind;
  }
});

const { getPagination } = require('../src/utils/pagination.ts');

test('saved validation allows inbox or null collection, limit up to 100, and moving updates collection counts', async () => {
  const colA = '3123456789abcdef01234567';
  const colB = '4123456789abcdef01234567';
  assert.equal(bookmarkToggleSchema.safeParse({ body: { contentType: 'article', contentId: article, collection: null } }).success, true);
  assert.equal(savedListQuerySchema.safeParse({ query: { limit: '100', collection: 'inbox' } }).success, true);
  assert.equal(savedListQuerySchema.safeParse({ query: { limit: '101' } }).success, false);
  assert.equal(savedListQuerySchema.safeParse({ query: { collection: 'bad-id' } }).success, false);
  assert.equal(getPagination({ query: { limit: '100' } }, 100).limit, 100);

  const origArticle = ArticleModel.findOne;
  const origFollowFind = FollowModel.find;
  const origColFindOne = CollectionModel.findOne;
  const origColUpdate = CollectionModel.findByIdAndUpdate;
  const origColUpdateOne = CollectionModel.updateOne;
  const origBookmarkFind = BookmarkModel.findOne;
  try {
    FollowModel.find = () => ({ select: () => ({ lean: async () => [] }) });
    ArticleModel.findOne = async () => ({ _id: article, author: otherUser, title: 'Sample', status: 'published', visibility: 'public' });
    CollectionModel.findOne = () => ({ lean: async () => ({ _id: colB, owner: user }) });
    const decremented = [];
    const incremented = [];
    CollectionModel.updateOne = async (filter, update) => { decremented.push({ filter, update }); };
    CollectionModel.findByIdAndUpdate = async (id, update) => { incremented.push({ id, update }); };

    let savedCollection = colA;
    BookmarkModel.findOne = async () => ({
      collection: savedCollection,
      set(field, value) { if (field === 'collection') savedCollection = value; },
      async save() {}
    });

    await interactionService.save(user, { contentType: 'article', contentId: article, collection: colB });
    assert.equal(savedCollection, colB);
    assert.equal(incremented[0].id, colB);
    assert.equal(incremented[0].update.$inc.itemsCount, 1);
    assert.equal(decremented[0].filter._id, colA);
    assert.equal(decremented[0].update.$inc.itemsCount, -1);

    await interactionService.save(user, { contentType: 'article', contentId: article, collection: null });
    assert.equal(savedCollection, undefined);
    assert.equal(decremented[1].filter._id, colB);
  } finally {
    ArticleModel.findOne = origArticle;
    FollowModel.find = origFollowFind;
    CollectionModel.findOne = origColFindOne;
    CollectionModel.findByIdAndUpdate = origColUpdate;
    CollectionModel.updateOne = origColUpdateOne;
    BookmarkModel.findOne = origBookmarkFind;
  }
});

const { flashcardsController } = require('../src/controllers/learning.controller.ts');
const { FlashcardModel } = require('../src/models/Flashcard.ts');
const { StudyPackModel } = require('../src/models/StudyPack.ts');
const { flashcardCreateInput, flashcardUpdateInput } = require('../src/validations/reader.validation.ts');

test('flashcard CRUD validates payloads, populates articleMeta on list, and pulls removed card from study packs', async () => {
  assert.equal(flashcardCreateInput.safeParse({ front: 'Q', back: 'A', user: otherUser }).success, true);
  assert.deepEqual(flashcardUpdateInput.parse({ front: ' Edited ', user: otherUser }), { front: 'Edited' });
  assert.equal(flashcardUpdateInput.safeParse({}).success, false);

  const origFind = FlashcardModel.find;
  const origFindOneAndDelete = FlashcardModel.findOneAndDelete;
  const origPackUpdateMany = StudyPackModel.updateMany;
  try {
    FlashcardModel.find = () => ({
      sort: () => ({
        limit: () => ({
          populate: () => ({
            lean: async () => [
              {
                _id: 'fc1',
                front: 'What is SM-2?',
                back: 'A spaced repetition scheduling algorithm.',
                article: { _id: article, title: 'Active Recall', slug: 'active-recall', tags: ['memory'], author: { username: 'asha' } }
              }
            ]
          })
        })
      })
    });

    const listRes = await new Promise((resolve) => {
      let payload; let failure;
      flashcardsController.list(
        { body: {}, user: { id: user }, query: {}, params: {} },
        { status() { return this; }, json(v) { payload = v; return this; } },
        (e) => { failure = e; }
      ).then(() => resolve({ payload, failure }));
    });
    assert.equal(listRes.failure, undefined);
    assert.equal(listRes.payload.data[0].article, article);
    assert.equal(listRes.payload.data[0].articleMeta.title, 'Active Recall');
    assert.deepEqual(listRes.payload.data[0].articleMeta.tags, ['memory']);

    const cardId = '5123456789abcdef01234567';
    let pulled;
    FlashcardModel.findOneAndDelete = async (filter) => {
      assert.equal(filter._id, cardId);
      assert.equal(filter.user, user);
      return { _id: cardId };
    };
    StudyPackModel.updateMany = async (filter, update) => {
      pulled = { filter, update };
    };
    const removeRes = await new Promise((resolve) => {
      let payload; let failure;
      flashcardsController.remove(
        { body: {}, user: { id: user }, query: {}, params: { id: cardId } },
        { status() { return this; }, json(v) { payload = v; return this; } },
        (e) => { failure = e; }
      ).then(() => resolve({ payload, failure }));
    });
    assert.equal(removeRes.failure, undefined);
    assert.equal(pulled.filter.flashcards, cardId);
    assert.equal(pulled.update.$pull.flashcards, cardId);
  } finally {
    FlashcardModel.find = origFind;
    FlashcardModel.findOneAndDelete = origFindOneAndDelete;
    StudyPackModel.updateMany = origPackUpdateMany;
  }
});

const { saveFlashcardSet } = require('../src/controllers/ai.controller.ts');
const { FlashcardSetModel } = require('../src/models/FlashcardSet.ts');

test('flashcards validate topics/SM-2 bounds, inherit article tags, and filter by ?topic=', async () => {
  const parsed = flashcardCreateInput.parse({
    front: 'What is SM-2?',
    back: 'Spaced repetition',
    topics: [' React ', 'react', 'Algorithms']
  });
  assert.deepEqual(parsed.topics, ['react', 'algorithms']);

  assert.equal(flashcardUpdateInput.safeParse({ repetitions: -1 }).success, false);
  assert.equal(flashcardUpdateInput.safeParse({ lapses: 1001 }).success, false);
  assert.equal(
    flashcardCreateInput.safeParse({
      front: 'Q',
      back: 'A',
      topics: Array.from({ length: 11 }, (_, i) => `t${i}`)
    }).success,
    false
  );

  const origArticleFindOne = ArticleModel.findOne;
  const origArticleFindById = ArticleModel.findById;
  const origArticleFind = ArticleModel.find;
  const origSetUpdate = FlashcardSetModel.findOneAndUpdate;
  const origBulkWrite = FlashcardModel.bulkWrite;
  const origFlashcardFind = FlashcardModel.find;
  const origFlashcardCreate = FlashcardModel.create;

  try {
    ArticleModel.findOne = () => mockReadable({ status: 'published', author: otherUser });
    ArticleModel.findById = () => ({ select: () => ({ lean: async () => ({ tags: ['React', 'Hooks', 'react'] }) }) });

    let createdCardPayload;
    FlashcardModel.create = async (doc) => {
      createdCardPayload = doc;
      return doc;
    };
    const createRes = await invoke(flashcardsController.create, {
      article,
      front: 'How do hooks work?',
      back: 'Hooks attach state to function renders.'
    });
    assert.equal(createRes.failure, undefined);
    assert.deepEqual(createdCardPayload.topics, ['react', 'hooks']);

    let capturedOps;
    FlashcardSetModel.findOneAndUpdate = async () => ({ _id: 'set1', articleId: article, articleTitle: 'React Notes', cards: [] });
    FlashcardModel.bulkWrite = async (ops) => {
      capturedOps = ops;
      return { ok: 1 };
    };
    const saveSetRes = await invoke(saveFlashcardSet, {
      articleId: article,
      articleTitle: 'React Notes',
      cards: [{ question: 'What is JSX?', answer: 'Syntax extension for JS.' }]
    });
    assert.equal(saveSetRes.failure, undefined);
    assert.deepEqual(capturedOps[0].updateOne.update.$addToSet, { topics: { $each: ['react', 'hooks'] } });
    assert.equal(capturedOps[0].updateOne.update.$setOnInsert.repetitions, 0);
    assert.equal(capturedOps[0].updateOne.update.$setOnInsert.lapses, 0);

    let capturedListFilter;
    ArticleModel.find = (q) => ({
      distinct: async (field) => {
        assert.equal(q.tags, 'react');
        assert.equal(field, '_id');
        return [article];
      }
    });
    FlashcardModel.find = (filter) => {
      capturedListFilter = filter;
      return {
        sort: () => ({
          limit: () => ({
            populate: () => ({
              lean: async () => [
                {
                  _id: 'fc2',
                  front: 'What is reconciliation?',
                  back: 'Diffing virtual DOM trees.',
                  topics: ['Frontend'],
                  article: { _id: article, title: 'React Internals', slug: 'react-internals', tags: ['React', 'frontend'], author: { username: 'asha' } }
                }
              ]
            })
          })
        })
      };
    };

    const topicListRes = await new Promise((resolve) => {
      let payload;
      let failure;
      flashcardsController
        .list(
          { body: {}, user: { id: user }, query: { topic: ' React ' }, params: {} },
          { status() { return this; }, json(v) { payload = v; return this; } },
          (e) => { failure = e; }
        )
        .then(() => resolve({ payload, failure }));
    });
    assert.equal(topicListRes.failure, undefined);
    assert.deepEqual(capturedListFilter.$or, [{ topics: 'react' }, { article: { $in: [article] } }]);
    assert.deepEqual(topicListRes.payload.data[0].topics, ['frontend', 'react']);
    assert.equal(topicListRes.payload.data[0].repetitions, 0);
    assert.equal(topicListRes.payload.data[0].lapses, 0);
  } finally {
    ArticleModel.findOne = origArticleFindOne;
    ArticleModel.findById = origArticleFindById;
    ArticleModel.find = origArticleFind;
    FlashcardSetModel.findOneAndUpdate = origSetUpdate;
    FlashcardModel.bulkWrite = origBulkWrite;
    FlashcardModel.find = origFlashcardFind;
    FlashcardModel.create = origFlashcardCreate;
  }
});
