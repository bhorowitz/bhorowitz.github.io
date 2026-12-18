// Fills <div data-blog-cards> with the post cards from the blog index, so the cards are written in one place.
// Optional data-limit="3" shows only the newest few. If the fetch fails, the container stays empty and the
// "All posts" link next to it still works.
(function () {
  var box = document.querySelector('[data-blog-cards]');
  if (!box) return;
  fetch(box.getAttribute('data-src') || '/blog/index.html')
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.text(); })
    .then(function (html) {
      var doc = new DOMParser().parseFromString(html, 'text/html');
      var cards = Array.prototype.slice.call(doc.querySelectorAll('main a.card'));
      var n = parseInt(box.getAttribute('data-limit'), 10);
      if (n > 0) cards = cards.slice(0, n);
      cards.forEach(function (c) { box.appendChild(document.importNode(c, true)); });
    })
    .catch(function () {});
})();
