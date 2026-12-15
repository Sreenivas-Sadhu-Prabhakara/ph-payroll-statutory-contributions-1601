# PH payroll statutory contributions + 1601-C calculator

A free, single-page payroll calculator for small employers in the **Philippines**. Enter each
employee's monthly salary and status and it works out the **SSS, PhilHealth and Pag-IBIG**
shares for employee and employer, the **withholding tax on compensation** for the cutoff you
are paying, the net pay, and a month-end worksheet for **BIR Form 1601-C**.

Live tool: <https://sreenivas-sadhu-prabhakara.github.io/ph-payroll-statutory-contributions-1601/>

Part of **Open MSME**, a family of open-source tools for micro and small businesses in India
and the Philippines: <https://sreenivas-sadhu-prabhakara.github.io/openmsme/>

## What it does

- **Contributions per employee, per month.** SSS (regular SS, Mandatory Provident Fund and the
  employer's EC), PhilHealth and Pag-IBIG, each split into employee and employer share.
- **Per cutoff.** Monthly, semi-monthly or weekly pay (4 or 5 paydays). Choose whether
  contributions are deducted evenly across paydays, all on the first, or all on the last.
  Leftover centavos land in the last cutoff, so the parts always add up to the monthly amount.
- **Withholding tax** from the BIR table for the pay period, on pay less the employee
  contributions deducted that payday.
- **Minimum wage earners.** Basic pay and overtime, holiday, night-differential and hazard pay
  are exempt; only "other taxable pay" is taxed.
- **Month-end.** Totals to remit to each agency, and the 1601-C compensation lines summed over
  every cutoff: total compensation, each non-taxable line, taxable compensation, and tax withheld.
- **Every rate is editable.** The contribution rates, floors, ceilings and the withholding table
  sit in a "Rates and tables" panel. Change one and all results update.
- CSV download of the cutoff, print to PDF, light and dark theme. Data is saved in the browser's
  local storage only. The page makes no network calls.

## Who it's for

Micro and small employers who run payroll by hand or in a spreadsheet, and bookkeepers who want
a second check on a payslip or a 1601-C figure.

## The named rules it implements

| Rule and issuance | Effective | What the tool takes from it (built-in default) | Checked |
|---|---|---|---|
| Republic Act No. 11199 (Social Security Act of 2018) and **SSS Circular No. 2024-006** of 19 December 2024, under Social Security Commission Resolution No. 560-s.2024 ([table](https://www.sss.gov.ph/sss-contribution-table/)) | January 2025 | 15% of the monthly salary credit (10% employer, 5% employee); MSC from ₱5,000 to ₱35,000 in ₱500 steps, which is 61 brackets; MSC above ₱20,000 goes to the Mandatory Provident Fund; employer EC of ₱10, or ₱30 from an MSC of ₱15,000 | Read off the circular 15 Dec 2026; still the schedule SSS publishes for business employers and employees, and no 2025 or 2026 circular replaces it |
| Republic Act No. 11223 (Universal Health Care Act) and **PhilHealth Advisory No. 2025-0002** ([PDF](https://www.philhealth.gov.ph/advisories/2025/PA2025-0002.pdf)), confirmed by **Advisory No. 2026-0042** of 21 July 2026 ([PDF](https://www.philhealth.gov.ph/advisories/2026/PA2026-0042.pdf)) | January 2025, carried into 2026 | Premium of 5.0% of monthly basic salary, floor ₱10,000 (premium ₱500) and ceiling ₱100,000 (premium ₱5,000), shared equally | Both advisories read 15 Dec 2026; no CY2026 premium advisory was issued. PhilHealth's own employers page still serves a 2019/2020 table at 3.00% — that one is stale |
| Republic Act No. 9679 (Home Development Mutual Fund Law of 2009) and **Pag-IBIG Fund Circular No. 460** of 15 January 2024, Section C — **currency not confirmed** | February 2024 | Employee 2% (1% at ₱1,500 a month or less), employer 2%, on a fund salary capped at ₱10,000, so at most ₱200 each | Quoted verbatim in [DBM Circular Letter No. 2024-2](https://www.dbm.gov.ph/wp-content/uploads/Issuances/2024/Circular-Letter/CIRCULAR-LETTER-NO-2024-2-DATED-FEBRUARY-01-2024.pdf) of 1 Feb 2024. pagibigfund.gov.ph blocks automated readers, so Circular 460 itself could not be read and a later HDMF circular may have changed this. **Flagged as unverified in the tool.** |
| Republic Act No. 10963 (TRAIN Law) and Annex "E" of **Revenue Regulations No. 11-2018** ([PDF](https://bir-cdn.bir.gov.ph/local/pdf/Annex%20E%20RR%2011-2018.pdf)) | 1 January 2023 and onwards | Withholding tax table for monthly, semi-monthly and weekly pay; exemption of minimum wage earners | Every cell checked against the BIR table 15 Dec 2026 and each bracket re-derived from the one below; no 2024-2026 revenue regulation revises it. The daily table is not included |
| BIR Form No. 1601-C (Monthly Remittance Return of Income Taxes Withheld on Compensation) | — | The compensation computation lines of the month-end worksheet | Wording only; line numbers are not printed |

Every figure above lives in one place, `SOURCES` and `DEFAULT_PARAM_TEXT` in `assets/payroll.js`,
and each is editable in the page's **Rates and tables** panel, which shows the issuance, its
effective date and this verification note beside the inputs. They are defaults, not constants.
Agencies revise them: **verify against the current circular** and edit the panel before relying
on a result. The Pag-IBIG figures are marked unverified in the tool itself, not only here.

## Install and run

It is a static page: no build step, no dependencies.

```sh
git clone https://github.com/Sreenivas-Sadhu-Prabhakara/ph-payroll-statutory-contributions-1601
cd ph-payroll-statutory-contributions-1601
python3 -m http.server 8137      # then open http://localhost:8137/
```

Run the tests (Node 20 or later, no packages to install):

```sh
node --test
```

The arithmetic lives in `assets/payroll.js` as pure functions on BigInt centavos, with no
floating-point money. `assets/app.js` is only the page wiring. The tests check the SSS brackets,
the PhilHealth and Pag-IBIG limits, each withholding table against itself and against the annual
graduated tax schedule, that the SSS defaults reproduce the rows published in Circular 2024-006
(first row, EC step, MPF threshold and last row), that every rate group names a real issuance with
an effective date, and that the 1601-C lines reconcile.

## Scope and accuracy

What it does **not** do, and the calls made while building it:

- **Rates may be out of date.** The defaults are the issuances named above, each read off the
  issuance itself on 15 December 2026. The tool makes no network calls, so it cannot know about a
  later circular. Check and edit them.
- **Pag-IBIG currency is unconfirmed.** The rates and the ₱10,000 maximum fund salary are
  attributable to Circular No. 460 through the DBM circular letter that quotes it, but nobody has
  confirmed that no later HDMF circular supersedes it. The tool flags this next to the inputs.
- **De minimis ceilings are not held.** Revenue Regulations No. 29-2025 raised several of them;
  the tool holds none and takes your non-taxable entries as given.
- **One salary figure drives all three funds.** SSS and Pag-IBIG are legally based on actual
  monthly compensation and PhilHealth on basic salary. If regular overtime or allowances push an
  employee into a different SSS bracket, enter that monthly figure as the salary.
- **No year-end annualisation.** The table method can over- or under-withhold over a year; the
  December true-up is not computed.
- **You decide what is non-taxable.** The tool does not track the ₱90,000 ceiling on 13th month
  pay and other benefits, check de minimis limits, or decide who is a minimum wage earner.
- **Minimum wage earner presentation.** Contributions are shown on the contributions line and
  the statutory-minimum-wage line is shown net of them, so the worksheet adds up without
  counting the same pesos twice.
- **"Not subject to withholding" is an estimate.** It is the taxable pay of non-minimum-wage
  employees on whom the table withheld nothing all month. Confirm it against each employee's
  expected annual pay.
- **Line numbers are not printed.** The worksheet uses the form's wording; match the lines to
  the item numbers on the form version you file. Adjustments, penalties and the "other
  non-taxable compensation" line are yours to add.
- **Odd centavo.** When a PhilHealth premium does not halve evenly, the employer carries the
  extra centavo.
- **Weekly pay.** Automatic weekly basic pay is monthly salary × 12 ÷ 52; type the actual pay
  to override. The BIR daily table is not included.
- **Not covered:** household workers (a kasambahay is on SSS Circular No. 2024-007, not 2024-006:
  the salary credit starts at ₱1,000 and the household employer pays the whole contribution below
  ₱5,000 a month), self-employed and voluntary members, overseas workers,
  GSIS, union dues, loans, optional higher Pag-IBIG savings, filing, deadlines and penalties.

This is a working aid, not tax or legal advice. Confirm with the current SSS, PhilHealth,
Pag-IBIG and BIR issuances or your accountant before remitting.

MIT licensed.
