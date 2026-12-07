(() => {
 'use strict';

 window.ANMLStartScrollReveal = function ({targets, groups, blockTargets, accordion = false, exclude}) {
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  if (!('IntersectionObserver' in window) || reduce?.matches) return;

  const selector = targets.join(',');
  const groupSelector = groups.join(',');
  const immediate = new WeakSet();
  const skipEntrance = el => immediate.add(el);
  const skipsEntrance = el => immediate.has(el);
  const unitsWithin = el => el.querySelectorAll(selector);
  const isRevealUnit = el => el.matches(selector) || Boolean(el.parentElement?.matches(groupSelector));

  function hasRevealAncestor(el) {
   for (let parent = el.parentElement; parent; parent = parent.parentElement) {
    if (isRevealUnit(parent)) return true;
   }
   return false;
  }

  function revealEntries(entries, source) {
   for (const entry of entries) {
    if (!entry.isIntersecting) continue;
    const el = entry.target;
    if (accordion && el.closest('details[data-accordion-motion]')) skipEntrance(el);
    el.classList.add('is-visible');
    source.unobserve(el);
   }
  }

  const rootMargin = '0px 0px -6% 0px';
  const observer = new IntersectionObserver(revealEntries, {threshold: .08, rootMargin});
  // Tall blocks can exceed the viewport on small screens.
  const blockObserver = blockTargets ? new IntersectionObserver(revealEntries, {threshold: 0, rootMargin}) : null;

  function unobserve(el) {
   observer.unobserve(el);
   blockObserver?.unobserve(el);
  }

  function clearReveal(el) {
   unobserve(el);
   el.removeAttribute('data-scroll-reveal');
   el.style.removeProperty('--scroll-reveal-delay');
  }

  function showImmediately(el) {
   skipEntrance(el);
   unobserve(el);
   el.classList.add('is-visible');
  }

  function mark(el, delay) {
   if (el.closest('[hidden],[aria-hidden="true"]')) return;
   if (hasRevealAncestor(el)) {
    if (el.hasAttribute('data-scroll-reveal')) clearReveal(el);
    return;
   }
   if (skipsEntrance(el)) return;

   if (accordion) {
    const closed = el.closest('details:not([open])');
    if (closed && el !== closed && !el.closest('summary')) return;
   }
   if (exclude && el.closest(exclude)) return;
   if (delay !== undefined) el.style.setProperty('--scroll-reveal-delay', Math.min(delay, 400) + 'ms');

   const source = blockObserver && el.matches(blockTargets) ? blockObserver : observer;
   if (el.hasAttribute('data-scroll-reveal')) {
    if (!el.classList.contains('is-visible')) source.observe(el);
    return;
   }
   const rect = el.getBoundingClientRect();
   if (!el.getClientRects().length) return;
   if (el.closest('.hero-copy,.detail-hero') || rect.top < window.innerHeight) {
    skipEntrance(el);
    return;
   }
   el.setAttribute('data-scroll-reveal', 'fade-up');
   source.observe(el);
  }

  function scanGroup(group) {
   if (group?.isConnected) [...group.children].forEach((child, index) => mark(child, index * 80));
  }

  function scan(root) {
   const element = root instanceof Element;
   if (element && root.matches(selector)) mark(root);
   unitsWithin(root).forEach(el => mark(el));
   root.querySelectorAll(groupSelector).forEach(scanGroup);
   if (element) {
    if (root.matches(groupSelector)) scanGroup(root);
    scanGroup(root.parentElement?.closest(groupSelector));
   }
  }

  function release(root) {
   if (!(root instanceof Element)) return;
   for (const el of [root, ...root.querySelectorAll('[data-scroll-reveal]')]) {
    if (!el.isConnected) unobserve(el);
   }
  }

  document.documentElement.classList.add('scroll-reveal-enabled');
  scan(document);
  new MutationObserver(records => {
   for (const record of records) {
    if (record.type === 'childList') {
     record.removedNodes.forEach(release);
     for (const node of record.addedNodes) {
      if (node instanceof Element) scan(node);
      else if (node.nodeType === Node.TEXT_NODE && node.parentElement) scan(node.parentElement);
     }
    }
    const root = record.type === 'characterData' ? record.target.parentElement : record.target;
    if (root instanceof Element) scan(root);
   }
  }).observe(document.body, {
   childList: true, subtree: true, attributes: true,
   attributeFilter: ['class', 'hidden', 'aria-hidden'], characterData: true
  });

  return {reduce, scan, isRevealUnit, clearReveal, showImmediately, skipEntrance, skipsEntrance, unitsWithin};
 };
})();
