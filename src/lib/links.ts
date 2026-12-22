import * as WebBrowser from 'expo-web-browser';

/** The public privacy policy (docs/PRIVACY.md on `main`). Apple requires a link to it inside the app. */
export const PRIVACY_URL = 'https://github.com/officialxndr/KUfit/blob/main/docs/PRIVACY.md';

export const openLink = (url: string) => { WebBrowser.openBrowserAsync(url).catch(() => {}); };
