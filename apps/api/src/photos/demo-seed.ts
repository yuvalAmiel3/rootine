// The demo account's history photos (Monty's "yellow leaves" and "healthy" photos) are not uploads: they are
// static images that ship with the web app, in apps/web/public/demo. Their rows use a storage key that starts
// with this prefix and has no file in photo storage, so nothing in storage may ever be deleted for them.
export const DEMO_SEED_PREFIX = 'demo-seed/';

export const isDemoSeedKey = (storageKey: string): boolean => storageKey.startsWith(DEMO_SEED_PREFIX);

/** "demo-seed/monty-sick.webp" is served by the web app at "/demo/monty-sick.webp". */
export const demoSeedUrl = (storageKey: string): string => `/demo/${storageKey.slice(DEMO_SEED_PREFIX.length)}`;
