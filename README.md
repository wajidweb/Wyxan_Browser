# Wyxan Browser

Run the Next.js web app and NestJS API locally with MongoDB Atlas.

## 1. Set environment variables

You need Node.js 22.22.3 or later and a MongoDB Atlas cluster. Create `api/.env`:

```text
MONGODB_URI=mongodb+srv://mrwajidalikhan42111_db_user:mBpuWdODFMppsyT9@cluster0.sunuy8t.mongodb.net/
MONGODB_DB=Wyxan_Browser
PORT=3001
```

`MONGODB_URI` is required. Replace its placeholder with the connection string from your Atlas cluster. It contains credentials, so keep it in the ignored `api/.env` file and do not put the real value in this README or commit it. The actual defaults for `MONGODB_DB` and `PORT` are `Wyxan_Browser` and `3001`.

The web app uses this API origin by default:

```text
API_ORIGIN=http://127.0.0.1:3001
```

Only create `web/.env.local` with `API_ORIGIN` if your API runs at a different address. Ensure your Atlas database user has access and your current IP is allowed by the cluster's IP access list.

## 2. Install and seed

```sh
npm ci
npm run seed --workspace api
```

## 3. Start the app

From the repository root, start the API in one terminal:

```sh
npm run dev:api
```

In a second terminal, start the web app:

```sh
npm run dev:web
```

Open [http://localhost:3000](http://localhost:3000).
