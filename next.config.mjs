import { fileURLToPath } from "node:url";
export default {
  output: "standalone",
  outputFileTracingRoot: fileURLToPath(new URL(".", import.meta.url)),
  // Preserve the server origin so middleware redirects stay relative to the browser's host.
  skipMiddlewareUrlNormalize: true,
  skipTrailingSlashRedirect: true,
  poweredByHeader: false,
};
