export function getGoogleOAuthConfig() {
  const config = {
    clientId: process.env.GOOGLE_CLIENT_ID,
    clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    redirectUri: process.env.GOOGLE_REDIRECT_URI,
  };

  if (!config.clientId || !config.clientSecret || !config.redirectUri) {
    return null;
  }

  return config;
}
