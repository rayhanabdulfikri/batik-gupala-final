import { betterAuth } from "better-auth";
import { openAPI } from "better-auth/plugins";
import { pool } from "../config/db.js";
import { env } from "../config/env.js";
import { ROLES } from "../constants.js";

export const auth = betterAuth({
  database: pool,
  secret: env.BETTER_AUTH_SECRET,
  baseURL: env.BETTER_AUTH_URL,
  trustedOrigins: env.CORS_ORIGIN.split(","),
  emailAndPassword: { enabled: true },
  // Menghasilkan skema OpenAPI untuk endpoint /api/auth/*, digabung ke /docs.
  plugins: [openAPI({ disableDefaultReference: true })],
  user: {
    additionalFields: {
      // input:false -> pengguna tidak bisa menentukan role sendiri saat sign up
      role: {
        type: "string",
        required: false,
        defaultValue: ROLES.EXECUTIVE,
        input: false,
      },
    },
  },
});
