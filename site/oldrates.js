/* 2 Jan 2027 (Tate): someone changing membership keeps the prices from when they joined. Used by the membership change form and the recommendation.
   kid: { tier, week, what, since }; to: the new membership (W, K, G, P, U); rungs: AMA's price sheets (supabase/functions/_shared/oldrates.ts).
   What they pay now says which sheet they're on; failing that, the day they started. null: not known, staff type it. */
window.AMA_THEN = function (kid, to, rungs) {
  var w = Number(kid.week), s = kid.since || '', R = (rungs || []).filter(function (r) { return r[to]; });
  if (!to || to === kid.tier || /bbc|black belt/i.test(kid.what || '')) return null; // what they pay covers more than the membership
  var inn = function (r) { return s && s >= r.from && s <= r.to; }, hit = R.filter(function (r) { return r[kid.tier] && Math.abs(r[kid.tier] - w) < 0.03; }), mine = hit.filter(inn);
  var one = function (L) { return L.length && L.every(function (r) { return r[to] === L[0][to]; }) ? L[0] : null; };
  var r = one(mine.length ? mine : hit); if (r) return { week: r[to], by: 'rate', est: !!r.est };
  if (hit.length) return null;
  r = one(R.filter(function (x) { return x.full && inn(x); })); return r ? { week: r[to], by: 'date', est: !!r.est } : null;
};
/* where that price came from, for staff */
window.AMA_THEN_SAY = function (t) {
  return !t ? 'We don\u2019t know this price from when they joined. Ask Mark, then type it.' : t.est ? 'Worked out from what members who joined around then pay. Check it\u2019s right.' : t.by === 'rate' ? 'From the price list they\u2019re on now.' : 'From the price list when they started. Check it\u2019s right.';
};
