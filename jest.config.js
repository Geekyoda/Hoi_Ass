module.exports = {
  testEnvironment: 'node',
  testMatch: ['**/tests/**/*.test.js'],
  maxWorkers: 1,
  collectCoverageFrom: ['cron-parser.js'],
  coverageDirectory: 'coverage',
};
