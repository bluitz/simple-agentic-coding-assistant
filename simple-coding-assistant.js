// System goals baked into the first message
const SYSTEM = `You are a coding agent.
- Plan steps before acting
- Use tools to read/edit files and run tests
- Stop when tests pass and diff is minimal
- If something fails, self-review and try again`;

// Tool surface (tiny interface)
const tools = {
  readFile: ({ path }) => fs.readFileSync(path, "utf8"),
  editFile: ({ path, diff }) => applyUnifiedDiff(path, diff),
  runTests: () => exec("npm test --silent"),
  searchCode: ({ query, dir = "." }) => ripgrep(query, dir),
};

// Single LLM call helper that supports tool use
async function think(messages) {
  return llm.chat({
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

async function solve(goal, repo) {
  let messages = [
    { role: "system", content: SYSTEM },
    { role: "user", content: describe(goal, repo) },
  ];

  while (true) {
    const res = await think(messages);

    if (res.tool_call) {
      // LLM chose a tool
      const { name, args } = res.tool_call;
      const output = await tools[name](args);
      messages.push({ role: "tool", name, content: truncate(output) });
      continue; // loop: LLM will see tool output next
    }

    // No tool? Treat as reasoning/output. Ask it to self-review.
    if (looksDone(res.content)) {
      return finalize(res.content); // e.g., show summary + final diffs
    }

    messages.push({
      // nudge self-review + test gate
      role: "user",
      content: `Self-review last changes.
                If tests fail, propose a minimal diff and re-run tests.
                Mark completion with <DONE> when satisfied.`,
    });
  }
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
