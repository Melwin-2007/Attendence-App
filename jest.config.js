module.exports = {
  preset: 'jest-expo',
  testTimeout: 20000,
  testMatch: ['**/__tests__/**/*.test.js'],
  moduleNameMapper: {
    // Force ExcelJS's transitive `uuid` dependency to its CommonJS build under jest-expo.
    '^uuid$': '<rootDir>/node_modules/uuid/dist/index.js',
  },
  collectCoverageFrom: [
    'src/**/*.js',
    '!src/**/__tests__/**',
  ],
};
