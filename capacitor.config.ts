import type { CapacitorConfig } from "@capacitor/cli";

// Bundle ID — must match the App ID you register in your Apple Developer
// account before this can be built/signed. Change this to your own
// reverse-domain identifier (e.g. com.yourcompany.networknext).
const config: CapacitorConfig = {
  appId: "com.networknext.app",
  appName: "NetworkNext",
  webDir: "ios-shell/www",
  server: {
    // The live, deployed URL of the Next.js app (see DEPLOYMENT.md).
    // The native shell loads this URL directly — there is no bundled
    // web build inside the app itself, so this MUST be a real, reachable
    // HTTPS URL before you build for a device or submit to the App Store.
    url: process.env.NETWORKNEXT_APP_URL || "https://YOUR-DEPLOYED-APP-URL.example.com",
    cleartext: false,
  },
  ios: {
    contentInset: "automatic",
  },
};

export default config;
