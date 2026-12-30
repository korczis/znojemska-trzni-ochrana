// Which of the site's links lead to a page of this site, and which of those name an id the
// page does not have. On GitHub Pages every project of an account shares one origin, so a page
// belongs to this site only when its path lies below the site's own: without that test
// /algoglyph/#/p/timsort was read as an anchor of this site's landing, and Verify production
// refused eight sound links (run 49654287880) that no local run could show, because locally
// the site is alone on its origin.

// The path of the linked page below the site ('' is the landing), or null for a page elsewhere.
export function sitePath(href, from, base) {
  const url = new URL(href, new URL(from, base));
  if (url.origin !== base.origin || !url.pathname.startsWith(base.pathname)) return null;
  return url.pathname.slice(base.pathname.length);
}

// pages: page path -> the hrefs it carries; ids: page path -> the ids it has.
export function deadAnchors(pages, ids, base) {
  const dead = [];
  for (const [path, hrefs] of pages) {
    for (const href of hrefs.filter((h) => h.includes('#') && h !== '#top')) {
      const target = sitePath(href, path, base);
      const id = decodeURIComponent(new URL(href, base).hash.slice(1));
      if (target === null || !ids.has(target) || !id) continue;
      if (!ids.get(target).has(id)) dead.push(`/${path}: ${href} has no target`);
    }
  }
  return dead;
}
