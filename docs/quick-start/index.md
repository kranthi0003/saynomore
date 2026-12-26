# Quick start

Start with the [demo](../demo/) if you just want to explore. To review your own spending, choose **one** installation. They don't share data.

## Start an instance

On macOS 14 or later, [download the Mac app](../mac/). With Docker running, use an empty folder and run:

```sh
curl -fsSLO https://github.com/kranthi0003/saynomore/releases/latest/download/docker-compose.yml
docker compose up -d --wait
```

Open `http://127.0.0.1:8080`. If you already have Node.js, the [CLI](../install-cli/) is another option.

## Import a first statement

1. Set a unique password of at least 10 characters. Keep it in a password manager. There is no hosted password reset.
2. Export three or more months of transactions from your bank as CSV. **Import statements → Choose files** opens the file picker. You can also drop files.
3. Check the imported row count and warnings. If prompted, [match the columns](../import/) before continuing.
4. Select **Review subscriptions**. Check the currency, statement dates and a few familiar charges before relying on totals.

## Work through one charge

Choose **Start review**, expand **Charge history** and compare the amount to a receipt. If a service now costs $15 a month but the $9 tier would work, choose **Downgrade**, enter `9` and save. **My plan** shows $72 per year in potential savings. Switch plans with the provider before checking it off.

No suggestions yet? A single statement often contains only one payment per service. [Learn how recurring payments are detected](../detection/).
