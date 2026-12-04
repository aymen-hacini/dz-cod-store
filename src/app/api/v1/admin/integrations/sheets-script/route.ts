import { adminRoute } from "@/server/http";
import { SHEETS_SCRIPT } from "@/server/services/notify";

/** The Google Apps Script to paste in the target spreadsheet. */
export const GET = adminRoute(async () => ({ script: SHEETS_SCRIPT }));
