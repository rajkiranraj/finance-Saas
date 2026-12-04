// Native loopback deployment. Container deployments route the API directly to Django.
async function proxy(request, { params }) {
  if (process.env.APP_MODE === "cloud") return new Response(null, { status: 404 });
  const { path } = await params;
  const staticAsset = path[0] === "admin-static";
  const segmentPattern = staticAsset ? /^[a-zA-Z0-9][a-zA-Z0-9._-]*$/ : /^[a-zA-Z0-9-]+$/;
  if (!path.every(segment => segmentPattern.test(segment))) return new Response(null, { status: 400 });
  const target = new URL("/api/v1/" + path.join("/") + (staticAsset ? "" : "/"), process.env.DJANGO_INTERNAL_URL || "http://127.0.0.1:8000");
  target.search = new URL(request.url).search;
  const headers = new Headers();
  for (const key of ["authorization", "content-type", "host"]) {
    if (request.headers.has(key)) headers.set(key, request.headers.get(key));
  }
  if (path[0] === "admin" && !headers.has("authorization") && request.method === "GET") {
    const cookie = request.cookies.get("__session");
    if (cookie?.value) headers.set("authorization", "Bearer " + cookie.value);
  }
  // Supply a length to WSGI, including for multipart bodies. Bound chunked inputs too.
  const chunks = [];
  let length = 0;
  if (request.body) {
    for await (const chunk of request.body) {
      length += chunk.byteLength;
      if (length > 6 * 1024 * 1024) return new Response(null, { status: 413 });
      chunks.push(chunk);
    }
  }
  const upstream = await fetch(target, {
    method: request.method, headers, body: request.body ? Buffer.concat(chunks) : undefined,
    redirect: "manual", cache: "no-store", signal: AbortSignal.timeout(35000),
  });
  const outgoing = new Headers({ "Cache-Control": "private, no-store", "Content-Type": upstream.headers.get("content-type") || "application/json" });
  for (const key of ["www-authenticate", "retry-after", "content-disposition"]) {
    if (upstream.headers.has(key)) outgoing.set(key, upstream.headers.get(key));
  }
  const location = upstream.headers.get("location");
  if (location?.startsWith("/") && !location.startsWith("//")) outgoing.set("location", location);
  return new Response(upstream.body, { status: upstream.status, headers: outgoing });
}
export { proxy as GET, proxy as POST, proxy as PUT, proxy as PATCH, proxy as DELETE };
