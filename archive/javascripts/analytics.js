// Google Analytics (GA4) for the old blog, on the live site only.
(function () {
  if (!/^(www\.)?aimatt\.com$/.test(location.hostname)) return;
  var id = 'G-F3WZB4RBTG', opts = {}, ref;
  // The old addresses redirect here and save where the visitor really came from.
  try { ref = sessionStorage.getItem('aimatt_ref'); sessionStorage.removeItem('aimatt_ref'); } catch (e) {}
  if (ref && document.referrer.indexOf(location.origin) === 0) opts.page_referrer = ref;
  window.dataLayer = window.dataLayer || [];
  window.gtag = function () { dataLayer.push(arguments); };
  gtag('js', new Date());
  gtag('config', id, opts);
  var s = document.createElement('script');
  s.async = true;
  s.src = 'https://www.googletagmanager.com/gtag/js?id=' + id;
  document.head.appendChild(s);
})();
