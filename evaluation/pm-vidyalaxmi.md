# PM-Vidyalaxmi announcement comparison

On 17 December 2026, we ran Antar on selected passages from the Press Information Bureau's 6 November 2024 announcement of Cabinet approval of PM-Vidyalaxmi. This independent test covers only the first five highlights. It does not assess the entire scheme or imply an official partnership.

## Published passages

Use the first five highlights below the title, ending with the reference to ₹4.5 lakh in the [English release](https://www.pib.gov.in/PressReleasePage.aspx?PRID=2071131&lang=2&reg=3) and [Hindi release](https://www.pib.gov.in/PressReleasePage.aspx?PRID=2071238&lang=2&reg=3). Paste each highlight on a separate line and use English as the reference. We used the authorized Param 2 Embedding event endpoint through the local application.

| English highlight | Corresponding Hindi highlight | Cosine similarity | Outcome |
|---|---|---:|---|
| 1. Institutions and student reach | 1 | 0.9647 | Matched |
| 2. Loan application, collateral and guarantor | 2 | 0.9679 | Matched |
| 3. Credit guarantee | 3 | 0.9668 | Matched |
| 4. Interest subsidy | 4 | 0.9608 | Matched |
| 5. Existing full interest subsidy | 5 | 0.9594 | Matched |

Antar found five corresponding passages and no differing numerical values. Similarity alone cannot establish that two documents convey identical terms.

## Controlled changes to a separate copy

We removed the second Hindi highlight and changed the subsidy in the fourth from 3% to 2%. The official releases did not contain these discrepancies.

- The second English highlight had no available counterpart. Antar flagged it as missing.
- The fourth English highlight still paired with its edited counterpart at 0.9311 cosine similarity. The percentage check identified the change from 3% to 2%.
- Three other pairs remained unchanged. Coverage fell to 80% because four of five reference highlights still had a counterpart.

## Separate test of negation

We compared the statement “Students are eligible for the scholarship.” with “छात्र इस छात्रवृत्ति के लिए पात्र नहीं हैं।” Antar returned a match at 0.8441, missing the reversal. A reviewer needs to check negation and exceptions even in strong matches.

None of these examples contribute to the [synthetic evaluation](README.md) of 108 decisions. The case study reports individual observations, not a general estimate of accuracy.
