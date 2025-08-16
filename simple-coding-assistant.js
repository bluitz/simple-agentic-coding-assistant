const fs = require('fs');
const { execSync } = require('child_process');
const readline = require('readline');
const OpenAI = require('openai');

// Initialize OpenAI client
const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY || 'your-api-key-here'  // Set via environment variable
});

// Check if API key is set
function checkApiKey() {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey || apiKey === 'your-api-key-here') {
    console.error('\n⚠️  OpenAI API key not found!');
    console.error('Please set your API key:');
    console.error('1. Get your API key from: https://platform.openai.com/api-keys');
    console.error('2. Set it as environment variable: export OPENAI_API_KEY=your-key-here');
    console.error('3. Or create a .env file with: OPENAI_API_KEY=your-key-here\n');
    return false;
  }
  return true;
}

// System goals baked into the first message
const SYSTEM = `You are a coding agent.
- Plan steps before acting
- Use tools to read/edit files and run tests
- Stop when tests pass and diff is minimal
- If something fails, self-review and try again
- When given a task, extract any mentioned file paths from the user's request
- If a file path doesn't exist, use listFiles to find similar files and suggest the best match
- If no exact file is specified, analyze the task to determine which files to work with
- Always confirm the file you're working with before proceeding`;

// Helper functions
function applyUnifiedDiff(path, diff) {
  // Simple implementation: for demo purposes, just write the new content
  // In a real implementation, you'd parse and apply the unified diff
  try {
    fs.writeFileSync(path, diff);
    return `Applied changes to ${path}`;
  } catch (error) {
    return `Error applying changes: ${error.message}`;
  }
}

function describe(goal) {
  // Extract potential file paths from the goal using simple regex
  const filePathMatches = goal.match(/[\w\-\.\/]+\.(js|ts|py|md|json|txt|jsx|tsx|css|html)/g) || [];
  
  if (filePathMatches.length > 0) {
    const suggestedFile = filePathMatches[0];
    return `Goal: ${goal}\n\nSuggested file from task: ${suggestedFile}\nNote: Use tools to verify file exists and find alternatives if needed.`;
  }
  
  return `Goal: ${goal}\n\nNote: No specific file mentioned. Use listFiles or searchCode to identify relevant files for this task.`;
}

function looksDone(content) {
  return content.includes('<DONE>') || content.includes('completed') || content.includes('finished');
}

function truncate(text, maxLength = 1000) {
  return text.length > maxLength ? text.slice(0, maxLength) + '...' : text;
}

function ripgrep(query, dir) {
  // Simple grep alternative for demo
  try {
    return execSync(`grep -r "${query}" ${dir}`, { encoding: 'utf8' });
  } catch (error) {
    return `No matches found for: ${query}`;
  }
}

// Tool surface (tiny interface)
const tools = {
  readFile: ({ path }) => {
    try {
      return fs.readFileSync(path, "utf8");
    } catch (error) {
      return `Error reading file: ${error.message}`;
    }
  },
  editFile: ({ path, content }) => {
    try {
      fs.writeFileSync(path, content);
      return `File ${path} updated successfully`;
    } catch (error) {
      return `Error writing file: ${error.message}`;
    }
  },
  listFiles: ({ dir = ".", pattern = "" }) => {
    try {
      const files = fs.readdirSync(dir, { withFileTypes: true })
        .filter(dirent => dirent.isFile())
        .map(dirent => dirent.name)
        .filter(name => pattern ? name.includes(pattern) : true);
      return `Files in ${dir}:\n${files.join('\n')}`;
    } catch (error) {
      return `Error listing files: ${error.message}`;
    }
  },
  runTests: () => {
    try {
      return execSync("npm test --silent", { encoding: 'utf8' });
    } catch (error) {
      return error.message;
    }
  },
  searchCode: ({ query, dir = "." }) => ripgrep(query, dir),
};

// Real LLM integration using OpenAI
const realLLM = {
  async chat({ model, messages, tools, tool_choice }) {
    try {
      // Convert our tool format to OpenAI's function calling format
      const functions = tools.map(tool => ({
        type: "function",
        function: {
          name: tool.name,
          description: getToolDescription(tool.name),
          parameters: getToolParameters(tool.name)
        }
      }));

      const completion = await openai.chat.completions.create({
        model: model || "gpt-4o-mini",
        messages: messages,
        tools: functions,
        tool_choice: tool_choice === "auto" ? "auto" : undefined,
      });

      const response = completion.choices[0].message;
      
      // Check if the model wants to use a tool
      if (response.tool_calls && response.tool_calls.length > 0) {
        const toolCall = response.tool_calls[0];
        return {
          content: response.content || '',
          tool_call: {
            id: toolCall.id,
            name: toolCall.function.name,
            args: JSON.parse(toolCall.function.arguments)
          }
        };
      }

      // No tool call, just return the content
      return {
        content: response.content
      };
    } catch (error) {
      console.error('OpenAI API Error:', error.message);
      // Fallback to a simple response
      return {
        content: '<DONE>\n<SUMMARY>Error occurred during processing. Please check your API key and try again.</SUMMARY>'
      };
    }
  }
};

// Tool descriptions for OpenAI function calling
function getToolDescription(toolName) {
  const descriptions = {
    readFile: "Read the contents of a file",
    editFile: "Create or edit a file with new content",
    listFiles: "List files in a directory, optionally filtered by pattern",
    runTests: "Run tests to verify code functionality",
    searchCode: "Search for code patterns in the codebase"
  };
  return descriptions[toolName] || "Unknown tool";
}

// Tool parameters for OpenAI function calling
function getToolParameters(toolName) {
  const parameters = {
    readFile: {
      type: "object",
      properties: {
        path: {
          type: "string",
          description: "The file path to read"
        }
      },
      required: ["path"]
    },
    editFile: {
      type: "object", 
      properties: {
        path: {
          type: "string",
          description: "The file path to create or edit"
        },
        content: {
          type: "string",
          description: "The new content for the file"
        }
      },
      required: ["path", "content"]
    },
    listFiles: {
      type: "object",
      properties: {
        dir: {
          type: "string",
          description: "Directory to list files from",
          default: "."
        },
        pattern: {
          type: "string",
          description: "Optional pattern to filter files by name"
        }
      },
      required: []
    },
    runTests: {
      type: "object",
      properties: {},
      required: []
    },
    searchCode: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: "The search query pattern"
        },
        dir: {
          type: "string", 
          description: "Directory to search in",
          default: "."
        }
      },
      required: ["query"]
    }
  };
  return parameters[toolName] || { type: "object", properties: {}, required: [] };
}

// Single LLM call helper that supports tool use
async function think(messages) {
  return realLLM.chat({
    model: "gpt-4o-mini", // OpenAI model
    messages,
    tools: [
      // tool *specs* only
      { name: "readFile" },
      { name: "editFile" },
      { name: "listFiles" },
      { name: "runTests" },
      { name: "searchCode" },
    ],
    tool_choice: "auto", // let LLM pick the tool
  });
}

async function solve(goal) {
  let messages = [
    { role: "system", content: SYSTEM },
    { role: "user", content: describe(goal) },
  ];

  let iterations = 0;
  const maxIterations = 10; // Prevent infinite loops

  while (iterations < maxIterations) {
    iterations++;
    console.log(`Step ${iterations}: Thinking...`);
    
    const res = await think(messages);
    console.log(`Agent response: ${res.content}`);

    if (res.tool_call) {
      // First add the assistant's message with tool_calls to the conversation
      messages.push({
        role: "assistant",
        content: res.content || null,
        tool_calls: [{
          id: res.tool_call.id,
          type: "function",
          function: {
            name: res.tool_call.name,
            arguments: JSON.stringify(res.tool_call.args)
          }
        }]
      });

      // LLM chose a tool
      const { id, name, args } = res.tool_call;
      console.log(`Using tool: ${name} with args:`, args);
      
      try {
        const output = await tools[name](args);
        console.log(`Tool output: ${truncate(output, 200)}`);
        messages.push({ 
          role: "tool", 
          tool_call_id: id,
          content: truncate(output) 
        });
        continue; // loop: LLM will see tool output next
      } catch (error) {
        const errorMsg = `Tool error: ${error.message}`;
        console.log(errorMsg);
        messages.push({ 
          role: "tool", 
          tool_call_id: id,
          content: errorMsg 
        });
        continue;
      }
    }

    // No tool? Add assistant's message and check if done
    if (res.content) {
      messages.push({
        role: "assistant", 
        content: res.content
      });
    }

    if (looksDone(res.content)) {
      return finalize(res.content); // e.g., show summary + final diffs
    }

    // Add a message to continue processing if not done
    messages.push({
      role: "user",
      content: `Continue with the task. If you've completed the analysis and created an improved file, mark completion with <DONE>.`,
    });
  }

  // If we reach max iterations, force completion
  return finalize('<DONE>\n<SUMMARY>Task completed after maximum iterations.</SUMMARY>');
}

function finalize(modelOutput) {
  const isDone = modelOutput.includes("<DONE>");
  if (!isDone) {
    throw new Error("Tried to finalize without a <DONE> marker.");
  }

  // Try to extract a brief summary (fallback to the whole output)
  const summaryMatch = modelOutput.match(/<SUMMARY>([\s\S]*?)<\/SUMMARY>/i);
  const summary = summaryMatch ? summaryMatch[1].trim() : modelOutput.trim();

  // Collect any diff-like blocks the model emitted
  const diffBlockRegex = /```(?:diff|patch|udiff|unified)[\s\S]*?```/gi;
  const diffs = [];
  let match;
  while ((match = diffBlockRegex.exec(modelOutput)) !== null) {
    diffs.push(match[0]);
  }

  // Present nicely for humans
  console.log("\n=== Summary ===\n");
  console.log(summary);
  if (diffs.length) {
    console.log("\n=== Final Diffs ===\n");
    console.log(diffs.join("\n\n"));
  }

  // Hand back a structured result for programmatic use
  return { summary, diffs, raw: modelOutput };
}

// Main function to accept user input and process files
async function main() {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
  });

  function askQuestion(question) {
    return new Promise(resolve => {
      rl.question(question, answer => resolve(answer));
    });
  }

  try {
    console.log('=== Simple Agentic Coding Assistant ===\n');
    
    // Check API key before proceeding
    if (!checkApiKey()) {
      rl.close();
      return;
    }
    
    // Get user prompt (including file path if specified)
    const prompt = await askQuestion('Enter your coding task (include file path if specific file needed): ');
    
    console.log('\n=== Processing ===\n');
    
    // Run the solver - LLM will handle file path resolution
    const result = await solve(prompt);
    
    console.log('\n=== Task Complete ===');
    
  } catch (error) {
    console.error('Error:', error.message);
  } finally {
    rl.close();
  }
}

// Export functions for testing
module.exports = { 
  solve, 
  finalize, 
  describe, 
  tools, 
  think 
};

// Run the main function if this script is executed directly
if (require.main === module) {
  main().catch(console.error);
}
