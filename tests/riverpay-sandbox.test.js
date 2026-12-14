const test = require("node:test");
const assert = require("node:assert/strict");
const { calculateRiverPaySandbox } = require("../lib/riverpay/sandbox");

test("ripartisce il subtotale e mantiene la spedizione separata per il corriere", () => {
  const result = calculateRiverPaySandbox({
    itemSubtotal: 100, shipping: 5, sellerPercent: 85, riverPercent: 10, reservePercent: 5
  });
  assert.equal(result.gross, 105);
  assert.equal(result.seller, 85);
  assert.equal(result.riverSpend, 10);
  assert.equal(result.reserve, 5);
  assert.equal(result.carrierEarmark, 5);
  assert.equal(result.testOnly, true);
  assert.equal(result.moneyMoved, false);
});

test("assorbe gli arrotondamenti e riconcilia sempre il subtotale", () => {
  const result = calculateRiverPaySandbox({
    itemSubtotal: 19.99, shipping: 3.5, sellerPercent: 83.33, riverPercent: 11.11, reservePercent: 5.56
  });
  assert.equal(Math.round((result.seller + result.riverSpend + result.reserve) * 100), 1999);
  assert.equal(result.gross, 23.49);
});

test("rifiuta percentuali che non totalizzano 100", () => {
  assert.throws(() => calculateRiverPaySandbox({
    itemSubtotal: 100, shipping: 5, sellerPercent: 80, riverPercent: 10, reservePercent: 5
  }), /sommare esattamente/);
});

test("rifiuta subtotale non positivo e spedizione negativa", () => {
  assert.throws(() => calculateRiverPaySandbox({
    itemSubtotal: 0, shipping: 5, sellerPercent: 85, riverPercent: 10, reservePercent: 5
  }));
  assert.throws(() => calculateRiverPaySandbox({
    itemSubtotal: 100, shipping: -1, sellerPercent: 85, riverPercent: 10, reservePercent: 5
  }));
});

test("rifiuta valori non numerici", () => {
  assert.throws(() => calculateRiverPaySandbox({
    itemSubtotal: "abc", shipping: 5, sellerPercent: 85, riverPercent: 10, reservePercent: 5
  }));
});
