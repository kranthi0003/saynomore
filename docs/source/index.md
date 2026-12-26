# Run from source

Clone the repository and choose a build method. A plain `docker compose up` in a clone runs the **published release**, not your working tree.

```sh
git clone https://github.com/kranthi0003/saynomore.git
cd saynomore
```

## Build the local Docker image

```sh
docker compose -f docker-compose.yml -f compose.build.yml up -d --build --wait
```

This uses `saynomore:source`. Repeat after source changes. The project can reuse the release database, so use a separate Compose project name and port for development.

## Run Node directly

With Node.js 22.13+ and npm, from the repository root:

```sh
npm ci
npm run build
HOST=127.0.0.1 DATA_DIR="$PWD/data" npm start
```

The raw server otherwise listens on `0.0.0.0`. Open `http://127.0.0.1:8080`. The explicit data path avoids depending on the npm workspace's working directory.

## Work on the UI

```sh
HOST=127.0.0.1 npm run dev
```

Use `http://localhost:5173`. Vite proxies `/api` to the local Fastify server on port 8080. This is different from the public demo build, which has no backend. See [contributing](../contributing/) for sample data and tests.
