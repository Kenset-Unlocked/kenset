# Admin guide

## Assign the admin role

In the Clerk Dashboard, open **Users**, select the account, and edit **Public metadata** to include:

```json
{
  "role": "admin"
}
```

Save the change, then ask the user to sign out and back in so their session receives the updated role. The API reads the role from the authenticated session. Use **Public metadata** for this value; do not put it in private or unsafe metadata.

## Manually refresh the file list

The file list is cached by the Vercel API. It refreshes automatically once a day, and an admin can request an immediate refresh after files change.

While signed in as an admin, open the browser developer console and run:

```js
const response = await window.FVClerk.fetch('/api/v1/admin/refresh-tree', {
  method: 'POST'
});
console.log(response.status, await response.json());
```

The route requires a valid signed-in session whose role is `admin`. It forces Vercel to fetch the latest file tree from the Worker and replace the cached snapshot.

Successful response (`200`):

```json
{
  "data": {
    "refreshedAt": "2026-12-23T06:00:00Z",
    "fileCount": 1200
  }
}
```

A non-admin receives `403 FORBIDDEN`. An unauthenticated or invalid session is rejected by the normal session check. If the refresh fails, the API returns an error; the previous cache may remain available until it expires.

The scheduled refresh remains configured separately at `GET /api/v1/internal/refresh-tree`, protected by `CRON_SECRET`. Admins should use the session-protected `POST` route instead of the cron route.
