export function formatIndianAmount(value, { currencyVerified = false } = {}) {
  if (value === null || value === undefined || value === "") {
    return "Not specified";
  }

  const match = /^(-?)(\d+)(?:\.(\d*))?$/.exec(String(value));
  if (!match) {
    return "Invalid amount";
  }

  const isNegative = match[1] === "-";
  const digits = match[2].replace(/^0+(?=\d)/, "");
  const fraction = match[3];
  const groupedWhole = digits.length <= 3
    ? digits
    : `${digits.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",")},${digits.slice(-3)}`;
  const formatted = `${isNegative ? "-" : ""}${groupedWhole}${fraction === undefined ? "" : `.${fraction}`}`;

  if (isNegative) {
    return formatted;
  }
  if (currencyVerified) {
    return `₹${formatted}`;
  }
  return `${formatted} (currency unverified)`;
}

export function validateFinancialAmount(value) {
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }
  if (!/^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/.test(trimmed)) {
    return "Enter a valid non-negative decimal amount with no more than two decimal places.";
  }

  const [whole] = trimmed.split(".");
  if (whole.length > 16) {
    return "Enter an amount with no more than 16 integer digits.";
  }
  if (BigInt(whole) * 100n > 999999999999999999n) {
    return "Enter an amount within the supported range.";
  }
  return null;
}
