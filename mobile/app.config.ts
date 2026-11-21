import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * Extends app.json. EXPO_BASE_URL lets the web build live under a sub-path, e.g. GitHub Pages
 * serves project sites at https://<user>.github.io/<repo>/, so the deploy workflow sets
 * EXPO_BASE_URL=/<repo>. Locally it is empty and the app runs at the root.
 */
export default ({ config }: ConfigContext): ExpoConfig => ({
  ...(config as ExpoConfig),
  experiments: {
    ...config.experiments,
    baseUrl: process.env.EXPO_BASE_URL || undefined,
  },
});
