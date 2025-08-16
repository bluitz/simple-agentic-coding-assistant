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
// Improved function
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

// Improved function
function describe(goal, filePath) {
  const fileContent = fs.existsSync(filePath) ? fs.readFileSync(filePath, 'utf8') : 'File not found';
  return `Goal: ${goal}\n\nFile to analyze/fix: ${filePath}\n\nFile content:\n${truncate(fileContent, 500)}`;
}

// Improved function
function looksDon...