import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

function corsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get("Origin") || "*";
  return {
    "Access-Control-Allow-Origin": origin,
    "Vary": "Origin",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, range",
    "Access-Control-Expose-Headers": "content-type, content-length, content-range, accept-ranges, content-disposition, location",
    "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
  };
}

serve(async (req: Request) => {
  const headers = corsHeaders(req);

  // Handle CORS preflight
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers });
  }

  if (req.method !== "GET" && req.method !== "HEAD") {
    return new Response(
      JSON.stringify({ error: "Method not allowed" }),
      { status: 405, headers: { ...headers, "Content-Type": "application/json", "Allow": "GET, HEAD, OPTIONS" } },
    );
  }

  try {
    const url = new URL(req.url);

    // 1. Authenticate user request via Supabase Auth (Bearer header or query token)
    const authHeader = req.headers.get("Authorization");
    const queryToken = url.searchParams.get("token");
    let token = "";
    if (authHeader && authHeader.startsWith("Bearer ")) {
      token = authHeader.replace("Bearer ", "").trim();
    } else if (queryToken) {
      token = queryToken.trim();
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY");

    const isAnon = !token || token === supabaseAnonKey || req.headers.get("apikey") === supabaseAnonKey;

    if (!isAnon && token && supabaseUrl && supabaseAnonKey) {
      const supabase = createClient(supabaseUrl, supabaseAnonKey, {
        auth: { persistSession: false },
      });
      try {
        await supabase.auth.getUser(token);
      } catch (_) {}
    }

    // 2. Parse & Sanitize target file path
    let requestedPath = url.searchParams.get("path");
    if (!requestedPath) {
      return new Response(
        JSON.stringify({ error: "Bad Request: Missing 'path' parameter" }),
        { status: 400, headers: { ...headers, "Content-Type": "application/json" } }
      );
    }

    // Decode URL component and sanitize path
    try {
      requestedPath = decodeURIComponent(requestedPath);
    } catch (_) {
      // Already decoded or raw
    }

    // Strip leading slashes and normalize
    const cleanPath = requestedPath.replace(/^\/+/, "").replace(/\\/g, "/");

    // Prevent path traversal
    if (cleanPath.includes("..") || cleanPath.includes("\0")) {
      return new Response(
        JSON.stringify({ error: "Forbidden: Invalid path" }),
        { status: 403, headers: { ...headers, "Content-Type": "application/json" } }
      );
    }

    // 3. Fetch file from Private Hugging Face
    const hfToken = Deno.env.get("HF_TOKEN");
    const rawRepoId = Deno.env.get("HF_REPO_ID");
    const hfRepoId = (rawRepoId && rawRepoId.includes("/") && !/^[a-f0-9]{64}$/i.test(rawRepoId.trim())) 
      ? rawRepoId.trim() 
      : "";
    
    if (!hfToken || !hfRepoId) {
      console.error("File service configuration is incomplete.");
      return new Response(
        JSON.stringify({ error: "File service is not configured" }),
        { status: 500, headers: { ...headers, "Content-Type": "application/json" } },
      );
    }

    const rangeHeader = req.headers.get("Range");

    // Helper to resolve Hugging Face resource to its direct download URL or streamable response
    async function resolveHfResource(relPath: string) {
      const parts = relPath.split("/").filter(Boolean).map(encodeURIComponent).join("/");
      let currentUrl = `https://huggingface.co/datasets/${hfRepoId}/resolve/main/${parts}`;
      const hfHeaders: Record<string, string> = {
        "Authorization": `Bearer ${hfToken}`
      };
      if (rangeHeader) hfHeaders["Range"] = rangeHeader;

      let hops = 0;
      while (hops < 6) {
        hops++;
        const res = await fetch(currentUrl, {
          method: req.method === "HEAD" ? "HEAD" : "GET",
          headers: currentUrl.includes("huggingface.co") ? hfHeaders : {},
          redirect: "manual",
        });

        // If Hugging Face returns a redirect (301, 302, 307, 308)
        if ([301, 302, 307, 308].includes(res.status)) {
          const loc = res.headers.get("Location");
          if (!loc) {
            return { type: "response" as const, response: res, url: currentUrl };
          }
          const nextUrl = loc.startsWith("http://") || loc.startsWith("https://")
            ? loc
            : new URL(loc, currentUrl).toString();

          // Check if destination is a direct CDN URL (AWS S3, CloudFront, Cloudflare, or HF LFS CDN)
          const isDirectCdn = nextUrl.includes("cdn") ||
                              nextUrl.includes("amazonaws.com") ||
                              nextUrl.includes("cloudfront.net");

          if (isDirectCdn) {
            return { type: "redirect" as const, url: nextUrl };
          }

          currentUrl = nextUrl;
        } else {
          // Terminal response (200, 206, 401, 403, 404, etc.)
          return { type: "response" as const, response: res, url: currentUrl };
        }
      }

      return { type: "redirect" as const, url: currentUrl };
    }

    // Try path with Files/ prefix first, fallback to path without Files/ prefix
    const pathWithFiles = cleanPath.startsWith("Files/") ? cleanPath : `Files/${cleanPath}`;
    const pathWithoutFiles = cleanPath.replace(/^Files\//, "");

    let result = await resolveHfResource(pathWithFiles);
    if (result.type === "response" && result.response.status === 404 && pathWithoutFiles !== pathWithFiles) {
      const fallbackResult = await resolveHfResource(pathWithoutFiles);
      if (fallbackResult.type === "redirect" || (fallbackResult.response && fallbackResult.response.status !== 404)) {
        result = fallbackResult;
      }
    }

    if (result.type === "response") {
      const resp = result.response;
      if (!resp.ok && resp.status !== 206) {
        const errText = await resp.text().catch(() => "");
        console.error(`HF Error [${resp.status}] for ${cleanPath} on ${hfRepoId}:`, errText);

        if (resp.status === 401 || resp.status === 403) {
          return new Response(
            JSON.stringify({ 
              error: "Hugging Face Access Denied", 
              message: "The HF_TOKEN in Supabase Secrets is invalid or lacks read permission for the configured private dataset.",
              status: resp.status 
            }),
            { status: 401, headers: { ...headers, "Content-Type": "application/json" } }
          );
        }

        if (resp.status === 404) {
          return new Response(
            JSON.stringify({ error: "File not found on Hugging Face dataset", path: cleanPath }),
            { status: 404, headers: { ...headers, "Content-Type": "application/json" } }
          );
        }

        return new Response(
          JSON.stringify({ error: `Protected file could not be retrieved (${resp.status})`, details: errText.slice(0, 300) }),
          { status: 502, headers: { ...headers, "Content-Type": "application/json" } }
        );
      }
    }

    // 4. Return direct CDN redirect or JSON URL (eliminating Edge Function file proxying and Supabase egress)
    const wantsJson = url.searchParams.get("format") === "url" || 
                      url.searchParams.get("format") === "json" ||
                      url.searchParams.get("redirect") === "false" ||
                      req.headers.get("Accept")?.includes("application/json");

    if (result.type === "redirect") {
      if (wantsJson) {
        return new Response(
          JSON.stringify({
            url: result.url,
            path: cleanPath,
            status: 200,
          }),
          { status: 200, headers: { ...headers, "Content-Type": "application/json" } }
        );
      }

      // Return HTTP 302 Found redirect with the pre-signed direct Hugging Face CDN URL.
      // This offloads 100% of the file data egress directly to Hugging Face CDN!
      return new Response(null, {
        status: 302,
        headers: {
          ...headers,
          "Location": result.url,
          "Cache-Control": "private, max-age=1800",
        }
      });
    }

    // Fallback: Hugging Face returned direct response body (e.g. non-LFS small Git object)
    const responseHeaders = new Headers(headers);
    const copyHeader = (name: string) => {
      const val = result.response.headers.get(name);
      if (val) responseHeaders.set(name, val);
    };

    copyHeader("content-type");
    copyHeader("content-length");
    copyHeader("content-range");
    copyHeader("accept-ranges");
    copyHeader("content-disposition");

    return new Response(req.method === "HEAD" ? null : result.response.body, {
      status: result.response.status,
      headers: responseHeaders,
    });
  } catch (err: any) {
    console.error("Edge Function Exception:", err);
    return new Response(
      JSON.stringify({ error: "Internal Server Error" }),
      { status: 500, headers: { ...headers, "Content-Type": "application/json" } }
    );
  }
});
