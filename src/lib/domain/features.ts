/**
 * File uploads need Firebase Storage, which requires the paid Blaze plan. Everything
 * else runs on Firestore and Authentication, so uploads are off unless turned on.
 */
export const uploadsEnabled = () => process.env.NEXT_PUBLIC_ENABLE_FILE_UPLOADS === "true";
