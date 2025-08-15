#!/usr/bin/env python3
import os
import subprocess
import json

# System goals baked into the first message
SYSTEM = """You are a coding agent.
- Plan steps before acting
- Use tools to read/edit files and run tests
- Stop when tests pass and diff is minimal
- If something fails, self-review and try again"""

# Tool surface (tiny interface)
def read_file(path):
    try:
        with open(path, 'r', encoding='utf-8') as f:
            return f.read()
    except Exception as e:
        return f"Error reading file {path}: {str(e)}"

def edit_file(path, diff):
    print(f"\n📝 Would apply diff to {path}:")
    print(diff)
    return "Diff applied successfully"

def run_tests():
    try:
        result = subprocess.run(["python", "-m", "pytest"], 
                              capture_output=True, text=True)
        return result.stdout
    except Exception as e:
        return f"Test error: {str(e)}"

def search_code(query, dir_path="."):
    try:
        result = subprocess.run(["grep", "-r", query, dir_path], 
                              capture_output=True, text=True)
        return result.stdout
    except:
        return f'No matches found for "{query}"'

tools = {
    'readFile': read_file,
    'editFile': edit_file, 
    'runTests': run_tests,
    'searchCode': search_code
}

# Mock LLM for demonstration
class MockLLM:
    async def chat(self, model, messages, tools, tool_choice):
        print(f"\n🤖 LLM Call ({model}):")
        print(f"Messages: {len(messages)}")
        
        return {
            'content': "Mock response - this would be a real LLM call",
            'tool_call': None
        }

llm = MockLLM()

async def think(messages):
    return await llm.chat(
        model="gpt-4.1-mini",
        messages=messages,
        tools=[
            {"name": "readFile"},
            {"name": "editFile"}, 
            {"name": "runTests"},
            {"name": "searchCode"}
        ],
        tool_choice="auto"
    )

def describe(goal, repo):
    return f"Goal: {goal}\nRepository context: {repo or 'current directory'}"

def looks_done(content):
    return '<DONE>' in content or 'DONE' in content

def truncate(content, max_length=1000):
    if len(content) <= max_length:
        return content
    return content[:max_length] + '... [truncated]'

async def solve(goal, repo=None):
    messages = [
        {"role": "system", "content": SYSTEM},
        {"role": "user", "content": describe(goal, repo)}
    ]
    
    max_iterations = 10
    iteration = 0
    
    while iteration < max_iterations:
        iteration += 1
        print(f"\n--- Iteration {iteration} ---")
        
        res = await think(messages)
        
        if res.get('tool_call'):
            # LLM chose a tool
            tool_call = res['tool_call']
            name = tool_call['name']
            args = tool_call.get('args', {})
            
            if name in tools:
                output = tools[name](**args)
                messages.append({"role": "tool", "name": name, "content": truncate(output)})
                continue
        
        # No tool? Treat as reasoning/output
        if looks_done(res['content']):
            return finalize(res['content'])
        
        messages.append({
            "role": "user", 
            "content": "Self-review last changes. If tests fail, propose a minimal diff and re-run tests. Mark completion with <DONE> when satisfied."
        })
    
    return {"summary": "Max iterations reached", "diffs": [], "raw": ""}

def finalize(model_output):
    is_done = '<DONE>' in model_output
    if not is_done:
        raise ValueError("Tried to finalize without a <DONE> marker.")
    
    # Try to extract a brief summary
    summary = model_output.strip()
    
    print("\n=== Summary ===\n")
    print(summary)
    
    return {"summary": summary, "diffs": [], "raw": model_output}

async def main():
    import sys
    
    if len(sys.argv) > 1:
        goal = ' '.join(sys.argv[1:])
    else:
        goal = input("Enter your coding goal: ")
    
    print(f"\n🎯 Goal: {goal}")
    
    try:
        result = await solve(goal)
        print("\n✅ Task completed!")
        return result
    except Exception as e:
        print(f"\n❌ Error: {e}")
        return None

if __name__ == "__main__":
    import asyncio
    asyncio.run(main())
