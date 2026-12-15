/* PH payroll statutory contributions + 1601-C worksheet — pure logic, no DOM, no network.
   Money is BigInt centavos. Rates are BigInt basis points (500n = 5.00%).
   Works as a browser global (window.PHPayroll) and as a CommonJS module for node --test. */
(function (root) {
  "use strict";

  var BP = 10000n; // basis points in 100%

  // ---------- numbers & money ----------

  // Non-negative decimal string -> BigInt with `dp` decimals. "" -> 0n; invalid/negative -> null.
  function parseScaled(text, dp) {
    var t = String(text == null ? "" : text).trim().replace(/,/g, "");
    if (t === "") return 0n;
    var m = /^(\d*)(?:\.(\d*))?$/.exec(t);
    if (!m || (m[1] === "" && !m[2])) return null;
    var frac = m[2] || "";
    var v = BigInt((m[1] || "0") + (frac + "0".repeat(dp)).slice(0, dp));
    if (frac.length > dp && frac.charCodeAt(dp) >= 53) v += 1n; // half-up on the first dropped digit
    return v;
  }
  function parseMoney(t) { return parseScaled(t, 2); } // pesos -> centavos
  function parseRate(t) { return parseScaled(t, 2); }  // percent -> basis points

  // Integer division rounded half-up; n >= 0, d > 0.
  function divRound(n, d) {
    if (d <= 0n || n < 0n) throw new RangeError("divRound: needs n >= 0 and d > 0");
    return (n * 2n + d) / (2n * d);
  }
  function pct(amount, bp) { return divRound(amount * bp, BP); }
  function min(a, b) { return a < b ? a : b; }

  // Centavos -> "₱12,345.67"; plain = "12345.67" (for CSV).
  function formatPHP(c, plain) {
    var neg = c < 0n, a = neg ? -c : c;
    var whole = (a / 100n).toString(), frac = (a % 100n).toString().padStart(2, "0");
    if (!plain) whole = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    return (neg ? "-" : "") + (plain ? "" : "₱") + whole + "." + frac;
  }

  // ---------- parameters (kept as the text the user sees and edits) ----------

  // Pay frequency -> cutoffs in the month and which withholding table applies.
  var FREQ = {
    monthly: { label: "Monthly (1 payday)", cutoffs: 1, table: "monthly" },
    semimonthly: { label: "Semi-monthly (2 paydays)", cutoffs: 2, table: "semimonthly" },
    weekly4: { label: "Weekly — 4 paydays this month", cutoffs: 4, table: "weekly" },
    weekly5: { label: "Weekly — 5 paydays this month", cutoffs: 5, table: "weekly" }
  };
  var TABLE_LABELS = { monthly: "Monthly", semimonthly: "Semi-monthly", weekly: "Weekly" };

  var PARAM_FIELDS = [
    { key: "sssRate", kind: "rate", group: "SSS", label: "Total contribution rate" },
    { key: "sssEeRate", kind: "rate", group: "SSS", label: "Employee share of that rate" },
    { key: "mscMin", kind: "money", group: "SSS", label: "Minimum monthly salary credit (MSC)" },
    { key: "mscMax", kind: "money", group: "SSS", label: "Maximum MSC" },
    { key: "mscStep", kind: "money", group: "SSS", label: "MSC bracket step" },
    { key: "mscRegularCap", kind: "money", group: "SSS", label: "MSC ceiling for regular SS (excess goes to the MPF)" },
    { key: "ecLow", kind: "money", group: "SSS", label: "EC contribution below the EC line" },
    { key: "ecHigh", kind: "money", group: "SSS", label: "EC contribution at or above the EC line" },
    { key: "ecThreshold", kind: "money", group: "SSS", label: "EC line (MSC)" },
    { key: "phRate", kind: "rate", group: "PhilHealth", label: "Premium rate" },
    { key: "phFloor", kind: "money", group: "PhilHealth", label: "Monthly salary floor" },
    { key: "phCeiling", kind: "money", group: "PhilHealth", label: "Monthly salary ceiling" },
    { key: "hdmfLowRate", kind: "rate", group: "Pag-IBIG", label: "Employee rate at or below the low-pay line" },
    { key: "hdmfLowCeiling", kind: "money", group: "Pag-IBIG", label: "Low-pay line (monthly compensation)" },
    { key: "hdmfRate", kind: "rate", group: "Pag-IBIG", label: "Employee rate above the low-pay line" },
    { key: "hdmfErRate", kind: "rate", group: "Pag-IBIG", label: "Employer rate" },
    { key: "hdmfCap", kind: "money", group: "Pag-IBIG", label: "Maximum monthly compensation counted" }
  ];

  // Built-in defaults. Every figure below was read off the issuance named in SOURCES (further
  // down) on the date recorded there; nothing here is from memory. Edit any of them in the page.
  // Withholding rows are [compensation over, tax on the lower limit, % of the excess];
  // compensation at or below the first row's "over" is not taxed.
  var DEFAULT_PARAM_TEXT = {
    sssRate: "15", sssEeRate: "5", mscMin: "5000", mscMax: "35000", mscStep: "500", mscRegularCap: "20000",
    ecLow: "10", ecHigh: "30", ecThreshold: "15000",
    phRate: "5", phFloor: "10000", phCeiling: "100000",
    hdmfLowRate: "1", hdmfLowCeiling: "1500", hdmfRate: "2", hdmfErRate: "2", hdmfCap: "10000",
    wtax: {
      monthly: [["20833", "0", "15"], ["33333", "1875", "20"], ["66667", "8541.80", "25"], ["166667", "33541.80", "30"], ["666667", "183541.80", "35"]],
      semimonthly: [["10417", "0", "15"], ["16667", "937.50", "20"], ["33333", "4270.70", "25"], ["83333", "16770.70", "30"], ["333333", "91770.70", "35"]],
      weekly: [["4808", "0", "15"], ["7692", "432.60", "20"], ["15385", "1971.20", "25"], ["38462", "7740.45", "30"], ["153846", "42355.65", "35"]]
    }
  };

  // Where each built-in figure comes from. One entry per parameter group above.
  // `rule` names the issuance the figures were read off, `effective` is the date it took effect,
  // `checked` records what was confirmed and when, and `verified: false` marks a group whose
  // figures are attributable but whose CURRENCY could not be confirmed. The page shows all of
  // this next to the inputs: an unverified figure is flagged in the UI, not only in the README.
  var SOURCES = {
    SSS: {
      rule: "SSS Circular No. 2024-006, \"Schedule of SSS Contributions Effective January 2025\" for business employers and employees, signed 19 December 2024 under RA 11199 and Social Security Commission Resolution No. 560-s.2024",
      effective: "January 2025",
      verified: true,
      checked: "Read off the circular published on sss.gov.ph on 15 December 2026, and still the schedule SSS publishes for business employers and employees: the 15% rate, the P5,000-P35,000 salary credit, the P20,000 regular-SS ceiling and the P10/P30 EC step all come from it. No 2025 or 2026 circular replaces it.",
      link: "https://www.sss.gov.ph/sss-contribution-table/"
    },
    PhilHealth: {
      rule: "PhilHealth Advisory No. 2025-0002, issued under Section 10 of RA 11223 and PhilHealth Circular No. 2020-0005, and confirmed by PhilHealth Advisory No. 2026-0042 of 21 July 2026",
      effective: "January 2025, carried into 2026",
      verified: true,
      checked: "Both advisories read on 15 December 2026: 5.0% of monthly basic salary, floor P10,000 (premium P500), ceiling P100,000 (premium P5,000), split equally. PhilHealth issued no new premium advisory for 2026. Its own employers page still serves a 2019/2020 table at 3.00%; that table is out of date, this one is not.",
      link: "https://www.philhealth.gov.ph/advisories/2025/PA2025-0002.pdf"
    },
    "Pag-IBIG": {
      rule: "Pag-IBIG Fund Circular No. 460 of 15 January 2024, Section C, quoted verbatim in DBM Circular Letter No. 2024-2 of 1 February 2024",
      effective: "February 2024",
      verified: false,
      checked: "The rates and the P10,000 maximum fund salary are quoted word for word in the DBM circular letter, which is an official issuance, so the February 2024 figures are sound. But pagibigfund.gov.ph could not be read on 15 December 2026 (it blocks automated readers), and HDMF circular numbering has since passed 499, so whether a later circular changed them is unknown. Check these against the current circular before you remit.",
      link: "https://www.dbm.gov.ph/wp-content/uploads/Issuances/2024/Circular-Letter/CIRCULAR-LETTER-NO-2024-2-DATED-FEBRUARY-01-2024.pdf"
    },
    "Withholding tax": {
      rule: "Annex \"E\" of Revenue Regulations No. 11-2018, \"Revised Withholding Tax Table Effective January 1, 2023 and onwards\", under RA 10963 (TRAIN)",
      effective: "1 January 2023 and onwards",
      verified: true,
      checked: "Every cell of the monthly, semi-monthly and weekly tables was checked against the BIR table on 15 December 2026, and each bracket's base tax was re-derived from the bracket below it. No revenue regulation of 2024, 2025 or 2026 revises the table. The daily table is not included in this tool.",
      link: "https://bir-cdn.bir.gov.ph/local/pdf/Annex%20E%20RR%2011-2018.pdf"
    }
  };

  function cell(raw, parse) {
    var t = String(raw == null ? "" : raw).trim();
    return t === "" ? null : parse(t); // a blank rate/threshold is an error, not zero
  }

  // Text parameters -> { params (BigInt, or null when anything is wrong), errors[] }.
  function parseParams(text) {
    var p = {}, errors = [];
    PARAM_FIELDS.forEach(function (f) {
      var v = cell(text[f.key], f.kind === "rate" ? parseRate : parseMoney);
      if (v == null || (f.kind === "rate" && v > BP)) {
        errors.push(f.group + " — " + f.label + ": enter " + (f.kind === "rate" ? "a percentage from 0 to 100." : "a peso amount."));
        v = 0n;
      }
      p[f.key] = v;
    });
    if (!errors.length) {
      if (p.sssEeRate > p.sssRate) errors.push("SSS — the employee share cannot be more than the total rate.");
      if (p.mscStep === 0n) errors.push("SSS — the MSC bracket step must be more than zero.");
      if (p.mscMin > p.mscMax) errors.push("SSS — the minimum MSC cannot be above the maximum MSC.");
      if (p.phFloor > p.phCeiling) errors.push("PhilHealth — the salary floor cannot be above the ceiling.");
    }
    p.wtax = {};
    Object.keys(TABLE_LABELS).forEach(function (name) {
      var prev = -1n;
      p.wtax[name] = ((text.wtax && text.wtax[name]) || []).map(function (r, i) {
        var over = cell(r[0], parseMoney), base = cell(r[1], parseMoney), rateBp = cell(r[2], parseRate);
        if (over == null || base == null || rateBp == null || rateBp > BP || over <= prev) {
          errors.push(TABLE_LABELS[name] + " withholding table, row " + (i + 1) + ": fill all three cells, keep the rate at 100% or less and the \"over\" amounts rising.");
          over = prev + 1n; base = 0n; rateBp = 0n;
        }
        prev = over;
        return { over: over, base: base, rateBp: rateBp };
      });
    });
    return { params: errors.length ? null : p, errors: errors };
  }

  // ---------- monthly contributions ----------

  // SSS: salary credit = compensation rounded to the nearest bracket step (a half rounds up),
  // held between the minimum and maximum MSC. ee/er include the MPF part and exclude EC.
  function sss(comp, p) {
    var msc = ((comp + p.mscStep / 2n) / p.mscStep) * p.mscStep;
    if (msc < p.mscMin) msc = p.mscMin;
    if (msc > p.mscMax) msc = p.mscMax;
    var mpfMsc = msc > p.mscRegularCap ? msc - p.mscRegularCap : 0n;
    var erBp = p.sssRate - p.sssEeRate;
    return {
      msc: msc, mpfMsc: mpfMsc,
      ee: pct(msc, p.sssEeRate), er: pct(msc, erBp),
      mpfEe: pct(mpfMsc, p.sssEeRate), mpfEr: pct(mpfMsc, erBp),
      ec: msc >= p.ecThreshold ? p.ecHigh : p.ecLow
    };
  }

  // PhilHealth: rate x salary held between floor and ceiling, split in half.
  // An odd centavo goes to the employer so the employee is never over-deducted.
  function philhealth(salary, p) {
    var base = salary < p.phFloor ? p.phFloor : min(salary, p.phCeiling);
    var premium = pct(base, p.phRate), ee = premium / 2n;
    return { base: base, premium: premium, ee: ee, er: premium - ee };
  }

  // Pag-IBIG: percentage of monthly compensation, counted only up to the cap.
  function pagibig(comp, p) {
    var base = min(comp, p.hdmfCap);
    return { base: base, ee: pct(base, comp <= p.hdmfLowCeiling ? p.hdmfLowRate : p.hdmfRate), er: pct(base, p.hdmfErRate) };
  }

  // All three funds for one employee-month. A zero salary means an empty row: no contributions.
  function contributions(monthly, p) {
    var z = 0n;
    if (monthly <= 0n) {
      return { sss: { msc: z, mpfMsc: z, ee: z, er: z, mpfEe: z, mpfEr: z, ec: z }, ph: { base: z, premium: z, ee: z, er: z }, hdmf: { base: z, ee: z, er: z }, ee: z, er: z };
    }
    var s = sss(monthly, p), h = philhealth(monthly, p), g = pagibig(monthly, p);
    return { sss: s, ph: h, hdmf: g, ee: s.ee + h.ee + g.ee, er: s.er + s.ec + h.er + g.er };
  }

  // ---------- per cutoff ----------

  // Part of a monthly amount that falls in cutoff k (1-based) of n.
  // "split" spreads it evenly and puts leftover centavos in the last cutoff, so the parts always sum to the whole.
  function share(amount, n, k, timing) {
    if (timing === "first") return k === 1 ? amount : 0n;
    if (timing === "last") return k === n ? amount : 0n;
    var each = amount / BigInt(n);
    return k === n ? amount - each * BigInt(n - 1) : each;
  }

  // Basic pay for a cutoff when the user has not typed one: an even slice of the month,
  // or monthly x 12 / 52 for weekly pay.
  function autoBasic(monthly, freq, k) {
    var f = FREQ[freq];
    return f.table === "weekly" ? divRound(monthly * 12n, 52n) : share(monthly, f.cutoffs, k, "split");
  }

  // Tax on one period's taxable compensation from a parsed withholding table.
  function withholding(taxable, rows) {
    var tax = 0n;
    rows.forEach(function (r) { if (taxable >= r.over) tax = r.base + pct(taxable - r.over, r.rateBp); });
    return tax;
  }

  // One employee, one cutoff.
  // emp: { monthly, mwe, pay: [{ basic (null = auto), premium, other, b13, dm }, ...] }; cfg: { freq, timing }.
  function computeCutoff(emp, k, cfg, p) {
    var f = FREQ[cfg.freq], c = contributions(emp.monthly, p), pay = emp.pay[k - 1];
    function part(x) { return share(x, f.cutoffs, k, cfg.timing); }
    var basic = pay.basic == null ? autoBasic(emp.monthly, cfg.freq, k) : pay.basic;
    var gross = basic + pay.premium + pay.other + pay.b13 + pay.dm;
    var sssEe = part(c.sss.ee), phEe = part(c.ph.ee), hdmfEe = part(c.hdmf.ee);
    var contribEe = sssEe + phEe + hdmfEe;

    // A minimum wage earner's basic pay and overtime/holiday/night-differential/hazard pay are exempt;
    // only "other taxable pay" is taxed. Everyone else is taxed on pay less the employee contributions.
    // The contribution line never exceeds the pay it is set against, so the worksheet always adds up.
    var contribLine = min(contribEe, emp.mwe ? basic : basic + pay.premium + pay.other);
    var smw = emp.mwe ? basic - contribLine : 0n;
    var mwePremium = emp.mwe ? pay.premium : 0n;
    var nonTaxable = smw + mwePremium + pay.b13 + pay.dm + contribLine;
    var taxable = gross - nonTaxable;
    var tax = withholding(taxable, p.wtax[f.table]);

    return {
      basic: basic, gross: gross,
      sssEe: sssEe, phEe: phEe, hdmfEe: hdmfEe, contribEe: contribEe,
      contribEr: part(c.sss.er) + part(c.sss.ec) + part(c.ph.er) + part(c.hdmf.er),
      form: { total: gross, smw: smw, mwePremium: mwePremium, b13: pay.b13, dm: pay.dm, contrib: contribLine, nonTaxable: nonTaxable, taxable: taxable },
      tax: tax, net: gross - contribEe - tax
    };
  }

  // Whole month: remittance totals per fund and the 1601-C worksheet lines.
  function monthSummary(emps, cfg, p) {
    var n = FREQ[cfg.freq].cutoffs;
    var form = { total: 0n, smw: 0n, mwePremium: 0n, b13: 0n, dm: 0n, contrib: 0n, nonTaxable: 0n, taxable: 0n, notSubject: 0n, netTaxable: 0n, tax: 0n };
    var remit = { sssEe: 0n, sssEr: 0n, ec: 0n, mpf: 0n, phEe: 0n, phEr: 0n, hdmfEe: 0n, hdmfEr: 0n, ee: 0n, er: 0n };
    var perEmployee = emps.map(function (e) {
      var c = contributions(e.monthly, p), tax = 0n, taxable = 0n, net = 0n, gross = 0n;
      for (var k = 1; k <= n; k++) {
        var r = computeCutoff(e, k, cfg, p);
        ["total", "smw", "mwePremium", "b13", "dm", "contrib", "nonTaxable", "taxable"].forEach(function (key) { form[key] += r.form[key]; });
        tax += r.tax; taxable += r.form.taxable; net += r.net; gross += r.gross;
      }
      // Taxable pay of non-MWE employees on which the table withheld nothing all month.
      if (!e.mwe && tax === 0n) form.notSubject += taxable;
      form.tax += tax;
      remit.sssEe += c.sss.ee; remit.sssEr += c.sss.er; remit.ec += c.sss.ec; remit.mpf += c.sss.mpfEe + c.sss.mpfEr;
      remit.phEe += c.ph.ee; remit.phEr += c.ph.er; remit.hdmfEe += c.hdmf.ee; remit.hdmfEr += c.hdmf.er;
      remit.ee += c.ee; remit.er += c.er;
      return { c: c, gross: gross, taxable: taxable, tax: tax, net: net };
    });
    form.netTaxable = form.taxable - form.notSubject;
    return { form: form, remit: remit, perEmployee: perEmployee };
  }

  // ---------- CSV ----------

  // Rows of cells -> CSV text. Text starting with = + - @ gets a leading apostrophe so a
  // spreadsheet does not run an employee name as a formula.
  function csv(rows) {
    return rows.map(function (r) {
      return r.map(function (v) {
        var s = String(v == null ? "" : v);
        if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = "'" + s;
        return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
      }).join(",");
    }).join("\n") + "\n";
  }

  var api = {
    parseMoney: parseMoney, parseRate: parseRate, divRound: divRound, formatPHP: formatPHP,
    FREQ: FREQ, TABLE_LABELS: TABLE_LABELS, PARAM_FIELDS: PARAM_FIELDS, DEFAULT_PARAM_TEXT: DEFAULT_PARAM_TEXT, SOURCES: SOURCES, parseParams: parseParams,
    sss: sss, philhealth: philhealth, pagibig: pagibig, contributions: contributions,
    share: share, autoBasic: autoBasic, withholding: withholding, computeCutoff: computeCutoff, monthSummary: monthSummary, csv: csv
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.PHPayroll = api;
})(this);
