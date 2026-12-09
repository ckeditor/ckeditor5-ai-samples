import type { EditorId } from '../../editor/editors.js';

// The example content of each document: one quarterly business review, split over the three editors. The summary is out
// of date on purpose, and the revenue table of the report has no APAC row, so there is something to ask the agent for.
export const initialData: Record<EditorId, string> = {
  summary: `
<p><strong>Q3 2026 in short.</strong> Revenue reached €4.0M, up 6% on the previous quarter. Growth came mostly from existing customers who moved to larger plans.</p>
<ul>
  <li>EMEA stayed the largest region.</li>
  <li>Customer churn fell for the second quarter in a row.</li>
  <li>The new onboarding flow went live in August.</li>
</ul>
<p>The outlook for Q4 is stable. See the report for the details and the data appendix for the figures.</p>
`,
  report: `
<h2>Quarterly business review: Q3 2026</h2>
<p>This report covers July to September 2026. The figures come from the data appendix.</p>
<h3>Revenue</h3>
<p>Revenue for the quarter was <strong>€4.2M</strong>, up 8% on Q2. Most of the growth came from existing customers who moved to larger plans; new customers added €0.3M.</p>
<figure class="table">
  <table>
    <thead>
      <tr><th>Region</th><th>Q2 2026</th><th>Q3 2026</th><th>Change</th></tr>
    </thead>
    <tbody>
      <tr><td>EMEA</td><td>€2.10M</td><td>€2.25M</td><td>+7%</td></tr>
      <tr><td>Americas</td><td>€1.25M</td><td>€1.35M</td><td>+8%</td></tr>
    </tbody>
  </table>
  <figcaption>Revenue by region</figcaption>
</figure>
<h3>Customers</h3>
<p>We ended the quarter with 1,180 paying customers. Quarterly churn fell from 3.1% to 2.6%, the second fall in a row. The new onboarding flow, live since August, cut the time to the first published document by a third.</p>
<h3>Outlook</h3>
<p>We expect Q4 revenue between €4.3M and €4.5M. The main risk is the renewal of two large EMEA contracts in November.</p>
`,
  appendix: `
<h3>Revenue by region and month</h3>
<figure class="table">
  <table>
    <thead>
      <tr><th>Region</th><th>July</th><th>August</th><th>September</th><th>Q3 total</th><th>Q2 total</th></tr>
    </thead>
    <tbody>
      <tr><td>EMEA</td><td>€0.73M</td><td>€0.75M</td><td>€0.77M</td><td>€2.25M</td><td>€2.10M</td></tr>
      <tr><td>Americas</td><td>€0.43M</td><td>€0.45M</td><td>€0.47M</td><td>€1.35M</td><td>€1.25M</td></tr>
      <tr><td>APAC</td><td>€0.19M</td><td>€0.20M</td><td>€0.21M</td><td>€0.60M</td><td>€0.54M</td></tr>
    </tbody>
  </table>
</figure>
<h3>Customers</h3>
<figure class="table">
  <table>
    <thead>
      <tr><th>Measure</th><th>Q2 2026</th><th>Q3 2026</th></tr>
    </thead>
    <tbody>
      <tr><td>Paying customers at the end of the quarter</td><td>1,120</td><td>1,180</td></tr>
      <tr><td>New customers</td><td>85</td><td>91</td></tr>
      <tr><td>Quarterly churn</td><td>3.1%</td><td>2.6%</td></tr>
    </tbody>
  </table>
</figure>
<p>Notes:</p>
<ul>
  <li>Revenue is recognised revenue, in euros.</li>
  <li>Churn counts customers who cancelled, divided by the customers at the start of the quarter.</li>
</ul>
`,
};
