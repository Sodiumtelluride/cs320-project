import type { NextConfig } from "next";

// Set this only after the backend publishes its menu-item lookup.
const nutritionPath = process.env.SEARCH_NUTRITION_PATH?.trim() || "/api/menu-items/:id";
if (nutritionPath && !/^\/api\/(?:[\w-]+\/)*:id(?:\/[\w-]+)*$/.test(nutritionPath)) {
  throw new Error("SEARCH_NUTRITION_PATH must be an /api/ path with one :id segment.");
}

const nextConfig: NextConfig = {
  // Keep the browser-test build separate from a running development server.
  distDir: process.env.PLAYWRIGHT_TEST === "1" ? ".next-playwright" : ".next",
  agentRules: false,
  env: { NEXT_PUBLIC_SEARCH_NUTRITION_ENABLED: nutritionPath ? "1" : "0" },
  async rewrites() {
    const backend = process.env.BACKEND_URL || "http://127.0.0.1:3001";
    // /api/users/:path* is the profile-edit family (PUT/DELETE allergies and
    // favorite foods); without it those calls 404 against Next's own router.
    const routes = ["/api/auth/:path*", "/api/authenticate", "/api/users", "/api/users/:path*", "/api/menus", "/api/map/:path*",
      "/api/locations/:id/hours", "/api/locations/:id/is-open",
      "/api/search", "/api/search/partial", "/api/search/best-dining-hall"].map(source => ({ source, destination: `${backend}${source}` }));
    if (nutritionPath) routes.push({ source: "/api/search-nutrition/:id", destination: `${backend}${nutritionPath}` });
    return routes;
  },
  turbopack: {
    root: process.cwd(),
  },
};

export default nextConfig;
