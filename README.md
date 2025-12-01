# Cron Expression Parser

A command-line JavaScript/Node.js application that parses standard cron expressions and expands each field to show the times at which it will run.

## Features

This parser supports the standard 5-field cron format:
- **Minute** (0-59)
- **Hour** (0-23)
- **Day of Month** (1-31)
- **Month** (1-12)
- **Day of Week** (0-6, where 0 = Sunday, 6 = Saturday)

### Supported Syntax

- `*` – All values (e.g., `*` in the minute field means every minute)
- `number` – Specific value (e.g., `5`)
- `range` – Range of values (e.g., `1-5` means 1, 2, 3, 4, 5)
- `list` – List of values (e.g., `1,15,30` means 1, 15, and 30)
- `step` – Step values (e.g., `*/15` means every 15 units, `1-10/2` means 1, 3, 5, 7, 9)
- `?` – No specific value (allowed in day-of-month and day-of-week)
- `L` / `LW` – Last day of month and last weekday of the month
- `W` – Nearest weekday to a given day (e.g., `15W`)
- `#` – Nth weekday of the month (e.g., `5#3` = third Friday)
- Named months (`JAN`, `FEB`, …) and named weekdays (`MON`, `TUE`, …)
- Special strings (`@yearly`, `@monthly`, `@weekly`, `@daily`, `@hourly`, etc.)

### Not Supported

- Non-standard 6 or 7 field formats
- `@reboot` (cannot be represented as an expanded schedule)

## Requirements

- Node.js 14.x or higher
- npm (comes with Node.js)

## Installation

1. Clone or download this repository
2. Navigate to the project directory
3. Install dependencies:
   ```bash
   npm install
   ```

## Usage

### Linux/macOS

```bash
node cron-parser.js "*/15 0 1,15 * 1-5 /usr/bin/find"
```

### Windows PowerShell

```powershell
node cron-parser.js "*/15 0 1,15 * 1-5 /usr/bin/find"
```

### Example Output

For the input:
```
*/15 0 1,15 * 1-5 /usr/bin/find
```

The output will be:
```
minute        0 15 30 45
hour          0
day of month  1 15
month         1 2 3 4 5 6 7 8 9 10 11 12
day of week   1 2 3 4 5
command       /usr/bin/find
```

### More Examples

1. **Every day at midnight:**
   ```bash
   node cron-parser.js "0 0 * * * /usr/bin/backup"
   ```

2. **Every 5 minutes during working hours on weekdays:**
   ```bash
   node cron-parser.js "*/5 9-17 * * 1-5 /usr/bin/check_status"
   ```

3. **First day of every quarter:**
   ```bash
   node cron-parser.js "0 0 1 1,4,7,10 * /usr/bin/quarterly_report"
   ```

## Running Tests

The project includes a comprehensive test suite. To run the tests:

### Simple Test Runner (Recommended)
```bash
node simple-test.js
```

This runs all tests and displays results clearly without external dependencies.

### Jest (Alternative)
```bash
npm test
```

Note: Jest may have memory issues on some Windows systems. Use the simple test runner if you encounter problems.

## Project Structure

```
.
├── cron-parser.js              # Main parser implementation
├── simple-test.js              # Simple test runner (no dependencies)
├── package.json                # Node.js dependencies and scripts
├── jest.config.js              # Jest configuration
├── README.md                   # This file
└── tests/
    └── cron-parser.test.js     # Jest test suite
```

## Implementation Details

The parser works by:
1. Splitting the cron string into 6 parts (5 time fields + command)
2. Parsing each time field according to its syntax (*, numbers, ranges, lists, steps)
3. Expanding each field to its full list of values
4. Validating day-of-month selections against the chosen months
5. Formatting the output as a table with field names in the first 14 columns

The implementation uses no external cron parsing libraries, only standard Node.js features.

### Key Components

- **CronParser class**: Main parser with methods for:
  - `parseField()`: Parses individual cron field expressions
  - `parse()`: Parses complete cron expression
  - `format()`: Formats parsed output as a table
  - `parseAndFormat()`: Combined parse and format operation

## Limitations

- Output represents expanded numeric values; contextual modifiers like `5#3` are rendered as the specific day numbers they can occur on
- Evaluation of `W`, `L`, and `#` uses multiple reference years (2023-2025) to capture all possible occurrences
- Does not handle timezone considerations
- Command parsing is basic (splits on first 5 spaces)

## Future Enhancements

Potential features that could be added:
- CLI options to specify the reference year(s) used for modifiers like `W`, `LW`, and `#`
- Support for `@reboot`
- Richer error reporting that suggests corrections for invalid tokens
- Optional JSON output mode for downstream tooling

## License

This project is provided as-is for educational and assessment purposes.
