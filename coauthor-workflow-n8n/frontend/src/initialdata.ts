// The contract before the deal changes. The fee, the payment terms and the support tier each appear in more than one
// place, so the workflow has to keep the text and the table in step.
export const initialData = `
<h2>Master services agreement</h2>
<p>This agreement is between <strong>Northwind Ltd</strong> (the "Provider") and <strong>Contoso GmbH</strong> (the "Customer"). It sets the terms under which the Provider delivers the Northwind platform to the Customer.</p>
<h3>1. Services</h3>
<p>The Provider gives the Customer access to the Northwind platform for up to 250 named users, with the modules that the order form lists.</p>
<h3>2. Fees and payment</h3>
<p>The Customer pays an annual fee of <strong>€48,000</strong>, invoiced once a year in advance. Each invoice is due within 30 days of the invoice date (Net 30). Late amounts bear interest of 1% per month.</p>
<table>
  <thead>
    <tr><th>Item</th><th>Amount</th><th>Payment terms</th></tr>
  </thead>
  <tbody>
    <tr><td>Annual platform fee</td><td>€48,000</td><td>Net 30</td></tr>
    <tr><td>Onboarding, one time</td><td>€6,000</td><td>Net 30</td></tr>
  </tbody>
</table>
<h3>3. Support</h3>
<p>The Provider gives the Customer <strong>Standard support</strong>: by email, on business days from 9:00 to 17:00 CET.</p>
<ul>
  <li>Priority 1 incidents: a first response within 8 business hours.</li>
  <li>All other requests: a first response within 2 business days.</li>
</ul>
<h3>4. Term</h3>
<p>This agreement runs for 12 months from the effective date. It renews for further periods of 12 months unless either party gives 60 days' written notice.</p>
`;
