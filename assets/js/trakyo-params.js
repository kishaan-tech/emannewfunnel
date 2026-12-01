/* =========================================================================
   URL PARAMETER CARRY-FORWARD (Trakyo)

   Loaded synchronously in <head>, directly BEFORE Trakyo's latest.js, on every
   page. It keeps the visitor's tracking parameters (trakyo_id above all, plus
   utm_*, Meta ad ids, fbclid, avatar...) on every URL of the visit, so Trakyo,
   forms and embedded tools can read them straight from the address bar on any
   page, not just the landing page.

     1. Remembers every query parameter of this visit in sessionStorage. A fresh
        value in the URL overwrites the remembered one (a genuine re-click).
     2. Puts remembered parameters missing from the current URL back into it
        (history.replaceState, no reload) before Trakyo or any embed runs. This
        covers arrivals with a bare URL: iClosed's redirect to /vslconfirmation,
        a link built without them, the back button.
     3. Adds them to every link to this site (and other thebrandoperator.com
        hosts and iClosed) when the page loads and again at click time, so links
        added later by script are covered too.
     4. Gives every <form> a hidden trakyo_id input (fills an empty one).
     5. window.TBOParams.withParams(url) for script redirects. main.js uses it
        for the confirmation redirects and the iClosed booking embed URL.

   Never carried: personal data. iClosed appends the lead's email and name to
   its redirect (iclosedEmail and friends); those keys stay on the page they
   arrived on and are never stored or copied into another URL.
   ========================================================================= */
(function () {
  "use strict";

  var STORE_KEY = "tbo_url_params";
  var ID_KEY = "trakyo_id";
  var PII = /^(iclosed.*|e-?mail|phone|tel|mobile|name|first_?name|last_?name|full_?name|fname|lname)$/i;
  var CARRY_HOSTS = /(^|\.)thebrandoperator\.com$|(^|\.)iclosed\.io$/i;

  function load() {
    try { return JSON.parse(sessionStorage.getItem(STORE_KEY) || "{}") || {}; }
    catch (err) { return {}; }
  }
  function save(obj) {
    try { sessionStorage.setItem(STORE_KEY, JSON.stringify(obj)); }
    catch (err) { /* private mode: carried on links for this page only */ }
  }

  // 1. Remember this visit's parameters.
  var stored = load();
  var here;
  try { here = new URL(window.location.href); } catch (err) { return; }
  here.searchParams.forEach(function (value, key) {
    if (value && !PII.test(key)) { stored[key] = value; }
  });
  save(stored);

  // Adds remembered parameters the URL does not already have. Returns the URL
  // unchanged for other sites, mailto:/tel:/javascript: and in-page #jumps.
  function withParams(input) {
    var url;
    try { url = new URL(String(input), window.location.href); } catch (err) { return input; }
    if (!/^https?:$/.test(url.protocol)) return input;
    if (url.origin !== window.location.origin && !CARRY_HOSTS.test(url.hostname)) return input;
    var changed = false;
    Object.keys(stored).forEach(function (key) {
      if (!url.searchParams.has(key)) { url.searchParams.set(key, stored[key]); changed = true; }
    });
    return changed ? url.href : input;
  }

  // 2. Put them back into this page's own URL, before Trakyo reads it.
  var restored = withParams(here.href);
  if (restored !== here.href) {
    try { history.replaceState(history.state, "", restored); } catch (err) { /* sandboxed */ }
  }

  // 3. Links.
  function decorateLink(a) {
    var raw = a.getAttribute("href");
    if (!raw || raw.charAt(0) === "#") return;
    var url;
    try { url = new URL(a.href); } catch (err) { return; }
    // A same-page #anchor would turn into a full reload once the query changes.
    if (url.origin === window.location.origin && url.pathname === window.location.pathname && url.hash) return;
    var next = withParams(a.href);
    if (next !== a.href) a.href = next;
  }

  // 4. Forms.
  function decorateForm(form) {
    var id = stored[ID_KEY];
    if (!id) return;
    var input = form.querySelector('input[name="' + ID_KEY + '"]');
    if (!input) {
      input = document.createElement("input");
      input.type = "hidden";
      input.name = ID_KEY;
      form.appendChild(input);
    }
    if (!input.value) input.value = id;
  }

  function decorateAll() {
    Array.prototype.forEach.call(document.querySelectorAll("a[href]"), decorateLink);
    Array.prototype.forEach.call(document.querySelectorAll("form"), decorateForm);
  }

  document.addEventListener("DOMContentLoaded", decorateAll);
  document.addEventListener("click", function (e) {
    var a = e.target && e.target.closest ? e.target.closest("a[href]") : null;
    if (a) decorateLink(a);
  }, true);
  document.addEventListener("submit", function (e) {
    if (e.target && e.target.tagName === "FORM") decorateForm(e.target);
  }, true);

  // 5. For script redirects and embeds.
  window.TBOParams = {
    withParams: withParams,
    get: function (key) { return stored[key] || ""; },
    all: function () { var o = {}; Object.keys(stored).forEach(function (k) { o[k] = stored[k]; }); return o; }
  };
})();
