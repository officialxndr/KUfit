import * as WebBrowser from 'expo-web-browser';

/**
 * The outside "Buy the dev a coffee" page (Ko-fi), on Android only. This file is `.android.ts` so the address
 * is never in the iOS app: Apple rejected 1.0 for taking tips outside In-App Purchase. Google Play bars
 * Play Billing for pure tips, so there the browser link is the right way.
 */
export const openSupport = () => {
  WebBrowser.openBrowserAsync('https://ko-fi.com/haleapp').catch(() => {});
};
