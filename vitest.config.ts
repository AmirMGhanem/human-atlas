import {defineConfig} from 'vitest/config';

// The Vite app's root is web/; unit tests live beside the code in app/ and run in Node.
export default defineConfig({test:{root:'.',include:['app/**/*.test.ts','scripts/**/*.test.mjs'],environment:'node'}});
