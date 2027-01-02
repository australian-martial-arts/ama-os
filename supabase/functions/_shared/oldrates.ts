// 2 Jan 2027 (Tate): "if they upgrade they keep their rates from when they joined, they don't go to new membership". AMA's price lists over the years, so
// a member who changes membership pays that membership's price from THEIR list. Printed lists seen: 2021, Oct 2022, Auburn March 2024, and today's (the
// recommendation page). est: no printed list, worked out from what members who joined then pay in EFC ("figure the rest out"). The months each ran are
// worked out the same way. 1 a week at $25 to June 2025 and Unlimited at $80 to July 2026 are from Tate.
// Checked against the changes on the "Membership moves" tab (Auburn: $36 to Gold $48, $39 and $43 to 1 a week $25).
// Auburn's Unlimited before July 2023: three children who joined in Feb 2022 pay $139 a week, and 51 + 51 + 25% off is $140.25, so about the $51 on
// the 2024 list. From July 2025 nobody is on it: taken as still $51, as Unlimited stayed at $80 everywhere else when the other prices went up. P is Auburn's Gold +.
type Prices = { W?: number; K?: number; G?: number; P?: number; U?: number };
export type Rung = Prices & { from: string; to: string; full: boolean; est?: boolean };
const r2 = (n: number) => Math.round(n * 100) / 100;
// from 2022 the third family member onwards is 25% off
const list = (from: string, to: string, p: Prices, est = false): Rung[] => [1, 0.75].map((m) => ({ ...Object.fromEntries(Object.entries(p).map(([k, v]) => [k, r2(v * m)])), from, to, full: m === 1, ...(est ? { est } : {}) }));
const y21: Rung[] = ([[44, 50, 80], [40, 46, 75], [36, 43, 70], [31, 39, 68]]).map(([K, G, U], i) => ({ ...(i ? {} : { W: 25 }), K, G, U, from: "2018-01-01", to: "2022-03-31", full: !i })); // 1st to 4th family member
// before 2018: EFC labels from then ("kickstarter 85 bbc 30" a fortnight, and $115 with Black Belt Club many times over). Gold is one member's $95.95 a fortnight
// with EFC's 95c; Unlimited is "75 discount", the second-member price when the first pays 80.
// 2018 is the 2021 list: Kickstarter with Black Belt Club $59 (44 + 15), Unlimited with Gold $130 (80 + 50)
const OLD: Rung[] = [{ W: 25, K: 42.5, G: 47.5, U: 80, from: "2000-01-01", to: "2017-12-31", full: true, est: true }];
const AMA: Rung[] = [...OLD, ...y21, ...list("2022-04-01", "2025-06-30", { W: 25, K: 48, G: 55, U: 80 }), ...list("2025-07-01", "2026-07-31", { W: 29, K: 53, G: 59, U: 80 }, true), ...list("2026-08-01", "9999-12-31", { W: 35, K: 59, G: 65, U: 120 })];
const AUBURN: Rung[] = [...list("2021-01-01", "2023-06-30", { W: 25, K: 36, G: 48, U: 51 }, true), ...list("2023-07-01", "2025-06-30", { W: 25, K: 39, G: 45, U: 51 }), ...list("2025-07-01", "2026-08-31", { W: 25, K: 43, G: 49, U: 51 }, true), ...list("2026-09-01", "9999-12-31", { W: 29, K: 49, G: 59, P: 69, U: 109 })];
export const rungsFor = (school: string) => school === "Auburn" ? AUBURN : AMA;
