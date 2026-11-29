/* Mobile menu */
(function () {
  var btn = document.querySelector('.nav-toggle'), nav = document.getElementById('nav');
  if (!btn || !nav) return;
  btn.addEventListener('click', function () {
    var open = nav.classList.toggle('open');
    btn.setAttribute('aria-expanded', open);
  });
})();

/* Contact form -> Google Apps Script (same field names as before: Name, Email, Business, Budget, Message) */
(function () {
  var form = document.getElementById('contact-form');
  if (!form) return;
  var status = document.getElementById('form-status'), button = form.querySelector('button');
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    button.disabled = true; status.className = 'status'; status.textContent = 'Sending...';
    fetch(form.dataset.endpoint, { method: 'POST', body: new FormData(form) })
      .then(function (r) { if (!r.ok) throw new Error('Request failed'); })
      .then(function () {
        status.className = 'status ok';
        status.textContent = 'Thanks. Your message has been received and I will reply within 24 hours.';
        form.reset();
      })
      .catch(function () {
        status.className = 'status err';
        status.textContent = 'Sorry, that did not send. Please try again or email me directly.';
      })
      .finally(function () { button.disabled = false; });
  });
})();
