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
  const kvStore = createKvStore({
    netmirror_base_url: { baseUrl: "https://net89.cc", ts: Date.now() },
  });
  let networkCalls = 0;
  let webViewCalls = 0;

  const ctx = {
    kvStore,
    getCookies: async (url) => {
      assert.equal(url, "https://net89.cc");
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
  const kvStore = createKvStore({
    netmirror_base_url: { baseUrl: "https://net52.cc", ts: Date.now() },
  });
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

test("NetMirror replaces cached connection-check hosts with the advertised API origin", async () => {
  const { getNetMirrorBaseUrl } = loadNetMirror();
  const checkUrl = "https://net9000.cc/check.php";
  const kvStore = createKvStore({
    netmirror_base_url: { baseUrl: "https://net9000.cc", ts: Date.now() },
  });
  const calls = [];
  const ctx = {
    kvStore,
    commonHeaders: {},
    axios: {
      get: async (url) => {
        calls.push(url);
        if (url === checkUrl) {
          return { data: 'const CHECK_URL = "https://net91.cc/block-check.php";' };
        }
        return { data: { token_hash: Buffer.from(checkUrl).toString("base64") } };
      },
    },
  };
  assert.equal(await getNetMirrorBaseUrl(ctx), "https://net91.cc");
  assert.equal(kvStore.store.get("netmirror_base_url").baseUrl, "https://net91.cc");
  assert.deepEqual(calls, ["https://mobiledetects.com/check.php", checkUrl]);
});

test("getNetMirrorBaseUrl resolves via check.php, caches in kvStore, coalesces concurrent lookups, honors baseUrlOverride, and falls back to net90.cc", async () => {
  // 1. Dynamic resolution + coalescing + kvStore cache
  {
    const { getNetMirrorBaseUrl, DEFAULT_NETMIRROR_BASE_URL } = loadNetMirror();
    assert.equal(DEFAULT_NETMIRROR_BASE_URL, "https://net90.cc");
    const kvStore = createKvStore();
    let checkCalls = 0;
    const encoded = Buffer.from("https://net89.cc/mobile/home?app=1", "utf8").toString(
      "base64"
    );

    const ctx = {
      kvStore,
      axios: {
        get: async (url) => {
          assert.equal(url, "https://mobiledetects.com/check.php");
          checkCalls += 1;
          await new Promise((r) => setTimeout(r, 10));
          return {
            status: 200,
            data: { token_hash: encoded },
          };
        },
      },
    };

    const [a, b, c] = await Promise.all([
      getNetMirrorBaseUrl(ctx),
      getNetMirrorBaseUrl(ctx),
      getNetMirrorBaseUrl(ctx),
    ]);
    assert.equal(a, "https://net89.cc");
    assert.equal(b, "https://net89.cc");
    assert.equal(c, "https://net89.cc");
    assert.equal(checkCalls, 1);
    assert.equal(kvStore.store.get("netmirror_base_url").baseUrl, "https://net89.cc");

    // Uses cached baseUrl without hitting check.php again
    const again = await getNetMirrorBaseUrl(ctx);
    assert.equal(again, "https://net89.cc");
    assert.equal(checkCalls, 1);
  }

  // 2. Reads fresh kvStore cache when memory cache is cold
  {
    const { getNetMirrorBaseUrl } = loadNetMirror();
    let checkCalls = 0;
    const ctx = {
      kvStore: createKvStore({
        netmirror_base_url: { baseUrl: "https://net91.cc", ts: Date.now() },
      }),
      axios: {
        get: async () => {
          checkCalls += 1;
          return {};
        },
      },
    };
    assert.equal(await getNetMirrorBaseUrl(ctx), "https://net91.cc");
    assert.equal(checkCalls, 0);
  }

  // 3. Respects baseUrlOverride over check.php
  {
    const { getNetMirrorBaseUrl } = loadNetMirror();
    let checkCalls = 0;
    const ctx = {
      kvStore: createKvStore({ baseUrlOverride: "https://custom.mirror.example/" }),
      axios: {
        get: async () => {
          checkCalls += 1;
          return {};
        },
      },
    };
    assert.equal(await getNetMirrorBaseUrl(ctx), "https://custom.mirror.example");
    assert.equal(checkCalls, 0);
  }

  // 4. Falls back to DEFAULT_NETMIRROR_BASE_URL when all discovery domains fail
  {
    const { getNetMirrorBaseUrl } = loadNetMirror();
    const ctx = {
      kvStore: createKvStore(),
      axios: {
        get: async () => {
          throw new Error("network down");
        },
      },
    };
    assert.equal(await getNetMirrorBaseUrl(ctx), "https://net90.cc");
  }
});

test("Cloudflare 403 on baseUrl endpoints triggers openWebView once on mobile/home?app=1, strips managed cookies, and preserves ott + t_hash_t", async () => {
  // Home trays (Prime Video ott=pv)
  {
    const { getCachedHomeTrays, NETMIRROR_APP_UA } = loadNetMirror();
    const kvStore = createKvStore({
      netmirror_base_url: { baseUrl: "https://net89.cc", ts: Date.now() },
      t_hash_t: VALID_TOKEN,
      t_hash_t_data: { token: VALID_TOKEN, ts: Date.now() },
    });
    const webViewCalls = [];
    const seenHomeCookies = [];

    const ctx = {
      cheerio,
      kvStore,
      openWebView: async (url, options) => {
        webViewCalls.push({ url, options });
        return {
          url,
          data: "<html>ok</html>",
          cookies: "cf_clearance=cf_site_1; ott=nf; hd=off; t_hash_t=bad::0::0::99",
          userAgent: "CF-Home-UA/1.0",
        };
      },
      axios: {
        get: async (url, config = {}) => {
          seenHomeCookies.push(config.headers?.Cookie || "");
          if (seenHomeCookies.length === 1) {
            return {
              status: 403,
              headers: { server: "cloudflare", "cf-mitigated": "challenge" },
              data: "<title>Just a moment...</title>",
            };
          }
          assert.equal(config.headers["User-Agent"], "CF-Home-UA/1.0");
          return {
            status: 200,
            headers: {},
            data: `
              <div class="tray-container">
                <h2>Drama TV</h2>
                <article><a data-post="pv123"><img data-src="https://imgcdn.kim/pv/341/pv123.jpg" alt="Reacher" /></a></article>
              </div>
            `,
          };
        },
      },
    };

    const trays = await getCachedHomeTrays(ctx, "pv");
    assert.equal(webViewCalls.length, 1);
    assert.equal(webViewCalls[0].url, "https://net89.cc/mobile/home?app=1");
    assert.equal(webViewCalls[0].options.headers["User-Agent"], NETMIRROR_APP_UA);
    assert.equal(webViewCalls[0].options.headers["X-Requested-With"], "com.netmirror.app");
    assert.equal(
      kvStore.store.get("netmirror_cf:https://net89.cc").cookies,
      "cf_clearance=cf_site_1"
    );
    assert.match(seenHomeCookies[1], /cf_clearance=cf_site_1/);
    assert.match(seenHomeCookies[1], /ott=pv/);
    assert.match(seenHomeCookies[1], new RegExp(`t_hash_t=${VALID_TOKEN}`));
    assert.doesNotMatch(seenHomeCookies[1], /ott=nf|::99/);
    assert.equal(trays.length, 1);
    assert.equal(trays[0].title, "Drama TV");
  }

  // Search, Meta, and Stream JSON endpoints open mobile/home?app=1 for Cloudflare clearance
  for (const kind of ["search", "meta", "stream"]) {
    const nm = loadNetMirror();
    const kvStore = createKvStore({
      netmirror_base_url: { baseUrl: "https://net89.cc", ts: Date.now() },
      t_hash_t: VALID_TOKEN,
      t_hash_t_data: { token: VALID_TOKEN, ts: Date.now() },
    });
    const webViewUrls = [];
    let solved = false;

    const ctx = {
      kvStore,
      openWebView: async (url) => {
        webViewUrls.push(url);
        solved = true;
        return {
          url,
          cookies: "cf_clearance=cf_json_ok",
          userAgent: nm.NETMIRROR_APP_UA,
        };
      },
      axios: {
        get: async (url, config = {}) => {
          if (url.startsWith("https://net89.cc/mobile/") && !solved) {
            return {
              status: 403,
              headers: { server: "cloudflare", "cf-mitigated": "challenge" },
              data: "<title>Just a moment...</title>",
            };
          }
          if (url.includes("/mobile/search.php")) {
            assert.match(config.headers?.Cookie || "", /cf_clearance=cf_json_ok/);
            return {
              status: 200,
              headers: {},
              data: { searchResult: [{ id: "81446288", t: "From", y: "2022" }] },
            };
          }
          if (url.includes("/mobile/post.php")) {
            assert.match(config.headers?.Cookie || "", /cf_clearance=cf_json_ok/);
            return {
              status: 200,
              headers: {},
              data: { title: "From", desc: "Mystery town", year: "2022" },
            };
          }
          if (url.includes("/mobile/playlist.php")) {
            assert.match(config.headers?.Cookie || "", /cf_clearance=cf_json_ok/);
            return {
              status: 200,
              headers: {},
              data: [
                {
                  sources: [{ file: "/hls/81446288/1080p.m3u8", label: "Full HD" }],
                },
              ],
            };
          }
          if (url.includes("/1080p.m3u8")) {
            return { status: 200, headers: {}, data: "#EXTM3U\n" };
          }
          throw new Error(`Unexpected GET ${url}`);
        },
      },
    };

    if (kind === "search") {
      const posts = await nm.netMirrorSearch({
        searchQuery: "From",
        page: 1,
        prefix: "",
        providerContext: ctx,
      });
      assert.equal(posts.length, 1);
      assert.equal(posts[0].title, "From");
    } else if (kind === "meta") {
      const meta = await nm.netMirrorGetMeta({
        link: "81446288||From",
        prefix: "",
        providerContext: ctx,
      });
      assert.equal(meta.title, "From");
      assert.equal(meta.synopsis, "Mystery town");
    } else {
      const streams = await nm.netMirrorGetStream({
        id: "81446288||From",
        prefix: "",
        providerContext: ctx,
      });
      assert.equal(streams.length, 1);
      assert.equal(streams[0].link, "https://net89.cc/hls/81446288/1080p.m3u8");
    }

    assert.deepEqual(webViewUrls, ["https://net89.cc/mobile/home?app=1"]);
  }
});

test("Cancelling openWebView on baseUrl Cloudflare challenge returns [] without re-prompting or calling unlockSharedSession", async () => {
  const { getCachedHomeTrays } = loadNetMirror();
  const kvStore = createKvStore({
    netmirror_base_url: { baseUrl: "https://net89.cc", ts: Date.now() },
  });
  let webViewCalls = 0;
  let postCalls = 0;

  const ctx = {
    cheerio,
    kvStore,
    openWebView: async () => {
      webViewCalls += 1;
      throw new Error("WAF_DIALOG_CANCELLED");
    },
    axios: {
      get: async () => ({
        status: 403,
        headers: { server: "cloudflare", "cf-mitigated": "challenge" },
        data: "<title>Just a moment...</title>",
      }),
      post: async () => {
        postCalls += 1;
        return { status: 200, data: {} };
      },
    },
  };

  const trays = await getCachedHomeTrays(ctx, "");
  assert.equal(trays.length, 0);
  assert.deepEqual(Array.from(trays), []);
  assert.equal(webViewCalls, 1);
  assert.equal(postCalls, 0);
});

test("Cross-origin 301 redirect auto-healing updates cached baseUrl and replays GET/POST directly against the new origin", async () => {
  const { netMirrorRequest, getNetMirrorBaseUrl } = loadNetMirror();
  const kvStore = createKvStore({
    netmirror_base_url: { baseUrl: "https://net52.cc", ts: Date.now() },
  });
  const requests = [];

  const ctx = {
    kvStore,
    axios: {
      get: async (url, config = {}) => {
        requests.push({ method: "GET", url, headers: config.headers || {} });
        if (url.startsWith("https://net52.cc/")) {
          return {
            status: 200,
            headers: {},
            request: { res: { responseUrl: "https://net89.cc/mobile/search.php?s=from&t=1" } },
            data: "<html>redirected</html>",
          };
        }
        assert.equal(url, "https://net89.cc/mobile/search.php?s=from&t=1");
        assert.match(config.headers.Cookie, /ott=nf/);
        assert.match(config.headers.Cookie, new RegExp(`t_hash_t=${VALID_TOKEN}`));
        assert.equal(config.headers.Origin, "https://net89.cc");
        assert.equal(config.headers.Referer, "https://net89.cc/mobile/home?app=1");
        return {
          status: 200,
          headers: {},
          data: { searchResult: [{ id: "81446288", t: "From" }] },
        };
      },
      post: async (url, body, config = {}) => {
        requests.push({ method: "POST", url, body, headers: config.headers || {} });
        if (url.startsWith("https://net89.cc/")) {
          return {
            status: 200,
            headers: {},
            request: { res: { responseUrl: "https://net90.cc/play.php" } },
            data: {},
          };
        }
        assert.equal(url, "https://net90.cc/play.php");
        assert.equal(body, "id=81446288");
        assert.match(config.headers.Cookie, /ott=pv/);
        return {
          status: 200,
          headers: {},
          data: { h: "hash_ok" },
        };
      },
    },
  };

  const getResult = await netMirrorRequest(ctx, {
    method: "get",
    baseUrl: "https://net52.cc",
    path: "/mobile/search.php?s=from&t=1",
    cookieStr: `t_hash_t=${VALID_TOKEN}; hd=on; ott=nf`,
    extraHeaders: { Referer: "https://net52.cc/mobile/home?app=1" },
  });
  assert.equal(getResult.baseUrl, "https://net89.cc");
  assert.equal(getResult.response.data.searchResult[0].id, "81446288");
  assert.equal(await getNetMirrorBaseUrl(ctx), "https://net89.cc");

  const postResult = await netMirrorRequest(ctx, {
    method: "post",
    baseUrl: "https://net89.cc",
    path: "/play.php",
    data: "id=81446288",
    cookieStr: `t_hash_t=${VALID_TOKEN}; hd=on; ott=pv`,
  });
  assert.equal(postResult.baseUrl, "https://net90.cc");
  assert.equal(postResult.response.data.h, "hash_ok");
  assert.equal(await getNetMirrorBaseUrl(ctx), "https://net90.cc");
  assert.equal(requests.length, 4);
});

test("netMirrorGetStream avoids net77.cc and includes shared jar cf_clearance + t_hash_t in Stream.headers for sibling mirrors", async () => {
  const { netMirrorGetStream } = loadNetMirror();
  const kvStore = createKvStore({
    netmirror_base_url: { baseUrl: "https://net89.cc", ts: Date.now() },
    t_hash_t: VALID_TOKEN,
    t_hash_t_data: { token: VALID_TOKEN, ts: Date.now() },
  });
  const requestedUrls = [];

  const ctx = {
    kvStore,
    getCookies: async (url) => {
      assert.equal(url, "https://net89.cc");
      return { t_hash_t: VALID_TOKEN, cf_clearance: "cf_shared_jar" };
    },
    axios: {
      get: async (url) => {
        requestedUrls.push(`GET ${url}`);
        assert.ok(!url.includes("net77.cc"), `Unexpected legacy host call: ${url}`);
        if (url.includes("/mobile/pv/playlist.php") || url.includes("/mobile/playlist.php")) {
          return { status: 200, headers: {}, data: { sources: [] } };
        }
        if (url.startsWith("https://net89.cc/playlist.php")) {
          return {
            status: 200,
            headers: {},
            data: [
              {
                sources: [
                  {
                    file: "https://cdn.example/pv/master.m3u8",
                    label: "Full HD",
                  },
                ],
              },
            ],
          };
        }
        if (url === "https://cdn.example/pv/master.m3u8") {
          return { status: 200, headers: {}, data: "#EXTM3U\n" };
        }
        throw new Error(`Unexpected GET ${url}`);
      },
      post: async (url, body) => {
        requestedUrls.push(`POST ${url}`);
        assert.equal(url, "https://net89.cc/play.php");
        assert.equal(body, "id=pv999");
        return { status: 200, headers: {}, data: { h: "sec_hash" } };
      },
    },
  };

  const streams = await netMirrorGetStream({
    id: "pv999|pv|Fallout",
    prefix: "pv",
    providerContext: ctx,
  });

  assert.equal(streams.length, 1);
  assert.equal(streams[0].link, "https://cdn.example/pv/master.m3u8");
  assert.equal(streams[0].server, "Prime Video Full HD");
  assert.equal(streams[0].headers.Origin, "https://net89.cc");
  assert.match(streams[0].headers.Cookie, /cf_clearance=cf_shared_jar/);
  assert.match(streams[0].headers.Cookie, new RegExp(`t_hash_t=${VALID_TOKEN}`));
  assert.match(streams[0].headers.Cookie, /ott=pv/);
  assert.ok(requestedUrls.some((u) => u === "POST https://net89.cc/play.php"));
  assert.ok(!requestedUrls.some((u) => u.includes("net77.cc")));
});

test("NetMirror title and episode errors never become playable placeholders", async () => {
  const nm = loadNetMirror();
  let reply;
  const providerContext = {
    kvStore: createKvStore({
      netmirror_base_url: {baseUrl: "https://provider.example", ts: Date.now()},
      t_hash_t: VALID_TOKEN,
    }),
    axios: {get: async () => ({headers: {}, ...reply})},
  };
  const link = "83075035||Prahaar%20-%20The%20Nikam%20Story";
  const details = () => nm.netMirrorGetMeta({link, prefix: "", providerContext});
  const episodes = () => nm.netMirrorGetEpisodes({
    seasonId: "123|83075035||Prahaar|1", prefix: "", providerContext,
    signal: new AbortController().signal,
  });
  reply = {status: 502, data: "Unavailable"};
  await assert.rejects(details(), /HTTP 502/);
  await assert.rejects(episodes(), /HTTP 502/);
  reply = {status: 200, data: {}};
  await assert.rejects(details(), /empty title details/);
  await assert.rejects(episodes(), /invalid episodes/);
  reply = {status: 200, data: {data: {title: "Prahaar", season: [{s: 1, id: "123"}]}}};
  const info = await details();
  assert.equal(info.type, "series");
  assert.equal(info.linkList[0].episodesLink, "123|83075035||Prahaar|1");
  reply = {status: 200, data: {episodes: []}};
  assert.equal((await episodes()).length, 0);
  reply = {status: 200, data: {data: {episodes: [{id: "456", ep: 1}]}}};
  assert.equal((await episodes())[0].link, "456||Prahaar|1|1");
  reply = {status: 200, data: {title: "Film"}};
  assert.equal((await details()).type, "movie");
});

test("NetMirror Invalid User clears stale token, re-verifies once, and reports session expiry if still invalid", async () => {
  const nm = loadNetMirror();
  const kvStore = createKvStore({
    netmirror_base_url: {baseUrl: "https://provider.example", ts: Date.now()},
    t_hash_t: "stale-token",
    t_hash_t_data: {token: "stale-token", ts: Date.now()},
  });
  let postCalls = 0;
  let verifyCalls = 0;
  const ctx = {
    kvStore,
    axios: {
      get: async (url, config = {}) => {
        if (url.includes("/mobile/home?app=1")) {
          return {
            status: 200,
            headers: {},
            data: buildGateHtml({scriptBody: LIVE_GATE_SCRIPT}),
          };
        }
        if (url.startsWith("https://userver.")) {
          return {status: 302, headers: {}, data: ""};
        }
        if (url.includes("/mobile/post.php")) {
          postCalls += 1;
          if (postCalls === 1) {
            return {status: 200, headers: {}, data: {status: "n", error: "Invalid User"}};
          }
          assert.match(config.headers?.Cookie || "", new RegExp(`t_hash_t=${VALID_TOKEN}`));
          return {status: 200, headers: {}, data: {title: "Recovered"}};
        }
        throw new Error(`Unexpected GET ${url}`);
      },
      post: async (url) => {
        if (url.includes("/mobile/verify2.php")) {
          verifyCalls += 1;
          return {
            status: 200,
            headers: {"set-cookie": [`t_hash_t=${VALID_TOKEN}; path=/`]},
            data: {statusup: "All Done"},
          };
        }
        throw new Error(`Unexpected POST ${url}`);
      },
    },
  };

  const info = await nm.netMirrorGetMeta({link: "123||Recovered", prefix: "", providerContext: ctx});
  assert.equal(info.title, "Recovered");
  assert.equal(postCalls, 2);
  assert.equal(verifyCalls, 1);

  const failCtx = {
    kvStore: createKvStore({
      netmirror_base_url: {baseUrl: "https://provider.example", ts: Date.now()},
      t_hash_t: "stale-token",
      t_hash_t_data: {token: "stale-token", ts: Date.now()},
    }),
    axios: {
      get: async (url) => {
        if (url.includes("/mobile/home?app=1")) {
          return {status: 200, headers: {}, data: "<html>no addhash</html>"};
        }
        return {status: 200, headers: {}, data: {status: "n", error: "Invalid User"}};
      },
    },
  };
  await assert.rejects(
    nm.netMirrorGetMeta({link: "123||Blocked", prefix: "", providerContext: failCtx}),
    /NetMirror session is invalid or expired/,
  );
  assert.equal(failCtx.kvStore.store.get("t_hash_t"), undefined);
});

test("NetMirror classifies movies with null/placeholder episodes or type=m as direct movie links", async () => {
  const nm = loadNetMirror();
  let reply;
  const ctx = {
    kvStore: createKvStore({
      netmirror_base_url: {baseUrl: "https://provider.example", ts: Date.now()},
      t_hash_t: VALID_TOKEN,
    }),
    axios: {get: async () => ({status: 200, headers: {}, data: reply})},
  };
  const details = (id = "9001") =>
    nm.netMirrorGetMeta({link: `${id}||Sample%20Film`, prefix: "", providerContext: ctx});

  // Classic NetMirror movie payload: episodes: [null]
  reply = {title: "Sample Film", episodes: [null]};
  let info = await details();
  assert.equal(info.type, "movie");
  assert.equal(info.linkList[0].episodesLink, undefined);
  assert.equal(info.linkList[0].directLinks[0].type, "movie");
  assert.equal(info.linkList[0].directLinks[0].link, "9001||Sample%20Film");

  // Empty placeholder objects in episodes
  reply = {title: "Sample Film", episodes: [{}]};
  info = await details();
  assert.equal(info.type, "movie");
  assert.equal(info.linkList[0].directLinks[0].type, "movie");

  // Explicit movie type overrides non-empty episodes array
  reply = {title: "Sample Film", type: "m", episodes: [{id: "9002", ep: "E1"}]};
  info = await details();
  assert.equal(info.type, "movie");
  assert.equal(info.linkList[0].directLinks[0].type, "movie");

  // Single self-referencing episode without ep number is a movie placeholder
  reply = {title: "Sample Film", episodes: [{id: "9001"}]};
  info = await details("9001");
  assert.equal(info.type, "movie");
  assert.equal(info.linkList[0].directLinks[0].type, "movie");

  // Real single-season series with valid episode objects stays a series
  reply = {title: "Mini Series", episodes: [{id: "9100", ep: "E1"}]};
  info = await details("9099");
  assert.equal(info.type, "series");
  assert.equal(info.linkList[0].episodesLink, "9099|9099||Mini%20Series|1");

  // Null-only episodes without title/desc still rejects as empty title details
  reply = {episodes: [null]};
  await assert.rejects(details(), /empty title details/);

  // getEpisodes skips null entries cleanly
  reply = {episodes: [null, {id: "9101", ep: "E1", t: "Pilot"}]};
  const eps = await nm.netMirrorGetEpisodes({
    seasonId: "9099|9099||Mini%20Series|1",
    prefix: "",
    providerContext: ctx,
    signal: new AbortController().signal,
  });
  assert.equal(eps.length, 1);
  assert.equal(eps[0].link, "9101||Mini%20Series|1|1");
});

test("netMirrorGetPosts returns distinct trays when home tray titles do not match catalog filters", async () => {
  const nm = loadNetMirror();
  const multiTrayHtml = `
    <div class="tray-container">
      <h2>Trending Picks</h2>
      <article><a data-post="101"><img data-src="https://imgcdn.kim/poster/v/101.jpg" alt="Title A" /></a></article>
    </div>
    <div class="tray-container">
      <h2>Critically Acclaimed</h2>
      <article><a data-post="202"><img data-src="https://imgcdn.kim/poster/v/202.jpg" alt="Title B" /></a></article>
    </div>
    <div class="tray-container">
      <h2>Fresh Releases</h2>
      <article><a data-post="303"><img data-src="https://imgcdn.kim/poster/v/303.jpg" alt="Title C" /></a></article>
    </div>
    <div class="tray-container">
      <h2>Weekend Watchlist</h2>
      <article><a data-post="404"><img data-src="https://imgcdn.kim/poster/v/404.jpg" alt="Title D" /></a></article>
    </div>
  `;
  const ctx = {
    cheerio,
    kvStore: createKvStore({
      netmirror_base_url: { baseUrl: "https://provider.example", ts: Date.now() },
      t_hash_t: VALID_TOKEN,
    }),
    axios: {
      get: async () => ({ status: 200, headers: {}, data: multiTrayHtml }),
    },
  };

  const nfFilters = [
    "Only on Netflix",
    "New on Netflix",
    "Blockbuster Movies",
    "US TV Shows Dubbed in Hindi",
  ];
  const titles = [];
  for (const filter of nfFilters) {
    const posts = await nm.netMirrorGetPosts({
      filter,
      page: 1,
      prefix: "",
      providerContext: ctx,
    });
    assert.equal(posts.length, 1);
    titles.push(posts[0].title);
  }
  assert.equal(new Set(titles).size, 4, `Expected 4 distinct trays, got: ${titles}`);

  // Token overlap + unclaimed sibling distribution avoids collisions too
  const mixedNm = loadNetMirror();
  const mixedHtml = `
    <div class="tray-container">
      <h2>New Releases</h2>
      <article><a data-post="501"><img data-src="https://imgcdn.kim/poster/v/501.jpg" alt="Mixed New" /></a></article>
    </div>
    <div class="tray-container">
      <h2>Hindi Dubbed</h2>
      <article><a data-post="502"><img data-src="https://imgcdn.kim/poster/v/502.jpg" alt="Mixed Hindi" /></a></article>
    </div>
    <div class="tray-container">
      <h2>Spotlight Picks</h2>
      <article><a data-post="503"><img data-src="https://imgcdn.kim/poster/v/503.jpg" alt="Mixed Spotlight" /></a></article>
    </div>
    <div class="tray-container">
      <h2>Late Night Hits</h2>
      <article><a data-post="504"><img data-src="https://imgcdn.kim/poster/v/504.jpg" alt="Mixed Late" /></a></article>
    </div>
  `;
  const mixedCtx = {
    cheerio,
    kvStore: createKvStore({
      netmirror_base_url: { baseUrl: "https://provider.example", ts: Date.now() },
      t_hash_t: VALID_TOKEN,
    }),
    axios: {
      get: async () => ({ status: 200, headers: {}, data: mixedHtml }),
    },
  };
  const mixedTitles = [];
  for (const filter of nfFilters) {
    const posts = await mixedNm.netMirrorGetPosts({
      filter,
      page: 1,
      prefix: "",
      providerContext: mixedCtx,
    });
    mixedTitles.push(posts[0].title);
  }
  assert.equal(mixedTitles[1], "Mixed New");
  assert.equal(mixedTitles[3], "Mixed Hindi");
  assert.equal(new Set(mixedTitles).size, 4, `Expected 4 distinct trays, got: ${mixedTitles}`);
});

test("NetMirror search reads wrapped results and falls back to matching catalog titles across workers", async () => {
  const kvStore = createKvStore({
    netmirror_base_url: { baseUrl: "https://provider.example", ts: Date.now() },
    t_hash_t: VALID_TOKEN,
  });
  for (const prefix of ["", "pv", "hs"]) {
    const title = "Dark & Light " + (prefix || "nf");
    let response = { status: 403, data: "Page Not Found: error - BS444" };
    const providerContext = {
      kvStore,
      cheerio,
      axios: {
        get: async url => {
          if (url.includes("/mobile/search.php")) return response;
          if (url.includes("/post.php")) {
            const id = new URL(url).searchParams.get("id");
            const expectedPath = prefix ? `/mobile/${prefix}/post.php` : "/mobile/post.php";
            if (new URL(url).pathname !== expectedPath) return { status: 404 };
            const name = id === "7" ? title : id === "99" ? "Dark" : "Wrong title";
            return { status: 200, data: { data: { title: name } } };
          }
          return {
            status: 200,
            data: `<div class="tray-container"><h2>Latest</h2>
              <article data-post="7"><img alt="${title}"></article>
              <article data-post="8"><img alt="Unrelated"></article></div>`,
          };
        },
      },
    };
    await loadNetMirror().getCachedHomeTrays(providerContext, prefix);
    const search = loadNetMirror().netMirrorSearch;
    const args = { providerContext, prefix, searchQuery: " DARK ", page: 1 };
    const cached = await search(args);
    assert.equal(cached.length, 1);
    assert.equal(cached[0].link, `7|${prefix}|${encodeURIComponent(title)}`);
    assert.equal(cached[0].aspectRatio, prefix === "pv" ? 16 / 9 : undefined);
    response = { status: 200, data: { data: { searchResult: [] } } };
    assert.equal((await search(args)).length, 0);
    const row = { id: 99, title: "Dark", year: 2017 };
    response = { status: 200, data: { data: JSON.stringify({ searchResult: [row, row, {id: 23, t: "Unrelated"}, {id: 88, t: "Dark"}] }) } };
    const hits = await search(args);
    assert.equal(hits.length, 2);
    assert.equal(hits[1].link, cached[0].link);
    assert.equal(hits[0].link, `99|${prefix}|Dark`);
    assert.equal(hits[0].tag, "2017");
  }
});

test("DisneyMirror search falls back to /mobile/hs/search.php, ott=hs cookie, and refreshes Invalid User session", async () => {
  const nm = loadNetMirror();
  const seen = [];
  let refreshed = false;
  const ctx = {
    cheerio,
    kvStore: createKvStore({
      netmirror_base_url: { baseUrl: "https://provider.example", ts: Date.now() },
      t_hash_t: "old-token",
      t_hash_t_data: { token: "old-token", ts: Date.now() },
    }),
    axios: {
      get: async (url, config = {}) => {
        const cookie = config.headers?.Cookie || "";
        const u = new URL(url);
        seen.push({ path: u.pathname, cookie });
        if (u.pathname === "/mobile/home") {
          return {
            status: 200,
            headers: {},
            data: buildGateHtml({ scriptBody: LIVE_GATE_SCRIPT }),
          };
        }
        if (url.startsWith("https://userver.")) {
          return { status: 302, headers: {}, data: "" };
        }
        if (!refreshed && u.pathname === "/mobile/search.php") {
          return { status: 200, headers: {}, data: { status: "n", error: "Invalid User" } };
        }
        if (u.pathname === "/mobile/search.php") {
          return { status: 200, headers: {}, data: { searchResult: [] } };
        }
        if (u.pathname === "/mobile/hs/search.php" && /ott=dp/.test(cookie)) {
          return { status: 200, headers: {}, data: { searchResult: [] } };
        }
        if (u.pathname === "/mobile/hs/search.php" && /ott=hs/.test(cookie)) {
          return {
            status: 200,
            headers: {},
            data: { searchResult: [{ id: "hs501", t: "Loki", y: "2021", ott: "hs" }] },
          };
        }
        if (u.pathname === "/mobile/hs/post.php" && /ott=hs/.test(cookie)) {
          return { status: 200, headers: {}, data: { title: "Loki", year: "2021" } };
        }
        if (u.pathname === "/mobile/hs/post.php" && /ott=dp/.test(cookie)) {
          return { status: 404, headers: {}, data: "Not Found" };
        }
        throw new Error(`Unexpected GET ${url} (${cookie})`);
      },
      post: async (url) => {
        if (url.includes("/mobile/verify2.php")) {
          refreshed = true;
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

  const posts = await nm.netMirrorSearch({
    searchQuery: "Loki",
    page: 1,
    prefix: "hs",
    providerContext: ctx,
  });
  assert.equal(refreshed, true);
  assert.equal(posts.length, 1);
  assert.equal(posts[0].title, "Loki");
  assert.equal(posts[0].link, "hs501|hs|Loki");
  assert.ok(seen.some((s) => s.path === "/mobile/hs/search.php" && /ott=hs/.test(s.cookie)));

  // Opening the returned DisneyMirror result also falls back from ott=dp to ott=hs.
  const meta = await nm.netMirrorGetMeta({
    link: posts[0].link,
    prefix: "hs",
    providerContext: ctx,
  });
  assert.equal(meta.title, "Loki");
  assert.equal(meta.type, "movie");
});
