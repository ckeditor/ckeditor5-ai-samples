import type { PolicyDocument } from './types.js';

// The policies of the example, as they are before the regulation changes. The backend creates them in Cloud Services
// when it starts and before each run of the job, so each run begins from the same text.
export const DOCUMENTS: readonly PolicyDocument[] = [
  {
    id: 'hybrid-work-policy',
    title: 'Hybrid work policy',
    owner: 'Maria Novak',
    html: `<h2>Hybrid work policy</h2>
<p>This policy sets out how employees combine work in the office with work from home.</p>
<h3>Eligibility</h3>
<p>All employees who have completed their probation period may work from home up to three days a week, with the approval of their manager.</p>
<h3>Working hours</h3>
<p>Employees working from home keep their usual working hours and should be reachable by phone and chat throughout the working day.</p>
<h3>Costs</h3>
<p>Employees cover the costs of internet and electricity at home. The company provides a laptop.</p>
<h3>Requests</h3>
<p>Employees agree on their remote days with their manager by e-mail.</p>`,
  },
  {
    id: 'remote-work-agreement',
    title: 'Remote work agreement',
    owner: 'Alex Kim',
    html: `<h2>Remote work agreement</h2>
<p>This template is the agreement between the company and an employee who works remotely on a regular basis.</p>
<h3>Place of work</h3>
<p>The employee works from the address given in the HR system. A change of address is reported to HR.</p>
<h3>Availability</h3>
<p>The employee is available to the team during the working hours of the office, and answers urgent messages outside those hours.</p>
<h3>Equipment and costs</h3>
<p>The company provides a laptop and a headset. Other costs of working from home are covered by the employee.</p>
<h3>Start and end</h3>
<p>The arrangement may start as soon as the manager approves it, and either side may end it with two weeks' notice.</p>`,
  },
  {
    id: 'equipment-policy',
    title: 'Equipment policy',
    owner: 'Maria Novak',
    html: `<h2>Equipment policy</h2>
<p>This policy covers the equipment that the company provides for work in the office and at home.</p>
<h3>Standard equipment</h3>
<p>Every employee receives a laptop, a headset and access to the office monitors and docks.</p>
<h3>Home office</h3>
<p>Employees who work from home may borrow a monitor from the office. Other home office equipment is not provided.</p>
<h3>Returning equipment</h3>
<p>Equipment is returned to the office on the last day of employment.</p>`,
  },
];

// What legal sends: a short change notice. Policy bot works from it.
export const CHANGE_NOTICE = `Remote Work Act 2026 takes effect on 1 January 2027. Changes for our documents:
1. The employer reimburses the costs of working from home (internet, electricity) with a monthly allowance of at least 30 EUR.
2. Remote work needs a written agreement signed before it starts. An e-mail approval is not enough.`;

// The regulation itself, as Compliance check reads it. It has one requirement more than the change notice, so the
// second agent has something to find.
export const REGULATION = `Remote Work Act 2026, requirements for employers (in force from 1 January 2027):
R1. Costs: the employer reimburses the costs of working from home (internet, electricity) with a monthly allowance of at least 30 EUR.
R2. Agreement: remote work needs a written agreement signed by both sides before it starts.
R3. Right to disconnect: outside their working hours, employees are not required to answer calls or messages, and may not be penalised for not answering.`;
