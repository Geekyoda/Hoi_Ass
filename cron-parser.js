#!/usr/bin/env node

/**
 * Cron Expression Parser
 * Parses a cron string and expands each field to show the times at which it will run.
 */

class CronParser {
  constructor() {
    // Define valid ranges for each field
    this.fieldRanges = {
      minute: { min: 0, max: 59 },
      hour: { min: 0, max: 23 },
      dayOfMonth: { min: 1, max: 31 },
      month: { min: 1, max: 12 },
      dayOfWeek: { min: 0, max: 6 }
    };

    this.fieldNames = [
      'minute',
      'hour',
      'day of month',
      'month',
      'day of week'
    ];
  }

  /**
   * Parse a single cron field and return all matching values
   * @param {string} field - The cron field expression (e.g., "* /15", "1-5", "1,15")
   * @param {number} min - Minimum value for the field
   * @param {number} max - Maximum value for the field
   * @returns {number[]} - Array of all matching values
   */
  parseField(field, min, max) {
    const values = new Set();

    // Handle wildcard (*)
    if (field === '*') {
      for (let i = min; i <= max; i++) {
        values.add(i);
      }
      return Array.from(values).sort((a, b) => a - b);
    }

    // Handle step values (*/n or x-y/n)
    if (field.includes('/')) {
      const [range, step] = field.split('/');
      const stepValue = parseInt(step, 10);
      
      let start = min;
      let end = max;

      if (range !== '*') {
        if (range.includes('-')) {
          [start, end] = range.split('-').map(n => parseInt(n, 10));
        } else {
          start = parseInt(range, 10);
        }
      }

      for (let i = start; i <= end; i += stepValue) {
        if (i >= min && i <= max) {
          values.add(i);
        }
      }
      return Array.from(values).sort((a, b) => a - b);
    }

    // Handle ranges (x-y)
    if (field.includes('-')) {
      const [start, end] = field.split('-').map(n => parseInt(n, 10));
      for (let i = start; i <= end; i++) {
        if (i >= min && i <= max) {
          values.add(i);
        }
      }
      return Array.from(values).sort((a, b) => a - b);
    }

    // Handle lists (x,y,z)
    if (field.includes(',')) {
      const parts = field.split(',');
      parts.forEach(part => {
        const parsed = this.parseField(part.trim(), min, max);
        parsed.forEach(v => values.add(v));
      });
      return Array.from(values).sort((a, b) => a - b);
    }

    // Handle single number
    const num = parseInt(field, 10);
    if (!isNaN(num) && num >= min && num <= max) {
      values.add(num);
    }

    return Array.from(values).sort((a, b) => a - b);
  }

  /**
   * Parse a complete cron expression
   * @param {string} cronString - The complete cron expression
   * @returns {object} - Parsed cron expression with expanded fields
   */
  parse(cronString) {
    const parts = cronString.trim().split(/\s+/);

    if (parts.length < 6) {
      throw new Error('Invalid cron expression. Expected format: <minute> <hour> <day_of_month> <month> <day_of_week> <command>');
    }

    const [minute, hour, dayOfMonth, month, dayOfWeek, ...commandParts] = parts;
    const command = commandParts.join(' ');

    const result = {
      minute: this.parseField(minute, this.fieldRanges.minute.min, this.fieldRanges.minute.max),
      hour: this.parseField(hour, this.fieldRanges.hour.min, this.fieldRanges.hour.max),
      'day of month': this.parseField(dayOfMonth, this.fieldRanges.dayOfMonth.min, this.fieldRanges.dayOfMonth.max),
      month: this.parseField(month, this.fieldRanges.month.min, this.fieldRanges.month.max),
      'day of week': this.parseField(dayOfWeek, this.fieldRanges.dayOfWeek.min, this.fieldRanges.dayOfWeek.max),
      command: command
    };

    return result;
  }

  /**
   * Format the parsed cron expression as a table
   * @param {object} parsed - The parsed cron expression
   * @returns {string} - Formatted output
   */
  format(parsed) {
    const output = [];
    
    this.fieldNames.forEach(fieldName => {
      const values = parsed[fieldName];
      const fieldLabel = fieldName.padEnd(14, ' ');
      const valueString = values.join(' ');
      output.push(`${fieldLabel}${valueString}`);
    });

    // Add command
    const commandLabel = 'command'.padEnd(14, ' ');
    output.push(`${commandLabel}${parsed.command}`);

    return output.join('\n');
  }

  /**
   * Parse and format a cron expression
   * @param {string} cronString - The complete cron expression
   * @returns {string} - Formatted output
   */
  parseAndFormat(cronString) {
    const parsed = this.parse(cronString);
    return this.format(parsed);
  }
}

// Main execution
if (require.main === module) {
  const args = process.argv.slice(2);

  if (args.length === 0) {
    console.error('Error: No cron expression provided');
    console.error('Usage: node cron-parser.js "<cron_expression>"');
    console.error('Example: node cron-parser.js "*/15 0 1,15 * 1-5 /usr/bin/find"');
    process.exit(1);
  }

  const cronExpression = args.join(' ');
  const parser = new CronParser();

  try {
    const output = parser.parseAndFormat(cronExpression);
    console.log(output);
  } catch (error) {
    console.error(`Error: ${error.message}`);
    process.exit(1);
  }
}

// Export for testing
module.exports = CronParser;
