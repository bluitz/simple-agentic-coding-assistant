// Test the real LLM integration
const { solve } = require('./simple-coding-assistant.js');

async function testRealLLM() {
  console.log('=== Testing Real OpenAI Integration ===\n');
  
  const goal = "Explain what this code does and its main components";
  const filePath = "simple-coding-assistant.js";
  
  console.log(`Task: ${goal}`);
  console.log(`File: ${filePath}\n`);
  
  try {
    console.log('🚀 Starting real LLM processing...\n');
    const result = await solve(goal, filePath);
    console.log('\n✅ Real LLM integration test completed successfully!');
  } catch (error) {
    console.error('❌ Test failed:', error.message);
  }
}

if (require.main === module) {
  testRealLLM().catch(console.error);
}
