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

| Rule | What the tool takes from it (built-in default) |
|------|-----------------------------------------------|
| Republic Act No. 11199 (Social Security Act of 2018) and the SSS contribution schedule in force from January 2025 | 15% of the monthly salary credit (10% employer, 5% employee); MSC from ₱5,000 to ₱35,000 in ₱500 steps; MSC above ₱20,000 goes to the Mandatory Provident Fund; employer EC of ₱10, or ₱30 from an MSC of ₱15,000 |
| Republic Act No. 11223 (Universal Health Care Act) | PhilHealth premium of 5% of monthly basic salary, salary floor ₱10,000 and ceiling ₱100,000, shared equally |
| Republic Act No. 9679 (Home Development Mutual Fund Law of 2009) | Pag-IBIG: employee 2% (1% at ₱1,500 a month or less), employer 2%, on compensation up to ₱10,000 (the maximum in force from February 2024) |
| Republic Act No. 10963 (TRAIN Law) and Revenue Regulations No. 11-2018 | Withholding tax table effective 1 January 2023, for monthly, semi-monthly and weekly pay; exemption of minimum wage earners |
| BIR Form No. 1601-C (Monthly Remittance Return of Income Taxes Withheld on Compensation) | The compensation computation lines of the month-end worksheet |

All of these figures are defaults, not constants. Agencies revise them. **Check current rules**
and edit the panel before relying on a result.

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
graduated tax schedule, and that the 1601-C lines reconcile.

## Scope and accuracy

What it does **not** do, and the calls made while building it:

- **Rates may be out of date.** The defaults are the schedules named above. The tool cannot know
  about a later circular. Check and edit them.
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
- **Not covered:** household workers, self-employed and voluntary members, overseas workers,
  GSIS, union dues, loans, optional higher Pag-IBIG savings, filing, deadlines and penalties.

This is a working aid, not tax or legal advice. Confirm with the current SSS, PhilHealth,
Pag-IBIG and BIR issuances or your accountant before remitting.

MIT licensed.
