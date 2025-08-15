const fs = require('fs');
const { execSync } = require('child_process');
const readline = require('readline');

// System goals baked into the first message
const SYSTEM = `You are a coding agent.
- Plan steps before acting
- Use tools to read/edit files and run tests
- Stop when tests pass and diff is minimal
- If something fails, self-review and try again`;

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

function describe(goal, filePath) {
  const fileContent = fs.existsSync(filePath) ? fs.readFileSync(filePath, 'utf8') : 'File not found';
  return `Goal: ${goal}\n\nFile to analyze/fix: ${filePath}\n\nFile content:\n${fileContent}`;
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
  readFile: ({ path }) => fs.readFileSync(path, "utf8"),
  editFile: ({ path, content }) => {
    fs.writeFileSync(path, content);
    return `File ${path} updated successfully`;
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

// Mock LLM for demo purposes (replace with real LLM integration)
const mockLLM = {
  async chat({ messages }) {
    const lastMessage = messages[messages.length - 1];
    
    // Simple pattern matching to demonstrate agent behavior
    if (lastMessage.content.includes('Goal:')) {
      // Extract the original file path from the goal message
      const originalPath = getOriginalFilePath(lastMessage.content);
      return {
        content: 'I need to analyze the file first.',
        tool_call: { name: 'readFile', args: { path: originalPath } }
      };
    }
    
    if (lastMessage.role === 'tool' && lastMessage.name === 'readFile') {
      // After reading file, decide what to do
      const fileContent = lastMessage.content;
      if (fileContent.includes('function') || fileContent.includes('def')) {
        const originalPath = getOriginalFilePath(messages[1].content);
        const outputPath = extractFilePath(messages[1].content);
        return {
          content: 'I found code that needs improvement. Let me create a fixed version.',
          tool_call: { 
            name: 'editFile', 
            args: { 
              path: outputPath, 
              content: improveCode(fileContent) 
            } 
          }
        };
      }
    }
    
    return {
      content: '<DONE>\n<SUMMARY>Analysis complete. I have read the file and created an improved version.</SUMMARY>'
    };
  }
};

function getOriginalFilePath(content) {
  const match = content.match(/File to analyze\/fix: (.+)/);
  return match ? match[1] : 'input.txt';
}

function extractFilePath(content) {
  const match = content.match(/File to analyze\/fix: (.+)/);
  const originalPath = match ? match[1] : 'input.txt';
  // Clean up the path and create a proper output filename
  const cleanPath = originalPath.replace(/^\.\//, '');
  const baseName = cleanPath.replace(/\.[^/.]+$/, '');
  const extension = cleanPath.match(/\.[^/.]+$/)?.[0] || '';
  return `${baseName}_fixed${extension}`;
}

function improveCode(code) {
  // Simple code improvements for demo
  let improved = code;
  
  // Add comments to functions
  improved = improved.replace(/function (\w+)/g, '// Improved function\nfunction $1');
  improved = improved.replace(/def (\w+)/g, '# Improved function\ndef $1');
  
  // Add error handling
  if (improved.includes('fs.readFileSync') && !improved.includes('try')) {
    improved = `try {\n${improved}\n} catch (error) {\n  console.error('Error:', error.message);\n}`;
  }
  
  return improved;
}

// Single LLM call helper that supports tool use
async function think(messages) {
  return mockLLM.chat({
    model: "gpt-4.1-mini", // any coding-capable model
    messages,
    tools: [
      // tool *specs* only
      { name: "readFile" },
      { name: "editFile" },
      { name: "runTests" },
      { name: "searchCode" },
    ],
    tool_choice: "auto", // let LLM pick the tool
  });
}

async function solve(goal, filePath) {
  let messages = [
    { role: "system", content: SYSTEM },
    { role: "user", content: describe(goal, filePath) },
  ];

  let iterations = 0;
  const maxIterations = 10; // Prevent infinite loops

  while (iterations < maxIterations) {
    iterations++;
    console.log(`Step ${iterations}: Thinking...`);
    
    const res = await think(messages);
    console.log(`Agent response: ${res.content}`);

    if (res.tool_call) {
      // LLM chose a tool
      const { name, args } = res.tool_call;
      console.log(`Using tool: ${name} with args:`, args);
      
      try {
        const output = await tools[name](args);
        console.log(`Tool output: ${truncate(output, 200)}`);
        messages.push({ role: "tool", name, content: truncate(output) });
        continue; // loop: LLM will see tool output next
      } catch (error) {
        const errorMsg = `Tool error: ${error.message}`;
        console.log(errorMsg);
        messages.push({ role: "tool", name, content: errorMsg });
        continue;
      }
    }

    // No tool? Treat as reasoning/output. Check if done.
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
    
    // Get user prompt
    const prompt = await askQuestion('Enter your coding task or issue: ');
    
    // Get file path
    const filePath = await askQuestion('Enter the path to the file to analyze: ');
    
    // Check if file exists
    if (!fs.existsSync(filePath)) {
      console.log(`Error: File '${filePath}' not found.`);
      rl.close();
      return;
    }
    
    console.log('\n=== Processing ===\n');
    
    // Run the solver
    const result = await solve(prompt, filePath);
    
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
