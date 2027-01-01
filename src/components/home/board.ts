import type { RequestStatus } from "@/lib/domain/constants";

/** The columns of the homepage's status board. Apart from the scene, so the page text can use it without loading 3D. */
export const BOARD_STATUSES: RequestStatus[] = ["NEW", "UNDER_REVIEW", "ASSIGNED", "IN_PROGRESS", "COMPLETED"];
