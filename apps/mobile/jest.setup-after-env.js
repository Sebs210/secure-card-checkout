/* eslint-env jest */

// Fetch is mocked per test; leaving a real one in place would let a forgotten
// mock hit the network and make the suite flaky rather than red.
beforeEach(() => {
  global.fetch = jest.fn(() => Promise.reject(new Error('fetch was not mocked')));
});

afterEach(() => {
  jest.clearAllMocks();
});
