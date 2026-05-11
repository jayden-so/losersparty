/* main.js — Landing page */
document.addEventListener("DOMContentLoaded", function() {
  // Redirect logged-in users to dashboard
  if (isAuthed()) {
    var loginBtn = document.getElementById("navLoginBtn");
    var ctaBtn   = document.getElementById("ctaDashboardBtn");
    if (loginBtn) { loginBtn.textContent = "Dashboard"; loginBtn.href = "/dashboard.html"; }
    if (ctaBtn)   { ctaBtn.innerHTML = '<i class="fas fa-home"></i> Go to Dashboard'; ctaBtn.href = "/dashboard.html"; }
  }

  // Sticky nav on scroll
  var nav = document.getElementById("landingNav");
  window.addEventListener("scroll", function() {
    if (nav) {
      if (window.scrollY > 40) nav.classList.add("scrolled");
      else nav.classList.remove("scrolled");
    }
  });

  // Animate stat counters
  var statEls = document.querySelectorAll(".stat-number[data-count]");
  var statsObserver = new IntersectionObserver(function(entries) {
    entries.forEach(function(entry) {
      if (entry.isIntersecting) {
        var el     = entry.target;
        var target = parseInt(el.getAttribute("data-count"), 10);
        var suffix = el.getAttribute("data-suffix") || "";
        animateCount(el, target, suffix);
        statsObserver.unobserve(el);
      }
    });
  }, { threshold: 0.5 });
  statEls.forEach(function(el) { statsObserver.observe(el); });
});

function animateCount(el, target, suffix) {
  var start    = 0;
  var duration = 1500;
  var startTime = null;
  function step(ts) {
    if (!startTime) startTime = ts;
    var progress = Math.min((ts - startTime) / duration, 1);
    var eased    = 1 - Math.pow(1 - progress, 3);
    var current  = Math.round(start + (target - start) * eased);
    el.textContent = current.toLocaleString() + suffix;
    if (progress < 1) requestAnimationFrame(step);
  }
  requestAnimationFrame(step);
}
