import { canReviewIncoming } from "@/lib/domain/permissions";
import { endpoint } from "@/lib/server/api";
import { forbidden } from "@/lib/server/errors";
import { syncGmail } from "@/lib/server/gmail/sync";

export const maxDuration = 300;

export const POST = endpoint(({ actor }) => {
  if (!canReviewIncoming(actor)) throw forbidden();
  return syncGmail();
});
