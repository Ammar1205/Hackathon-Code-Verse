import mongoose, { type ClientSession } from "mongoose";

/**
 * Runs a callback inside a MongoDB multi-document transaction when supported
 * (MongoDB Atlas / replica set). If running against a standalone local mongod
 * instance that does not support transactions (error code 20), falls back to
 * running without a session while preserving atomic conditional updates.
 */
export async function runWithOptionalTransaction<T>(
  work: (session: ClientSession | null) => Promise<T>
): Promise<T> {
  const session = await mongoose.startSession();
  try {
    let result!: T;
    await session.withTransaction(async () => {
      result = await work(session);
    });
    return result;
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    const code = (err as { code?: number })?.code;
    const isStandaloneError =
      code === 20 ||
      msg.includes("Transaction numbers are only allowed on a replica set") ||
      msg.includes("replica set member or mongos");

    if (isStandaloneError) {
      return await work(null);
    }
    throw err;
  } finally {
    await session.endSession();
  }
}

export function sessionOpts(session: ClientSession | null) {
  return session ? { session } : {};
}
