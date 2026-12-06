/* ============================================================================
   VSL PLAYER (our own take on a VTurb-style player)
   ============================================================================
   Plays the Cloudflare Stream copy of the VSL in a plain <video> element on the
   page itself, not in Cloudflare's iframe. That is what makes the rest
   possible: a tap on our overlay is a real user gesture for the video, so sound
   can be switched on from it on iPhone as well.

   What it does
     1. Starts the video muted as soon as the page loads, under an overlay that
        says to tap for sound. The tap restarts it from the beginning with sound.
     2. No native controls and no scrubbing. A tap on the video pauses or resumes.
     3. A thin progress bar that moves quickly at first and slows down later, so
        the video reads as shorter than it is. CFG.vslBarCurve sets how strongly
        (1 = honest bar, 0.5 = default, smaller = more front-loaded).
     4. Remembers where a visitor stopped and offers to continue on their return.
     5. A speed button (1x, 1.25x, 1.5x, 2x) while watching, so nobody has to
        leave because the video feels slow. The choice is remembered.
     6. Follows the visitor down the page: once they are watching and scroll past
        the video, it shrinks into the bottom corner and keeps playing. It goes
        back when they scroll up, and has a close button.
     7. Reports play, watch depth and speed use to the split test through
        window.boAB, once per visitor.

   Used by initVslVideo() in main.js when CFG.vslPlayer is "turbo" and a
   Cloudflare video is set. mount() returns false if it cannot start, and calls
   opts.onFail() if it breaks later, so main.js can fall back to the standard
   Cloudflare player. This file must never leave the visitor without a video.
   ============================================================================ */
(function () {
  "use strict";

  var HLS_JS = "https://cdn.jsdelivr.net/npm/hls.js@1.5.20/dist/hls.light.min.js";
  var SPEEDS = [1, 1.25, 1.5, 2];

  function track(name) {
    try { if (window.boAB && typeof window.boAB.track === "function") window.boAB.track(name); } catch (e) {}
  }
  function store(key, val) {
    try {
      if (val === undefined) return localStorage.getItem(key);
      if (val === null) localStorage.removeItem(key); else localStorage.setItem(key, String(val));
    } catch (e) {}
    return null;
  }

  var ICON_SOUND = '<svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true"><path fill="currentColor" d="M3 9v6h4l5 5V4L7 9H3zm13.5 3A4.5 4.5 0 0 0 14 8v8a4.5 4.5 0 0 0 2.5-4zM14 3.2v2.1a7 7 0 0 1 0 13.4v2.1a9 9 0 0 0 0-17.6z"/></svg>';
  var ICON_FS    = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M5 5h6v2H7v4H5V5zm8 0h6v6h-2V7h-4V5zM5 13h2v4h4v2H5v-6zm12 0h2v6h-6v-2h4v-4z"/></svg>';
  var ICON_PLAY  = '<svg viewBox="0 0 24 24" width="34" height="34" aria-hidden="true"><path fill="currentColor" d="M8 5v14l11-7z"/></svg>';

  function mount(host, opts) {
    if (!host || !opts || !opts.streamHost || !opts.streamId) return false;
    var probe = document.createElement("video");
    if (!probe.canPlayType) return false;

    var base = "https://" + opts.streamHost + "/" + opts.streamId;
    var curve = opts.barCurve > 0 && opts.barCurve <= 1 ? opts.barCurve : 0.5;
    var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var wantAutoplay = opts.autoplayMuted !== false && !reduceMotion;
    var posKey = "bo_vsl_pos:" + opts.streamId;

    host.innerHTML =
      '<div class="vp" data-vp-state="loading">' +
        '<video class="vp-video" playsinline webkit-playsinline preload="auto" muted' +
        (wantAutoplay ? ' autoplay' : '') +
        ' poster="' + base + '/thumbnails/thumbnail.jpg?time=2s&height=720"></video>' +
        '<span class="vp-preview" aria-hidden="true"></span>' +
        '<button type="button" class="vp-cover vp-cover--sound" hidden>' +
          '<span class="vp-badge">' + ICON_SOUND + '</span>' +
          '<span class="vp-cover-title">Your video is playing</span>' +
          '<span class="vp-cover-sub">Tap to turn on sound</span>' +
        '</button>' +
        '<div class="vp-cover vp-cover--resume" hidden>' +
          '<span class="vp-cover-title">You already started this video</span>' +
          '<span class="vp-resume-actions">' +
            '<button type="button" class="vp-btn" data-vp-continue>Continue watching</button>' +
            '<button type="button" class="vp-btn vp-btn--ghost" data-vp-restart>Start from the beginning</button>' +
          '</span>' +
        '</div>' +
        '<button type="button" class="vp-cover vp-cover--play" hidden aria-label="Play video">' +
          '<span class="vp-badge">' + ICON_PLAY + '</span>' +
          '<span class="vp-cover-title vp-idle-only">Tap to play</span>' +
        '</button>' +
        '<button type="button" class="vp-mini-close" hidden aria-label="Close the small player">&times;</button>' +
        '<span class="vp-spin" aria-hidden="true"></span>' +
        '<span class="vp-tools" hidden>' +
          '<button type="button" class="vp-tool vp-speed" aria-label="Playback speed">1x</button>' +
          '<button type="button" class="vp-tool vp-fs" aria-label="Full screen">' + ICON_FS + '</button>' +
        '</span>' +
        '<div class="vp-bar" aria-hidden="true"><i></i></div>' +
      '</div>';

    var root   = host.querySelector(".vp");
    var video  = host.querySelector(".vp-video");
    var cSound = host.querySelector(".vp-cover--sound");
    var cResume= host.querySelector(".vp-cover--resume");
    var cPlay  = host.querySelector(".vp-cover--play");
    var bar    = host.querySelector(".vp-bar i");
    var speedBtn = host.querySelector(".vp-speed");
    var tools = host.querySelector(".vp-tools");
    var fsBtn = host.querySelector(".vp-fs");
    if (opts.speedControl === false) speedBtn.hidden = true;

    /* Full screen. Where the browser can put our whole player full screen
       (desktop, Android, iPad) it does. iPhone cannot, and its own full screen
       video would bring back the native scrubber, so there the player is
       stretched over the page instead. It follows the phone: upright it fills
       the width, and turning the phone sideways fills the screen. It is never
       rotated for the visitor. */
    /* Small player in the corner while the visitor reads further down. Only
       while they are actually watching, never in full screen. Closing it keeps
       it away until the video has been scrolled back into view. */
    var miniClose = host.querySelector(".vp-mini-close");
    var hostInView = true, miniDismissed = false;
    /* opts.miniAfter: an element (on /vsl the Apply section with the booking
       form) the visitor has to scroll past before the small player shows, so
       it never sits over the form. Scrolling back up to it puts the small
       player away again. Without it the small player shows as soon as the
       video leaves the screen. */
    var miniAfter = opts.miniAfter || null, pastMiniAfter = !miniAfter;
    function setMini(on) {
      root.classList.toggle("vp--mini", on);
      miniClose.hidden = !on;
    }
    function updateMini() {
      var want = opts.stickyMini !== false && !hostInView && pastMiniAfter && !miniDismissed &&
                 state === "watching" && !video.ended && !isFull() &&
                 (!video.paused || root.classList.contains("vp--mini"));
      setMini(want);
    }
    miniClose.addEventListener("click", function (e) {
      e.stopPropagation();
      miniDismissed = true;
      setMini(false);
    });
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (entries) {
        hostInView = entries[entries.length - 1].isIntersecting;
        if (hostInView) miniDismissed = false;
        updateMini();
      }, { threshold: 0.2 }).observe(host);
      if (miniAfter) {
        new IntersectionObserver(function (entries) {
          var e = entries[entries.length - 1];
          /* Past it = it has left the screen through the top. */
          pastMiniAfter = !e.isIntersecting && e.boundingClientRect.bottom <= 0;
          updateMini();
        }).observe(miniAfter);
      }
    }

    var canNativeFs = !!(root.requestFullscreen || root.webkitRequestFullscreen);
    function isFull() {
      return root.classList.contains("vp--full") ||
             document.fullscreenElement === root || document.webkitFullscreenElement === root;
    }
    fsBtn.addEventListener("click", function (e) {
      e.stopPropagation();
      try {
        if (canNativeFs) {
          if (isFull()) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
          else (root.requestFullscreen || root.webkitRequestFullscreen).call(root);
        } else {
          var on = !root.classList.contains("vp--full");
          root.classList.toggle("vp--full", on);
          document.documentElement.classList.toggle("vp-lock", on);
        }
      } catch (err) {}
    });
    var feed = null;
    try { if (window.boAB && typeof window.boAB.meter === "function") feed = window.boAB.meter(); } catch (e) {}

    var speedKey = "bo_vsl_speed";
    var speed = parseFloat(store(speedKey));
    if (SPEEDS.indexOf(speed) === -1) speed = 1;
    function applySpeed() {
      try { video.playbackRate = speed; } catch (e) {}
      speedBtn.textContent = speed + "x";
    }
    speedBtn.addEventListener("click", function (e) {
      e.stopPropagation();
      speed = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length];
      store(speedKey, speed);
      applySpeed();
      track("speed_used");
    });

    var failed = false, hls = null;
    /* "teaser" = muted autoplay under the sound overlay. "watching" = the
       visitor chose to watch; only this state counts toward watch depth. */
    var state = "loading", lastSave = 0;

    function fail() {
      if (failed) return;
      failed = true;
      try { if (hls) hls.destroy(); } catch (e) {}
      try { video.pause(); } catch (e) {}
      if (typeof opts.onFail === "function") opts.onFail();
    }
    function show(cover) {
      cSound.hidden = cover !== cSound;
      cResume.hidden = cover !== cResume;
      cPlay.hidden = cover !== cPlay;
    }
    function setState(s) {
      state = s; root.setAttribute("data-vp-state", s);
      tools.hidden = s !== "watching";
      /* The muted preview always runs at normal speed. */
      if (s === "watching" && opts.speedControl !== false) applySpeed();
      else { try { video.playbackRate = 1; } catch (e) {} }
    }
    /* Only offer to resume after a real viewing: a minute or more. */
    function savedPosition() {
      var t = parseFloat(store(posKey));
      return isFinite(t) && t >= 60 ? t : 0;
    }

    function startWatching(from) {
      setState("watching");
      show(null);
      root.classList.add("vp-busy");   // spinner until frames are actually moving
      video.muted = false;
      video.volume = 1;
      /* Seek while the video is running. Seeking a paused HLS video and then
         calling play() left Chrome's built-in HLS stuck on the target frame. */
      var target = from || 0;
      var seek = function () {
        if (Math.abs(video.currentTime - target) > 0.5) { try { video.currentTime = target; } catch (e) {} }
      };
      var wasPaused = video.paused;
      if (!wasPaused) seek();
      var p = video.play();
      if (p && p.then) {
        p.then(function () { if (wasPaused) seek(); }).catch(function () { show(cPlay); });
      } else if (wasPaused) {
        seek();
      }
      track("play");
    }
    function firstTap() {
      var saved = savedPosition();
      if (saved && video.duration && saved < video.duration - 10) {
        /* Say where they got to, so "continue" does not look like a random jump. */
        var mm = Math.floor(saved / 60), ss = Math.floor(saved % 60);
        var at = mm + ":" + (ss < 10 ? "0" : "") + ss;
        cResume.querySelector(".vp-cover-title").textContent = "Last time you watched up to " + at;
        cResume.querySelector("[data-vp-continue]").textContent = "Continue from " + at;
        show(cResume);   // the muted preview keeps running behind the question
        cResume._from = saved;
      } else {
        startWatching(0);
      }
    }

    cSound.addEventListener("click", firstTap);
    host.querySelector("[data-vp-continue]").addEventListener("click", function () { startWatching(cResume._from); });
    host.querySelector("[data-vp-restart]").addEventListener("click", function () { startWatching(0); });
    cPlay.addEventListener("click", function () {
      if (state === "watching") {
        show(null);
        if (video.ended) { try { video.currentTime = 0; } catch (e) {} }
        var p = video.play();
        if (p && p.catch) p.catch(function () { show(cPlay); });
      } else {
        firstTap();
      }
    });
    video.addEventListener("click", function () {
      if (state !== "watching") return;
      if (video.paused) { video.play(); show(null); } else { video.pause(); show(cPlay); }
    });

    video.addEventListener("waiting", function () { if (state === "watching") root.classList.add("vp-busy"); });
    video.addEventListener("playing", function () { root.classList.remove("vp-busy"); updateMini(); });
    video.addEventListener("timeupdate", function () {
      var d = video.duration, t = video.currentTime;
      if (!video.paused && video.readyState >= 3) root.classList.remove("vp-busy");
      if (!d || !isFinite(d)) return;
      bar.style.width = (Math.pow(Math.min(t / d, 1), curve) * 100).toFixed(2) + "%";
      if (state !== "watching") return;
      if (feed) feed(t, d);
      if (Math.abs(t - lastSave) >= 5) { lastSave = t; store(posKey, t.toFixed(0)); }
    });
    /* If playback sits on one frame for 5 seconds while it should be running
       (seen once after a resume seek), nudge it forward and call play again. */
    var stuckAt = -1, stuckFor = 0;
    setInterval(function () {
      if (failed || state !== "watching" || video.paused || video.ended) { stuckFor = 0; return; }
      if (video.currentTime === stuckAt) {
        if (++stuckFor >= 5) {
          stuckFor = 0;
          try { video.currentTime = video.currentTime + 0.25; var p = video.play(); if (p && p.catch) p.catch(function () {}); } catch (e) {}
        }
      } else { stuckAt = video.currentTime; stuckFor = 0; }
    }, 1000);

    video.addEventListener("ended", function () {
      if (state === "watching") { store(posKey, null); show(cPlay); setMini(false); }
      else { try { video.currentTime = 0; video.play(); } catch (e) {} }   // teaser loops quietly
    });
    video.addEventListener("error", function () { if (!hls) fail(); });

    /* Once the video can play: muted autoplay under the sound overlay, or, if
       the browser refuses autoplay (or the visitor asked for reduced motion), a
       plain play button over the poster. */
    /* Add ?vpdebug=1 to the page address to see, on the player, why the muted
       preview did or did not start on that device. */
    var debug = /[?&]vpdebug=1/.test(location.search), note = null;
    function why(text) {
      if (!debug) return;
      if (!note) {
        note = document.createElement("span");
        note.style.cssText = "position:absolute;left:6px;top:6px;z-index:9;padding:4px 8px;border-radius:6px;" +
          "background:rgba(0,0,0,.8);color:#fff;font:600 12px/1.3 monospace;max-width:92%;text-align:left";
        root.appendChild(note);
      }
      note.textContent = text;
    }
    /* The browser would not start the muted preview (iPhone Low Power Mode,
       some in-app browsers) or the visitor asked for reduced motion. Show a
       blurred preview with a bouncing play button instead. The preview is a
       short animated clip from Cloudflare, so the player still looks alive; it
       is only downloaded in this case. Reduced motion gets a still frame. */
    function showIdle() {
      var img = reduceMotion ? "/thumbnails/thumbnail.jpg?time=2s&height=240"
                             : "/thumbnails/thumbnail.gif?time=1s&height=120&duration=5s&fps=8";
      host.querySelector(".vp-preview").style.backgroundImage = "url('" + base + img + "')";
      setState("idle");
      show(cPlay);
    }
    var begun = false;
    function begin() {
      if (begun || failed) return;
      begun = true;
      if (!wantAutoplay) {
        why(reduceMotion ? "no autoplay: Reduce Motion is on" : "no autoplay: switched off in config");
        showIdle(); return;
      }
      video.muted = true;
      var p = video.play();
      if (p && p.then) {
        p.then(function () { why("autoplay: started"); setState("teaser"); show(cSound); })
         .catch(function (err) {
           why("autoplay blocked by the browser: " + (err && err.name) + " (Low Power Mode or an in-app browser does this)");
           showIdle();
         });
      } else {
        setState("teaser"); show(cSound);
      }
    }
    video.addEventListener("loadedmetadata", begin);
    /* The autoplay attribute may start the preview before begin() runs. */
    video.addEventListener("playing", function () {
      if (state === "loading") { begun = true; why("autoplay: started"); setState("teaser"); show(cSound); }
    });
    /* Nothing playable after 8 seconds: hand over to the standard player. */
    setTimeout(function () { if (!begun) fail(); }, 8000);

    /* Cloudflare lists 1080p first, and a phone's built-in HLS starts on
       whatever is first, which is what made the video take seconds to begin.
       On phones ask for one lighter quality (opts.mobileQuality, in Mbps:
       1 = 480p, 2.5 = 720p) so the first frames arrive quickly. */
    var manifest = base + "/manifest/video.m3u8";
    var isPhone = window.matchMedia && window.matchMedia("(max-width: 820px) and (pointer: coarse)").matches;
    if (probe.canPlayType("application/vnd.apple.mpegurl")) {
      if (isPhone && opts.mobileQuality > 0) manifest += "?clientBandwidthHint=" + opts.mobileQuality;
      video.src = manifest;                       // Safari, iPhone, most Android
      if (wantAutoplay) { try { var early = video.play(); if (early && early.catch) early.catch(function () {}); } catch (e) {} }
    } else {
      var s = document.createElement("script");   // Chrome and Firefox on desktop
      s.src = HLS_JS;
      s.async = true;
      s.onerror = fail;
      s.onload = function () {
        try {
          if (!window.Hls || !window.Hls.isSupported()) return fail();
          hls = new window.Hls({ capLevelToPlayerSize: true, startLevel: -1 });   // -1: start light, step up
          hls.on(window.Hls.Events.ERROR, function (evt, data) { if (data && data.fatal) fail(); });
          hls.loadSource(manifest);
          hls.attachMedia(video);
        } catch (e) { fail(); }
      };
      document.head.appendChild(s);
    }
    return true;
  }

  window.boVslPlayer = { mount: mount };
})();
