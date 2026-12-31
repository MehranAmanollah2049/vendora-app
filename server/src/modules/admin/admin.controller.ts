import type { RequestHandler } from "express";

import { requestLocale } from "../../lib/locale.js";
import { authOf } from "../../middleware/authenticate.js";
import {
  saveSettings,
  sweepOverdue,
} from "../autoprocess/autoprocess.service.js";
import { createProduct } from "../seller/new-product.service.js";
import {
  generateStories,
  generatorStatus,
  resetSchedule,
} from "../stories/auto-stories.service.js";
import { sweepStories } from "../stories/story.service.js";
import {
  readSettings,
  type Settings,
  type SettingsPatch,
} from "../settings/settings.service.js";
import { AUDIT_PER_PAGE, listAudit } from "./audit.service.js";
import {
  createBanner,
  deleteBanner,
  listBanners,
  reorderBanners,
  updateBanner,
} from "./banners.service.js";
import { resetDemo } from "./demo.service.js";
import {
  adjustBalance,
  approveWithdrawal,
  FINANCE_PER_PAGE,
  financeSummary,
  listAdjustableAccounts,
  listAdminWithdrawals,
  listFinanceLedger,
  rejectWithdrawal,
  reopenWithdrawal,
} from "./finance.service.js";
import { storeOf } from "../seller/seller.guard.js";
import type {
  AdjustmentInput,
  AuditQuery,
  BannerInput,
  BannerPatch,
  FinanceLedgerQuery,
  WithdrawalsQuery,
  AdminStoresQuery,
  AdminUsersQuery,
  StorePatch,
  UserPatch,
} from "./admin.schemas.js";
import {
  ADMIN_STORES_PER_PAGE,
  getAdminStore,
  listAdminStores,
  setStoreStatus,
} from "./stores.service.js";
import {
  ADMIN_USERS_PER_PAGE,
  getAdminUser,
  listAdminUsers,
  updateAdminUser,
} from "./users.service.js";
import type { NewProductInput } from "../seller/seller.schemas.js";
import type { DashboardQuery } from "../seller/seller.schemas.js";
import {
  ADMIN_BRANDS_PER_PAGE,
  createBrand,
  deleteBrand,
  listAdminBrands,
  updateBrand,
} from "./brands.service.js";
import {
  ADMIN_REQUESTS_PER_PAGE,
  approveRequest,
  listAdminRequests,
  rejectRequest,
  reopenRequest,
} from "./requests.service.js";
import type {
  AdminBrandsQuery,
  AdminRequestsQuery,
  BrandInput,
  BrandPatch,
  AdminOrdersQuery,
  AdminProductsQuery,
  AdminShipmentsQuery,
  AdminSuggestionsQuery,
  MergeInput,
  ModerationQuery,
  CategoryInput,
  CategoryPatch,
  ProductEditInput,
  RejectInput,
} from "./admin.schemas.js";
import {
  ADMIN_SUGGESTIONS_PER_PAGE,
  approveSuggestion,
  listAdminSuggestions,
  rejectSuggestion,
  reopenSuggestion,
} from "./suggestions.service.js";
import { adminDashboard, adminSummary } from "./dashboard.service.js";
import {
  createCategory,
  deleteCategory,
  listAdminCategories,
  reorderCategories,
  updateCategory,
} from "./categories.service.js";
import type { ModerationType } from "./admin.types.js";
import {
  approvePost,
  hidePost,
  listModeration,
  MODERATION_PER_PAGE,
  rejectPost,
  reopenPost,
  showPost,
} from "./moderation.service.js";
import {
  ADMIN_ORDERS_PER_PAGE,
  getAdminOrder,
  listAdminOrders,
  listAdminShipments,
} from "./orders.service.js";
import {
  ADMIN_PRODUCTS_PER_PAGE,
  approveProduct,
  decideColor,
  editProduct,
  getAdminProduct,
  listAdminProducts,
  mergeProduct,
  rejectProduct,
  reopenColor,
  reopenProduct,
  setHidden,
} from "./products.service.js";

export const summaryController: RequestHandler = async (_req, res) => {
  res.json({ data: await adminSummary() });
};

export const dashboardController: RequestHandler = async (req, res) => {
  const { days } = req.query as unknown as DashboardQuery;
  res.json({ data: await adminDashboard(days) });
};

const pageMeta = (page: number, total: number) => ({
  page,
  limit: ADMIN_ORDERS_PER_PAGE,
  total,
  totalPages: Math.ceil(total / ADMIN_ORDERS_PER_PAGE),
});

export const ordersController: RequestHandler = async (req, res) => {
  const query = req.query as unknown as AdminOrdersQuery;
  const { data, total, counts } = await listAdminOrders(query);
  res.json({ data, meta: { ...pageMeta(query.page, total), counts } });
};

export const shipmentsController: RequestHandler = async (req, res) => {
  const query = req.query as unknown as AdminShipmentsQuery;
  const { data, total, counts, stores } = await listAdminShipments(query);
  res.json({ data, meta: { ...pageMeta(query.page, total), counts, stores } });
};

export const orderController: RequestHandler = async (req, res) => {
  res.json({
    data: await getAdminOrder(req.params.id as string, requestLocale(req)),
  });
};

export const productsController: RequestHandler = async (req, res) => {
  const { status, page, q, store } = req.query as unknown as AdminProductsQuery;
  const { data, total, counts, stores } = await listAdminProducts(
    status,
    page,
    requestLocale(req),
    { q, store },
  );
  res.json({
    data,
    meta: {
      page,
      limit: ADMIN_PRODUCTS_PER_PAGE,
      total,
      totalPages: Math.ceil(total / ADMIN_PRODUCTS_PER_PAGE),
      counts,
      stores,
    },
  });
};

export const productController: RequestHandler = async (req, res) => {
  res.json({
    data: await getAdminProduct(req.params.id as string, requestLocale(req)),
  });
};

/** An admin's product: the seller wizard's body, live at once with
 * Vendora's offers (behind `asVendora`). `dryRun=1` as for sellers. */
export const createProductController: RequestHandler = async (req, res) => {
  const dryRun = req.query.dryRun === "1";
  const { product, possibleDuplicates } = await createProduct(
    authOf(req).user,
    storeOf(req),
    req.body as NewProductInput,
    dryRun,
    requestLocale(req),
    true,
  );
  res
    .status(dryRun ? 200 : 201)
    .json({ data: product, meta: { possibleDuplicates } });
};

const done =
  (
    act: (req: Parameters<RequestHandler>[0]) => Promise<void>,
  ): RequestHandler =>
  async (req, res) => {
    await act(req);
    res.status(204).end();
  };
const idOf = (req: Parameters<RequestHandler>[0]) => req.params.id as string;

export const editProductController = done((req) =>
  editProduct(idOf(req), req.body as ProductEditInput),
);
export const approveProductController = done((req) =>
  approveProduct(idOf(req)),
);
export const rejectProductController = done((req) =>
  rejectProduct(idOf(req), (req.body as RejectInput).reason),
);
export const hideProductController = done((req) => setHidden(idOf(req), true));
export const unhideProductController = done((req) =>
  setHidden(idOf(req), false),
);
export const mergeProductController = done((req) =>
  mergeProduct(idOf(req), (req.body as MergeInput).intoId),
);
export const approveColorController = done((req) =>
  decideColor(idOf(req), req.params.value as string, true),
);
export const rejectColorController = done((req) =>
  decideColor(idOf(req), req.params.value as string, false),
);
export const reopenProductController = done((req) => reopenProduct(idOf(req)));
export const reopenColorController = done((req) =>
  reopenColor(idOf(req), req.params.value as string),
);

export const suggestionsController: RequestHandler = async (req, res) => {
  const { status, page } = req.query as unknown as AdminSuggestionsQuery;
  const { data, total, counts } = await listAdminSuggestions(
    status,
    page,
    requestLocale(req),
  );
  res.json({
    data,
    meta: {
      page,
      limit: ADMIN_SUGGESTIONS_PER_PAGE,
      total,
      totalPages: Math.ceil(total / ADMIN_SUGGESTIONS_PER_PAGE),
      counts,
    },
  });
};
const adminOf = (req: Parameters<RequestHandler>[0]) => authOf(req).user._id;
export const approveSuggestionController = done((req) =>
  approveSuggestion(idOf(req), adminOf(req)),
);
export const rejectSuggestionController = done((req) =>
  rejectSuggestion(idOf(req), (req.body as RejectInput).reason, adminOf(req)),
);
export const reopenSuggestionController = done((req) =>
  reopenSuggestion(idOf(req)),
);

const typeOf = (req: Parameters<RequestHandler>[0]) =>
  req.params.type as ModerationType;
export const moderationController: RequestHandler = async (req, res) => {
  const query = req.query as unknown as ModerationQuery;
  const { data, total, counts } = await listModeration(
    typeOf(req),
    query,
    requestLocale(req),
  );
  res.json({
    data,
    meta: {
      page: query.page,
      limit: MODERATION_PER_PAGE,
      total,
      totalPages: Math.ceil(total / MODERATION_PER_PAGE),
      counts,
    },
  });
};
export const approvePostController = done((req) =>
  approvePost(typeOf(req), idOf(req), adminOf(req)),
);
export const rejectPostController = done((req) =>
  rejectPost(
    typeOf(req),
    idOf(req),
    (req.body as RejectInput).reason,
    adminOf(req),
  ),
);
export const hidePostController = done((req) =>
  hidePost(
    typeOf(req),
    idOf(req),
    (req.body as RejectInput).reason,
    adminOf(req),
  ),
);
export const showPostController = done((req) =>
  showPost(typeOf(req), idOf(req), adminOf(req)),
);
export const reopenPostController = done((req) =>
  reopenPost(typeOf(req), idOf(req)),
);

export const categoriesController: RequestHandler = async (_req, res) => {
  res.json({ data: await listAdminCategories() });
};
export const createCategoryController: RequestHandler = async (req, res) => {
  res
    .status(201)
    .json({ data: await createCategory(req.body as CategoryInput) });
};
export const updateCategoryController = done((req) =>
  updateCategory(idOf(req), req.body as CategoryPatch),
);
export const deleteCategoryController = done((req) =>
  deleteCategory(idOf(req)),
);
export const reorderCategoriesController = done((req) =>
  reorderCategories((req.body as { ids: string[] }).ids),
);

export const brandsController: RequestHandler = async (req, res) => {
  const query = req.query as unknown as AdminBrandsQuery;
  const { data, total } = await listAdminBrands(query, requestLocale(req));
  res.json({
    data,
    meta: {
      page: query.page,
      limit: ADMIN_BRANDS_PER_PAGE,
      total,
      totalPages: Math.ceil(total / ADMIN_BRANDS_PER_PAGE),
    },
  });
};
export const createBrandController: RequestHandler = async (req, res) => {
  res.status(201).json({ data: await createBrand(req.body as BrandInput) });
};
export const updateBrandController = done((req) =>
  updateBrand(idOf(req), req.body as BrandPatch),
);
export const deleteBrandController = done((req) => deleteBrand(idOf(req)));

export const requestsController: RequestHandler = async (req, res) => {
  const { type, status, page } = req.query as unknown as AdminRequestsQuery;
  const { data, total, counts } = await listAdminRequests(type, status, page);
  res.json({
    data,
    meta: {
      page,
      limit: ADMIN_REQUESTS_PER_PAGE,
      total,
      totalPages: Math.ceil(total / ADMIN_REQUESTS_PER_PAGE),
      counts,
    },
  });
};
export const approveRequestController = done((req) =>
  approveRequest(idOf(req), adminOf(req)),
);
export const rejectRequestController = done((req) =>
  rejectRequest(idOf(req), (req.body as RejectInput).reason, adminOf(req)),
);
export const reopenRequestController = done((req) => reopenRequest(idOf(req)));

export const usersController: RequestHandler = async (req, res) => {
  const query = req.query as unknown as AdminUsersQuery;
  const { data, total } = await listAdminUsers(query, adminOf(req));
  res.json({
    data,
    meta: {
      page: query.page,
      limit: ADMIN_USERS_PER_PAGE,
      total,
      totalPages: Math.ceil(total / ADMIN_USERS_PER_PAGE),
    },
  });
};
export const userController: RequestHandler = async (req, res) => {
  res.json({ data: await getAdminUser(idOf(req), adminOf(req)) });
};
export const updateUserController = done((req) =>
  updateAdminUser(idOf(req), req.body as UserPatch, adminOf(req)),
);

export const storesController: RequestHandler = async (req, res) => {
  const query = req.query as unknown as AdminStoresQuery;
  const { data, total, counts } = await listAdminStores(query);
  res.json({
    data,
    meta: {
      page: query.page,
      limit: ADMIN_STORES_PER_PAGE,
      total,
      totalPages: Math.ceil(total / ADMIN_STORES_PER_PAGE),
      counts,
    },
  });
};
export const storeController: RequestHandler = async (req, res) => {
  res.json({ data: await getAdminStore(idOf(req)) });
};
export const updateStoreController = done((req) =>
  setStoreStatus(idOf(req), req.body as StorePatch),
);

// Finance (10M).
export const financeSummaryController: RequestHandler = async (req, res) => {
  const { days } = req.query as unknown as { days: 7 | 30 };
  res.json({ data: await financeSummary(days) });
};
const financeMeta = (page: number, total: number) => ({
  page,
  limit: FINANCE_PER_PAGE,
  total,
  totalPages: Math.ceil(total / FINANCE_PER_PAGE),
});
export const financeLedgerController: RequestHandler = async (req, res) => {
  const query = req.query as unknown as FinanceLedgerQuery;
  const { data, total, empty } = await listFinanceLedger(query);
  res.json({ data, meta: { ...financeMeta(query.page, total), empty } });
};
export const withdrawalsController: RequestHandler = async (req, res) => {
  const query = req.query as unknown as WithdrawalsQuery;
  const { data, total } = await listAdminWithdrawals(query);
  res.json({ data, meta: financeMeta(query.page, total) });
};
export const approveWithdrawalController = done((req) =>
  approveWithdrawal(idOf(req), adminOf(req)),
);
export const rejectWithdrawalController = done((req) =>
  rejectWithdrawal(idOf(req), (req.body as RejectInput).reason, adminOf(req)),
);
export const reopenWithdrawalController = done((req) =>
  reopenWithdrawal(idOf(req)),
);
export const accountsController: RequestHandler = async (_req, res) => {
  res.json({ data: await listAdjustableAccounts() });
};
export const adjustmentController: RequestHandler = async (req, res) => {
  await adjustBalance(req.body as AdjustmentInput);
  res.status(201).end();
};

// Home content (10N).
export const bannersController: RequestHandler = async (_req, res) => {
  res.json({ data: await listBanners() });
};
export const createBannerController: RequestHandler = async (req, res) => {
  res.status(201).json({ data: await createBanner(req.body as BannerInput) });
};
export const updateBannerController = done((req) =>
  updateBanner(idOf(req), req.body as BannerPatch),
);
export const deleteBannerController = done((req) => deleteBanner(idOf(req)));
export const reorderBannersController = done((req) =>
  reorderBanners((req.body as { ids: string[] }).ids),
);

// Settings (10O).
const settingsOf = ({
  autoProcess,
  commissionRate,
  shippingFee,
  freeShippingOver,
  paymentTimeoutMin,
  storyEveryHours,
}: Settings): Settings => ({
  autoProcess: {
    enabled: autoProcess.enabled,
    intervalSec: autoProcess.intervalSec,
  },
  commissionRate,
  shippingFee,
  freeShippingOver,
  paymentTimeoutMin,
  storyEveryHours,
});
export const settingsController: RequestHandler = async (_req, res) => {
  res.json({ data: settingsOf(await readSettings()) });
};
export const updateSettingsController: RequestHandler = async (req, res) => {
  res.json({
    data: settingsOf(await saveSettings(req.body as SettingsPatch)),
  });
};
export const sweepController: RequestHandler = async (_req, res) => {
  const moved = await sweepOverdue();
  // Stories whose job was lost (PRD §8.2); the 12-hour tick does it too.
  const expired = await sweepStories();
  res.json({ data: { moved, expired } });
};
export const storyGeneratorController: RequestHandler = async (_req, res) => {
  res.json({ data: await generatorStatus() });
};
// Both answer with the new status, so the panel shows it at once.
export const resetStoriesController: RequestHandler = async (_req, res) => {
  await resetSchedule();
  res.json({ data: await generatorStatus() });
};
export const runStoriesController: RequestHandler = async (_req, res) => {
  const made = await generateStories(Date.now(), true);
  res.json({ data: { made, status: await generatorStatus() } });
};
export const demoResetController = done(() => resetDemo());

// Audit log (10P).
export const auditController: RequestHandler = async (req, res) => {
  const query = req.query as unknown as AuditQuery;
  const { data, total, empty } = await listAudit(query);
  res.json({
    data,
    meta: {
      page: query.page,
      limit: AUDIT_PER_PAGE,
      total,
      totalPages: Math.ceil(total / AUDIT_PER_PAGE),
      empty,
    },
  });
};
