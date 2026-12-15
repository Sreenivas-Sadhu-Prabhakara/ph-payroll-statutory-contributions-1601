"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const P = require("../assets/payroll.js");

const parsed = P.parseParams(P.DEFAULT_PARAM_TEXT);
const D = parsed.params;
const php = (s) => P.parseMoney(s);
const pay = (o) => Object.assign({ basic: null, premium: 0n, other: 0n, b13: 0n, dm: 0n }, o || {});
const emp = (monthly, o) => Object.assign({ monthly: php(monthly), mwe: false, pay: [pay(), pay(), pay(), pay(), pay()] }, o || {});
const SEMI = { freq: "semimonthly", timing: "split" };

test("parseMoney / parseRate are exact and reject bad input", () => {
  assert.equal(php("25,000"), 2500000n);
  assert.equal(php("1234.565"), 123457n);
  assert.equal(php(""), 0n);
  assert.equal(php("-1"), null);
  assert.equal(php("1e3"), null);
  assert.equal(php("."), null);
  assert.equal(P.parseRate("2.5"), 250n);
});

test("formatPHP groups thousands without floats", () => {
  assert.equal(P.formatPHP(123456789n), "₱1,234,567.89");
  assert.equal(P.formatPHP(5n), "₱0.05");
  assert.equal(P.formatPHP(-150000n), "-₱1,500.00");
  assert.equal(P.formatPHP(123456789n, true), "1234567.89");
});

test("default parameters parse cleanly", () => {
  assert.deepEqual(parsed.errors, []);
  assert.equal(D.sssRate, 1500n);
  assert.equal(D.wtax.weekly.length, 5);
});

test("SSS: salary credit brackets, 10%/5% split, EC step and MPF above the regular ceiling", () => {
  const s = (c) => P.sss(php(c), D);
  // lowest bracket: anything below 5,250 sits on the 5,000 credit
  assert.deepEqual(s("4000"), { msc: 500000n, mpfMsc: 0n, ee: 25000n, er: 50000n, mpfEe: 0n, mpfEr: 0n, ec: 1000n });
  assert.equal(s("5249.99").msc, 500000n);
  assert.equal(s("5250").msc, 550000n);
  // EC moves from 10 to 30 when the credit reaches 15,000 (compensation 14,750 and up)
  assert.equal(s("14749.99").msc, 1450000n);
  assert.equal(s("14749.99").ec, 1000n);
  assert.equal(s("14750").msc, 1500000n);
  assert.equal(s("14750").ec, 3000n);
  // 20,000 credit: all regular SS, no MPF
  assert.deepEqual(s("20000"), { msc: 2000000n, mpfMsc: 0n, ee: 100000n, er: 200000n, mpfEe: 0n, mpfEr: 0n, ec: 3000n });
  // 25,000 credit: 5,000 of it is MPF
  assert.deepEqual(s("25000"), { msc: 2500000n, mpfMsc: 500000n, ee: 125000n, er: 250000n, mpfEe: 25000n, mpfEr: 50000n, ec: 3000n });
  // top bracket: 34,750 and over sits on 35,000 -> 1,750 employee + 3,500 employer + 30 EC = 5,280
  const top = s("34750");
  assert.equal(top.msc, 3500000n);
  assert.equal(top.ee + top.er + top.ec, 528000n);
  assert.deepEqual(s("250000"), top);
});

test("SSS defaults reproduce the rows published in SSS Circular No. 2024-006", () => {
  // The circular is 61 rows: MSC 5,000 to 35,000 in 500 steps, each MSC appearing once.
  assert.equal((D.mscMax - D.mscMin) / D.mscStep + 1n, 61n);
  // [MSC, employee total, employer total incl. EC, grand total, of which MPF] as printed.
  const row = (comp) => {
    const s = P.sss(php(comp), D);
    return [s.msc, s.ee, s.er + s.ec, s.ee + s.er + s.ec, s.mpfEe + s.mpfEr];
  };
  assert.deepEqual(row("5000"), [php("5000"), php("250"), php("510"), php("760"), 0n]);
  assert.deepEqual(row("14500"), [php("14500"), php("725"), php("1460"), php("2185"), 0n]);
  assert.deepEqual(row("15000"), [php("15000"), php("750"), php("1530"), php("2280"), 0n]);
  assert.deepEqual(row("20000"), [php("20000"), php("1000"), php("2030"), php("3030"), 0n]);
  assert.deepEqual(row("20500"), [php("20500"), php("1025"), php("2080"), php("3105"), php("75")]);
  assert.deepEqual(row("35000"), [php("35000"), php("1750"), php("3530"), php("5280"), php("2250")]);
});

test("every group of built-in figures names the issuance it was read off", () => {
  const groups = P.PARAM_FIELDS.map((f) => f.group).filter((g, i, a) => a.indexOf(g) === i).concat(["Withholding tax"]);
  for (const g of groups) {
    const src = P.SOURCES[g];
    assert.ok(src, g + ": no source entry");
    assert.match(src.rule, /(Circular|Advisory|Regulations)\s+No\./, g + ": rule names no issuance");
    assert.match(src.effective, /\d{4}/, g + ": no effective year");
    assert.match(src.link, /^https:\/\//, g + ": no link to the issuance");
    assert.equal(typeof src.verified, "boolean", g + ": no verification status");
    assert.ok(src.checked.length > 40, g + ": no record of what was checked");
  }
  // Circular 460 itself could not be read, so Pag-IBIG must stay flagged in the UI.
  assert.equal(P.SOURCES["Pag-IBIG"].verified, false);
  assert.equal(P.SOURCES.SSS.verified, true);
  assert.equal(P.SOURCES.PhilHealth.verified, true);
  assert.equal(P.SOURCES["Withholding tax"].verified, true);
});

test("PhilHealth: 5% between the floor and ceiling, shared equally, odd centavo to the employer", () => {
  const h = (c) => P.philhealth(php(c), D);
  assert.deepEqual(h("8000"), { base: 1000000n, premium: 50000n, ee: 25000n, er: 25000n });
  assert.deepEqual(h("25000"), { base: 2500000n, premium: 125000n, ee: 62500n, er: 62500n });
  assert.deepEqual(h("150000"), { base: 10000000n, premium: 500000n, ee: 250000n, er: 250000n });
  const odd = h("12345.70"); // 5% = 617.285 -> 617.29
  assert.equal(odd.premium, 61729n);
  assert.equal(odd.ee, 30864n);
  assert.equal(odd.er, 30865n);
});

test("Pag-IBIG: 1% at or below 1,500, 2% above, capped at 10,000 of compensation", () => {
  const g = (c) => P.pagibig(php(c), D);
  assert.deepEqual(g("1500"), { base: 150000n, ee: 1500n, er: 3000n });
  assert.deepEqual(g("1500.01"), { base: 150001n, ee: 3000n, er: 3000n });
  assert.deepEqual(g("5000"), { base: 500000n, ee: 10000n, er: 10000n });
  assert.deepEqual(g("30000"), { base: 1000000n, ee: 20000n, er: 20000n });
});

test("contributions: totals per side, and an empty row costs nothing", () => {
  const c = P.contributions(php("30000"), D);
  assert.equal(c.ee, 150000n + 75000n + 20000n);          // SSS 1,500 + PhilHealth 750 + Pag-IBIG 200
  assert.equal(c.er, 300000n + 3000n + 75000n + 20000n);   // SSS 3,000 + EC 30 + PhilHealth 750 + Pag-IBIG 200
  const none = P.contributions(0n, D);
  assert.equal(none.ee, 0n);
  assert.equal(none.er, 0n);
  assert.equal(none.sss.ec, 0n);
});

test("withholding tables: each bracket's base tax follows from the bracket below", () => {
  for (const name of Object.keys(P.TABLE_LABELS)) {
    const rows = D.wtax[name];
    for (let i = 1; i < rows.length; i++) {
      const expect = rows[i - 1].base + P.divRound((rows[i].over - rows[i - 1].over) * rows[i - 1].rateBp, 10000n);
      assert.equal(rows[i].base, expect, name + " row " + (i + 1));
    }
  }
});

test("withholding tables agree with the annual graduated schedule (within a peso a period)", () => {
  // Annual income tax schedule in force from 1 January 2023, centavos.
  const annual = (t) => {
    const s = [[800000000n, 220250000n, 3500n], [200000000n, 40250000n, 3000n], [80000000n, 10250000n, 2500n], [40000000n, 2250000n, 2000n], [25000000n, 0n, 1500n]];
    for (const [over, base, bp] of s) if (t > over) return base + P.divRound((t - over) * bp, 10000n);
    return 0n;
  };
  const periods = { monthly: 12n, semimonthly: 24n, weekly: 52n };
  for (const name of Object.keys(periods)) {
    const n = periods[name];
    for (const yearly of ["200000", "250000", "300000", "520000", "600000", "1200000", "3000000", "9600000"]) {
      const per = P.divRound(php(yearly), n);
      const diff = P.withholding(per, D.wtax[name]) - P.divRound(annual(per * n), n);
      assert.ok(diff > -100n && diff < 100n, name + " " + yearly + " differs by " + diff + " centavos");
    }
  }
});

test("withholding: known table values", () => {
  const w = (t, name) => P.withholding(php(t), D.wtax[name]);
  assert.equal(w("20833", "monthly"), 0n);
  assert.equal(w("25000", "monthly"), 62505n);        // (25,000 - 20,833) x 15%
  assert.equal(w("50000", "monthly"), 520840n);       // 1,875 + 20% x 16,667
  assert.equal(w("700000", "monthly"), 19520835n);    // 183,541.80 + 35% x 33,333
  assert.equal(w("13775", "semimonthly"), 50370n);    // (13,775 - 10,417) x 15%
  assert.equal(w("10000", "weekly"), 89420n);         // 432.60 + 20% x 2,308
  assert.equal(w("0", "weekly"), 0n);
});

test("share: parts always sum to the monthly amount", () => {
  for (const timing of ["split", "first", "last"]) {
    for (const n of [1, 2, 4, 5]) {
      let sum = 0n;
      for (let k = 1; k <= n; k++) sum += P.share(100003n, n, k, timing);
      assert.equal(sum, 100003n, timing + " over " + n);
    }
  }
  assert.equal(P.share(100003n, 4, 1, "split"), 25000n);
  assert.equal(P.share(100003n, 4, 4, "split"), 25003n);
  assert.equal(P.share(500n, 2, 2, "first"), 0n);
});

test("autoBasic: even slice of the month, or monthly x 12 / 52 for weekly pay", () => {
  assert.equal(P.autoBasic(php("30000"), "monthly", 1), 3000000n);
  assert.equal(P.autoBasic(php("30000.01"), "semimonthly", 1), 1500000n);
  assert.equal(P.autoBasic(php("30000.01"), "semimonthly", 2), 1500001n);
  assert.equal(P.autoBasic(php("26000"), "weekly4", 3), 600000n);
});

test("computeCutoff: semi-monthly, contributions split evenly", () => {
  const r = P.computeCutoff(emp("30000"), 1, SEMI, D);
  assert.equal(r.gross, 1500000n);
  assert.equal(r.contribEe, 122500n);                 // half of 2,450
  assert.equal(r.form.taxable, 1377500n);
  assert.equal(r.tax, 50370n);
  assert.equal(r.net, 1500000n - 122500n - 50370n);   // 13,271.30
  assert.equal(r.contribEr, 199000n);                 // half of 3,980 (SSS 3,000 + EC 30 + PhilHealth 750 + Pag-IBIG 200)
});

test("computeCutoff: deducting everything in the first cutoff moves the tax, not the total contributions", () => {
  const cfg = { freq: "semimonthly", timing: "first" };
  const a = P.computeCutoff(emp("30000"), 1, cfg, D), b = P.computeCutoff(emp("30000"), 2, cfg, D);
  assert.equal(a.contribEe, 245000n);
  assert.equal(b.contribEe, 0n);
  assert.equal(a.tax, 31995n);                        // (12,550 - 10,417) x 15%
  assert.equal(b.tax, 68745n);                        // (15,000 - 10,417) x 15%
});

test("computeCutoff: overtime and other pay are taxed; 13th month and de minimis entries are not", () => {
  const e = emp("30000");
  e.pay[0] = pay({ premium: php("1500"), other: php("500"), b13: php("2000"), dm: php("300") });
  const r = P.computeCutoff(e, 1, SEMI, D);
  assert.equal(r.gross, php("19300"));
  assert.equal(r.form.taxable, php("15775"));         // 15,000 + 1,500 + 500 - 1,225
  assert.equal(r.form.nonTaxable, php("3525"));       // 2,000 + 300 + 1,225
  assert.equal(r.form.total, r.form.taxable + r.form.nonTaxable);
  assert.equal(r.net, r.gross - r.contribEe - r.tax);
});

test("computeCutoff: a typed basic pay replaces the automatic slice", () => {
  const e = emp("30000");
  e.pay[1] = pay({ basic: php("12000") });
  assert.equal(P.computeCutoff(e, 2, SEMI, D).basic, 1200000n);
  assert.equal(P.computeCutoff(e, 1, SEMI, D).basic, 1500000n);
});

test("computeCutoff: minimum wage earner is taxed only on other taxable pay", () => {
  const e = emp("17000", { mwe: true });
  e.pay[0] = pay({ premium: php("800") });
  const r = P.computeCutoff(e, 1, SEMI, D);
  assert.equal(r.form.taxable, 0n);
  assert.equal(r.tax, 0n);
  assert.equal(r.form.smw + r.form.contrib, r.basic); // contributions come out of the exempt wage line
  assert.equal(r.form.mwePremium, php("800"));
  assert.equal(r.form.total, r.form.nonTaxable);
  assert.equal(r.net, r.gross - r.contribEe);

  e.pay[0] = pay({ other: php("12000") });            // e.g. a commission
  const t = P.computeCutoff(e, 1, SEMI, D);
  assert.equal(t.form.taxable, php("12000"));
  assert.equal(t.tax, 23745n);                        // (12,000 - 10,417) x 15%
});

test("computeCutoff: contributions larger than the pay never make taxable pay negative", () => {
  const e = emp("30000");
  e.pay[0] = pay({ basic: php("1000") });
  const r = P.computeCutoff(e, 1, { freq: "semimonthly", timing: "first" }, D);
  assert.equal(r.form.taxable, 0n);
  assert.equal(r.form.contrib, php("1000"));
  assert.equal(r.net, php("1000") - php("2450"));     // shown as a negative net so the shortfall is visible
});

test("monthSummary: remittances ignore the timing choice and the 1601-C lines reconcile", () => {
  const staff = () => {
    const a = emp("18000"), b = emp("30000"), c = emp("65000"), d = emp("17000", { mwe: true });
    b.pay[0] = pay({ premium: php("1500") });
    c.pay[1] = pay({ b13: php("5000"), dm: php("300") });
    d.pay[0] = pay({ premium: php("800") });
    return [a, b, c, d];
  };
  const m = P.monthSummary(staff(), SEMI, D);
  const f = m.form;
  assert.equal(f.total, f.nonTaxable + f.taxable);
  assert.equal(f.nonTaxable, f.smw + f.mwePremium + f.b13 + f.dm + f.contrib);
  assert.equal(f.netTaxable, f.taxable - f.notSubject);
  assert.equal(f.tax, m.perEmployee.reduce((s, e) => s + e.tax, 0n));
  assert.equal(f.contrib, m.remit.ee);
  // 18,000 a month stays in the zero bracket (8,115 taxable per cutoff): that pay is "not subject"
  assert.equal(m.perEmployee[0].tax, 0n);
  assert.equal(f.notSubject, m.perEmployee[0].taxable);
  assert.equal(f.b13, php("5000"));
  // employer side: SSS 1,800 + 3,000 + 3,500 + 1,700; EC 30 x 4
  assert.equal(m.remit.sssEr, php("10000"));
  assert.equal(m.remit.ec, php("120"));
  assert.equal(m.remit.mpf, php("1500") + php("2250")); // MSC 30,000 and 35,000: 15% of the 10,000 and 15,000 above the regular ceiling

  const first = P.monthSummary(staff(), { freq: "semimonthly", timing: "first" }, D);
  assert.deepEqual(first.remit, m.remit);
  assert.equal(first.form.total, f.total);
});

test("monthSummary: weekly pay over five paydays still remits one month of contributions", () => {
  const m = P.monthSummary([emp("26000")], { freq: "weekly5", timing: "split" }, D);
  assert.equal(m.remit.ee, P.contributions(php("26000"), D).ee);
  assert.equal(m.form.contrib, m.remit.ee);
  assert.equal(m.perEmployee[0].gross, 3000000n);      // 5 x 6,000
});

test("parseParams: reports blank, out-of-range and inconsistent settings and returns no params", () => {
  const t = JSON.parse(JSON.stringify(P.DEFAULT_PARAM_TEXT));
  t.phRate = "";
  t.sssRate = "150";
  t.wtax.monthly[1][0] = "100"; // no longer rising
  const r = P.parseParams(t);
  assert.equal(r.params, null);
  assert.equal(r.errors.length, 3);
  assert.match(r.errors[0], /^SSS — Total contribution rate/);
  assert.match(r.errors[2], /Monthly withholding table, row 2/);

  const u = JSON.parse(JSON.stringify(P.DEFAULT_PARAM_TEXT));
  u.mscMin = "40000";
  u.mscStep = "0";
  assert.equal(P.parseParams(u).errors.length, 2);
});

test("parameters are live: a different PhilHealth rate changes the premium", () => {
  const t = JSON.parse(JSON.stringify(P.DEFAULT_PARAM_TEXT));
  t.phRate = "4";
  assert.equal(P.philhealth(php("25000"), P.parseParams(t).params).premium, 100000n);
});

test("csv quotes awkward cells and defuses formula-looking names", () => {
  assert.equal(P.csv([["Name", "Net"], ["Reyes, Ana", "13271.30"], ["=SUM(A1)", "-1450.00"], ['He said "hi"', ""]]),
    'Name,Net\n"Reyes, Ana",13271.30\n\'=SUM(A1),-1450.00\n"He said ""hi""",\n');
});
