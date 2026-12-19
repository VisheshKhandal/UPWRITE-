import test from 'node:test';
import assert from 'node:assert/strict';
import { sharePreviewService } from '../src/services/sharePreview.service.ts';

test('renderArticleHtml emits complete Open Graph PNG metadata', () => {
  const html = sharePreviewService.renderArticleHtml({
    title: 'The 2030 AI Reckoning | Upwrite',
    articleTitle: 'The 2030 AI Reckoning',
    description: 'Deep dive · By Vishesh · 6 min read',
    image: 'https://api.upwrite.app/share/articles/vishesh/ai-reckoning/og.png',
    imageType: 'image/png',
    imageWidth: 1200,
    imageHeight: 630,
    url: 'https://upwrite.app/articles/vishesh/ai-reckoning',
    author: 'Vishesh',
    authorUsername: 'vishesh',
    readingTime: '6 min read',
    tag: 'AI'
  });

  assert.match(html, /property="og:site_name" content="Upwrite"/);
  assert.match(html, /property="og:image:type" content="image\/png"/);
  assert.match(html, /property="og:image:width" content="1200"/);
  assert.match(html, /property="og:image:height" content="630"/);
  assert.match(html, /property="og:url" content="https:\/\/upwrite\.app\/articles\/vishesh\/ai-reckoning"/);
});

test('renderArticlePng and renderBrandPng produce valid lightweight PNG buffers', () => {
  const brandPng = sharePreviewService.renderBrandPng();
  assert.equal(brandPng.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  assert.ok(brandPng.length > 10_000 && brandPng.length < 300_000);

  const articlePng = sharePreviewService.renderArticlePng({
    title: 'Building Calm Systems | Upwrite',
    articleTitle: 'Building Calm Systems for Lifelong Learning',
    description: 'By Vishesh · 5 min read',
    image: 'https://api.upwrite.app/share/articles/vishesh/calm/og.png',
    imageType: 'image/png',
    imageWidth: 1200,
    imageHeight: 630,
    url: 'https://upwrite.app/articles/vishesh/calm',
    author: 'Vishesh',
    authorUsername: 'vishesh',
    readingTime: '5 min read',
    tag: 'Architecture'
  });
  assert.equal(articlePng.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  assert.ok(articlePng.length > 10_000 && articlePng.length < 300_000);
});
