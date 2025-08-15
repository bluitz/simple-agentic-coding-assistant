function calculateSum(a, b) {
  return a + b;
}

function processFile(filename) {
  const data = fs.readFileSync(filename, 'utf8');
  return data.toUpperCase();
}

const result = calculateSum(5, 3);
console.log(result);
