const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// `expo-sqlite` runs on web through WebAssembly. Only the desktop preview uses it
// (`npm run web:preview`); phones use the native module.
config.resolver.assetExts.push('wasm');
// The 3D trainer ships as one self-contained page that the WebView loads (assets/trainer).
if (!config.resolver.assetExts.includes('html')) config.resolver.assetExts.push('html');

config.server.enhanceMiddleware = (middleware) => (req, res, next) => {
  res.setHeader('Cross-Origin-Embedder-Policy', 'credentialless');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  return middleware(req, res, next);
};

module.exports = config;
