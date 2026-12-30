# 1 GiB Worker streaming test


This is an independent, minimal test repo. Its Worker fetches a fixed public 1 GiB test file and passes `upstream.body` through as a stream. It does not generate, buffer, or store the file. It isolates the CPU cost of a pass-through stream. It does not use Hugging Face or expose any credentials.

## What this test tells you

- Whether a 1 GiB response streamed from an upstream through a Worker completes on the Free plan.
- The Worker CPU time shown in Cloudflare Observability for that invocation.
- The end-to-end throughput your connection receives.

This is closer to the Supabase/Hugging Face direct-response case, but uses a public static origin so no Hugging Face token is needed. Hugging Face CDN redirect behavior is a separate path and already sends the file directly to the browser.

## Step by step

1. Install Node.js (LTS) and npm if they are not already installed.
2. Open a terminal in this directory:

   ```sh
   cd test
   ```

3. Install Wrangler locally:

   ```sh
   npm install --save-dev wrangler
   ```

4. Log in to your Cloudflare account:

   ```sh
   npx wrangler login
   ```

5. Deploy the Worker to your `workers.dev` subdomain:

   ```sh
   npx wrangler deploy
   ```

   Observability is explicitly enabled in `wrangler.jsonc`: invocation logs are on and the sampling rate is 100%, so each test request should appear in Workers Logs.

   Wrangler prints a URL such as `https://worker-stream-1gb-test.<your-subdomain>.workers.dev`.

6. Confirm the Worker is up by opening its base URL. It should return JSON with the download path.
7. Download exactly 1 GiB through the Worker to a file. This needs at least 1 GiB free disk space and may take a while:

   ```sh
   curl --fail --show-error --output /tmp/worker-stream-1g.bin \
     --write-out '\nHTTP=%{http_code} downloaded=%{size_download} exit=%{exitcode} time=%{time_total}s\n' \
     'https://YOUR-WORKER-URL/download'
   ```

   Replace `YOUR-WORKER-URL` with the URL from the deploy output. Keep the connection open until curl finishes.
8. Verify the received byte count:

   ```sh
   wc -c /tmp/worker-stream-1g.bin
   ```

   It should print `1073741824`. Also confirm curl reports `HTTP=200`, `downloaded=1073741824`, and `exit=0`.
9. In the Cloudflare dashboard, open **Workers & Pages → worker-stream-1gb-test → Observability**. Find the `/download` invocation and inspect `cpuTimeMs`, `wallTimeMs`, and `outcome`; check for a CPU-limit error. Observability sampling is set to 100%. The Free CPU limit is 10 ms per invocation; wall-clock transfer time is separate.
10. Repeat once or twice. A successful complete run with no CPU-limit error demonstrates that this pass-through fits the Free plan in the tested environment. If it fails, record the HTTP status/error and CPU measurement.

## Optional smaller trial

The fixed upstream file is 1 GiB. If you want a smaller initial check, use a `Range` request if supported by the source:

```sh
curl --fail --show-error --header 'Range: bytes=0-104857599' --output /tmp/worker-stream-100m.bin 'https://YOUR-WORKER-URL/download'
wc -c /tmp/worker-stream-100m.bin
```

The Free plan also has a daily request quota, but this test uses only one Worker request per download.

## Cleanup

When done, delete the Worker from **Workers & Pages** in the dashboard, or run:

```sh
npx wrangler delete
```

Delete the downloaded files to reclaim disk space:

```sh
rm /tmp/worker-stream-1g.bin /tmp/worker-stream-100m.bin
```
