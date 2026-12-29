// Every Mongoose model, so their indexes can be built in one place.
import mongoose from "mongoose";

import "../lib/rate-limit.js";
import "../modules/addresses/address.model.js";
import "../modules/auth/code-challenge.model.js";
import "../modules/auth/one-time-token.model.js";
import "../modules/auth/passkey.model.js";
import "../modules/auth/session.model.js";
import "../modules/cart/cart.model.js";
import "../modules/catalog/brand.model.js";
import "../modules/catalog/category.model.js";
import "../modules/catalog/offer.model.js";
import "../modules/catalog/price-point.model.js";
import "../modules/catalog/product.model.js";
import "../modules/catalog/variant.model.js";
import "../modules/discounts/discount-code.model.js";
import "../modules/discounts/redemption.model.js";
import "../modules/geo/geo-cache.model.js";
import "../modules/notifications/notification.model.js";
import "../modules/orders/order.model.js";
import "../modules/orders/shipment.model.js";
import "../modules/payments/webhook-event.model.js";
import "../modules/questions/answer.model.js";
import "../modules/questions/question.model.js";
import "../modules/requests/request.model.js";
import "../modules/reviews/review.model.js";
import "../modules/reviews/vote.model.js";
import "../modules/search/search-term.model.js";
import "../modules/stories/story-social.model.js";
import "../modules/stories/story.model.js";
import "../modules/stores/store-like.model.js";
import "../modules/stores/store.model.js";
import "../modules/users/user.model.js";
import "../modules/visits/visit.model.js";
import "../modules/wallet/account.model.js";
import "../modules/wallet/deposit.model.js";
import "../modules/wallet/ledger-entry.model.js";

/** Builds every model's indexes (TTLs, uniques). The demo seed drops the
 * database, which drops the indexes a running server built, so it calls this. */
export async function syncAllIndexes(): Promise<void> {
  await Promise.all(
    Object.values(mongoose.models).map((model) => model.syncIndexes()),
  );
}
