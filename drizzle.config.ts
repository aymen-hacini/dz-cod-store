import { defineConfig } from "drizzle-kit";
import { databaseUrl } from "./src/db/url";

const { url, ssl } = databaseUrl("migrate");

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: { url: ssl ? `${url}${url.includes("?") ? "&" : "?"}sslmode=require` : url },
});
