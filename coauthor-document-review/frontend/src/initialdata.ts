// The document of the example: an agreement as a supplier sent it. Each section is an `h3` heading with the blocks
// below it. Against the checklist in `checklist/checklist.json`, two sections deviate (payment, limitation of
// liability) and one is missing (breach notification). The people and the companies are invented.
// Any document with `h3` sections works with a checklist of your own.
export const initialData = `
<h2>Master Services Agreement</h2>
<p>This Agreement is made between <strong>Harbour Retail Group Ltd</strong> (the "Customer") and <strong>Lumen Platform Ltd</strong> (the "Supplier"). It sets the terms on which the Supplier provides its commerce platform to the Customer.</p>
<h3>Definitions</h3>
<p>"Fees" means the charges set out in an Order. "Services" means the hosted commerce platform and the support that an Order describes. "Customer Personal Data" means the personal data that the Supplier processes for the Customer under this Agreement. "Confidential Information" means all information that a party marks as confidential or that is confidential by its nature.</p>
<h3>Services</h3>
<p>The Supplier shall provide the Services with reasonable skill and care, and in line with the service levels in the Order. The Supplier may update the Services, provided that an update does not reduce their functions in a material way.</p>
<h3>Fees and payment</h3>
<p>The Supplier shall invoice the Fees monthly in arrears. The Customer shall pay each undisputed invoice within ninety (90) days of receipt.</p>
<p>The Supplier may charge interest on an overdue amount at the statutory rate.</p>
<h3>Intellectual property</h3>
<p>The Supplier owns all rights in the Services. The Customer owns all rights in the data that it puts into the Services. Each party grants the other the licences that it needs to perform this Agreement.</p>
<h3>Limitation of liability</h3>
<p>Neither party limits its liability for death or personal injury caused by negligence, or for fraud.</p>
<p>Subject to that, the Supplier's total liability under this Agreement shall not exceed the Fees paid in the one (1) month preceding the claim.</p>
<h3>Confidentiality</h3>
<p>Each party shall keep the Confidential Information of the other party secret, and shall use it only to perform this Agreement. The obligations in this clause survive for five (5) years after termination of this Agreement.</p>
<h3>Data protection</h3>
<p>The Supplier shall process Customer Personal Data only on the documented instructions of the Customer, and shall apply appropriate technical and organisational measures to protect it.</p>
<p>The Supplier shall not engage a sub-processor without the prior written consent of the Customer.</p>
<h3>Term and termination</h3>
<p>This Agreement starts on the date of the first Order and continues until a party terminates it. The Customer may terminate this Agreement for convenience on thirty (30) days' written notice.</p>
<p>Either party may terminate this Agreement at once if the other party commits a material breach and does not remedy it within a reasonable time.</p>
<h3>Governing law</h3>
<p>This Agreement is governed by the laws of England and Wales. The courts of England and Wales have exclusive jurisdiction over a dispute that arises from it.</p>
<h3>General</h3>
<p>This Agreement is the entire agreement between the parties on its subject. A change to it is valid only in writing and signed by both parties.</p>
`;
