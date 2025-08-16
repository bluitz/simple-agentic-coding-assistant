# Simple Agentic Coding Assistant

This is a demo of the simplest coding assistant that can be implemented with the least amount of code for teaching programmers about the basics of agentic coding assistants.

## Features

- Accepts user prompts for coding tasks
- Reads and analyzes files
- Uses AI to generate improved code
- Outputs fixes to new files
- Real LLM integration with OpenAI

## Setup

1. **Install dependencies:**

   ```bash
   npm install
   ```

2. **Set up your OpenAI API key:**

   - Get your API key from: https://platform.openai.com/api-keys
   - Copy `env-example.txt` to `.env` and add your API key:

   ```bash
   cp env-example.txt .env
   # Edit .env and add your API key
   ```

   Or set it as an environment variable:

   ```bash
   export OPENAI_API_KEY=your-api-key-here
   ```

## Usage

### Interactive Mode

Run the main program and follow the prompts:

```bash
node simple-coding-assistant.js
```

When prompted:

1. **Enter your coding task**: e.g., "Add error handling and improve code quality"
2. **Enter the file path**: e.g., "sample-input.js" (specific file, not a directory)

### Programmatic Usage

```javascript
const { solve } = require("./simple-coding-assistant.js");

async function example() {
  const goal = "Add error handling to this code";
  const filePath = "sample-input.js";

  const result = await solve(goal, filePath);
  console.log("Task completed:", result.summary);
}
```

## Architecture

The assistant demonstrates core agentic patterns:

1. **System Message**: Defines the agent's behavior and goals
2. **Tool Surface**: Simple interface for file operations (read, edit, test, search)
3. **LLM Integration**: Real OpenAI API calls with function calling
4. **Iterative Reasoning**: Agent loops until task completion
5. **Self-Review**: Built-in completion checking

## Tools Available

- `readFile`: Read file contents
- `editFile`: Create or modify files
- `runTests`: Run test commands
- `searchCode`: Search codebase patterns

## Example Files

- `sample-input.js` - Example input file for testing
- `simple-coding-assistant_fixed.js` - Example output file

## Learning Objectives

This demo teaches:

- Basic agentic architecture patterns
- LLM tool/function calling
- Iterative AI reasoning loops
- File I/O automation
- Error handling in AI systems

Perfect for understanding how modern coding assistants work under the hood!
