const assert = require('node:assert/strict');
const {test} = require('node:test');
const crypto = require('node:crypto');
const vm = require('node:vm');
const {buildSync} = require('esbuild');
function load(entry) {
  const code = buildSync({entryPoints: [entry], bundle: true, platform: 'browser', format: 'cjs', write: false}).outputFiles[0].text;
  const module = {exports: {}};
  vm.runInNewContext(code, {
    module, exports: module.exports, Error, ArrayBuffer,
    TextDecoder: class { decode() { throw Error("Desktop TextDecoder slow path must not run"); } },
    console: {log() {}, error() {}},
    fetch: async () => ({ok: true, json: async () => ({castle: {url: 'https://api.hlowb.com'}})}),
  });
  return module.exports;
}
function encrypt(text, key) {
  const cipher = crypto.createCipheriv('aes-128-cbc', key, key);
  return Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]).toString('base64');
}
const securityKey = Buffer.from('fJATm*kgfJ');
const key = Buffer.from('fJATm*kgfJT!BgJB');
const reportKey = Buffer.from('hecQmcWkufMbEsBf');
function memStore() {
  const data = new Map();
  return {
    data,
    kvStore: {
      get: async key => data.get(key),
      set: async (key, value) => { data.set(key, value); },
      delete: async key => data.delete(key),
      keys: async () => [...data.keys()],
      clear: async () => data.clear(),
    },
  };
}
function assertAuthHeaders(headers, guid) {
  assert.equal(headers.version, '2.1.1');
  assert.equal(headers.clientType, '1');
  assert.equal(headers.guid, guid);
  assert.equal(headers.channel, 'IndiaA');
  assert.match(headers.deviceId, /^[0-9a-f]{8}-[0-9a-f]{4}-3[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.match(headers.timestamp, /^\d{13}$/);
  assert.match(headers.nonce, /^[0-9a-f]{32}$/);
}

test('Castle decrypts multiblock and Unicode API payloads without browser or Node decoding APIs', () => {
  const api = load('providers/castle/castleCore.ts');
  const derived = api.deriveKey(securityKey.toString('base64'));
  assert.equal(Buffer.from(derived).toString('hex'), key.toString('hex'));
  for (const text of ['x', '1234567890abcdef', 'Castle தமிழ் हिंदी 🎬'.repeat(40)]) {
    assert.equal(api.decryptCBC(encrypt(text, key), derived), text);
  }
  // Cross-check multiple key schedules against Node's independent AES implementation.
  for (let i = 0; i < 8; i++) {
    const randomKey = crypto.randomBytes(16);
    const text = crypto.randomBytes(97 + i).toString('hex');
    assert.equal(api.decryptCBC(encrypt(text, randomKey), randomKey), text);
    assert.equal(api.encryptCBC(text, new Uint8Array(randomKey)), encrypt(text, randomKey));
  }
});

test('Castle loads a large encrypted catalog and preserves long IDs in a restricted sandbox', async () => {
  const {getPosts} = load('providers/castle/posts.ts');
  const body = '{"data":{"rows":[{"name":"Trending","contents":[{"id":10061181091837909,"title":"Castle தமிழ்","coverImage":"https://cdn.example/poster.jpg"}]}]},"padding":"' + 'x'.repeat(480000) + '"}';
  const posts = await getPosts({filter: '', page: 1, providerContext: {axios: {get: async (url, config) => {
    assert.equal(config.responseType, 'arraybuffer');
    const text = url.includes('getSecurityKey') ? JSON.stringify({code: 200, data: securityKey.toString('base64')}) : encrypt(body, key);
    const bytes = Buffer.from(text);
    return {data: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)};
  }}}});
  assert.equal(posts.length, 1);
  assert.equal(posts[0].title, 'Castle தமிழ்');
  assert.equal(posts[0].link, 'castle://media/10061181091837909');
});

test('Castle reports API failures instead of a successful empty catalog', async () => {
  const {getPosts, getSearchPosts} = load('providers/castle/posts.ts');
  const providerContext = {axios: {get: async () => {throw Error('Connection refused');}}};
  await assert.rejects(getPosts({filter: '', providerContext}), /CastleTV getPosts failed:.*Connection refused/);
  await assert.rejects(getSearchPosts({searchQuery: 'Castle', providerContext}), /CastleTV getSearchPosts failed:.*Connection refused/);
});

test('Castle registers a device, signs request headers and unwraps binary POST responses', async () => {
  const {apiVideoUrl} = load('providers/castle/castleCore.ts');
  const expected = {data: {videoUrl: 'https://cdn.example/movie.m3u8'}};
  const {data, kvStore} = memStore();
  let ainitCalls = 0;
  const result = await apiVideoUrl('movie', 'episode', '2', null, {kvStore, axios: {
    get: async (_url, config) => {
      assert.equal(config.responseType, 'arraybuffer');
      return {data: Buffer.from(JSON.stringify({code: 200, data: securityKey.toString('base64')}))};
    },
    post: async (url, body, config) => {
      assert.equal(config.responseType, 'arraybuffer');
      if (url.includes('/share-init/v1.8.7/init/ainit')) {
        ainitCalls++;
        const parsed = JSON.parse(body);
        const decipher = crypto.createDecipheriv('aes-128-cbc', reportKey, reportKey);
        const plain = Buffer.concat([decipher.update(Buffer.from(parsed.val, 'base64')), decipher.final()]).toString('utf8');
        assert.match(JSON.parse(plain).buildTime, /^\d+$/);
        const wrapped = Buffer.from('prefix' + encrypt(JSON.stringify({code: 200, data: {guid: 'test-guid'}}), key) + 'suffix');
        return {data: wrapped.subarray(6, wrapped.length - 6)};
      }
      assert.ok(url.includes('/film-api/v2.0.7/movie/getVideo2'));
      assertAuthHeaders(config.headers, 'test-guid');
      const wrapped = Buffer.from('prefix' + encrypt(JSON.stringify(expected), key) + 'suffix');
      return {data: wrapped.subarray(6, wrapped.length - 6)};
    },
  }});
  assert.equal(result.data.videoUrl, expected.data.videoUrl);
  assert.equal(ainitCalls, 1);
  assert.equal(data.get('castle_guid'), 'test-guid');
  assert.ok(data.get('castle_device_id'));
});

test('Castle loads dynamic seasons, respects selected episodes and reports playback blocks', async () => {
  const {getMeta} = load('providers/castle/meta.ts');
  const {getEpisodes} = load('providers/castle/episodes.ts');
  const {getStream} = load('providers/castle/stream.ts');
  const details = {title: 'Series', id: '42', episodes: [{id: '10'}, {id: '11'}]};
  const requests = [];
  const {kvStore} = memStore();
  let blocked = true;
  const providerContext = {kvStore, axios: {
    get: async url => ({
      data: JSON.stringify({code: 200, data: url.includes('getSecurityKey') ? securityKey.toString('base64') : details}),
    }),
    post: async (url, body, config) => {
      if (url.includes('/share-init/v1.8.7/init/ainit')) {
        return {data: JSON.stringify({code: 200, data: {guid: 'season-guid'}})};
      }
      assertAuthHeaders(config.headers, 'season-guid');
      requests.push(body.episodeId);
      const data = blocked ? {inBlacklist: true} : {videoUrl: 'https://example.org/video.mp4'};
      return {data: JSON.stringify({data})};
    },
  }};
  const meta = await getMeta({link: 'castle://media/42', providerContext});
  const season = meta.linkList[0];
  assert.equal(season.directLinks, undefined);
  const episodes = await getEpisodes({url: season.episodesLink, providerContext});
  const args = {link: episodes[1].link, providerContext};
  await assert.rejects(getStream({...args, link: 'castle://play/42_99'}), /episode is unavailable/);
  await assert.rejects(getStream(args), /blocked this playback request/);
  assert.deepEqual(requests, ['11']);
  blocked = false;
  const streams = await getStream(args);
  assert.equal(streams.length, 1);
  assert.equal(streams[0].link, 'https://example.org/video.mp4');
});
