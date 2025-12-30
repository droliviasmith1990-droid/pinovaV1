## 2025-12-30 - Server-Side Request Forgery (SSRF) in Image Proxy
**Vulnerability:** The image proxy endpoint (`src/app/api/proxy-image/route.ts`) accepted arbitrary URLs without validating the target IP address, allowing attackers to access internal services (localhost, private networks) and cloud metadata services.
**Learning:** Checking the URL protocol (http/https) is insufficient for security. Hostnames must be resolved to IP addresses and checked against private/reserved ranges to prevent SSRF. Libraries like `ipaddr.js` are essential for correct IP range validation.
**Prevention:** Implement strict IP validation using a dedicated utility (like the new `src/lib/ssrf.ts`) for any endpoint that fetches data from user-supplied URLs.
