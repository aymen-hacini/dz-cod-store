import { route, body } from "@/server/http";
import { quote, quoteInput } from "@/server/services/orders";

/** Price, shipping and total for a product, quantity and destination. */
export const POST = route(async ({ req }) => quote(await body(req, quoteInput)));
