document.documentElement.classList.add('js', 'motion-ready');
const seen = new IntersectionObserver(es => es.forEach(e => {
  if (e.isIntersecting) { e.target.classList.add('is-in'); seen.unobserve(e.target); }
}), { rootMargin: '0px 0px -10% 0px' });
document.querySelectorAll('[data-reveal]').forEach(el => seen.observe(el));
// pause looping animation off-screen
const loops = new IntersectionObserver(es => es.forEach(e => e.target.classList.toggle('is-paused', !e.isIntersecting)));
document.querySelectorAll('.float,.grid-drift').forEach(el => loops.observe(el));
