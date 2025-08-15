try {
// Improved function
function calculateSum(a, b) {
  return a + b;
}

// Improved function
function processFile(filename) {
  const data = fs.readFileSync(filename, 'utf8');
  return data.toUpperCase();
}

const result = calculateSum(5, 3);
console.log(result);

} catch (error) {
  console.error('Error:', error.message);
}