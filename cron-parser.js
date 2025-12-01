#!/usr/bin/env node

/**
 * Cron Expression Parser
 * Parses a cron string and expands each field to show the times at which it will run.
 */

class CronParser {
  constructor() {
    this.fieldRanges = {
      minute: { min: 0, max: 59 },
      hour: { min: 0, max: 23 },
      dayOfMonth: { min: 1, max: 31 },
      month: { min: 1, max: 12 },
      dayOfWeek: { min: 0, max: 6 }
    };

    this.fieldOrder = ['minute', 'hour', 'day of month', 'month', 'day of week'];

    this.namedMonths = {
      JAN: 1, FEB: 2, MAR: 3, APR: 4, MAY: 5, JUN: 6,
      JUL: 7, AUG: 8, SEP: 9, OCT: 10, NOV: 11, DEC: 12
    };

    this.namedDays = {
      SUN: 0, MON: 1, TUE: 2, TUES: 2, WED: 3, THU: 4, THUR: 4, THURS: 4,
      FRI: 5, SAT: 6
    };

    this.specialExpressions = {
      '@yearly': '0 0 1 1 *',
      '@annually': '0 0 1 1 *',
      '@monthly': '0 0 1 * *',
      '@weekly': '0 0 * * 0',
      '@daily': '0 0 * * *',
      '@midnight': '0 0 * * *',
      '@hourly': '0 * * * *'
    };

    this.referenceYears = [2023, 2024, 2025];
  }

  parse(cronString) {
    if (!cronString || typeof cronString !== 'string') {
      throw new Error('Cron expression must be a non-empty string');
    }

    const normalizedExpression = this.normalizeSpecialExpression(cronString.trim());
    const parts = normalizedExpression.split(/\s+/);

    if (parts.length < 6) {
      throw new Error('Invalid cron expression. Expected format: <minute> <hour> <day_of_month> <month> <day_of_week> <command>');
    }

    const [minuteField, hourField, dayOfMonthField, monthField, dayOfWeekField, ...commandParts] = parts;
    const command = commandParts.join(' ').trim();

    if (!command) {
      throw new Error('Invalid cron expression. Command portion is missing');
    }

    const monthValues = this.parseField(monthField, 'month');
    const context = { monthValues }; // Used for rules that depend on the month set

    const parsed = {
      minute: this.parseField(minuteField, 'minute'),
      hour: this.parseField(hourField, 'hour'),
      'day of month': this.parseField(dayOfMonthField, 'day of month', context),
      month: monthValues,
      'day of week': this.parseField(dayOfWeekField, 'day of week', context),
      command
    };

    this.validateDayMonthCombination(parsed['day of month'], parsed.month, dayOfMonthField);

    this.fieldOrder.forEach(fieldName => {
      if (!parsed[fieldName] || parsed[fieldName].length === 0) {
        throw new Error(`Field "${fieldName}" did not produce any values`);
      }
    });

    return parsed;
  }

  normalizeSpecialExpression(cronString) {
    const trimmed = cronString.trim();
    if (!trimmed.startsWith('@')) {
      return cronString;
    }

    const [special, ...rest] = trimmed.split(/\s+/);
    const mapped = this.specialExpressions[special.toLowerCase()];

    if (!mapped) {
      throw new Error(`Unsupported special expression "${special}"`);
    }

    const command = rest.join(' ').trim();
    if (!command) {
      throw new Error(`Command is required when using special expression "${special}"`);
    }

    return `${mapped} ${command}`;
  }

  parseField(field, fieldName, context = {}) {
    const normalizedField = field.trim();
    if (!normalizedField) {
      throw new Error(`Empty value found for field "${fieldName}"`);
    }

    const range = this.resolveFieldRange(fieldName);
    const tokens = normalizedField.split(',');
    const values = new Set();

    tokens.forEach(rawToken => {
      const token = rawToken.trim();
      if (!token) {
        throw new Error(`Empty token encountered in field "${fieldName}"`);
      }

      const expanded = this.expandToken(token, fieldName, range, context);
      expanded.forEach(value => values.add(value));
    });

    return this.sortValues(Array.from(values));
  }

  expandToken(token, fieldName, range, context) {
    if (token === '*') {
      return this.buildRange(range.min, range.max);
    }

    if (token === '?' && (fieldName === 'day of month' || fieldName === 'day of week')) {
      return ['?'];
    }

    if (fieldName === 'day of month') {
      if (token.toUpperCase() === 'L') {
        return this.computeLastDayOfMonth(context.monthValues);
      }

      if (token.toUpperCase() === 'LW') {
        return this.computeLastWeekdayOfMonth(context.monthValues);
      }

      if (/^-?\d+W$/i.test(token)) {
        const day = parseInt(token.slice(0, -1), 10);
        this.ensureWithinRange(day, range, fieldName);
        return this.computeNearestWeekday(day, context.monthValues);
      }
    }

    if (fieldName === 'day of week') {
      if (token.toUpperCase() === 'L') {
        return [6];
      }

      if (/^[A-Z]+L$/i.test(token) || /^\d+L$/.test(token)) {
        const dayToken = token.slice(0, -1);
        const dayValue = this.resolveDayOfWeekValue(dayToken);
        return this.computeLastSpecificWeekday(dayValue, context.monthValues);
      }

      if (token.includes('#')) {
        const [dayPart, occurrencePart] = token.split('#');
        if (!dayPart || !occurrencePart) {
          throw new Error(`Invalid "#" syntax in field "${fieldName}"`);
        }

        const dayValue = this.resolveDayOfWeekValue(dayPart);
        const occurrence = parseInt(occurrencePart, 10);

        if (Number.isNaN(occurrence) || occurrence < 1 || occurrence > 5) {
          throw new Error(`Invalid occurrence number "${occurrencePart}" in field "${fieldName}"`);
        }

        return this.computeNthWeekdayOfMonth(dayValue, occurrence, context.monthValues);
      }
    }

    if (token.includes('/')) {
      return this.handleStepToken(token, fieldName, range, context);
    }

    if (token.includes('-')) {
      return this.handleRangeToken(token, fieldName, range);
    }

    return [this.resolveSingleValue(token, fieldName, range)];
  }

  handleStepToken(token, fieldName, range, context) {
    const [basePart, stepPart] = token.split('/');

    if (!basePart || !stepPart) {
      throw new Error(`Invalid step syntax "${token}" in field "${fieldName}"`);
    }

    const stepValue = parseInt(stepPart, 10);
    if (Number.isNaN(stepValue) || stepValue <= 0) {
      throw new Error(`Invalid step value "${stepPart}" in field "${fieldName}"`);
    }

    let baseValues;

    if (basePart === '*') {
      baseValues = this.buildRange(range.min, range.max);
    } else {
      if (basePart.includes('/')) {
        throw new Error(`Nested steps are not supported in field "${fieldName}"`);
      }

      baseValues = this.expandToken(basePart, fieldName, range, context).filter(value => typeof value === 'number');
    }

    if (baseValues.length === 0) {
      throw new Error(`Step expression "${token}" in field "${fieldName}" did not resolve to a numeric range`);
    }

    const start = baseValues[0];
    const results = baseValues.filter(value => ((value - start) % stepValue) === 0);
    return this.sortValues(results);
  }

  handleRangeToken(token, fieldName, range) {
    const [startToken, endToken] = token.split('-');
    if (!startToken || !endToken) {
      throw new Error(`Invalid range syntax "${token}" in field "${fieldName}"`);
    }

    const startValue = this.resolveSingleValue(startToken, fieldName, range);
    const endValue = this.resolveSingleValue(endToken, fieldName, range);

    if (endValue < startValue) {
      throw new Error(`Range "${token}" in field "${fieldName}" has an end value less than the start value`);
    }

    return this.buildRange(startValue, endValue);
  }

  resolveSingleValue(token, fieldName, range) {
    if (fieldName === 'month') {
      const monthValue = this.resolveMonthValue(token);
      this.ensureWithinRange(monthValue, range, fieldName);
      return monthValue;
    }

    if (fieldName === 'day of week') {
      const dayValue = this.resolveDayOfWeekValue(token);
      this.ensureWithinRange(dayValue, range, fieldName);
      return dayValue;
    }

    const numericValue = parseInt(token, 10);
    if (Number.isNaN(numericValue)) {
      throw new Error(`Invalid value "${token}" in field "${fieldName}"`);
    }

    this.ensureWithinRange(numericValue, range, fieldName);
    return numericValue;
  }

  resolveMonthValue(token) {
    const upper = token.toUpperCase();

    if (this.namedMonths[upper]) {
      return this.namedMonths[upper];
    }

    const numeric = parseInt(token, 10);
    if (Number.isNaN(numeric)) {
      throw new Error(`Invalid month value "${token}"`);
    }

    return numeric;
  }

  resolveDayOfWeekValue(token) {
    const upper = token.toUpperCase();

    if (this.namedDays[upper] !== undefined) {
      return this.namedDays[upper];
    }

    const numeric = parseInt(token, 10);
    if (Number.isNaN(numeric)) {
      throw new Error(`Invalid day-of-week value "${token}"`);
    }

    if (numeric === 7) {
      return 0; // Allow both 0 and 7 for Sunday
    }

    return numeric;
  }

  computeLastDayOfMonth(monthValues = this.buildRange(1, 12)) {
    const results = new Set();
    const months = Array.isArray(monthValues) && monthValues.length > 0 ? monthValues : this.buildRange(1, 12);

    this.referenceYears.forEach(year => {
      months.forEach(month => {
        const lastDay = this.getLastDayForMonth(month, year);
        lastDay.forEach(value => results.add(value));
      });
    });

    return this.sortValues(Array.from(results));
  }

  computeLastWeekdayOfMonth(monthValues = this.buildRange(1, 12)) {
    const results = new Set();
    const months = Array.isArray(monthValues) && monthValues.length > 0 ? monthValues : this.buildRange(1, 12);

    this.referenceYears.forEach(year => {
      months.forEach(month => {
        let day = this.getLastDayForMonth(month, year).slice(-1)[0];
        while (this.isWeekend(year, month, day)) {
          day -= 1;
        }
        results.add(day);
      });
    });

    return this.sortValues(Array.from(results));
  }

  computeNearestWeekday(day, monthValues = this.buildRange(1, 12)) {
    const results = new Set();
    const months = Array.isArray(monthValues) && monthValues.length > 0 ? monthValues : this.buildRange(1, 12);

    this.referenceYears.forEach(year => {
      months.forEach(month => {
        const lastDay = this.getLastDayForMonth(month, year).slice(-1)[0];
        let candidate = Math.min(Math.max(day, 1), lastDay);
        const date = new Date(year, month - 1, candidate);
        const weekday = date.getDay();

        if (weekday === 6) {
          candidate = candidate === 1 ? candidate + 2 : candidate - 1;
        } else if (weekday === 0) {
          candidate = candidate === lastDay ? candidate - 2 : candidate + 1;
        }

        results.add(candidate);
      });
    });

    return this.sortValues(Array.from(results));
  }

  computeLastSpecificWeekday(dayOfWeek, monthValues = this.buildRange(1, 12)) {
    const results = new Set();
    const months = Array.isArray(monthValues) && monthValues.length > 0 ? monthValues : this.buildRange(1, 12);

    this.referenceYears.forEach(year => {
      months.forEach(month => {
        const lastDay = this.getLastDayForMonth(month, year).slice(-1)[0];
        for (let day = lastDay; day >= 1; day -= 1) {
          const date = new Date(year, month - 1, day);
          if (date.getDay() === dayOfWeek) {
            results.add(day);
            break;
          }
        }
      });
    });

    return this.sortValues(Array.from(results));
  }

  computeNthWeekdayOfMonth(dayOfWeek, occurrence, monthValues = this.buildRange(1, 12)) {
    const results = new Set();
    const months = Array.isArray(monthValues) && monthValues.length > 0 ? monthValues : this.buildRange(1, 12);

    this.referenceYears.forEach(year => {
      months.forEach(month => {
        let count = 0;
        const maxDay = this.getLastDayForMonth(month, year).slice(-1)[0];

        for (let day = 1; day <= maxDay; day += 1) {
          const date = new Date(year, month - 1, day);
          if (date.getDay() === dayOfWeek) {
            count += 1;
            if (count === occurrence) {
              results.add(day);
              break;
            }
          }
        }
      });
    });

    if (results.size === 0) {
      throw new Error(`No matches found for expression in day of week field with "#" modifier`);
    }

    return this.sortValues(Array.from(results));
  }

  getLastDayForMonth(month, year) {
    const date = new Date(year, month, 0);
    const lastDay = date.getDate();

    if (month === 2) {
      const previousYearDate = new Date(year - 1, month, 0);
      const altDay = previousYearDate.getDate();
      return this.sortValues([lastDay, altDay]);
    }

    return [lastDay];
  }

  isWeekend(year, month, day) {
    const weekday = new Date(year, month - 1, day).getDay();
    return weekday === 0 || weekday === 6;
  }

  sortValues(values) {
    const numericValues = values.filter(value => typeof value === 'number');
    const nonNumericValues = values.filter(value => typeof value !== 'number');

    numericValues.sort((a, b) => a - b);
    nonNumericValues.sort();

    return [...numericValues, ...nonNumericValues];
  }

  buildRange(start, end) {
    const result = [];
    for (let i = start; i <= end; i += 1) {
      result.push(i);
    }
    return result;
  }

  resolveFieldRange(fieldName) {
    switch (fieldName) {
      case 'minute':
        return this.fieldRanges.minute;
      case 'hour':
        return this.fieldRanges.hour;
      case 'day of month':
        return this.fieldRanges.dayOfMonth;
      case 'month':
        return this.fieldRanges.month;
      case 'day of week':
        return this.fieldRanges.dayOfWeek;
      default:
        throw new Error(`Unknown field "${fieldName}"`);
    }
  }

  ensureWithinRange(value, range, fieldName) {
    if (value < range.min || value > range.max) {
      throw new Error(`Value "${value}" in field "${fieldName}" is out of range (${range.min}-${range.max})`);
    }
  }

  validateDayMonthCombination(dayValues, monthValues, rawDayField) {
    if (!Array.isArray(dayValues) || dayValues.length === 0) {
      return;
    }

    if (dayValues.length === 1 && dayValues[0] === '?') {
      return;
    }

    // Skip validation for expressions that inherently manage day selection (LW, W, L, #)
    const upperRaw = (rawDayField || '').toUpperCase();
    if (upperRaw.includes('LW') || upperRaw.includes('W') || upperRaw.includes('L')) {
      return;
    }

    const numericDayValues = dayValues.filter(value => typeof value === 'number');
    if (numericDayValues.length === 0) {
      return;
    }

    const months = Array.isArray(monthValues) && monthValues.length > 0 ? monthValues : this.buildRange(1, 12);
    const validDays = new Set();

    this.referenceYears.forEach(year => {
      months.forEach(month => {
        const lastDay = new Date(year, month, 0).getDate();
        for (let day = 1; day <= lastDay; day += 1) {
          validDays.add(day);
        }
      });
    });

    const invalidValues = numericDayValues.filter(day => !validDays.has(day));

    if (invalidValues.length > 0) {
      throw new Error(`Invalid day of month value(s) (${invalidValues.join(', ')}) for the selected months`);
    }
  }

  format(parsed) {
    const lines = [];

    this.fieldOrder.forEach(fieldName => {
      const values = parsed[fieldName];
      const label = fieldName.padEnd(14, ' ');
      const valueString = Array.isArray(values) ? values.join(' ') : values;
      lines.push(`${label}${valueString}`);
    });

    lines.push(`${'command'.padEnd(14, ' ')}${parsed.command}`);
    return lines.join('\n');
  }

  parseAndFormat(cronString) {
    return this.format(this.parse(cronString));
  }
}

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

module.exports = CronParser;
