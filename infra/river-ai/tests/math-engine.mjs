import assert from "node:assert/strict";
import { solveArithmetic } from "../../../server/river-ai-math.mjs";

const cases = [
  ["2 + 3 * 4", 14],
  ["(2 + 3) * 4", 20],
  ["2 ^ 3 ^ 2", 512],
  ["-2^2", -4],
  ["(-2)^2", 4],
  ["1.5e2 / 3", 50],
  ["10 / 4 + 0.5", 3]
];
for (const [expression, expected] of cases) {
  const output = solveArithmetic(expression);
  assert.equal(output.result, expected, expression);
  assert.equal(output.verified, true, expression);
}
assert.throws(() => solveArithmetic("1 / 0"), /DIVISION_BY_ZERO/);
assert.throws(() => solveArithmetic("2 + process.exit()"), /EXPRESSION_TOKEN_INVALID/);
assert.throws(() => solveArithmetic("(2 + 3"), /EXPRESSION_PARENTHESIS_MISMATCH/);
assert.throws(() => solveArithmetic("2 ** 3"), /EXPRESSION_TOKEN_INVALID/);
assert.throws(() => solveArithmetic("2 ^ 10001"), /EXPONENT_OUT_OF_RANGE/);
assert.throws(() => solveArithmetic("9".repeat(300)), /EXPRESSION_LENGTH_INVALID/);

console.log("RiverSSAI Math Engine arithmetic, precedence, verification and input guards: PASS");
