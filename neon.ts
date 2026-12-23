import { defineConfig } from "@neon/config/v1";

// Neon infrastructure owned by the Cohorta production branch.
// The evidence bucket is private and is also created on child branches.
export default defineConfig({
  buckets: {
    "cohorta-evidence": {},
  },
});
