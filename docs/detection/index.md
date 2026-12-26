# How detection works

Detection uses rules, not an AI model. The results depend on the history you import. They aren't evidence that a merchant is still collecting money today.

## From transaction to series

The engine considers debits, normalizes merchant descriptions and matches known services. It groups by merchant and currency, clusters similar amounts, then tries to join consecutive series that look like a price change. A small initial payment may be treated as a trial. Rent and utility-like descriptions can become separate bills.

For most subscriptions the amount tolerance is the greater of 0.50 currency units or 12% of the larger amount. Bills allow wider variation. A busy merchant with unrelated purchases is harder to classify.

## Recognized intervals

| Schedule | Gap used to identify it | Cycles per year |
| --- | --- | --- |
| Weekly | 5–9 days | 52 |
| Monthly | 25–36 days | 12 |
| Quarterly | 80–100 days | 4 |
| Half-yearly | 170–195 days | 2 |
| Yearly | 340–390 days | 1 |

The median gap is tried first, then the smallest gap longer than three days. The regularity check allows gaps spanning up to three cycles. For a series with at least three regular charges, at least 60% of gaps must fit. Two charges can qualify if the service is known or the spread is below 3%. Further checks reject noisy or very inconsistent unknown merchants. Confidence below 0.4 is excluded.

**One charge can appear.** If the merchant is known and has only one series, a single full charge can qualify. Its cadence is unknown initially and inferred as yearly if more than 60 days passed before the statement ended. Verify this against a receipt. Unknown cadence counts as one charge per year for estimates.

## Active versus stopped

Activity is measured against the **last transaction in the imported period**. A charge stays active for 1.5 nominal cycles plus seven days, or 45 days for unknown cadence. This is why an old export can still show an active plan.

For active schedules, the engine projects forward from the last payment toward today. Monthly and annual estimates advance in calendar units; other intervals use nominal lengths. These dates are predictions, not renewal notices. Check the provider before acting on a [flag](../flags/).
