module.exports = {
  // The 0.86 template's jest.config references this preset but its package.json
  // never declares it as a devDependency, so `npm test` fails on a fresh scaffold.

  preset: '@react-native/jest-preset',
  setupFiles: ['<rootDir>/jest.setup.js'],
  setupFilesAfterEnv: ['<rootDir>/jest.setup-after-env.js'],
  // These ship untranspiled ESM and must go through Babel. `immer` and
  // `reselect` arrive transitively through Redux Toolkit.
  transformIgnorePatterns: [
    'node_modules/(?!(?:@react-native|react-native|@react-navigation|redux-persist|react-redux|@reduxjs|immer|reselect|redux)/)',
  ],
  collectCoverageFrom: [
    'src/**/*.{ts,tsx}',
    '!src/**/*.d.ts',
    '!src/**/*.spec.{ts,tsx}',
    '!src/test-utils.tsx',
    // Wiring, not logic: App.tsx and the navigator are covered by driving the
    // real app, and config.ts is a pair of constants.
    '!src/App.tsx',
    '!src/app/config.ts',
    '!src/navigation/**',
  ],
  coverageThreshold: {
    global: {
      branches: 80,
      functions: 80,
      lines: 80,
      statements: 80,
    },
  },
  coverageDirectory: 'coverage',
};
