# Evaluation protocol

The set covers hostel, bus, examination, market, sports and museum notices. Each English reference is compared separately with Hindi and Marathi, for 12 document pairs. These are synthetic examples written for testing. They share wording and structure across languages. We kept them separate from the three built-in examples used to choose matching thresholds.

## Read the data

In [cases.json](cases.json), the first element of each group names the topic. The remaining entries contain English, Hindi and Marathi text, followed by an optional changed label. An empty source marks an addition. Empty translations mark an omission. Each reference has eight clauses. The runner deterministically shuffles target order by topic and language before comparison.

[results.json](results.json) contains aggregate counts and every comparison. For each case, expected maps reference indices to correct target indices. Omitted indices have no partner. Gold gives the expected reference status. Target indices absent from the expected values are additions. Output contains the texts in analysis order, model scores, assigned pairs and final review statuses. Indices start at zero.

## Baseline and results

The baseline lowercases, normalizes decimal digits, then compares sets of Unicode word tokens by Jaccard similarity. It uses the same assignment routine with a 0.10 floor and no translation dictionary. A script mismatch makes this a deliberately simple baseline. It can match shared numerical tokens. Semantic links use the Param 2 matrix and a 0.72 floor. Both runs see identical shuffled text.

| Test | Keyword | Antar |
| --- | ---: | ---: |
| Find the correct counterpart for a translated source | 5/84 | 84/84 |
| Assign a counterpart or correctly leave a source unpaired | 17/96 | 96/96 |

| Flag | Expected | Returned | Correct |
| --- | ---: | ---: | ---: |
| Missing | 12 | 12 | 12 |
| Added | 12 | 12 | 12 |
| Changed | 16 | 16 | 16 |
| Matched | 68 | 66 | 66 |
| Review | 0 | 2 | 0 |

The two review rows were correctly aligned but below the high-confidence threshold. They concern returning hostel keys in Marathi and leaving umbrellas at reception in Hindi. Counting those deferrals as incorrect gives 106/108 exact row decisions, including additions. No unsupported accuracy claim is intended for longer or more ambiguous inputs.

Run `python -m evaluation.run` in the configured environment to regenerate the output. If live access has expired, all inputs, outputs and scores remain available here. The most important future tests are split sentences, closely related distractors, negation, scanned or complex layouts and independently labelled examples from actual publishers.
