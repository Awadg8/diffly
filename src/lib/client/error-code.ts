/**
 * Not instanceof FirebaseError: npm can install several copies of that class, and an
 * error from another copy fails the check.
 */
export const errorCode = (error: unknown) => {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === "string" ? code : "";
};
