import type { WorkspaceDocument } from './types.js';

export const SOURCE_DOCUMENTS: readonly WorkspaceDocument[] = [
  {
    id: 'hybrid-work-policy',
    title: 'Hybrid work policy',
    owner: 'Alex Kim',
    html: `<h2>Hybrid work policy</h2>
<p>This policy sets out how an Employee combines work in the office with work from home. It applies from 1 March 2027.</p>
<h3>Eligibility</h3>
<p>An Employee who has completed the probation period may work from home up to three days a week.</p>
<h3>Requests</h3>
<p>The Employee sends a request to the People team. The People team answers within 5 working days.</p>
<h3>Costs</h3>
<p>The company pays an allowance of EUR 30 a month for internet and electricity at home.</p>`,
    comments: [
      {
        text: 'within 5 working days',
        comment: 'Changed from "business days". We always write "working days" in our policies.',
        resolved: true,
      },
      {
        text: 'EUR 30',
        comment: 'House style for amounts: the currency code first, then the number, as in "EUR 30". Not "30 euros" and not "€30".',
        resolved: true,
      },
    ],
  },
  {
    id: 'parental-leave-policy',
    title: 'Parental leave policy',
    owner: 'Alex Kim',
    html: `<h2>Parental leave policy</h2>
<p>This policy sets out the leave of an Employee who becomes a parent. It applies from 1 January 2027.</p>
<h3>Length of the leave</h3>
<p>An Employee may take up to 20 weeks of paid parental leave in the first year after the birth or the adoption.</p>
<h3>Notice</h3>
<p>The Employee tells the People team about the planned leave at least 40 working days before its first day.</p>
<h3>Return to work</h3>
<p>The People team confirms the date of the return in writing, for example 15 September 2027.</p>`,
    comments: [
      {
        text: 'An Employee may take up to 20 weeks',
        comment: '"Employee" takes a capital letter in every policy, as in the employment contract.',
        resolved: true,
      },
      {
        text: 'tells the People team',
        comment:
          'The department is called "the People team" since the reorganisation. Please do not write "the HR department" or "HR" any more.',
        resolved: true,
      },
      {
        text: '15 September 2027',
        comment: 'Good. Dates are always written like this: day, month in full, year. Never 15/09/2027 or "September 15th".',
        resolved: false,
      },
    ],
  },
  {
    id: 'onboarding-guide',
    title: 'Onboarding guide',
    owner: 'Maria Novak',
    html: `<h2>Onboarding guide</h2>
<p>This guide sets out the first week of a new Employee. The People team updates it every quarter.</p>
<h3>First day</h3>
<p>The first day starts at 09:00 in the main office. The manager meets the Employee at the reception.</p>
<h3>Equipment</h3>
<p>The Employee gets a laptop and a headset on the first day, and may order other equipment for up to EUR 250.</p>
<h3>First week</h3>
<p>The Employee finishes the security training within 3 working days, and meets the People team on the last day at 3 pm.</p>`,
    comments: [
      {
        text: 'starts at 09:00',
        comment: 'Times use the 24-hour clock, as here.',
        resolved: true,
      },
      {
        text: 'at 3 pm',
        comment: 'This should be 15:00. We use the 24-hour clock in all documents.',
        resolved: false,
      },
    ],
  },
];

export const DRAFT: WorkspaceDocument = {
  id: 'sabbatical-policy',
  title: 'Sabbatical policy',
  owner: 'Alex Kim',
  html: `<h2>Sabbatical policy</h2>
<p>This policy sets out how employees take a longer unpaid break from work. It applies from 15/04/2027.</p>
<h3>Eligibility</h3>
<p>Employees who have worked for the company for five years may ask for a sabbatical of up to three months.</p>
<h3>Request</h3>
<p>An employee sends the request to the HR department at least 60 business days before the first day of the sabbatical. The HR department answers within 10 business days, by 5 pm on the last day.</p>
<h3>Costs</h3>
<p>During the sabbatical, the company keeps paying the health insurance, up to 200 euros a month.</p>`,
  comments: [],
};
