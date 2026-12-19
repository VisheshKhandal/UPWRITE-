import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildLinkedInShareUrl,
  buildWhatsAppShareText,
  buildWhatsAppShareUrl,
  buildXShareUrl,
  displayShareUrl,
  isLocalhostUrl
} from '../src/utils/share.ts';

test('WhatsApp share payload places clean canonical URL on its own line', () => {
  const target = {
    kind: 'article',
    id: 'a1',
    title: 'The 2030 AI Reckoning',
    authorName: 'Vishesh Khandal',
    url: 'https://upwrite.app/articles/visheshkhandal2007/the-2030-ai-reckoning'
  };
  const message = buildWhatsAppShareText(target);
  assert.equal(
    message,
    '*The 2030 AI Reckoning*\nBy Vishesh Khandal on Upwrite\n\nhttps://upwrite.app/articles/visheshkhandal2007/the-2030-ai-reckoning'
  );
  const waUrl = buildWhatsAppShareUrl(target);
  assert.ok(waUrl.startsWith('https://wa.me/?text='));
  assert.equal(decodeURIComponent(waUrl.split('text=')[1]), message);
});

test('social intent URLs and localhost detection work cleanly', () => {
  const target = {
    kind: 'article',
    title: 'Engineering Apps',
    authorName: 'Upwrite Author',
    url: 'https://upwrite.app/articles/author/engineering-apps'
  };
  assert.ok(buildXShareUrl(target).startsWith('https://twitter.com/intent/tweet?'));
  assert.ok(buildLinkedInShareUrl(target).startsWith('https://www.linkedin.com/sharing/share-offsite/?url='));
  assert.equal(isLocalhostUrl('http://localhost:5173/articles/a/b'), true);
  assert.equal(isLocalhostUrl('https://upwrite.app/articles/a/b'), false);
  assert.equal(displayShareUrl('https://upwrite.app/articles/vishesh/short-slug'), 'upwrite.app/articles/vishesh/short-slug');
});
