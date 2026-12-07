export function parseConnectionStatus(payload) {
  if (!Array.isArray(payload)) {
    throw new Error("Unexpected connection status format");
  }
  return payload.map((item) => {
    if (
      !Number.isSafeInteger(item.candidate_id) ||
      item.candidate_id < 1 ||
      ![
        "none",
        "pending",
        "accepted",
        "declined",
        "withdrawn",
        "disconnected",
      ].includes(item.status)
    ) {
      throw new Error("Unexpected connection status format");
    }
    return item;
  });
}
