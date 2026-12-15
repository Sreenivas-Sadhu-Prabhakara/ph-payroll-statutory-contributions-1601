/* PH payroll calculator — DOM wiring. All arithmetic lives in payroll.js. No network. */
(function () {
  "use strict";
  var P = window.PHPayroll;
  var KEY = "omsme-ph-payroll-v1";
  var MAXC = 5; // most paydays a month can have (weekly)
  var PAY = [
    { k: "basic", label: "Basic pay this cutoff" },
    { k: "premium", label: "Overtime, holiday, night-differential, hazard pay" },
    { k: "other", label: "Other taxable pay" },
    { k: "b13", label: "13th month and other benefits, non-taxable part" },
    { k: "dm", label: "De minimis benefits, non-taxable" }
  ];
  var $ = function (id) { return document.getElementById(id); };
  var fmt = P.formatPHP;

  // Element builder: user text only ever goes in through textContent or .value.
  function h(tag, attrs, kids) {
    var n = document.createElement(tag), k;
    for (k in attrs || {}) {
      if (k === "text") n.textContent = attrs[k];
      else if (k === "value") n.value = attrs[k];
      else if (k === "checked") n.checked = !!attrs[k];
      else if (attrs[k] != null) n.setAttribute(k, attrs[k]);
    }
    (kids || []).forEach(function (c) { n.appendChild(c); });
    return n;
  }
  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); return node; }

  // ---------- persisted state (everything as the text the user typed) ----------

  function blankPays() { var a = []; for (var i = 0; i < MAXC; i++) a.push({ basic: "", premium: "", other: "", b13: "", dm: "" }); return a; }
  function blankEmp() { return { name: "", monthly: "", mwe: false, pay: blankPays() }; }
  function defaultRates() { return JSON.parse(JSON.stringify(P.DEFAULT_PARAM_TEXT)); }
  function defaults() {
    var d = new Date();
    return { month: d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0"), freq: "semimonthly", timing: "split", cutoff: 1, params: defaultRates(), employees: [blankEmp()] };
  }
  var S;
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* storage full or blocked: page still works */ } }
  function cutoffs() { return P.FREQ[S.freq].cutoffs; }
  function who(i) { return S.employees[i].name.trim() || "Employee " + (i + 1); }
  function cutoffName() { return cutoffs() === 1 ? "the month" : "cutoff " + S.cutoff + " of " + cutoffs(); }

  // ---------- inputs ----------

  function buildRun() {
    clear($("freq"));
    Object.keys(P.FREQ).forEach(function (k) { $("freq").appendChild(h("option", { value: k, text: P.FREQ[k].label })); });
    $("freq").value = S.freq;
    $("timing").value = S.timing;
    $("month").value = S.month;
  }
  function buildCutoffs() {
    var box = clear($("cutoffs"));
    for (var k = 1; k <= cutoffs(); k++) {
      box.appendChild(h("button", { type: "button", "data-cutoff": k, "aria-pressed": String(k === S.cutoff), text: cutoffs() === 1 ? "Whole month" : "Cutoff " + k }));
    }
  }
  function field(label, input) {
    return h("div", { class: "field" }, [h("label", { for: input.id, text: label }), input]);
  }
  function moneyInput(id, i, key, value, isPay) {
    return h("input", { type: "text", inputmode: "decimal", autocomplete: "off", id: id, "data-i": i, "data-k": key, "data-pay": isPay ? "1" : null, value: value });
  }
  function buildEmps() {
    var box = clear($("emps"));
    S.employees.forEach(function (e, i) {
      var pay = e.pay[S.cutoff - 1];
      var mwe = h("input", { type: "checkbox", id: "e" + i + "-mwe", "data-i": i, "data-k": "mwe", checked: e.mwe });
      box.appendChild(h("fieldset", { class: "emp" }, [
        h("legend", { text: "Employee " + (i + 1) }),
        h("div", { class: "rowemp" }, [
          field("Name", h("input", { type: "text", id: "e" + i + "-name", maxlength: "80", autocomplete: "off", "data-i": i, "data-k": "name", value: e.name })),
          field("Monthly salary ₱", moneyInput("e" + i + "-monthly", i, "monthly", e.monthly)),
          h("label", { class: "check" }, [mwe, h("span", { text: "Minimum wage earner" })]),
          h("button", { type: "button", class: "btn ghost danger", "data-rm": i, "aria-label": "Remove employee " + (i + 1), text: "Remove" })
        ]),
        h("div", { class: "row5" }, PAY.map(function (f) {
          return field(f.label + " ₱", moneyInput("e" + i + "-" + f.k, i, f.k, pay[f.k], true));
        }))
      ]));
    });
    $("emps").querySelectorAll("input[inputmode=decimal]").forEach(mark);
  }
  function mark(inp) {
    if (P.parseMoney(inp.value) == null) inp.setAttribute("aria-invalid", "true"); else inp.removeAttribute("aria-invalid");
  }

  // The issuance a group of figures was read off, shown next to the inputs. A group whose
  // currency could not be confirmed is flagged here, not just in the README.
  function sourceNote(key) {
    var s = P.SOURCES[key];
    if (!s) return null;
    var kids = [h("strong", { text: s.verified ? "Source: " : "Not confirmed as current — verify against the current circular. Source: " }),
      h("span", { text: s.rule + ". Effective " + s.effective + ". " + s.checked + " " })];
    if (s.link) kids.push(h("a", { href: s.link, rel: "noopener noreferrer", text: "Read the issuance" }));
    return h("p", { class: "cite" + (s.verified ? "" : " unver") }, kids);
  }

  function buildRates() {
    var box = clear($("rates")), grid, group;
    P.PARAM_FIELDS.forEach(function (f) {
      if (f.group !== group) {
        group = f.group;
        box.appendChild(h("h3", { text: group }));
        var note = sourceNote(group);
        if (note) box.appendChild(note);
        grid = box.appendChild(h("div", { class: "rategrid" }));
      }
      grid.appendChild(field(f.label + (f.kind === "rate" ? " %" : " ₱"),
        h("input", { type: "text", inputmode: "decimal", autocomplete: "off", id: "r-" + f.key, "data-param": f.key, value: S.params[f.key] })));
    });
  }
  function buildWtax() {
    var name = P.FREQ[S.freq].table, heads = ["taxable pay over", "tax on that amount", "percent of the excess"];
    $("wtax-name").textContent = P.TABLE_LABELS[name].toLowerCase() + " pay";
    var cite = clear($("wtax-cite")), note = sourceNote("Withholding tax");
    if (note) cite.appendChild(note);
    var tb = clear($("wtax").tBodies[0]);
    S.params.wtax[name].forEach(function (row, r) {
      tb.appendChild(h("tr", null, row.map(function (v, c) {
        return h("td", null, [h("input", { type: "text", inputmode: "decimal", autocomplete: "off", "data-w": r + "," + c, "aria-label": "Row " + (r + 1) + ", " + heads[c], value: v })]);
      })));
    });
  }
  function buildAll() { buildRun(); buildCutoffs(); buildEmps(); buildRates(); buildWtax(); render(); }

  // ---------- outputs ----------

  // Typed text -> BigInt employees; a bad amount counts as zero and is tallied in `bad`.
  function parsedEmps(bad) {
    function money(t) { var v = P.parseMoney(t); if (v == null) { bad.n++; return 0n; } return v; }
    return S.employees.map(function (e) {
      return {
        mwe: !!e.mwe, monthly: money(e.monthly),
        pay: e.pay.map(function (x) {
          return { basic: x.basic.trim() === "" ? null : money(x.basic), premium: money(x.premium), other: money(x.other), b13: money(x.b13), dm: money(x.dm) };
        })
      };
    });
  }
  function tr(cells, cls) {
    return h("tr", { class: cls || null }, cells.map(function (c, i) {
      return h("td", { class: i ? "num" : null, text: typeof c === "bigint" ? fmt(c) : c });
    }));
  }
  function fill(table, rows, foot) {
    var tb = clear(table.tBodies[0]);
    rows.forEach(function (r) { tb.appendChild(r); });
    if (table.tFoot) { clear(table.tFoot); if (foot) table.tFoot.appendChild(foot); }
  }
  function sum(rows, get) { return rows.reduce(function (s, r) { return s + get(r); }, 0n); }

  var last = null; // latest good computation, reused by the CSV export

  function render() {
    save();
    $("cutoff-name").textContent = cutoffName();
    $("reg-title").textContent = cutoffName() + (S.month.trim() ? ", " + S.month.trim() : "");

    var pp = P.parseParams(S.params);
    $("rates-err").hidden = $("paused").hidden = !pp.errors.length;
    clear($("rates-err"));
    if (pp.errors.length) {
      $("rates-err").appendChild(h("ul", null, pp.errors.map(function (e) { return h("li", { text: e }); })));
      last = null;
      $("net-main").textContent = $("net-sub").textContent = "—";
      ["register", "monthly", "remit", "form"].forEach(function (id) { fill($(id), []); });
      return;
    }

    var bad = { n: 0 }, emps = parsedEmps(bad), cfg = { freq: S.freq, timing: S.timing };
    var rows = emps.map(function (e) { return P.computeCutoff(e, S.cutoff, cfg, pp.params); });
    var m = P.monthSummary(emps, cfg, pp.params);
    last = { rows: rows };

    // automatic basic pay shows as the placeholder of an empty box
    emps.forEach(function (e, i) {
      var box = $("e" + i + "-basic");
      if (box) box.placeholder = "auto " + fmt(P.autoBasic(e.monthly, S.freq, S.cutoff), true);
    });
    var shortPay = rows.filter(function (r) { return r.net < 0n; }).length;
    $("msg").textContent = (bad.n ? bad.n + " box" + (bad.n > 1 ? "es are" : " is") + " not a valid amount and counted as zero. Use digits only, like 15000 or 15,000.50. " : "") +
      (shortPay ? "Net pay is negative for " + shortPay + " employee" + (shortPay > 1 ? "s" : "") + ": the deductions are more than the pay entered for this cutoff." : "");
    $("msg").className = "fine" + (bad.n || shortPay ? " bad" : "");

    var net = sum(rows, function (r) { return r.net; }), tax = sum(rows, function (r) { return r.tax; });
    $("net-main").textContent = fmt(net);
    $("net-sub").textContent = "Withholding tax this cutoff " + fmt(tax) + " · employer's own contributions this month " + fmt(m.remit.er);

    fill($("register"), rows.map(function (r, i) {
      return tr([who(i), r.gross, r.sssEe, r.phEe, r.hdmfEe, r.form.taxable, r.tax, r.net]);
    }), tr(["Total", sum(rows, function (r) { return r.gross; }), sum(rows, function (r) { return r.sssEe; }), sum(rows, function (r) { return r.phEe; }),
      sum(rows, function (r) { return r.hdmfEe; }), sum(rows, function (r) { return r.form.taxable; }), tax, net]));

    var R = m.remit;
    fill($("monthly"), m.perEmployee.map(function (e, i) {
      var c = e.c;
      return tr([who(i), c.sss.msc, c.sss.ee, c.sss.er, c.sss.ec, c.ph.ee, c.ph.er, c.hdmf.ee, c.hdmf.er]);
    }), tr(["Total", "", R.sssEe, R.sssEr, R.ec, R.phEe, R.phEr, R.hdmfEe, R.hdmfEr]));

    fill($("remit"), [
      tr(["SSS — employee + employer + EC", R.sssEe + R.sssEr + R.ec]),
      tr(["of which Mandatory Provident Fund (MPF)", R.mpf], "sub"),
      tr(["PhilHealth — employee + employer", R.phEe + R.phEr]),
      tr(["Pag-IBIG — employee + employer", R.hdmfEe + R.hdmfEr]),
      tr(["BIR — tax withheld on compensation (Form 1601-C)", m.form.tax]),
      tr(["Deducted from employees this month (contributions + tax)", R.ee + m.form.tax], "sub"),
      tr(["Employer's own share this month", R.er], "sub"),
      tr(["Total to remit for the month", R.ee + R.er + m.form.tax], "total")
    ]);

    var F = m.form;
    fill($("form"), [
      tr(["Total amount of compensation", F.total]),
      tr(["Less: statutory minimum wage of minimum wage earners (MWEs)", F.smw]),
      tr(["Less: holiday, overtime, night shift differential and hazard pay of MWEs", F.mwePremium]),
      tr(["Less: 13th month pay and other benefits", F.b13]),
      tr(["Less: de minimis benefits", F.dm]),
      tr(["Less: SSS, PhilHealth and Pag-IBIG contributions, employee share", F.contrib]),
      tr(["Total non-taxable compensation", F.nonTaxable], "sub"),
      tr(["Total taxable compensation", F.taxable], "sub"),
      tr(["Less: taxable compensation not subject to withholding tax", F.notSubject]),
      tr(["Net taxable compensation", F.netTaxable], "sub"),
      tr(["Total taxes withheld", F.tax], "total")
    ]);
  }

  // ---------- events ----------

  $("freq").addEventListener("change", function () {
    S.freq = $("freq").value;
    if (S.cutoff > cutoffs()) S.cutoff = 1;
    buildCutoffs(); buildEmps(); buildWtax(); render();
  });
  $("timing").addEventListener("change", function () { S.timing = $("timing").value; render(); });
  $("month").addEventListener("input", function () { S.month = $("month").value; render(); });
  $("cutoffs").addEventListener("click", function (ev) {
    var k = ev.target.getAttribute("data-cutoff");
    if (!k) return;
    S.cutoff = +k;
    buildCutoffs(); buildEmps(); render();
    $("cutoffs").querySelector("[aria-pressed=true]").focus();
  });

  $("emps").addEventListener("input", function (ev) {
    var t = ev.target, i = t.getAttribute("data-i"), k = t.getAttribute("data-k");
    if (i == null) return;
    var e = S.employees[+i];
    if (k === "mwe") e.mwe = t.checked;
    else if (t.getAttribute("data-pay")) e.pay[S.cutoff - 1][k] = t.value;
    else e[k] = t.value;
    if (t.inputMode === "decimal") mark(t);
    render();
  });
  $("emps").addEventListener("click", function (ev) {
    var i = ev.target.getAttribute("data-rm");
    if (i == null) return;
    if ((S.employees[+i].name || S.employees[+i].monthly) && !confirm("Remove " + who(+i) + " and their pay entries?")) return;
    S.employees.splice(+i, 1);
    if (!S.employees.length) S.employees.push(blankEmp());
    buildEmps(); render();
  });
  $("add").addEventListener("click", function () {
    S.employees.push(blankEmp());
    buildEmps(); render();
    $("e" + (S.employees.length - 1) + "-name").focus();
  });
  $("example").addEventListener("click", function () {
    var used = S.employees.some(function (e) { return e.name || e.monthly; });
    if (used && !confirm("Replace the current staff list with four made-up example employees?")) return;
    var ex = [["Ana (cashier)", "18000", false, {}], ["Ben (supervisor)", "30000", false, { premium: "1500" }],
      ["Carla (manager)", "65000", false, {}], ["Dino (helper)", "17000", true, { premium: "800" }]];
    S.employees = ex.map(function (x) {
      var e = blankEmp();
      e.name = x[0]; e.monthly = x[1]; e.mwe = x[2];
      Object.keys(x[3]).forEach(function (k) { e.pay[0][k] = x[3][k]; });
      return e;
    });
    buildEmps(); render();
  });

  $("rates").addEventListener("input", function (ev) {
    var k = ev.target.getAttribute("data-param");
    if (k) { S.params[k] = ev.target.value; render(); }
  });
  $("wtax").addEventListener("input", function (ev) {
    var w = ev.target.getAttribute("data-w");
    if (!w) return;
    w = w.split(",");
    S.params.wtax[P.FREQ[S.freq].table][+w[0]][+w[1]] = ev.target.value;
    render();
  });
  $("rates-reset").addEventListener("click", function () {
    if (!confirm("Put every rate and table back to the built-in figures?")) return;
    S.params = defaultRates();
    buildRates(); buildWtax(); render();
  });

  $("newmonth").addEventListener("click", function () {
    if (!confirm("Clear the pay entries for every cutoff? Names, monthly salaries and rates stay.")) return;
    S.employees.forEach(function (e) { e.pay = blankPays(); });
    S.cutoff = 1;
    buildCutoffs(); buildEmps(); render();
  });
  $("clear").addEventListener("click", function () {
    if (!confirm("Delete all staff, pay entries and edited rates from this browser?")) return;
    S = defaults();
    buildAll();
  });

  $("print").addEventListener("click", function () { window.print(); });
  $("csv").addEventListener("click", function () {
    if (!last) return;
    var plain = function (c) { return fmt(c, true); };
    var rows = [["Employee", "Minimum wage earner", "Basic pay", "Gross pay", "SSS", "PhilHealth", "Pag-IBIG", "Taxable pay", "Withholding tax", "Net pay"]].concat(
      last.rows.map(function (r, i) {
        return [who(i), S.employees[i].mwe ? "yes" : "no", plain(r.basic), plain(r.gross), plain(r.sssEe), plain(r.phEe), plain(r.hdmfEe), plain(r.form.taxable), plain(r.tax), plain(r.net)];
      }));
    var a = h("a", { download: "payroll-" + (S.month.trim().replace(/[^\w-]+/g, "-") || "month") + "-cutoff-" + S.cutoff + ".csv" });
    a.href = URL.createObjectURL(new Blob([P.csv(rows)], { type: "text/csv" }));
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  });

  // ---------- start ----------

  // Saved state from an older or damaged copy must not break the page: fall back to a clean start.
  try {
    S = JSON.parse(localStorage.getItem(KEY));
    if (!S || !P.FREQ[S.freq]) throw new Error("no saved state");
    buildAll();
  } catch (e) {
    S = defaults();
    buildAll();
  }
})();
