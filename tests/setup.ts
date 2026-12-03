import "dotenv/config";

// Tests must not depend on the developer's local AUTH_SECRET being valid.
process.env.AUTH_SECRET = "test-only-auth-secret-change-me-0123456789";
process.env.SESSION_TTL_HOURS ??= "12";
process.env.APP_URL ??= "http://localhost:3000";
