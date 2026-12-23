import { humanizeEvents } from "@stellar/stellar-sdk";

type TransactionWithEvents = {
  events?: {
    contractEventsXdr?: unknown[][];
  };
};

/**
 * Validate that a confirmed Soroban transaction emitted a specific event
 * from the expected contract. Never infer an action from contract state alone:
 * the submitted hash must also identify this exact transaction.
 */
export function hasContractEvent(
  transaction: unknown,
  contractId: string,
  eventName: string,
  expectedTopics: string[] = [],
): boolean {
  if (!transaction || typeof transaction !== "object") return false;
  const groups = (transaction as TransactionWithEvents).events?.contractEventsXdr;
  if (!Array.isArray(groups)) return false;

  try {
    const rawEvents = groups.flat() as Parameters<typeof humanizeEvents>[0];
    const events = humanizeEvents(rawEvents);
    return events.some(event =>
      event.type === "contract" &&
      event.contractId === contractId &&
      event.topics[0] === eventName &&
      expectedTopics.every((expected, index) => String(event.topics[index + 1]) === expected),
    );
  } catch {
    return false;
  }
}
