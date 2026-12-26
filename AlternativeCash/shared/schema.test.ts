import assert from "node:assert/strict";
import { test } from "node:test";
import { amountSchema, checkoutRequestSchema, insertProductSchema, registerSchema } from "./schema";

test("amounts require a positive value with at most two decimal places", () => {
  assert.equal(amountSchema.safeParse("12.50").success, true);
  assert.equal(amountSchema.safeParse("0").success, false);
  assert.equal(amountSchema.safeParse("12.345").success, false);
  assert.equal(amountSchema.safeParse("100000000").success, false);
});

test("registration cannot assign a privileged role", () => {
  const registration = registerSchema.parse({
    name: "Student",
    email: "STUDENT@example.com",
    password: "long-enough-password",
    userType: "admin",
  });
  assert.equal(registration.email, "student@example.com");
  assert.equal("userType" in registration, false);
});

test("cart checkout rejects duplicate products and invalid quantities", () => {
  assert.equal(checkoutRequestSchema.safeParse({
    items: [{ productId: 1, quantity: 1 }, { productId: 1, quantity: 2 }],
  }).success, false);
  assert.equal(checkoutRequestSchema.safeParse({
    items: [{ productId: 1, quantity: 0 }],
  }).success, false);
});

test("products cannot be created with a non-positive price or invalid stock", () => {
  const product = { name: "Notebook", price: "3.25", stock: "4", category: "Útiles" };
  assert.equal(insertProductSchema.safeParse(product).success, true);
  assert.equal(insertProductSchema.safeParse({ ...product, price: "-1" }).success, false);
  assert.equal(insertProductSchema.safeParse({ ...product, stock: "-1" }).success, false);
});
