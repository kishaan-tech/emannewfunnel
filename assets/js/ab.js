/* ============================================================================
   NATIVE SPLIT TESTS FOR THE VSL HERO (no third-party testing tool)
   ============================================================================
   Loaded synchronously in <head> on the VSL pages and their confirmation pages.
   No dependencies, no build step.

   THE TEST
     The campaign runs one ad set per avatar. Each ad set's link names its avatar:

         /vsl?avatar=a      /vsl?avatar=b      /vsl?avatar=c

     A visitor arriving with an avatar is shown, at random, either that avatar's
     hero or the general hero (the HOLDOUT share gets the general one). Visitors
     with no avatar in the link always get the general hero. Whatever a visitor
     is first shown is kept in localStorage, so they see the same copy on every
     later visit, whichever ad they click next.

     Reading it: within one avatar, tailored vs general is a fair comparison,
     because the same ads fed both. Comparing avatar A with avatar B is ads plus
     audience plus page, not page alone.

   THE PLAYER TEST (second experiment, runs alongside)
     Every visitor is also given, at random and independently of the hero, one
     of two players: "turbo" (our own, assets/js/vsl-player.js) or "standard"
     (Cloudflare's normal player). Because the draw is independent, each player
     gets the same mix of avatars and heroes, so the two tests do not disturb
     each other and each is read on all the traffic. Judge it on watch depth,
     form starts and bookings.

   WHAT A VARIANT CAN CHANGE
     Any element carrying data-ab. The hero has three:
       pill      the small line above the headline
       headline  the <h1> (wrap the highlighted phrase in <span class="hl">...</span>)
       subhead   the line under the headline
     A variant lists only the keys it changes. The "general" variant changes
     nothing: it is the copy written in the HTML, which is also what shows if
     this script never loads.

   WHAT IS RECORDED (once per visitor per experiment)
       view        saw the hero
       play        first click on the VSL player
       watch_25 / watch_50 / watch_75 / watch_95
                   share of the video actually played. Counted from seconds of
                   video consumed, not from the position reached, so skipping
                   ahead in the standard player does not count and watching at
                   2x counts the same as watching at 1x.
       speed_used  changed the playback speed in our player
       form_start  first click into the iClosed booking form
       booked      reached a confirmation page, with the lead's email when
                   iClosed put it in the redirect URL
     Rows go to SINK (table ab_events, see tools/ab-schema.sql). The same
     variant and avatar are also sent to Clarity as session tags and to Callix
     as a custom event, so recordings and leads can be filtered by them.

   PREVIEW WITHOUT BEING COUNTED
       /vsl?ab=avatar-b     shows that variant, saves nothing, sends nothing

   Nothing is recorded from localhost, from automated browsers, or while an
   experiment's status is "off". Never reuse an experiment id for different
   copy: results are grouped by id.
   ============================================================================ */
(function () {
  "use strict";
  /* Everything runs inside one try block. If anything here throws, the catch at
     the bottom un-hides the hero and the visitor simply sees the copy written
     in the HTML. This file must never be able to break the page. */
  try {

  var SINK = {
    url: "https://dhwkppufnurqbvbzshyp.supabase.co",
    /* Supabase public anon key. Row level security lets it INSERT into
       ab_events and nothing else. Never put a secret or service key here. */
    key: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRod2twcHVmbnVycWJ2YnpzaHlwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTQxMzIwOTUsImV4cCI6MjEwOTcwODA5NX0.l3hVcCQh1hTOhxyxKC6w9pcX69lWtt4gcBVFpQQ6CgE"
  };

  /* CONTROL ONLY (6 Dec 2026). The avatar-hero and player tests are switched
     off: every visitor gets the copy written in the HTML and the turbo player.
     The single "control" experiment below exists so the funnel keeps being
     measured (view, play, watch depth, form_start, booked) while no test runs.
     To start a split test, add an experiment with a NEW id; never reuse this
     one for different copy. The old ids were vsl-avatar-2026-11 and
     vsl-player-2026-11. */
  /* PAGE TEST (6 Dec 2026): 50/50 on /vsl between the page that was live
     (commit 2808fb1: Wistia video, calendar loaded under the video, no sticky
     button) and the new one (Cloudflare turbo player, an Apply Now button that
     loads the form in the page on click, sticky Apply Now button). One page,
     two layouts: main.js reads vslSource, applyMode and stickyApply from the
     variant. Judge it on form_start and booked per visitor. Preview either
     side with /vsl?ab=current or /vsl?ab=new (not counted). The control-only
     experiment below is off while this runs. */
  var EXPERIMENTS = [
    {
      id: "vsl-page-2026-12b",   // 8 Dec: new side got new copy and sections, so counts restart
      status: "running",
      pages: ["/vsl"],
      control: "current",
      split: { current: 50, "new": 50 },
      variants: {
        "current": { config: { vslSource: "wistia", applyMode: "calendar", stickyApply: false } },
        "new":     { config: { vslPlayer: "turbo", applyMode: "button", stickyApply: true } }
      }
    },
    {
      /* HEADLINE TEST (13 Dec 2026): four hero versions supplied by Tofeeq, each
         with its own pill, headline and subhead, shown verbatim. Drawn
         independently of the page test above, so each version sees an equal mix
         of the "current" and "new" page. Because the pill is replaced here, the
         page test's own pill difference no longer applies to this traffic.
         Preview one with /vsl?ab=v1 ... v4 (not counted). */
      id: "vsl-hero-2026-12",
      status: "running",
      pages: ["/vsl"],
      control: "v1",
      split: { v1: 25, v2: 25, v3: 25, v4: 25 },
      variants: {
        "v1": { changes: {
          pill: "The best business to buy in 2027",
          headline: "One Amazon Brand Made Me <span class=\"hl\">$59,767 In Profit</span> Last Month. Here's Why You Should Buy One Too.",
          subhead: "This is for you if you have <span class=\"kw\">$75,000 ready to invest</span> and want a business you can run remotely, with a verified sales history, that pays you biweekly and without it turning into a second job."
        } },
        "v2": { changes: {
          pill: "The best business to buy in 2027",
          headline: "Discover The <span class=\"hl\">Hidden Digital Business</span> Quietly Making Investors Wealthy.",
          subhead: "Why buying an Amazon brand is the best business to buy in 2027. This is for you if you have <span class=\"kw\">$75,000 ready to invest</span> and want a remote business with verified sales history that pays you biweekly, backed by my advisory team."
        } },
        "v3": { changes: {
          pill: "The best business to buy in 2027",
          headline: "Looking At Buying A Boring Business? Discover Why You Should <span class=\"hl\">Buy An Amazon Brand</span> Instead.",
          subhead: "This is for you if you have <span class=\"kw\">$75,000+ ready to invest</span> and don't want staff, a lease, or a storefront to manage, which turns into a second job. Instead, you want a business that runs remotely, with a verified sales history, which pays you biweekly."
        } },
        "v4": { changes: {
          pill: "The best business to buy in 2027",
          headline: "Looking For Your Next Investment? See How Investors Are Quietly Building Wealth With <span class=\"hl\">Amazon Brands</span>.",
          subhead: "This is for you if you have <span class=\"kw\">$75,000+ ready to invest</span> and want a remote business with verified sales history, backed by my advisory team."
        } }
      }
    },
    {
      id: "vsl-control-2026-12",
      status: "off",                       // "running" | "off"
      pages: ["/vsl", "/vsl-organic"],
      control: "control",
      split: { control: 1 },
      variants: {
        "control": { config: { vslPlayer: "turbo" } }
      }
    }
  ];
  var AVATARS = ["a", "b", "c"];

  var CONFIRM_PAGES = ["/vslconfirmation", "/vslconfirmation-organic"];
  var K_VID = "bo_ab_vid", K_ASSIGN = "bo_ab", K_SENT = "bo_ab_sent";

  /* ---- small helpers ------------------------------------------------------ */
  function path() {
    return (location.pathname.replace(/\.html$/, "").replace(/\/+$/, "") || "/").toLowerCase();
  }
  function param(name) {
    var m = new RegExp("[?&]" + name + "=([^&#]*)").exec(location.search);
    if (!m) return null;
    try { return decodeURIComponent(m[1].replace(/\+/g, " ")); } catch (e) { return null; }
  }
  function read(key) {
    try { return JSON.parse(localStorage.getItem(key)) || {}; } catch (e) { return {}; }
  }
  function write(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); return true; } catch (e) { return false; }
  }
  function storageWorks() {
    try { localStorage.setItem("bo_ab_t", "1"); localStorage.removeItem("bo_ab_t"); return true; }
    catch (e) { return false; }
  }
  /* Read or created once per page and then held in memory, so every row this
     page sends carries the same id even if another tab rewrites storage. */
  var cachedVid = null;
  function visitorId() {
    if (cachedVid) return cachedVid;
    var id = null;
    try { id = localStorage.getItem(K_VID); } catch (e) {}
    if (!id) {
      id = (window.crypto && crypto.randomUUID) ? crypto.randomUUID()
         : "v" + Date.now().toString(36) + Math.random().toString(36).slice(2, 12);
      try { localStorage.setItem(K_VID, id); } catch (e) {}
    }
    cachedVid = id;
    return id;
  }
  function has(obj, key) { return Object.prototype.hasOwnProperty.call(obj, key); }

  var isBot = navigator.webdriver ||
    /bot|crawl|spider|headless|lighthouse|facebookexternalhit|preview/i.test(navigator.userAgent || "");
  var isLocal = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname) || location.protocol === "file:";
  var preview = param("ab");
  /* Without working storage a visitor would be re-rolled on every load and
     counted many times, so they get the general hero and are left out. */
  var canTrack = !isBot && !preview && !isLocal && storageWorks();

  var here = path();
  var assigned = read(K_ASSIGN);

  /* ---- recording ----------------------------------------------------------- */
  var inFlight = {};
  function send(exp, event, extra) {
    var a = assigned[exp.id];
    if (!a || !canTrack) return;
    var sentKey = exp.id + ":" + event;
    if (inFlight[sentKey] || read(K_SENT)[sentKey]) return;
    if (!SINK.url || !SINK.key || !window.fetch) return;
    inFlight[sentKey] = 1;   // two signals for one click (focus + player) must not double-send
    var row = {
      experiment: exp.id, variant: a.v, segment: a.g || "none", event: event,
      visitor_id: visitorId(), page: a.p || here
    };
    if (extra) for (var k in extra) if (has(extra, k) && extra[k]) row[k] = extra[k];
    fetch(SINK.url.replace(/\/+$/, "") + "/rest/v1/ab_events", {
      method: "POST",
      keepalive: true,
      headers: {
        "apikey": SINK.key,
        "Authorization": "Bearer " + SINK.key,
        "Content-Type": "application/json",
        "Prefer": "return=minimal"
      },
      body: JSON.stringify(row)
    }).then(function (res) {
      if (!res.ok) return;
      var s = read(K_SENT); s[sentKey] = 1; write(K_SENT, s);
    }).catch(function () { delete inFlight[sentKey]; /* retried on the next page load */ });
  }
  /* Records an event against every experiment this visitor is part of. */
  function track(event, extra) {
    for (var i = 0; i < EXPERIMENTS.length; i++) {
      var exp = EXPERIMENTS[i], a = assigned[exp.id];
      if (a && has(exp.variants, a.v)) send(exp, event, extra);
    }
  }

  /* ---- decide what this page shows ---------------------------------------- */
  var active = [];        // [{ exp, variantId, changes }] for experiments on this page
  var hideKeys = [];
  var overrides = {};     // config.js values a variant replaces, read by main.js
  var seg = (param("avatar") || "").toLowerCase();
  if (AVATARS.indexOf(seg) === -1) seg = "none";
  function pickByWeight(weights) {
    var total = 0, k;
    for (k in weights) if (has(weights, k)) total += weights[k];
    var r = Math.random() * total;
    for (k in weights) if (has(weights, k)) { r -= weights[k]; if (r < 0) return k; }
    return null;
  }

  for (var i = 0; i < EXPERIMENTS.length; i++) {
    var exp = EXPERIMENTS[i];
    if (exp.pages.indexOf(here) === -1) continue;

    var variantId = null;
    if (preview) {
      if (has(exp.variants, preview)) variantId = preview;
    } else if (exp.status === "running" && canTrack) {
      var saved = assigned[exp.id];
      if (saved && has(exp.variants, saved.v)) {
        variantId = saved.v;
      } else {
        if (exp.split) variantId = pickByWeight(exp.split) || exp.control;
        else variantId = (seg === "none" || Math.random() < exp.holdout) ? exp.control : exp.segments[seg];
        assigned[exp.id] = { v: variantId, g: seg, p: here };
        write(K_ASSIGN, assigned);
      }
    }
    if (!variantId) continue;   // off, bot, local or no storage: general hero, not counted

    var changes = exp.variants[variantId].changes || {};
    var conf = exp.variants[variantId].config || {};
    for (var ck in conf) if (has(conf, ck)) overrides[ck] = conf[ck];
    active.push({ exp: exp, variantId: variantId, changes: changes });
    for (var key in changes) if (has(changes, key)) hideKeys.push(key);
  }

  /* The page test's "new" side gets tighter hero spacing so the Apply Now
     button under the video is on screen at first load on a phone. Set here,
     in <head>, so the layout never jumps. The "current" side keeps the live
     page's spacing. */
  if (overrides.applyMode !== "calendar") document.documentElement.classList.add("ab-apply-button");

  /* Hide only the elements about to change, so the general copy never flashes.
     The failsafe shows them again if apply() somehow never runs. */
  var hideStyle = null;
  function unhide() {
    if (hideStyle && hideStyle.parentNode) hideStyle.parentNode.removeChild(hideStyle);
    hideStyle = null;
  }
  if (hideKeys.length) {
    hideStyle = document.createElement("style");
    hideStyle.id = "bo-ab-hide";
    hideStyle.textContent = hideKeys.map(function (k) {
      return '[data-ab="' + k + '"]';
    }).join(",") + "{visibility:hidden}";
    document.head.appendChild(hideStyle);
    setTimeout(unhide, 1500);
  }

  /* Tells Clarity and Callix which variant this session saw. Callix loads
     async, so wait for its pixel for up to 15 seconds. */
  function tagOtherTools(a) {
    var info = assigned[a.exp.id] || {};
    try {
      if (typeof window.clarity === "function") {
        window.clarity("set", "lp_variant", a.variantId);
        window.clarity("set", "lp_avatar", info.g || "none");
      }
    } catch (e) {}
    var sentKey = a.exp.id + ":callix";
    if (read(K_SENT)[sentKey]) return;
    var tries = 0;
    (function waitForCallix() {
      try {
        if (window.callixPixel && typeof window.callixPixel.track === "function") {
          window.callixPixel.track("LP Variant", {
            experiment: a.exp.id, variant: a.variantId, avatar: info.g || "none", page: info.p || here
          });
          var s = read(K_SENT); s[sentKey] = 1; write(K_SENT, s);
          return;
        }
      } catch (e) { return; }
      if (++tries < 30) setTimeout(waitForCallix, 500);
    })();
  }

  var applied = false;
  function apply() {
    if (applied) return;
    applied = true;
    for (var i = 0; i < active.length; i++) {
      var changes = active[i].changes;
      for (var key in changes) {
        if (!has(changes, key)) continue;
        var nodes = document.querySelectorAll('[data-ab="' + key + '"]');
        for (var n = 0; n < nodes.length; n++) nodes[n].innerHTML = changes[key];
      }
    }
    unhide();
    if (preview || !canTrack) return;
    for (var j = 0; j < active.length; j++) {
      send(active[j].exp, "view");
      tagOtherTools(active[j]);
    }
  }

  /* ---- watch depth ---------------------------------------------------------
     One meter for both players. Feed it the current position on every time
     update: it adds up the seconds that were really played (a jump from a seek
     is ignored), keeps the total across visits, and reports each depth once. */
  var K_WATCH = "bo_ab_watch";
  var DEPTHS = [25, 50, 75, 95];
  function meter() {
    var last = null, saved = 0, consumed = 0, fired = {};
    try { consumed = parseFloat(localStorage.getItem(K_WATCH)) || 0; } catch (e) {}
    saved = consumed;
    return function (t, d) {
      if (!d || !isFinite(d) || !isFinite(t)) return;
      if (last !== null) { var dt = t - last; if (dt > 0 && dt < 3) consumed += dt; }
      last = t;
      var pct = consumed / d * 100;
      for (var i = 0; i < DEPTHS.length; i++) {
        if (pct >= DEPTHS[i] && !fired[DEPTHS[i]]) { fired[DEPTHS[i]] = 1; track("watch_" + DEPTHS[i]); }
      }
      if (consumed - saved >= 5) { saved = consumed; try { localStorage.setItem(K_WATCH, consumed.toFixed(0)); } catch (e) {} }
    };
  }

  /* ---- play and form_start -------------------------------------------------
     Both the booking form and (on Cloudflare) the video live in cross-origin
     iframes, which cannot be listened to directly. Focus moving from the page
     into an iframe is the signal that the visitor clicked inside it. */
  function frameOwner(el) {
    while (el && el !== document.body) {
      if (el.hasAttribute && el.hasAttribute("data-vsl-video")) return "play";
      if (el.hasAttribute && el.hasAttribute("data-booking-embed")) return "form_start";
      el = el.parentNode;
    }
    return null;
  }
  function watchEngagement() {
    window.addEventListener("blur", function () {
      setTimeout(function () {
        var el = document.activeElement;
        if (el && el.tagName === "IFRAME") { var ev = frameOwner(el); if (ev) track(ev); }
      }, 0);
    });
    /* Wistia's player is an element on the page, not an iframe, so a click on
       it reaches us directly. */
    var video = document.querySelector("[data-vsl-video]");
    if (video) video.addEventListener("pointerdown", function () { track("play"); }, true);
    /* Cloudflare Stream: its player SDK reports the real play event, which also
       covers browsers that do not move focus into an iframe on tap. */
    /* main.js builds the player after this runs, so look for it a few times. */
    var looks = 0;
    (function findStreamFrame() {
      var frame = video && video.querySelector('iframe[src*="cloudflarestream.com"]');
      if (!frame) { if (video && ++looks < 20) setTimeout(findStreamFrame, 500); return; }
      var sdk = document.createElement("script");
      sdk.src = "https://embed.cloudflarestream.com/embed/sdk.latest.js";
      sdk.async = true;
      sdk.onload = function () {
        try {
          var pl = window.Stream(frame), feed = meter();
          pl.addEventListener("play", function () { track("play"); });
          pl.addEventListener("timeupdate", function () { feed(pl.currentTime, pl.duration); });
        } catch (e) {}
      };
      document.head.appendChild(sdk);
    })();
    /* Wistia (version A): same watch-depth meter through Wistia's player API,
       so A and B record play and watch_25/50/75/95 the same way. main.js adds
       the <wistia-player> element after this runs, so look for it a few times. */
    var wlooks = 0;
    (function findWistia() {
      var wp = video && video.querySelector("wistia-player");
      var wid = wp && wp.getAttribute("media-id");
      if (!wid) { if (video && ++wlooks < 20) setTimeout(findWistia, 500); return; }
      try {
        window._wq = window._wq || [];
        window._wq.push({ id: wid, onReady: function (v) {
          try {
            var feed = meter();
            v.bind("play", function () { track("play"); });
            v.bind("timechange", function (t) { feed(t, v.duration()); });
          } catch (e) {}
        } });
      } catch (e) {}
    })();
  }

  /* ---- confirmation pages: count the booking ------------------------------
     iClosed adds the lead's email to the redirect URL. Storing it with the
     booking is what ties a lead to the hero they saw. */
  function recordBooking() {
    if (window.boToOrganic) return;   // organic forward: the next page counts it
    var email = window.boLeadEmail || param("iclosedEmail") || param("iclosed_email") || param("invitee_email") || param("email") || "";
    email = email.trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 254) email = "";
    var extra = { lead_email: email };

    /* This page cannot always read what /vsl saved (a different browser, or
       storage walled off from the calendar's frame). So the assignment also
       travels on the booking URL (see bookingParams) and, when iClosed forwards
       it to this page, it wins over storage. */
    var x = param("bo_exp"), v = param("bo_v"), id = param("bo_vid");
    var known = false;
    for (var i = 0; i < EXPERIMENTS.length; i++) {
      var exp = EXPERIMENTS[i];
      if (exp.id === x && has(exp.variants, v) && id && id.length >= 8 && id.length <= 64) {
        assigned[exp.id] = { v: v, g: "none", p: "/vsl" };
        cachedVid = id;
      }
      if (assigned[exp.id]) known = true;
    }
    if (known) { track("booked", extra); return; }

    /* Neither storage nor URL: still count the booking, as "unknown", so it can
       be matched by email. Only with iClosed's email on the URL, so a visit
       from a reminder link is not counted. */
    if (!email) return;
    var where = window.top !== window.self ? "confirm-in-frame" : "confirm-no-storage";
    for (var j = 0; j < EXPERIMENTS.length; j++) {
      if (EXPERIMENTS[j].status !== "running") continue;
      assigned[EXPERIMENTS[j].id] = { v: "unknown", g: "none", p: where };
      send(EXPERIMENTS[j], "booked", extra);
    }
  }

  /* Added to the iClosed embed URL by main.js, so every booking carries which
     page version the visitor saw. */
  function bookingParams() {
    if (!canTrack) return null;
    for (var i = 0; i < active.length; i++) {
      if (active[i].exp.status === "running") {
        return { bo_exp: active[i].exp.id, bo_v: active[i].variantId, bo_vid: visitorId() };
      }
    }
    return null;
  }

  window.boAB = { apply: apply, bookingParams: bookingParams, track: track, meter: meter, config: overrides, assignments: assigned };

  if (CONFIRM_PAGES.indexOf(here) !== -1) recordBooking();
  if (active.length) {
    var start = function () { apply(); if (!preview && canTrack) watchEngagement(); };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
    else start();
  }

  } catch (err) {
    var stuck = document.getElementById("bo-ab-hide");
    if (stuck && stuck.parentNode) stuck.parentNode.removeChild(stuck);
  }
})();
