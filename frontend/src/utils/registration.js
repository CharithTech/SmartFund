const allowedRoles = new Set(["startup", "investor"]);

export function validateRegistration(values) {
  const errors = {};
  const fullName = values.full_name.trim();
  const email = values.email.trim();
  const fullNameLength = Array.from(fullName).length;

  if (!fullName) {
    errors.full_name = "Enter your full name.";
  } else if (fullNameLength > 255) {
    errors.full_name = "Your name must be 255 characters or fewer.";
  }

  if (!email) {
    errors.email = "Enter your email address.";
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.email = "Enter a valid email address.";
  }

  if (!values.password) {
    errors.password = "Enter a password.";
  } else if (Array.from(values.password).length < 8) {
    errors.password = "Password must be at least 8 characters.";
  }

  if (!values.confirm_password) {
    errors.confirm_password = "Confirm your password.";
  } else if (values.confirm_password !== values.password) {
    errors.confirm_password = "Passwords do not match.";
  }

  if (!allowedRoles.has(values.role)) {
    errors.role = "Choose Startup or Investor.";
  }

  return errors;
}
