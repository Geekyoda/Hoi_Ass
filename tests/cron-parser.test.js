const CronParser = require('../cron-parser');

describe('CronParser', () => {
  let parser;

  beforeEach(() => {
    parser = new CronParser();
  });

  describe('parseField', () => {
    test('should parse wildcard (*)', () => {
      const result = parser.parseField('*', 'minute');
      expect(result).toEqual([0, 1, 2, 3, 4, 5]);
    });

    test('should parse single number', () => {
      const result = parser.parseField('5', 'minute');
      expect(result).toEqual([5]);
    });

    test('should parse range (x-y)', () => {
      const result = parser.parseField('1-5', 'minute');
      expect(result).toEqual([1, 2, 3, 4, 5]);
    });

    test('should parse list (x,y,z)', () => {
      const result = parser.parseField('1,15', 'day of month');
      expect(result).toEqual([1, 15]);
    });

    test('should parse step values (*/n)', () => {
      const result = parser.parseField('*/15', 'minute');
      expect(result).toEqual([0, 15, 30, 45]);
    });

    test('should parse step values with range (x-y/n)', () => {
      const result = parser.parseField('10-30/5', 'minute');
      expect(result).toEqual([10, 15, 20, 25, 30]);
    });

    test('should parse complex list with ranges', () => {
      const result = parser.parseField('1,3-5,10', 'minute');
      expect(result).toEqual([1, 3, 4, 5, 10]);
    });
  });

  describe('parse', () => {
    test('should parse the example cron expression correctly', () => {
      const result = parser.parse('*/15 0 1,15 * 1-5 /usr/bin/find');
      
      expect(result.minute).toEqual([0, 15, 30, 45]);
      expect(result.hour).toEqual([0]);
      expect(result['day of month']).toEqual([1, 15]);
      expect(result.month).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
      expect(result['day of week']).toEqual([1, 2, 3, 4, 5]);
      expect(result.command).toBe('/usr/bin/find');
    });

    test('should parse all wildcards', () => {
      const result = parser.parse('* * * * * /usr/bin/command');
      
      expect(result.minute).toHaveLength(60);
      expect(result.hour).toHaveLength(24);
      expect(result['day of month']).toHaveLength(31);
      expect(result.month).toHaveLength(12);
      expect(result['day of week']).toHaveLength(7);
      expect(result.command).toBe('/usr/bin/command');
    });

    test('should parse single values', () => {
      const result = parser.parse('30 12 15 6 3 /usr/bin/backup');
      
      expect(result.minute).toEqual([30]);
      expect(result.hour).toEqual([12]);
      expect(result['day of month']).toEqual([15]);
      expect(result.month).toEqual([6]);
      expect(result['day of week']).toEqual([3]);
      expect(result.command).toBe('/usr/bin/backup');
    });

    test('should parse command with spaces and arguments', () => {
      const result = parser.parse('0 0 * * * /usr/bin/find /var/log -type f -delete');
      
      expect(result.command).toBe('/usr/bin/find /var/log -type f -delete');
    });

    test('should reject invalid day of week tokens', () => {
      expect(() => parser.parse('0 0 * * X /usr/bin/backup')).toThrow('Invalid day-of-week value "X"');
    });

    test('should support named months and days', () => {
      const result = parser.parse('0 12 1 JAN MON /usr/bin/report');

      expect(result.month).toEqual([1]);
      expect(result['day of week']).toEqual([1]);
    });

    test('should support special expressions', () => {
      const result = parser.parse('@monthly /usr/bin/cleanup');

      expect(result.minute).toEqual([0]);
      expect(result.hour).toEqual([0]);
      expect(result['day of month']).toEqual([1]);
      expect(result.month).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    });

    test('should support question mark in day of month', () => {
      const result = parser.parse('0 0 ? JAN MON /usr/bin/check');
      expect(result['day of month']).toEqual(['?']);
    });

    test('should support last day of month', () => {
      const result = parser.parse('0 0 L JAN * /usr/bin/last-day');
      expect(result['day of month']).toEqual([31]);
    });

    test('should support nearest weekday', () => {
      const result = parser.parse('0 0 15W * * /usr/bin/payroll');
      expect(result['day of month']).toEqual(expect.arrayContaining([14, 15, 16]));
    });

    test('should support nth weekday notation', () => {
      const result = parser.parse('0 0 * * 5#3 /usr/bin/review');
      expect(result['day of week'].length).toBeGreaterThan(0);
      expect(result['day of week']).toEqual(expect.arrayContaining([15, 16, 17, 18, 19, 20, 21]));
    });

    test('should validate day and month combinations', () => {
      expect(() => parser.parse('0 0 31 2 * /usr/bin/invalid')).toThrow('Invalid day of month value(s) (31) for the selected months');
    });

    test('should throw error for invalid cron expression', () => {
      expect(() => {
        parser.parse('* * *');
      }).toThrow('Invalid cron expression');
    });
  });

  describe('format', () => {
    test('should format output correctly with proper spacing', () => {
      const parsed = {
        minute: [0, 15, 30, 45],
        hour: [0],
        'day of month': [1, 15],
        month: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
        'day of week': [1, 2, 3, 4, 5],
        command: '/usr/bin/find'
      };

      const output = parser.format(parsed);
      const lines = output.split('\n');

      expect(lines[0]).toBe('minute        0 15 30 45');
      expect(lines[1]).toBe('hour          0');
      expect(lines[2]).toBe('day of month  1 15');
      expect(lines[3]).toBe('month         1 2 3 4 5 6 7 8 9 10 11 12');
      expect(lines[4]).toBe('day of week   1 2 3 4 5');
      expect(lines[5]).toBe('command       /usr/bin/find');
    });
  });

  describe('parseAndFormat', () => {
    test('should parse and format in one call', () => {
      const output = parser.parseAndFormat('*/15 0 1,15 * 1-5 /usr/bin/find');
      
      expect(output).toContain('minute        0 15 30 45');
      expect(output).toContain('hour          0');
      expect(output).toContain('day of month  1 15');
      expect(output).toContain('month         1 2 3 4 5 6 7 8 9 10 11 12');
      expect(output).toContain('day of week   1 2 3 4 5');
      expect(output).toContain('command       /usr/bin/find');
    });

    test('should handle complex step expressions', () => {
      const output = parser.parseAndFormat('*/10 */6 1-15/2 */3 0-6/2 /usr/bin/task');
      
      expect(output).toContain('minute        0 10 20 30 40 50');
      expect(output).toContain('hour          0 6 12 18');
      expect(output).toContain('day of month  1 3 5 7 9 11 13 15');
      expect(output).toContain('day of week   0 2 4 6');
    });
  });
});
