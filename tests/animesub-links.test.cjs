const assert = require('node:assert/strict');
const {test} = require('node:test');
const cheerio = require('cheerio');
const {getPosts, getSearchPosts} = require('../dist/animesub/posts');
const {getMeta} = require('../dist/animesub/meta');

function context(reply) {
  return {
    cheerio,
    commonHeaders: {},
    kvStore: {get: async () => false},
    axios: {get: async url => ({data: reply(url)})},
  };
}

test('rankings, seasonal, genres and search share a stable link despite different names and posters', async () => {
  const providerContext = context(url => {
    if (url.includes('/topanime')) return '<table><tr class="ranking-list"><td class="title"><h3><a href="/anime/123/foo">First</a></h3><img src="a.jpg"></td></tr></table>';
    if (url.includes('anime.php')) return '<table></table><table><tr></tr><tr><td><a class="hoverinfo_trigger" href="/anime/123/bar"><strong>Second</strong></a><img src="b.jpg"></td></tr></table>';
    return '<div class="seasonal-anime"><div class="title"><a class="link-title" href="/anime/123/baz">Third</a></div><div class="image"><img src="c.jpg"></div></div>';
  });
  const args = {providerContext, page: 1};
  const catalog = await Promise.all(['mal:topanime:airing', 'mal:season:current', 'mal:genre:1:Action']
    .map(filter => getPosts({...args, filter})));
  const results = [...catalog, await getSearchPosts({...args, searchQuery: 'Second'})];
  for (const posts of results) {
    assert.equal(posts.length, 1);
    assert.equal(posts[0].link, 'mal:123');
    assert.equal(posts[0].ids.mal, 123);
  }
  assert.notEqual(results[0][0].image, results[3][0].image);
});

const meta = {meta: {id: 'kitsu:42', name: 'Series', type: 'anime',
  videos: [{id: 'kitsu:42:10', season: 1, episode: 10, title: 'Ten'}]}};

test('stable and old links produce identical stream payloads and retain the Kitsu fallback', async () => {
  const providerContext = context(url => {
    if (url.includes('/edge/mappings?')) return {included: [{id: '42'}]};
    assert.match(url, /meta\/anime\/kitsu:42\.json$/);
    return meta;
  });
  const legacy = JSON.stringify({malId: '123', title: 'Old title', image: 'a.jpg', type: 'series'});
  const current = await getMeta({link: 'mal:123', providerContext});
  assert.deepEqual(await getMeta({link: legacy, providerContext}), current);
  const fallback = await getMeta({link: 'https://anime-kitsu.strem.fun/meta/anime/kitsu:42.json', providerContext});
  for (const info of [current, fallback]) {
    assert.equal(JSON.parse(info.linkList[0].directLinks[0].link).kitsuId, 'kitsu:42:10');
  }
});

test('recovers the title for a stable link when MAL to Kitsu mapping is missing', async () => {
  const providerContext = context(url => {
    if (url.includes('/edge/mappings?')) return {included: []};
    if (url.endsWith('/anime/456')) return '<h1 class="title-name"><strong>Lost Series</strong></h1>';
    if (url.includes('filter[text]=Lost%20Series')) return {data: [{id: '42'}]};
    assert.match(url, /meta\/anime\/kitsu:42\.json$/);
    return meta;
  });
  const info = await getMeta({link: 'mal:456', providerContext});
  assert.equal(JSON.parse(info.linkList[0].directLinks[0].link).malId, '456');
});
