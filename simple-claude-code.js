#!/usr/bin/env node

const { exec } = require('child_process');
const fs = require('fs');
const readline = require('readline');

class AgenticClaude {
  constructor() {
    this.rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout
    });
    this.tools = {
      read: this.readFile.bind(this),
      write: this.writeFile.bind(this),
      bash: this.runBash.bind(this),
      test: this.runTest.bind(this),
      lint: this.runLint.bind(this),
      refactor: this.refactor.bind(this)
    };
  }

  async apiCall(messages, tools) {
    // Stub API that simulates Claude's decision making
    console.traceArea('🧠 Making API call to determine next action...');
    
    const lastMessage = messages[messages.length - 1];
    const userInput = lastMessage.content;

    // Simple heuristics to simulate AI decision making
    if (userInput.includes('fix') || userInput.includes('bug')) {
      return {
        content: 'I need to analyze the code and fix the issue.',
        toolCalls: [
          { name: 'read', args: { file: this.guessMainFile(userInput) } }
        ]
      };
    }

    if (userInput.includes('test')) {
      return {
        content: 'I\'ll run the tests to verify everything works.',
        toolCalls: [{ name: 'test', args: {} }]
      };
    }

    if (userInput.includes('lint') || userInput.includes('format')) {
      return {
        content: 'I\'ll check and fix code formatting.',
        toolCalls: [{ name: 'lint', args: {} }]
      };
    }

    // Default: read project structure
    return {
      content: 'Let me understand the project structure first.',
      toolCalls: [{ name: 'bash', args: { command: 'ls -la' } }]
    };
  }

  async reviewWork(actionTaken, result) {
    console.traceArea('🔍 Reviewing work to determine next steps...');
    
    // Simulate AI reviewing its work and deciding next action
    const messages = [
      { role: 'user', content: `I just performed: ${actionTaken}. Result: ${result}. What should I do next?` }
    ];

    // Simple decision logic
    if (actionTaken.includes('fix') || actionTaken.includes('write')) {
      if (result.includes('Error')) {
        return { action: 'debug', reason: 'Fix failed, need to debug' };
      }
      
      return { action: 'test', reason: 'Code was modified, should run tests' };
    }

    if (actionTaken.includes('test')) {
      if (result.includes('FAIL') || result.includes('Error')) {
        return { action: 'fix', reason: 'Tests failing, need to fix code' };
      }
      
      return { action: 'lint', reason: 'Tests pass, check code quality' };
    }

    if (actionTaken.includes('lint')) {
      if (result.includes('error') || result.includes('warning')) {
        return { action: 'refactor', reason: 'Linting issues found' };
      }
      
      return { action: 'complete', reason: 'All checks pass, task complete' };
    }

    return { action: 'complete', reason: 'No further action needed' };
  }

  guessMainFile(input) {
    // Simple heuristics to guess which file to examine
    const filePatterns = input.match(/\w+\.\w+/g);
    if (filePatterns) return filePatterns[0];
    
    // Default files to check
    const commonFiles = ['index.js', 'app.js', 'main.js', 'package.json'];
    for (const file of commonFiles) {
      if (fs.existsSync(file)) return file;
    }
    
    return '.';
  }

  async readFile(args) {
    try {
      const content = fs.readFileSync(args.file, 'utf8');
      return { success: true, result: `File content:\n${content}` };
    } catch (error) {
      return { success: false, result: `Error reading file: ${error.message}` };
    }
  }

  async writeFile(args) {
    try {
      fs.writeFileSync(args.file, args.content, 'utf8');
      return { success: true, result: `File written: ${args.file}` };
    } catch (error) {
      return { success: false, result: `Error writing file: ${error.message}` };
    }
  }

  async runBash(args) {
    return new Promise((resolve) => {
      exec(args.command, (error, stdout, stderr) => {
        if (error) {
          resolve({ success: false, result: `Error: ${error.message}` });
        } else {
          resolve({ success: true, result: stdout || stderr || 'Command executed' });
        }
      });
    });
  }

  async runTest(args) {
    // Try common test commands
    const testCommands = ['npm test', 'yarn test', 'jest', 'mocha'];
    
    for (const cmd of testCommands) {
      const result = await this.runBash({ command: `${cmd} --version` });
      if (result.success) {
        return await this.runBash({ command: cmd });
      }
    }
    
    return { success: false, result: 'No test runner found' };
  }

  async runLint(args) {
    // Try common linting commands
    const lintCommands = ['npm run lint', 'eslint .', 'tslint .'];
    
    for (const cmd of lintCommands) {
      const result = await this.runBash({ command: `${cmd.split(' ')[0]} --version` });
      if (result.success) {
        return await this.runBash({ command: cmd });
      }
    }
    
    return { success: false, result: 'No linter found' };
  }

  async refactor(args) {
    // Simple refactoring suggestions
    return { 
      success: true, 
      result: 'Refactoring suggestions: Consider breaking down large functions, add error handling, improve variable names' 
    };
  }

  async processAgentically(userInput) {
    const messages = [{ role: 'user', content: userInput }];
    let currentAction = 'initial';
    let maxIterations = 5;
    let iteration = 0;

    while (iteration < maxIterations) {
      iteration++;
      
      const apiResponse = await this.apiCall(messages, this.tools);
      console.traceArea(`💭 ${apiResponse.content}`);

      // Execute tool calls
      let lastResult = '';
      if (apiResponse.toolCalls) {
        for (const toolCall of apiResponse.toolCalls) {
          const tool = this.tools[toolCall.name];
          if (tool) {
            const result = await tool(toolCall.args);
            lastResult = result.result;
            console.traceArea(`🔧 ${toolCall.name}:`, result.result.substring(0, 200));
            
            messages.push({ 
              role: 'assistant', 
              content: `Used ${toolCall.name} tool: ${result.result}` 
            });
          }
        }
      }

      // Review work and decide next action
      const review = await this.reviewWork(currentAction, lastResult);
      console.traceArea(`📋 Review: ${review.reason}`);
      
      if (review.action === 'complete') {
        return `✅ Task completed! ${review.reason}`;
      }

      // Prepare for next iteration
      currentAction = review.action;
      messages.push({ role: 'user', content: `Next action: ${review.action}` });
    }

    return '⚠️ Max iterations reached. Task may be incomplete.';
  }

  async start() {
    console.traceArea('🤖 Agentic Claude Code Terminal');
    console.traceArea('I can autonomously fix bugs, run tests, and improve code quality!\n');
    
    const askQuestion = () => {
      this.rl.question('> ', async (input) => {
        const trimmedInput = input.trim().toLowerCase();
        
        if (trimmedInput === 'quit' || trimmedInput === 'exit') {
          console.traceArea('Goodbye!');
          this.rl.close();
          return;
        }
        
        if (trimmedInput) {
          try {
            const response = await this.processAgentically(input);
            console.traceArea(response);
          } catch (error) {
            console.traceArea(`Error: ${error.message}`);
          }
        }
        
        console.traceArea();
        askQuestion();
      });
    };
    
    askQuestion();
  }
}

// Start the application
if (require.main === module) {
  const claude = new AgenticClaude();
  claude.start();
}

module.exports = AgenticClaude;