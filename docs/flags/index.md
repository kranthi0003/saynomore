# All eight leak flags

A flag asks you to check a pattern. It isn't proof of an error. Open a row to see **all** its findings, then compare the charge history with your receipts.

## Price went up

`price-increase` compares the latest regular price with the first full price, excluding a recognized trial. The increase must exceed 3% and be at least 0.50 currency units. This excludes bills. Check taxes and tier changes before assuming the provider raised prices.

## Trial became a paid plan

`trial-converted` links a single leading charge below half the following series' median to that series when the gap is at most 45 days. A ₹1 authorization followed by ₹999 can fit. A genuinely free trial with no statement entry is invisible.

## Possible double billing

`billed-twice` means the same merchant has at least two active series in one currency. Look for separate work and personal accounts or an app-store plan alongside direct billing. This differs from importing the same row twice.

## Similar services

`overlap` counts distinct active subscription merchants in the same currency and category. The threshold is three for video or news and two for music, cloud storage, AI, VPN, delivery, dating, fitness or audiobooks. Compare actual usage, not just the category label.

## Annual renewal coming up

`renewal-soon` marks an active yearly series with a projected charge within 45 days of today. Verify the provider's cancellation deadline. The [calendar reminder](../cancel-kit/) lead time doesn't change this window.

## Long-running charge

`quiet-drip` requires an active subscription with no other flags, unchanged amounts spanning at least five 30.44-day months, and a monthly equivalent no higher than the median for active subscriptions in that currency. Check when you last used it.

## Payments stopped

`stopped` means the latest payment falls outside the [activity window](../detection/). It could be a cancellation, a missing statement or a different payment method. Look in **All**. Inactive charges don't contribute to active spending or projected savings.

## Unrecognized merchant

`unknown-merchant` is a subscription pattern with no known service match. Search receipts using the original descriptor. **Identify this merchant** lets you rename it or map it to a service. A name alone doesn't supply a cancellation guide. [Optional AI](../ai/) can suggest a match.
