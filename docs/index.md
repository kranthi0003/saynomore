# Say No More

Find recurring charges in your statements, check what changed, and decide which subscriptions are still worth paying for. Say No More runs on your own machine. You don't need to connect a bank account or use AI.

<div class="guide-cover">
  <strong>Start with a sample statement</strong>
  <a href="https://saynomore.app/demo/">Explore the demo →</a>
</div>

## Choose a starting point

| I want to… | Start here |
| --- | --- |
| Check my first statement | [Quick start](./quick-start/) |
| Run it privately | [Mac](./mac/) · [Docker](./docker/) · [CLI](./install-cli/) · [Source](./source/) |
| Understand a warning | [All eight flags](./flags/) |
| Act before a renewal | [Cancel kit](./cancel-kit/) |
| Connect another tool | [HTTP API](./api/) |

## How it works

1. **Import.** Your installation reads a [CSV or text PDF](./import/) in memory. It saves transaction rows in SQLite and skips duplicates from overlapping exports.
2. **Review.** The [detection engine](./detection/) groups similar charges by merchant and currency. The [report](./report/) distinguishes what you paid from what you might pay next.
3. **Decide.** Keep a service, plan to cancel it or enter a cheaper price. [My plan](./decisions/) estimates the annual difference. You make the actual change with the provider.

## Where your data goes

The public demo uses generated data. Your private instance has its own password and database. If you enable [AI](./ai/), review the prompt and destination before sending. See [privacy and security](./security/) before exposing a server to your network.
