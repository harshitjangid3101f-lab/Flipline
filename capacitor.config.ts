import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.flipline.game',
  appName: 'FLIPLINE',
  webDir: 'dist',
  bundledWebRuntime: false,
  android: {
    backgroundColor: '#080718',
  },
  server: {
    androidScheme: 'https',
  },
};

export default config;
