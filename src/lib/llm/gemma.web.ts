// The desktop preview has no llama.cpp. Metro picks this file on web so the native module never loads.
export async function describeImageJson(): Promise<string> {
  throw new Error('AI on the phone isn’t available in the preview.');
}
export const isScanning = () => false;
