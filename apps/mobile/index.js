/**
 * Entry point.
 *
 * `react-native-get-random-values` must be imported before anything that needs
 * a secure random number: React Native ships no Web Crypto, so without it
 * `globalThis.crypto` is undefined and the AES key would be unobtainable.
 */
import 'react-native-get-random-values';

import { AppRegistry } from 'react-native';
import { App } from './src/App';
import { name as appName } from './app.json';

AppRegistry.registerComponent(appName, () => App);
