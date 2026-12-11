import type { CapacitorConfig } from "@capacitor/cli";

// The Android app opens the live site so it always runs the latest version.
const config: CapacitorConfig = {
  appId: "app.iamsecret",
  appName: "IamSecret",
  webDir: "public",
  server: { url: "https://amireallysecret.lovable.app", cleartext: false },
  android: { backgroundColor: "#0b0d0c" },
};
export default config;
