# Research

Read on 28 December 2026. Product features below come from the vendors' own pages, so treat them as claims.

## The business
Intec Select is the technology recruitment arm of Select Group. It places **permanent**, **contract** (day rate) and **executive** staff
in ten technology areas. One consultant owns a client from the first talk to the placement.
The site states 300+ client companies, 1,000+ specialist placements and 3 interviews for every placement.
Sources: [Intec Select](https://select.group/intec-select/), [permanent](https://select.group/our-solutions/permanent-recruitment/),
[contract](https://select.group/our-solutions/contract-recruitment/), [executive](https://select.group/our-solutions/executive-recruitment/).

How the money is made: a permanent hire earns a share of the first-year salary, a contractor earns a margin on every day worked.
- Permanent fees are usually 15 to 20%, up to about 30% for hard roles ([Agency Central](https://www.agencycentral.co.uk/articles/2016-10/how-recruitment-agencies-get-paid.htm), [Berry](https://berryrecruitment.co.uk/blog/how-much-does-a-recruitment-agency-cost-240)).
- Contract margins are usually 10 to 20% of the charge rate ([Contractor Calculator](https://www.contractorcalculator.co.uk/agency_contract_margin.aspx)).
- Margin is a share of the charge rate, markup a share of the pay: charge = pay / (1 - margin) ([Sonovate](https://www.sonovate.com/blog/what-you-need-to-know-about-markup-vs-margin/)).

## The products agencies use
| | [Bullhorn](https://www.bullhorn.com/uk/crm-system/) | [JobAdder](https://jobadder.com) | [Firefish](https://www.firefishsoftware.com) | [Recruit CRM](https://recruitcrm.io) |
|---|---|---|---|---|
| Linked jobs, candidates, clients, placements | yes | yes | yes | yes |
| Dashboards for pipeline, placements, revenue | yes | yes | yes | yes |
| Forecast from open jobs | weighted | fees by role type | contracts only | not seen |
| Consultant targets or comparison | yes | yes | yes | by recruiter |
| Merge or detect duplicates | not seen | not seen | not seen | yes |

Vincere could not be read (its pages block automated readers). No vendor page named its default hiring stages or its forecast weights.

What users complain about in the reviews we found, mostly about Bullhorn: slow with large data, reports that are unclear or wrong, duplicate records
([G2](https://g2.com/products/bullhorn/reviews), [Capterra](https://www.capterra.com/p/140531/Bullhorn-Recruiting-Software/reviews/)).

## What this means for the app
1. One clear path: vacancy, candidate, stage, placement, fee.
2. Every number has one definition, written down and tested (see 02-spec.md).
3. Uploads are checked row by row, and duplicates are caught before saving.
4. A weighted forecast and consultant targets, because the leading products have them.
