import { defineCloudflareConfig } from "@opennextjs/cloudflare";

// Dynamic meeting and auth routes do not need a shared incremental cache.
export default defineCloudflareConfig();
