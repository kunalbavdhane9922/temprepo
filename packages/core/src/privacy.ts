import { ContractValidationError, parseMentorEvent, type MentorEvent } from "@adaptive-mentor/contracts";

export class PrivacyViolationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PrivacyViolationError";
  }
}

/**
 * Accept only the explicit behavioural payloads defined by the shared contract.
 * This is intentionally an allow-list: unrecognised fields, nested objects, and
 * arbitrary source-like strings cannot cross the event boundary.
 */
export function parsePrivacySafeEvent(input: unknown): MentorEvent {
  try {
    return parseMentorEvent(input);
  } catch (error) {
    const message = error instanceof ContractValidationError ? error.message : "Event does not match the privacy-safe contract.";
    throw new PrivacyViolationError(message);
  }
}

export function assertPrivacySafeEvent(input: unknown): asserts input is MentorEvent {
  void parsePrivacySafeEvent(input);
}
