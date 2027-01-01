import { boss, coverCost, laid, mail, post, refuse, rentNow } from './core';
import type { GameState } from './types';

export const LOANS = [5000, 10000, 15000, 20000];
export const LOAN_MONTHS = 36;
export const loanRate = (g: GameState) => (laid(g) ? 0.219 : boss(g) ? 0.169 : g.job.id === 'student' ? 0.179 : g.cash < 0 ? 0.159 : 0.124);
export const loanPayment = (amt: number, apr: number, months = LOAN_MONTHS) => {
  const r = apr / 12;
  return Math.ceil((amt * r) / (1 - (1 + r) ** -months));
};
/** The bank looks at what is left each month, not at your lap times. */
export function loanBlock(g: GameState, amt: number): string | undefined {
  if (g.loan) return 'One at a time. Pay this one off first';
  if (g.cash < -3000) return 'They saw the credit card balance';
  return loanPayment(amt, loanRate(g)) > (g.job.takeHome - g.job.living - rentNow(g)) * 0.4
    ? 'The payment is too much of what you have left each month'
    : undefined;
}
export function takeLoan(g: GameState, amt: number) {
  if (!LOANS.includes(amt)) refuse('They do not lend that amount.');
  const no = loanBlock(g, amt);
  if (no) refuse(`${no}.`);
  const rate = loanRate(g);
  g.loan = { left: amt, rate, monthly: loanPayment(amt, rate) };
  post(g, 'Loan', amt, `Personal loan at ${(rate * 100).toFixed(1)}%`);
  mail(
    g,
    'The bank',
    'Your loan is funded',
    `$${amt.toLocaleString()} over ${LOAN_MONTHS} months, $${g.loan.monthly} a month. Under "purpose" you wrote "home improvement". The garage is part of the home.`,
  );
}
/** Truck payments and the rig's own insurance. */
export function payRig(g: GameState) {
  if (g.cover && g.rig) post(g, 'Towing', -coverCost(g), 'Insurance for the rig and what is on it');
  const l = g.lien;
  if (!l) return;
  const interest = Math.round((l.left * l.rate) / 12),
    due = Math.min(l.monthly, l.left + interest);
  post(g, 'Interest', -interest, 'Truck loan interest');
  post(g, 'Loan', -(due - interest), 'Truck payment');
  l.left -= due - interest;
  if (l.left <= 0) {
    delete g.lien;
    mail(g, 'The dealer', 'The truck is yours', 'The title came in the mail. It is worth about what you paid in interest.', 'good');
  }
}
export function payLoan(g: GameState) {
  const l = g.loan;
  if (!l) return;
  const interest = Math.round((l.left * l.rate) / 12),
    due = Math.min(l.monthly, l.left + interest);
  post(g, 'Interest', -interest, 'Loan interest');
  post(g, 'Loan', -(due - interest), 'Loan payment');
  l.left -= due - interest;
  if (l.left <= 0) {
    delete g.loan;
    mail(g, 'The bank', 'Paid in full', 'Your loan is paid off. We have some exciting offers.', 'good');
  }
}
export function clearLoan(g: GameState) {
  const l = g.loan ?? refuse('You have no loan.');
  if (g.cash < l.left) refuse('You do not have that much saved.');
  post(g, 'Loan', -l.left, 'Loan paid off early');
  delete g.loan;
}
