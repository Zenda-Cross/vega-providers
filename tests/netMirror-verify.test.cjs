const { test } = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const { buildSync } = require("esbuild");
const cheerio = require("cheerio");

const compiledCode = buildSync({
  entryPoints: ["providers/netMirrorCommon.ts"],
  bundle: true,
  format: "cjs",
  target: "es2015",
  write: false,
}).outputFiles[0].text;

function loadNetMirror() {
  const m = { exports: {} };
  vm.runInNewContext(compiledCode, {
    module: m,
    exports: m.exports,
    require,
    URL,
    console,
    setTimeout,
    clearTimeout,
    Buffer,
    process,
  });
  return m.exports;
}

function createKvStore(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    store: map,
    get: async (key) => map.get(key),
    set: async (key, value) => {
      map.set(key, value);
    },
    delete: async (key) => map.delete(key),
    keys: async () => Array.from(map.keys()),
    clear: async () => {
      map.clear();
    },
  };
}

function buildGateHtml({
  addhash = "hash123::abcd::1796535811::ni",
  scriptBody,
} = {}) {
  return `<!doctype html>
<html>
<body class="body" data-addhash="${addhash}">
<button class="open-support checker">Click Here</button>
<script>
${scriptBody}
</script>
</body>
</html>`;
}

const LIVE_GATE_SCRIPT = `
$(".open-support").click(function(e){
var addhash2 = $("body").attr("data-addhash");
var time = $("body").attr("data-time");
var Vsite2 = "userver";
var Qury = "ffr455";
var Msite = "https://"+Vsite2+".net52.cc/";
//setInterval(checkadd, 2000);

//window.open('https://userverify.netmirror.app/verify?hash='+addhash2);
//window.location = '/v.php?dp1='+addhash2+"&a=2&t="+Math.random();
window.open(Msite+'?'+Qury+'='+addhash2+"&a=y&t="+Math.random(), '_blank');
});

function checkadd(){
var addhash = $("body").attr("data-addhash");
$.ajax({type: "POST", url: "/mobile/verify2.php", data:{verify:addhash}, success: function(result){
if(result.statusup=="All Done"){location.reload(); }
}});
}
`;

const SAMPLE_TRAY_HTML = `
<div class="tray-container">
  <h2>Only on Netflix</h2>
  <article>
    <a data-post="81446288"><img data-src="https://imgcdn.kim/poster/v/81446288.jpg" alt="From" /></a>
  </article>
</div>
`;

const FUTURE_TS = Math.floor(Date.now() / 1000) + 3600;
const VALID_TOKEN = `tok1::tok2::${FUTURE_TS}::ni`;

test("extractNetMirrorVerifyConfig parses live net52.cc script and ignores commented routes", () => {
  const { extractNetMirrorVerifyConfig } = loadNetMirror();
  const addhash = "fe07bff0::a1ca8fa6::1796535811::ni";
  const html = buildGateHtml({ addhash, scriptBody: LIVE_GATE_SCRIPT });

  const cfg = extractNetMirrorVerifyConfig(html, "https://net52.cc", addhash, 0.42);

  assert.equal(
    cfg.userverUrl,
    `https://userver.net52.cc/?ffr455=${addhash}&a=y&t=0.42`
  );
  assert.equal(cfg.verifyUrl, "https://net52.cc/mobile/verify2.php");
  assert.equal(cfg.verifyField, "verify");
});

test("extractNetMirrorVerifyConfig adapts to rotated query params, uncommented direct routes, relative paths, and renamed verify endpoints", () => {
  const { extractNetMirrorVerifyConfig } = loadNetMirror();
  const addhash = "abc123::def456::1796535811::ni";

  const rotatedHtml = buildGateHtml({
    addhash,
    scriptBody: `
      var Vsite2 = "uverify2";
      var Qury = "k99x";
      var Msite = "https://"+Vsite2+".net52.cc/";
      window.open(Msite+'?'+Qury+'='+addhash2+"&a=y&t="+Math.random(), '_blank');
      $.ajax({ type: "POST", url: "/mobile/verify3.php", data: { token: addhash } });
    `,
  });
  const rotatedCfg = extractNetMirrorVerifyConfig(
    rotatedHtml,
    "https://net52.cc/",
    addhash,
    0.75
  );
  assert.equal(
    rotatedCfg.userverUrl,
    `https://uverify2.net52.cc/?k99x=${addhash}&a=y&t=0.75`
  );
  assert.equal(rotatedCfg.verifyUrl, "https://net52.cc/mobile/verify3.php");
  assert.equal(rotatedCfg.verifyField, "token");

  const directWindowOpenHtml = buildGateHtml({
    addhash,
    scriptBody: `
      window.open('https://userverify.netmirror.app/verify?hash='+addhash2);
      $.ajax({ type: "POST", url: "/mobile/verify2.php", data: { verify: addhash } });
    `,
  });
  assert.equal(
    extractNetMirrorVerifyConfig(directWindowOpenHtml, "https://net52.cc", addhash, 0.5)
      .userverUrl,
    `https://userverify.netmirror.app/verify?hash=${addhash}`
  );

  const relativeLocHtml = buildGateHtml({
    addhash,
    scriptBody: `
      window.location = '/v.php?dp1='+addhash2+"&a=2&t="+Math.random();
    `,
  });
  assert.equal(
    extractNetMirrorVerifyConfig(relativeLocHtml, "https://net52.cc", addhash, 0.25)
      .userverUrl,
    `https://net52.cc/v.php?dp1=${addhash}&a=2&t=0.25`
  );
});

test("Cloudflare 403 on userver triggers openWebView, retries userver, polls verify2.php (string JSON + All Done + getCookies fallback), and deduplicates addhash", async () => {
  const { unlockNetMirrorMobileSession } = loadNetMirror();
  const addhash = "aa11::bb22::1796535811::ni";
  const kvStore = createKvStore();
  const calls = [];
  let userverCalls = 0;
  let verifyPoll = 0;
  let jarToken = "";
  const webViewPrompts = [];

  const ctx = {
    kvStore,
    getCookies: async () => (jarToken ? { t_hash_t: jarToken } : {}),
    openWebView: async (url, options) => {
      webViewPrompts.push({ url, options });
      return {
        url,
        data: "<html>ok</html>",
        cookies: "cf_clearance=cf_tok_1",
        cookieMap: { cf_clearance: "cf_tok_1" },
        userAgent: "Verified-Turnstile-UA/1.0",
      };
    },
    axios: {
      get: async (url, config = {}) => {
        calls.push({ method: "GET", url, headers: config.headers || {} });
        if (url.includes("/mobile/home?app=1") && calls.length === 1) {
          return {
            status: 200,
            headers: {
              "set-cookie": [`addhash=${encodeURIComponent(addhash)}; path=/`],
            },
            data: buildGateHtml({ addhash, scriptBody: LIVE_GATE_SCRIPT }),
          };
        }
        if (url.startsWith("https://userver.net52.cc/")) {
          userverCalls += 1;
          if (userverCalls === 1) {
            return {
              status: 403,
              headers: { server: "cloudflare", "cf-mitigated": "challenge" },
              data: "<title>Just a moment...</title>",
            };
          }
          assert.equal(config.headers["User-Agent"], "Verified-Turnstile-UA/1.0");
          assert.match(config.headers.Cookie, /cf_clearance=cf_tok_1/);
          return { status: 302, headers: {}, data: "" };
        }
        if (url.includes("/mobile/home?app=1")) {
          jarToken = VALID_TOKEN;
          return { status: 200, headers: {}, data: SAMPLE_TRAY_HTML };
        }
        throw new Error(`Unexpected GET ${url}`);
      },
      post: async (url, body, config = {}) => {
        calls.push({ method: "POST", url, body, headers: config.headers || {} });
        assert.equal(url, "https://net52.cc/mobile/verify2.php");
        assert.equal(body, `verify=${encodeURIComponent(addhash)}`);
        const addhashMatches = (config.headers.Cookie || "").match(/addhash=/g) || [];
        assert.equal(addhashMatches.length, 1);

        verifyPoll += 1;
        if (verifyPoll === 1) {
          return {
            status: 200,
            headers: {},
            data: JSON.stringify({ statusup: "Verifying..." }),
          };
        }
        return {
          status: 200,
          headers: {},
          data: JSON.stringify({ statusup: "All Done", c: "n" }),
        };
      },
    },
  };

  const token = await unlockNetMirrorMobileSession(ctx, "https://net52.cc", {
    pollIntervalMs: 0,
    maxWaitMs: 5000,
  });

  assert.equal(token, VALID_TOKEN);
  assert.equal(webViewPrompts.length, 1);
  assert.match(
    webViewPrompts[0].url,
    new RegExp(`^https://userver\\.net52\\.cc/\\?ffr455=${addhash}&a=y&t=`)
  );
  assert.equal(webViewPrompts[0].options.waitForCookie, "cf_clearance");
  assert.equal(webViewPrompts[0].options.force, true);
  assert.equal(webViewPrompts[0].options.headers, undefined);
  assert.equal(userverCalls, 2);
  assert.equal(verifyPoll, 2);
  assert.equal(kvStore.store.get("t_hash_t"), VALID_TOKEN);
  assert.equal(
    kvStore.store.get("netmirror_cf:https://userver.net52.cc").cookies,
    "cf_clearance=cf_tok_1"
  );
});

test("Cloudflare 403 on userver without openWebView returns undefined without polling verify2.php", async () => {
  const { unlockNetMirrorMobileSession } = loadNetMirror();
  let postCalls = 0;

  const ctx = {
    kvStore: createKvStore(),
    axios: {
      get: async (url) => {
        if (url.includes("/mobile/home?app=1")) {
          return {
            status: 200,
            headers: {},
            data: buildGateHtml({ scriptBody: LIVE_GATE_SCRIPT }),
          };
        }
        return {
          status: 403,
          headers: { "cf-mitigated": "challenge" },
          data: "<title>Just a moment...</title>",
        };
      },
      post: async () => {
        postCalls += 1;
        return { status: 200, data: {} };
      },
    },
  };

  const token = await unlockNetMirrorMobileSession(ctx, "https://net52.cc", {
    pollIntervalMs: 0,
    maxWaitMs: 5000,
  });

  assert.equal(token, undefined);
  assert.equal(postCalls, 0);
});

test("Cloudflare 403 when user cancels openWebView returns undefined without polling verify2.php", async () => {
  const { unlockNetMirrorMobileSession } = loadNetMirror();
  let postCalls = 0;

  const ctx = {
    kvStore: createKvStore(),
    openWebView: async () => {
      throw new Error("WAF_DIALOG_CANCELLED");
    },
    axios: {
      get: async (url) => {
        if (url.includes("/mobile/home?app=1")) {
          return {
            status: 200,
            headers: {},
            data: buildGateHtml({ scriptBody: LIVE_GATE_SCRIPT }),
          };
        }
        return {
          status: 403,
          headers: { server: "cloudflare", "cf-mitigated": "challenge" },
          data: "<title>Just a moment...</title>",
        };
      },
      post: async () => {
        postCalls += 1;
        return { status: 200, data: {} };
      },
    },
  };

  const token = await unlockNetMirrorMobileSession(ctx, "https://net52.cc", {
    pollIntervalMs: 0,
    maxWaitMs: 5000,
  });

  assert.equal(token, undefined);
  assert.equal(postCalls, 0);
});

test("openWebView navigation redirect after Cloudflare still polls verify2.php and succeeds", async () => {
  const { unlockNetMirrorMobileSession } = loadNetMirror();
  let postCalls = 0;

  const ctx = {
    kvStore: createKvStore(),
    openWebView: async () => {
      throw new Error(
        "The verification window navigated to another website. Verification was stopped."
      );
    },
    axios: {
      get: async (url) => {
        if (url.includes("/mobile/home?app=1")) {
          return {
            status: 200,
            headers: {},
            data: buildGateHtml({ scriptBody: LIVE_GATE_SCRIPT }),
          };
        }
        return {
          status: 403,
          headers: { "cf-mitigated": "challenge" },
          data: "<title>Just a moment...</title>",
        };
      },
      post: async () => {
        postCalls += 1;
        return {
          status: 200,
          headers: {
            "set-cookie": [`t_hash_t=${encodeURIComponent(VALID_TOKEN)}; path=/`],
          },
          data: { statusup: "All Done" },
        };
      },
    },
  };

  const token = await unlockNetMirrorMobileSession(ctx, "https://net52.cc", {
    pollIntervalMs: 0,
    maxWaitMs: 5000,
  });

  assert.equal(postCalls, 1);
  assert.equal(token, VALID_TOKEN);
});

test("Non-challenged userver skips openWebView and cached cf_clearance is reused on subsequent unlock", async () => {
  const { unlockNetMirrorMobileSession } = loadNetMirror();
  const kvStore = createKvStore({
    "netmirror_cf:https://userver.net52.cc": {
      cookies: "cf_clearance=cached_cf",
      userAgent: "Cached-Browser-UA",
      ts: Date.now(),
    },
  });
  let webViewCalls = 0;
  let capturedUserverHeaders = null;

  const ctx = {
    kvStore,
    openWebView: async () => {
      webViewCalls += 1;
      return {};
    },
    axios: {
      get: async (url, config = {}) => {
        if (url.includes("/mobile/home?app=1")) {
          return {
            status: 200,
            headers: {},
            data: buildGateHtml({ scriptBody: LIVE_GATE_SCRIPT }),
          };
        }
        if (url.startsWith("https://userver.net52.cc/")) {
          capturedUserverHeaders = config.headers;
          return { status: 302, headers: {}, data: "" };
        }
        throw new Error(`Unexpected GET ${url}`);
      },
      post: async () => ({
        status: 200,
        headers: { "x-set-cookie": `t_hash_t=${VALID_TOKEN}` },
        data: { statusup: "All Done" },
      }),
    },
  };

  const token = await unlockNetMirrorMobileSession(ctx, "https://net52.cc", {
    pollIntervalMs: 0,
    maxWaitMs: 5000,
  });

  assert.equal(token, VALID_TOKEN);
  assert.equal(webViewCalls, 0);
  assert.equal(capturedUserverHeaders["User-Agent"], "Cached-Browser-UA");
  assert.match(capturedUserverHeaders.Cookie, /cf_clearance=cached_cf/);
});

test("verify2.php returning Waiting for your ads click repeatedly bails early after maxWaitingClickPolls", async () => {
  const { unlockNetMirrorMobileSession } = loadNetMirror();
  let postCalls = 0;

  const ctx = {
    kvStore: createKvStore(),
    axios: {
      get: async (url) => {
        if (url.includes("/mobile/home?app=1")) {
          return {
            status: 200,
            headers: {},
            data: buildGateHtml({ scriptBody: LIVE_GATE_SCRIPT }),
          };
        }
        return { status: 200, headers: {}, data: "ok" };
      },
      post: async () => {
        postCalls += 1;
        return {
          status: 200,
          headers: {},
          data: { c: "n", statusup: "Waiting for your ads click." },
        };
      },
    },
  };

  const token = await unlockNetMirrorMobileSession(ctx, "https://net52.cc", {
    pollIntervalMs: 0,
    maxWaitMs: 5000,
    maxWaitingClickPolls: 3,
  });

  assert.equal(token, undefined);
  assert.equal(postCalls, 3);
});

test("getNetMirrorCookie reuses t_hash_t from providerContext.getCookies across sibling mirrors without unlocking", async () => {
  const { getNetMirrorCookie } = loadNetMirror();
  const kvStore = createKvStore();
  let networkCalls = 0;
  let webViewCalls = 0;

  const ctx = {
    kvStore,
    getCookies: async (url) => {
      assert.equal(url, "https://net52.cc");
      return { t_hash_t: VALID_TOKEN };
    },
    openWebView: async () => {
      webViewCalls += 1;
      return {};
    },
    axios: {
      get: async () => {
        networkCalls += 1;
        return {};
      },
      post: async () => {
        networkCalls += 1;
        return {};
      },
    },
  };

  const cookie = await getNetMirrorCookie(ctx, "pv", true);

  assert.equal(cookie, `t_hash_t=${VALID_TOKEN}; hd=on; ott=pv`);
  assert.equal(networkCalls, 0);
  assert.equal(webViewCalls, 0);
  assert.equal(kvStore.store.get("t_hash_t"), VALID_TOKEN);
});

test("Concurrent getCachedHomeTrays calls coalesce into a single home fetch and unlock", async () => {
  const { getCachedHomeTrays } = loadNetMirror();
  const kvStore = createKvStore();
  let homeCalls = 0;
  let userverCalls = 0;
  let verifyCalls = 0;
  let unlocked = false;

  const ctx = {
    cheerio,
    kvStore,
    axios: {
      get: async (url) => {
        if (url.includes("/mobile/home?app=1")) {
          homeCalls += 1;
          await new Promise((r) => setTimeout(r, 10));
          if (!unlocked) {
            return {
              status: 200,
              headers: {},
              data: buildGateHtml({ scriptBody: LIVE_GATE_SCRIPT }),
            };
          }
          return { status: 200, headers: {}, data: SAMPLE_TRAY_HTML };
        }
        if (url.startsWith("https://userver.net52.cc/")) {
          userverCalls += 1;
          unlocked = true;
          return { status: 200, headers: {}, data: "ok" };
        }
        throw new Error(`Unexpected GET ${url}`);
      },
      post: async (url) => {
        if (url.includes("/mobile/verify2.php")) {
          verifyCalls += 1;
          return {
            status: 200,
            headers: { "set-cookie": [`t_hash_t=${VALID_TOKEN}; path=/`] },
            data: { statusup: "All Done" },
          };
        }
        throw new Error(`Unexpected POST ${url}`);
      },
    },
  };

  const [traysA, traysB, traysC] = await Promise.all([
    getCachedHomeTrays(ctx, ""),
    getCachedHomeTrays(ctx, ""),
    getCachedHomeTrays(ctx, ""),
  ]);

  // 1st home?app=1 triggers gate, unlock fetches home?app=1 once, 1 post-unlock reload fetches trays -> at most 3 GETs, 1 userver trigger
  assert.equal(userverCalls, 1);
  assert.ok(homeCalls <= 3);
  assert.equal(traysA.length, 1);
  assert.equal(traysA[0].title, "Only on Netflix");
  assert.deepEqual(traysB, traysA);
  assert.deepEqual(traysC, traysA);
});
