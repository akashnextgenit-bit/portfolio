document.documentElement.classList.add('js');
// Safety net: if the motion script has not started within 2.5s (blocked, slow or failed to load),
// drop the 'js' class so scroll-reveal content is still visible instead of staying blank.
setTimeout(() => {
  if (!document.documentElement.classList.contains('motion-ready')) document.documentElement.classList.remove('js');
}, 2500);
