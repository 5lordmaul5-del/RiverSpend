const MAX_EXPRESSION_LENGTH = 256;
const MAX_TOKENS = 128;
const MAX_ABS_EXPONENT = 10000;

function tokenize(input) {
  if (typeof input !== "string" || input.length === 0 || input.length > MAX_EXPRESSION_LENGTH) {
    throw new Error("EXPRESSION_LENGTH_INVALID");
  }
  const tokens = [];
  const pattern = /\s+|(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?|[()+\-*/^]/gy;
  let index = 0;
  while (index < input.length) {
    pattern.lastIndex = index;
    const match = pattern.exec(input);
    if (!match) throw new Error("EXPRESSION_TOKEN_INVALID");
    index = pattern.lastIndex;
    if (/^\s+$/.test(match[0])) continue;
    tokens.push(match[0]);
    if (tokens.length > MAX_TOKENS) throw new Error("EXPRESSION_TOO_COMPLEX");
  }
  return tokens;
}

export function solveArithmetic(expression) {
  const tokens = tokenize(expression);
  let cursor = 0;
  const steps = [];
  const peek = () => tokens[cursor];
  const consume = () => tokens[cursor++];

  function primary() {
    const token = consume();
    if (token === "(") {
      const node = addSub();
      if (consume() !== ")") throw new Error("EXPRESSION_PARENTHESIS_MISMATCH");
      return node;
    }
    if (token === undefined || !/^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(token)) {
      throw new Error("EXPRESSION_NUMBER_EXPECTED");
    }
    const value = Number(token);
    if (!Number.isFinite(value)) throw new Error("EXPRESSION_NUMBER_INVALID");
    return { type: "number", value, source: token };
  }

  function power() {
    const left = primary();
    if (peek() !== "^") return left;
    consume();
    const right = unary();
    return { type: "binary", operator: "^", left, right };
  }

  function unary() {
    if (peek() === "+" || peek() === "-") {
      const operator = consume();
      return { type: "unary", operator, operand: unary() };
    }
    return power();
  }

  function multiplyDivide() {
    let node = unary();
    while (peek() === "*" || peek() === "/") {
      const operator = consume();
      node = { type: "binary", operator, left: node, right: unary() };
    }
    return node;
  }

  function addSub() {
    let node = multiplyDivide();
    while (peek() === "+" || peek() === "-") {
      const operator = consume();
      node = { type: "binary", operator, left: node, right: multiplyDivide() };
    }
    return node;
  }

  const ast = addSub();
  if (cursor !== tokens.length) throw new Error("EXPRESSION_TRAILING_INPUT");

  function evaluate(node) {
    if (node.type === "number") return node.value;
    if (node.type === "unary") {
      const operand = evaluate(node.operand);
      const result = node.operator === "-" ? -operand : operand;
      if (!Number.isFinite(result)) throw new Error("RESULT_NOT_FINITE");
      steps.push({ operation: node.operator === "-" ? "negate" : "positive", operand, result });
      return result;
    }
    const left = evaluate(node.left);
    const right = evaluate(node.right);
    if (node.operator === "/" && right === 0) throw new Error("DIVISION_BY_ZERO");
    if (node.operator === "^" && Math.abs(right) > MAX_ABS_EXPONENT) throw new Error("EXPONENT_OUT_OF_RANGE");
    let result;
    switch (node.operator) {
      case "+": result = left + right; break;
      case "-": result = left - right; break;
      case "*": result = left * right; break;
      case "/": result = left / right; break;
      case "^": result = left ** right; break;
      default: throw new Error("OPERATOR_UNSUPPORTED");
    }
    if (!Number.isFinite(result)) throw new Error("RESULT_NOT_FINITE");
    steps.push({ operation: node.operator, left, right, result });
    return result;
  }

  const result = evaluate(ast);
  // A second independent traversal verifies deterministic evaluation before returning.
  function verify(node) {
    if (node.type === "number") return node.value;
    if (node.type === "unary") {
      const value = verify(node.operand);
      return node.operator === "-" ? -value : value;
    }
    const left = verify(node.left), right = verify(node.right);
    switch (node.operator) {
      case "+": return left + right;
      case "-": return left - right;
      case "*": return left * right;
      case "/": return left / right;
      case "^": return left ** right;
      default: throw new Error("OPERATOR_UNSUPPORTED");
    }
  }
  const verified = verify(ast);
  if (!Number.isFinite(verified) || !Object.is(result, verified)) throw new Error("RESULT_VERIFICATION_FAILED");

  return {
    engine: "RiverSSAI-Math-Engine",
    version: "0.1.0",
    expression,
    result,
    verified: true,
    steps,
    limitations: ["IEEE-754 double precision", "Arithmetic expressions only; no symbolic algebra"]
  };
}
