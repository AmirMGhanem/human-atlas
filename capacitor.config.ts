import type {CapacitorConfig} from '@capacitor/cli';

// Offline-only shell: no server.url, so the WebView loads the bundled dist/ from capacitor://localhost.
const config:CapacitorConfig={
 appId:'com.burrowcode.bodyexplorer',
 appName:'Body Explorer',
 webDir:'dist',
 ios:{
  contentInset:'never',
  backgroundColor:'#010203',
  // Lets Safari's Web Inspector attach to TestFlight builds (iOS 16.4+). Turned off for App Store release.
  webContentsDebuggingEnabled:process.env.CAP_RELEASE!=='1',
 },
};
export default config;
