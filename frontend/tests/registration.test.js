import assert from "node:assert/strict";
import test from "node:test";
import { validateRegistration } from "../src/utils/registration.js";

function validRegistration(role = "startup") {
  return {
    full_name: "  Example Founder ",
    email: " founder@example.test ",
    password: "a-secure-password",
    confirm_password: "a-secure-password",
    role,
  };
}

test("accepts valid startup and investor registration details", () => {
  assert.deepEqual(validateRegistration(validRegistration("startup")), {});
  assert.deepEqual(validateRegistration(validRegistration("investor")), {});
});

test("requires a nonblank full name and a valid email address", () => {
  const errors = validateRegistration({
    ...validRegistration(),
    full_name: "   ",
    email: "not-an-email",
  });

  assert.equal(errors.full_name, "Enter your full name.");
  assert.equal(errors.email, "Enter a valid email address.");
});

test("enforces the backend full-name limit by Unicode code point", () => {
  const errors = validateRegistration({
    ...validRegistration(),
    full_name: "a".repeat(256),
  });

  assert.equal(
    errors.full_name,
    "Your name must be 255 characters or fewer.",
  );
});

test("matches the backend minimum password length and confirmation", () => {
  const shortPassword = validateRegistration({
    ...validRegistration(),
    password: "1234567",
    confirm_password: "1234567",
  });
  assert.equal(
    shortPassword.password,
    "Password must be at least 8 characters.",
  );

  const unicodePassword = validateRegistration({
    ...validRegistration(),
    password: "🔒".repeat(4),
    confirm_password: "🔒".repeat(4),
  });
  assert.equal(
    unicodePassword.password,
    "Password must be at least 8 characters.",
  );

  const mismatch = validateRegistration({
    ...validRegistration(),
    confirm_password: "different-password",
  });
  assert.equal(mismatch.confirm_password, "Passwords do not match.");
});

test("requires confirmation and allows only startup or investor roles", () => {
  const errors = validateRegistration({
    ...validRegistration(),
    confirm_password: "",
    role: "admin",
  });

  assert.equal(errors.confirm_password, "Confirm your password.");
  assert.equal(errors.role, "Choose Startup or Investor.");
});
