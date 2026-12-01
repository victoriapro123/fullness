import { getSupabaseClient, isSupabaseConfigured } from "./supabase.js";
import { benefitPresets, tagPresets } from "./catalog-parameter-presets.js";
import {normalizeAvailability, serializeAvailability} from "./product-availability.js";
import {applyDispatchCalendar, CALENDAR_COLUMNS} from "./dispatch-calendar.js";
import {MIX_CATEGORIES} from "./mix-commerce.js";

export function normalizeMealprepSaleCategory(value) {
  const category = typeof value === "string" ? value.trim() : "";
  return MIX_CATEGORIES.slice(1).includes(category) ? category : null;
}

const MENU_ITEM_COLUMNS = "*";
const MONTHLY_PLAN_WEEK_COLUMNS = "monthly_plan_id,weekly_plan_id,week_position";
const PLAN_NUTRITION_TAG_COLUMNS = "weekly_plan_id,tag_ids";
const MONTHLY_NUTRITION_TAG_COLUMNS = "monthly_plan_id,tag_ids";
const SHOP_SETTINGS_COLUMNS = "*";
const SHOP_SETTINGS_ID = "main";
const MEAL_LIBRARY_COLUMNS = "*";
const BENEFIT_DEFINITION_COLUMNS = "*";
const TAG_DEFINITION_COLUMNS = "*";
const CUSTOMER_SUBSCRIPTION_COLUMNS = "*, plan:menu_items(id,name,plan_frequency)";
const CONTENT_VERSION_SCOPES = new Set(["shop", "lightbox", "community"]);
const DEFAULT_MAX_UPLOAD_BYTES = 8 * 1024 * 1024;
const MAX_BENEFIT_ICON_BYTES = 3 * 1024 * 1024;
const MAX_MENU_SLUG_LENGTH = 72;
const MAX_MENU_SLUG_ATTEMPTS = 24;
const MENU_ITEM_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const IMAGE_CONTENT_TYPES = new Set([
  "image/avif",
  "image/gif",
  "image/jpeg",
  "image/png",
  "image/webp"
]);

function cleanText(value) {
  return String(value || "").trim();
}

function createStableDishSku(value) {
  const token = cleanText(value)
    .replace(/[^a-z0-9]/gi, "")
    .slice(0, 10)
    .toUpperCase();

  return token ? `PL-${token}` : "";
}

function nullableText(value) {
  const text = cleanText(value);
  return text || null;
}

function normalizeTextList(value) {
  if (Array.isArray(value)) {
    return value.map(cleanText).filter(Boolean);
  }

  return String(value || "")
    .split(/[\n,]/)
    .map(cleanText)
    .filter(Boolean);
}

function normalizeJsonObject(value) {
  if (!value || Array.isArray(value) || typeof value !== "object") return {};

  return value;
}

function slugifyParameter(value) {
  return cleanText(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .slice(0, MAX_MENU_SLUG_LENGTH);
}

function isDuplicateMenuSlugError(error) {
  if (error?.code !== "23505") return false;

  const detail = `${error?.message || ""} ${error?.details || ""}`.toLowerCase();
  return detail.includes("menu_items_slug_unique_idx") || detail.includes("(slug)=");
}

function isDuplicateMenuSkuError(error) {
  if (error?.code !== "23505") return false;

  const detail = `${error?.message || ""} ${error?.details || ""}`.toLowerCase();
  return detail.includes("menu_items_sku_unique_idx") || detail.includes("(sku)=");
}

function createUniqueMenuSlugCandidate(baseSlug, attempt) {
  if (attempt <= 1) return baseSlug;

  const suffix = `-${attempt}`;
  return `${baseSlug.slice(0, Math.max(1, MAX_MENU_SLUG_LENGTH - suffix.length))}${suffix}`;
}

async function findMenuItemBySku(supabase, sku) {
  const value = cleanText(sku);
  if (!value) return { data: null, error: null };

  const { data, error } = await supabase
    .from("menu_items")
    .select("id, slug")
    .eq("sku", value)
    .maybeSingle();

  return { data, error };
}

async function updateMenuItemById(supabase, id, payload) {
  if (payload.metadata) {
    const current = await supabase.from("menu_items").select("metadata").eq("id", id).maybeSingle();
    if (current.error) return {data: null, error: current.error};
    payload = {...payload, metadata: {...normalizeJsonObject(current.data?.metadata), ...payload.metadata}};
  }
  return supabase
    .from("menu_items")
    .update(payload)
    .eq("id", id)
    .select(MENU_ITEM_COLUMNS)
    .single();
}

function mapBenefitDefinition(row) {
  return {
    id: row.id,
    slug: row.slug || "",
    name: row.name || "",
    iconUrl: row.icon_url || "",
    iconStoragePath: row.icon_storage_path || "",
    defaultDescription: row.default_description || "",
    displayOrder: Number(row.display_order || 0),
    isActive: Boolean(row.is_active)
  };
}

function mapTagDefinition(row) {
  return {
    id: row.id,
    slug: row.slug || "",
    name: row.name || "",
    displayOrder: Number(row.display_order || 0),
    isActive: Boolean(row.is_active)
  };
}

function createCatalogContext(benefits = benefitPresets, tags = tagPresets) {
  const benefitList = benefits.length ? benefits : benefitPresets;
  const tagList = tags.length ? tags : tagPresets;

  return {
    benefits: benefitList,
    tags: tagList,
    benefitById: new Map(benefitList.map((item) => [item.id, item])),
    benefitBySlug: new Map(benefitList.map((item) => [item.slug, item])),
    benefitByName: new Map(benefitList.map((item) => [cleanText(item.name).toLocaleLowerCase("es"), item])),
    tagById: new Map(tagList.map((item) => [item.id, item])),
    tagBySlug: new Map(tagList.map((item) => [item.slug, item])),
    tagByName: new Map(tagList.map((item) => [cleanText(item.name).toLocaleLowerCase("es"), item]))
  };
}

function normalizeBenefitAssignments(value, legacyNames = [], context = createCatalogContext()) {
  const rawAssignments = Array.isArray(value) ? value : [];
  const candidates = [
    ...rawAssignments,
    ...normalizeTextList(legacyNames).map((name) => ({ name }))
  ];
  const seen = new Set();

  return candidates
    .map((raw) => {
      const item = typeof raw === "string" ? { name: raw } : raw || {};
      const rawId = cleanText(item.benefitId || item.benefit_id || item.id);
      const rawSlug = cleanText(item.slug) || slugifyParameter(item.name);
      const rawName = cleanText(item.name);
      const definition =
        context.benefitById.get(rawId) ||
        context.benefitBySlug.get(rawSlug) ||
        context.benefitByName.get(rawName.toLocaleLowerCase("es"));
      const benefitId = definition?.id || rawId;
      const name = definition?.name || rawName;
      const key = benefitId || slugifyParameter(name);

      if (!name || !key || seen.has(key)) return null;
      seen.add(key);

      return {
        benefitId,
        slug: definition?.slug || rawSlug,
        name,
        iconUrl: definition?.iconUrl || cleanText(item.iconUrl || item.icon_url),
        iconStoragePath: definition?.iconStoragePath || cleanText(item.iconStoragePath || item.icon_storage_path),
        defaultDescription: definition?.defaultDescription || cleanText(item.defaultDescription || item.default_description),
        explanation: cleanText(item.explanation || item.description)
      };
    })
    .filter(Boolean);
}

function normalizeTagAssignments(tagIds, legacyNames = [], context = createCatalogContext()) {
  const directTags = Array.isArray(tagIds)
    ? tagIds.map((item) => typeof item === "object" && item !== null ? item : { id: item })
    : [];
  const candidates = [
    ...directTags,
    ...normalizeTextList(legacyNames).map((name) => ({ name }))
  ];
  const seen = new Set();

  return candidates
    .map((raw) => {
      const rawId = cleanText(raw.id || raw.tagId || raw.tag_id);
      const rawName = cleanText(raw.name);
      const rawSlug = cleanText(raw.slug) || slugifyParameter(rawName);
      const definition =
        context.tagById.get(rawId) ||
        context.tagBySlug.get(rawSlug) ||
        context.tagByName.get(rawName.toLocaleLowerCase("es"));
      const id = definition?.id || rawId;
      const name = definition?.name || rawName;
      const key = id || slugifyParameter(name);

      if (!name || !key || seen.has(key)) return null;
      seen.add(key);

      return {
        id,
        slug: definition?.slug || rawSlug,
        name
      };
    })
    .filter(Boolean);
}

function serializeBenefitAssignments(value) {
  return normalizeBenefitAssignments(value).map((item) => ({
    benefitId: item.benefitId,
    slug: item.slug,
    name: item.name,
    iconUrl: item.iconUrl,
    iconStoragePath: item.iconStoragePath,
    defaultDescription: item.defaultDescription,
    explanation: item.explanation
  }));
}

function aggregateBenefits(items) {
  const aggregated = new Map();

  items.forEach((item) => {
    (item?.benefits || normalizeBenefitAssignments(item?.benefitAssignments, item?.benefitTags)).forEach((benefit) => {
      const key = benefit.benefitId || benefit.slug || benefit.name;
      const current = aggregated.get(key) || { ...benefit, sources: [] };
      const explanation = cleanText(benefit.explanation);

      if (explanation || item?.name) {
        current.sources.push({
          mealName: cleanText(item?.name),
          explanation: explanation || benefit.defaultDescription
        });
      }

      aggregated.set(key, current);
    });
  });

  return [...aggregated.values()];
}

function aggregateTags(items) {
  const aggregated = new Map();

  items.forEach((item) => {
    (item?.tags || []).forEach((tag) => {
      const key = tag.id || tag.slug || tag.name;
      if (key && !aggregated.has(key)) aggregated.set(key, tag);
    });
  });

  return [...aggregated.values()];
}

function normalizePrice(value) {
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? Math.round(number) : 0;
}

function normalizeDisplayOrder(value) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.round(number) : 0;
}

function normalizeProductType(value) {
  return value === "mealprep" ? "mealprep" : value === "plan" ? "plan" : "family";
}

function normalizePlanFrequency(value, productType) {
  const frequency = cleanText(value);
  if (productType !== "plan") return null;
  return frequency === "monthly" ? "monthly" : "weekly";
}

function isMonthlyPlan(value) {
  const productType = normalizeProductType(value?.productType || value?.product_type);
  const planFrequency = normalizePlanFrequency(
    value?.planFrequency || value?.plan_frequency,
    productType
  );

  return productType === "plan" && planFrequency === "monthly";
}

function normalizeWeeklyPlanIds(value) {
  if (!Array.isArray(value)) return [];

  return value
    .map((item) => cleanText(
      typeof item === "object" && item !== null
        ? item.weeklyPlanId || item.weekly_plan_id || item.id
        : item
    ))
    .filter(Boolean);
}

function uniqueValues(value) {
  return [...new Set(value)];
}

function hasOwn(value, key) {
  return Boolean(value) && Object.prototype.hasOwnProperty.call(value, key);
}

function normalizeNutritionFacts(value) {
  if (!value) return {};
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      return normalizeJsonObject(parsed);
    } catch {
      return {};
    }
  }

  return normalizeJsonObject(value);
}

function normalizeIncludedItems(value, context = createCatalogContext(), libraryById = new Map()) {
  if (!Array.isArray(value)) return [];

  return value
    .map((item, index) => {
      const libraryMealId = cleanText(item?.libraryMealId || item?.library_meal_id);
      const libraryMeal = libraryById.get(libraryMealId);
      const source = libraryMeal ? { ...item, ...libraryMeal } : item;
      const name = cleanText(source?.name);
      const description = cleanText(source?.description);
      const sourcePlanId = cleanText(item?.sourcePlanId || item?.source_plan_id);
      const sourcePlanName = cleanText(item?.sourcePlanName || item?.source_plan_name);

      if (!name && !description && !source?.photoUrl && !source?.photo_url) return null;

      const benefits = normalizeBenefitAssignments(
        source?.benefitAssignments || source?.benefit_assignments || source?.benefits,
        source?.benefitTags || source?.benefit_tags,
        context
      );
      const sourceTagIds = source?.tagIds || source?.tag_ids || [];
      const sourceTags = Array.isArray(source?.tags) ? source.tags : [];
      const tags = normalizeTagAssignments(
        [...sourceTagIds, ...sourceTags],
        source?.nutritionHighlights || source?.nutrition_highlights,
        context
      );

      return {
        id: cleanText(item?.id) || `meal-${index + 1}`,
        sku: cleanText(item?.sku || source?.sku) || createStableDishSku(libraryMealId || item?.id),
        libraryMealId,
        ...(sourcePlanId ? { sourcePlanId } : {}),
        ...(sourcePlanName ? { sourcePlanName } : {}),
        name,
        tag: cleanText(source?.tag),
        description,
        photoUrl: cleanText(source?.photoUrl || source?.photo_url),
        photoStoragePath: cleanText(source?.photoStoragePath || source?.photo_storage_path),
        secondaryPhotoUrl: cleanText(source?.secondaryPhotoUrl || source?.secondary_photo_url),
        secondaryPhotoStoragePath: cleanText(source?.secondaryPhotoStoragePath || source?.secondary_photo_storage_path),
        benefitAssignments: benefits,
        benefits,
        benefitTags: benefits.map((benefit) => benefit.name),
        tagIds: tags.map((tag) => tag.id).filter(Boolean),
        tags,
        ingredients: normalizeTextList(source?.ingredients),
        nutritionDescription: cleanText(source?.nutritionDescription || source?.nutrition_description),
        nutritionHighlights: tags.length
          ? tags.map((tag) => tag.name)
          : normalizeTextList(source?.nutritionHighlights || source?.nutrition_highlights),
        nutritionFacts: normalizeNutritionFacts(source?.nutritionFacts || source?.nutrition_facts),
        rethermalizationInstructions: cleanText(
          source?.rethermalizationInstructions || source?.rethermalization_instructions
        ),
        allergens: normalizeTextList(source?.allergens)
      };
    })
    .filter(Boolean);
}

function serializeIncludedItems(value) {
  return normalizeIncludedItems(value).map((item) => ({
    id: item.id,
    sku: item.sku,
    libraryMealId: item.libraryMealId,
    ...(item.sourcePlanId ? { sourcePlanId: item.sourcePlanId } : {}),
    ...(item.sourcePlanName ? { sourcePlanName: item.sourcePlanName } : {}),
    name: item.name,
    tag: item.tag,
    description: item.description,
    photoUrl: item.photoUrl,
    photoStoragePath: item.photoStoragePath,
    secondaryPhotoUrl: item.secondaryPhotoUrl,
    secondaryPhotoStoragePath: item.secondaryPhotoStoragePath,
    benefitAssignments: serializeBenefitAssignments(item.benefitAssignments),
    benefitTags: item.benefits.map((benefit) => benefit.name),
    tagIds: item.tagIds,
    ingredients: item.ingredients,
    nutritionDescription: item.nutritionDescription,
    nutritionHighlights: item.tags.map((tag) => tag.name),
    nutritionFacts: item.nutritionFacts,
    rethermalizationInstructions: item.rethermalizationInstructions,
    allergens: item.allergens
  }));
}

function normalizeComparisonRows(value) {
  if (!Array.isArray(value)) return [];

  return value
    .map((row) => {
      if (!row || typeof row !== "object") return null;

      const label = cleanText(row.label || row.name);
      const subscription = cleanText(row.subscription || row.subscriptionValue || row.plan);
      const weekly = cleanText(row.weekly || row.weeklyValue || row.single || row.purchase);

      if (!label && !subscription && !weekly) return null;

      return { label, subscription, weekly };
    })
    .filter(Boolean);
}

function normalizeCommunityActivities(value) {
  if (!Array.isArray(value)) return [];

  return value
    .map((item) => ({
      date: cleanText(item?.date),
      description: cleanText(item?.description)
    }))
    .filter((item) => item.date && item.description)
    .sort((left, right) => left.date.localeCompare(right.date));
}

export function mapMenuItem(
  row,
  context = createCatalogContext(),
  libraryById = new Map(),
  composition = {}
) {
  const productType = normalizeProductType(row.product_type || row.productType);
  const planFrequency = normalizePlanFrequency(row.plan_frequency || row.planFrequency, productType);
  const monthlyPlan = productType === "plan" && planFrequency === "monthly";
  const linkedWeeklyPlanIds = normalizeWeeklyPlanIds(
    composition.weeklyPlanIds || composition.weekly_plan_ids || row.weeklyPlanIds || row.weekly_plan_ids
  );
  const weeklyPlans = monthlyPlan && Array.isArray(composition.weeklyPlans)
    ? composition.weeklyPlans
      .map((weeklyPlan, index) => {
        const id = cleanText(weeklyPlan?.id || weeklyPlan?.weeklyPlanId || weeklyPlan?.weekly_plan_id);
        if (!id) return null;

        const requestedPosition = Number(weeklyPlan?.weekPosition ?? weeklyPlan?.week_position);
        return {
          ...weeklyPlan,
          id,
          weekPosition: Number.isInteger(requestedPosition) && requestedPosition >= 1 && requestedPosition <= 4
            ? requestedPosition
            : index + 1
        };
      })
      .filter(Boolean)
    : [];
  const weeklyPlanIds = monthlyPlan
    ? (linkedWeeklyPlanIds.length ? linkedWeeklyPlanIds : normalizeWeeklyPlanIds(weeklyPlans))
    : [];
  // Monthly plans never read direct mealprep JSON. Their compatibility list is
  // derived in memory from the ordered weekly plans, so it cannot be written
  // back as a duplicated 24-meal monthly payload.
  const includedItems = monthlyPlan
    ? weeklyPlans.flatMap((weeklyPlan) => Array.isArray(weeklyPlan.includedItems) ? weeklyPlan.includedItems : [])
    : normalizeIncludedItems(row.included_items, context, libraryById);
  const directBenefits = normalizeBenefitAssignments(
    row.benefit_assignments,
    row.benefit_tags,
    context
  );
  const directTags = normalizeTagAssignments(
    row.tag_ids,
    row.nutrition_highlights,
    context
  );
  const benefits = productType === "plan" ? aggregateBenefits(includedItems) : directBenefits;
  const tags = productType === "plan"
    ? (hasOwn(composition, "derivedTagIds")
      ? normalizeTagAssignments(composition.derivedTagIds, [], context)
      : aggregateTags(includedItems))
    : directTags;

  return {
    id: row.id,
    slug: row.slug,
    sku: row.sku || "",
    name: row.name,
    productType,
    planFrequency: planFrequency || "",
    tag: row.tag || "",
    price: Number(row.price_clp || 0),
    description: row.description || "",
    image: row.photo_url || "",
    photoUrl: row.photo_url || "",
    photoStoragePath: row.photo_storage_path || "",
    secondaryImage: row.secondary_photo_url || "",
    secondaryPhotoUrl: row.secondary_photo_url || "",
    secondaryPhotoStoragePath: row.secondary_photo_storage_path || "",
    libraryMealId: row.library_meal_id || "",
    benefitAssignments: benefits,
    benefits,
    benefitTags: benefits.map((benefit) => benefit.name),
    tagIds: tags.map((tag) => tag.id).filter(Boolean),
    tags,
    ingredients: Array.isArray(row.ingredients) ? row.ingredients : [],
    recipeSummary: row.recipe_summary || "",
    recipeSteps: Array.isArray(row.recipe_steps) ? row.recipe_steps : [],
    rethermalizationInstructions: productType === "family" ? row.recipe_summary || "" : "",
    allergens: Array.isArray(row.allergens) ? row.allergens : [],
    nutritionDescription: productType === "family" ? row.nutrition_description || "" : "",
    nutritionHighlights: productType === "family"
      ? (tags.length ? tags.map((tag) => tag.name) : Array.isArray(row.nutrition_highlights) ? row.nutrition_highlights : [])
      : [],
    nutritionFacts: productType === "family" ? row.nutrition_facts || {} : {},
    includedItems,
    weeklyPlanIds,
    weeklyPlans,
    monthlyWeekCount: weeklyPlanIds.length,
    metadata: normalizeJsonObject(row.metadata),
    availability: normalizeAvailability(row.metadata?.availability),
    servingLabel: row.serving_label || "",
    purchaseLabel: row.purchase_label || "",
    displayOrder: Number(row.display_order || 0),
    isActive: Boolean(row.is_active),
    updatedAt: row.updated_at || ""
  };
}

export function mapMealLibraryItem(row, context = createCatalogContext()) {
  const benefits = normalizeBenefitAssignments(
    row.benefit_assignments,
    row.benefit_tags,
    context
  );
  const tags = normalizeTagAssignments(
    row.tag_ids,
    row.nutrition_highlights,
    context
  );

  return {
    id: row.id,
    sku: row.sku || createStableDishSku(row.id),
    salePriceClp: row.sale_price_clp ?? null,
    saleCategory: normalizeMealprepSaleCategory(row.sale_category) || "",
    availableForPlans: row.available_for_plans === true,
    name: row.name || "",
    tag: row.tag || "",
    description: row.description || "",
    photoUrl: row.photo_url || "",
    photoStoragePath: row.photo_storage_path || "",
    secondaryPhotoUrl: row.secondary_photo_url || "",
    secondaryPhotoStoragePath: row.secondary_photo_storage_path || "",
    benefitAssignments: benefits,
    benefits,
    benefitTags: benefits.map((benefit) => benefit.name),
    tagIds: tags.map((tag) => tag.id).filter(Boolean),
    tags,
    ingredients: Array.isArray(row.ingredients) ? row.ingredients : [],
    nutritionDescription: row.nutrition_description || "",
    nutritionHighlights: tags.length
      ? tags.map((tag) => tag.name)
      : Array.isArray(row.nutrition_highlights) ? row.nutrition_highlights : [],
    nutritionFacts: row.nutrition_facts || {},
    rethermalizationInstructions: row.rethermalization_instructions || "",
    allergens: Array.isArray(row.allergens) ? row.allergens : [],
    isActive: Boolean(row.is_active),
    updatedAt: row.updated_at || ""
  };
}

export function mapCustomerSubscription(row) {
  return {
    id: row.id,
    customerName: row.customer_name || "",
    customerEmail: row.customer_email || "",
    frequency: row.frequency || "weekly",
    status: row.status || "active",
    nextDeliveryAt: row.next_delivery_at || "",
    planName: row.plan?.name || "Plan sin asignar",
    planFrequency: row.plan?.plan_frequency || "",
    startsAt: row.starts_at || ""
  };
}

export function mapShopSettings(row) {
  return {
    id: row.id || SHOP_SETTINGS_ID,
    heroEyebrow: row.hero_eyebrow || "",
    heroTitle: row.hero_title || "",
    heroBody: row.hero_body || "",
    heroImageUrl: row.hero_image_url || "",
    heroImageStoragePath: row.hero_image_storage_path || "",
    heroPrimaryLabel: row.hero_primary_label || "",
    heroSecondaryLabel: row.hero_secondary_label || "",
    heroMetrics: Array.isArray(row.hero_metrics) ? row.hero_metrics : [],
    subscriptionEyebrow: row.subscription_eyebrow || "",
    subscriptionTitle: row.subscription_title || "",
    subscriptionBody: row.subscription_body || "",
    subscriptionCtaLabel: row.subscription_cta_label || "",
    subscriptionBenefits: Array.isArray(row.subscription_benefits) ? row.subscription_benefits : [],
    subscriptionComparison: normalizeComparisonRows(row.subscription_comparison),
    lightboxEnabled: row.lightbox_enabled === undefined ? true : Boolean(row.lightbox_enabled),
    lightboxEyebrow: row.lightbox_eyebrow || "",
    lightboxTitle: row.lightbox_title || "",
    lightboxBody: row.lightbox_body || "",
    lightboxCtaLabel: row.lightbox_cta_label || "",
    lightboxSecondaryCtaLabel: row.lightbox_secondary_cta_label || "",
    lightboxSuccessCtaLabel: row.lightbox_success_cta_label || "",
    lightboxBackgroundUrl: row.lightbox_background_url || "",
    lightboxBackgroundStoragePath: row.lightbox_background_storage_path || "",
    communityActivities: Array.isArray(row.community_activities)
      ? normalizeCommunityActivities(row.community_activities)
      : null,
    communityActivitiesConfigured: Array.isArray(row.community_activities),
    updatedAt: row.updated_at || ""
  };
}

function normalizeContentVersionSnapshot(scope, value) {
  const snapshot = value && typeof value === "object" && !Array.isArray(value) ? value : {};

  if (scope === "shop") {
    return {
      heroEyebrow: snapshot.heroEyebrow || "",
      heroTitle: snapshot.heroTitle || "",
      heroBody: snapshot.heroBody || "",
      heroImageUrl: snapshot.heroImageUrl || "",
      heroImageStoragePath: snapshot.heroImageStoragePath || "",
      heroPrimaryLabel: snapshot.heroPrimaryLabel || "",
      heroSecondaryLabel: snapshot.heroSecondaryLabel || "",
      heroMetrics: Array.isArray(snapshot.heroMetrics) ? snapshot.heroMetrics : [],
      subscriptionEyebrow: snapshot.subscriptionEyebrow || "",
      subscriptionTitle: snapshot.subscriptionTitle || "",
      subscriptionBody: snapshot.subscriptionBody || "",
      subscriptionCtaLabel: snapshot.subscriptionCtaLabel || "",
      subscriptionBenefits: Array.isArray(snapshot.subscriptionBenefits) ? snapshot.subscriptionBenefits : [],
      subscriptionComparison: normalizeComparisonRows(snapshot.subscriptionComparison)
    };
  }

  if (scope === "lightbox") {
    return {
      enabled: snapshot.enabled === undefined ? true : Boolean(snapshot.enabled),
      eyebrow: snapshot.eyebrow || "",
      title: snapshot.title || "",
      body: snapshot.body || "",
      ctaLabel: snapshot.ctaLabel || "",
      secondaryCtaLabel: snapshot.secondaryCtaLabel || "",
      successCtaLabel: snapshot.successCtaLabel || "",
      backgroundUrl: snapshot.backgroundUrl || "",
      backgroundStoragePath: snapshot.backgroundStoragePath || ""
    };
  }

  return {
    communityActivities: Array.isArray(snapshot.communityActivities)
      ? normalizeCommunityActivities(snapshot.communityActivities)
      : null,
    communityActivitiesConfigured: Boolean(snapshot.communityActivitiesConfigured)
  };
}

export function mapEcommerceContentVersion(row) {
  const scope = CONTENT_VERSION_SCOPES.has(row.scope) ? row.scope : "shop";

  return {
    id: row.id,
    scope,
    snapshot: normalizeContentVersionSnapshot(scope, row.snapshot),
    createdAt: row.created_at || "",
    createdBy: row.created_by || ""
  };
}

export function buildMenuItemPayload(input) {
  const productType = normalizeProductType(input.productType || input.product_type);
  const planFrequency = normalizePlanFrequency(input.planFrequency || input.plan_frequency, productType);
  const monthlyPlan = productType === "plan" && planFrequency === "monthly";
  const includedItems = productType === "plan" && !monthlyPlan
    ? normalizeIncludedItems(input.includedItems || input.included_items)
    : [];
  const directBenefits = normalizeBenefitAssignments(
    input.benefitAssignments || input.benefit_assignments,
    input.benefitTags || input.benefit_tags
  );
  const directTags = normalizeTagAssignments(
    input.tags || input.tagAssignments || input.tagIds || input.tag_ids,
    input.nutritionHighlights || input.nutrition_highlights
  );
  const benefits = directBenefits;
  const tags = directTags;
  const recipeSummary = nullableText(input.recipeSummary || input.recipe_summary);
  const rethermalizationInstructions = productType === "family" && input.rethermalizationInstructions !== undefined
    ? cleanText(input.rethermalizationInstructions)
    : recipeSummary || "";

  return {
    slug: cleanText(input.slug),
    sku: nullableText(input.sku),
    name: cleanText(input.name),
    product_type: productType,
    plan_frequency: planFrequency,
    tag: nullableText(input.tag),
    description: cleanText(input.description),
    photo_url: nullableText(input.photoUrl || input.photo_url),
    photo_storage_path: nullableText(input.photoStoragePath || input.photo_storage_path),
    secondary_photo_url: nullableText(input.secondaryPhotoUrl || input.secondary_photo_url),
    secondary_photo_storage_path: nullableText(input.secondaryPhotoStoragePath || input.secondary_photo_storage_path),
    price_clp: normalizePrice(input.priceClp ?? input.price_clp ?? input.price),
    currency: "CLP",
    library_meal_id: productType === "family" ? nullableText(input.libraryMealId || input.library_meal_id) : null,
    ingredients: normalizeTextList(input.ingredients),
    recipe_summary: productType === "family" ? rethermalizationInstructions || null : recipeSummary,
    recipe_steps: normalizeTextList(input.recipeSteps || input.recipe_steps),
    allergens: normalizeTextList(input.allergens),
    // Monthly recipes come from the dated dispatch calendar. Keep the
    // commercial product separate; never duplicate its displayed mealpreps.
    included_items: productType === "plan" && !monthlyPlan ? serializeIncludedItems(includedItems) : [],
    serving_label: nullableText(input.servingLabel || input.serving_label),
    purchase_label: nullableText(input.purchaseLabel || input.purchase_label),
    is_active: Boolean(input.isActive ?? input.is_active),
    ...(monthlyPlan ? {metadata: {...normalizeJsonObject(input.metadata), dispatch_policy: "calendar_v1"}} : {}),
    ...(input.availability !== undefined ? {
      metadata: {...normalizeJsonObject(input.metadata), ...(monthlyPlan ? {dispatch_policy: "calendar_v1"} : {}), availability: serializeAvailability(input.availability)}
    } : {}),
    display_order: normalizeDisplayOrder(input.displayOrder ?? input.display_order),
    ...(productType === "family"
      ? {
          benefit_assignments: serializeBenefitAssignments(benefits),
          benefit_tags: benefits.map((benefit) => benefit.name),
          tag_ids: tags.map((tag) => tag.id).filter(Boolean),
          nutrition_description: nullableText(input.nutritionDescription || input.nutrition_description),
          nutrition_highlights: tags.length
            ? tags.map((tag) => tag.name)
            : normalizeTextList(input.nutritionHighlights || input.nutrition_highlights),
          nutrition_facts: normalizeNutritionFacts(input.nutritionFacts || input.nutrition_facts)
        }
      : {})
  };
}

export function buildMealLibraryPayload(input) {
  const benefits = normalizeBenefitAssignments(
    input.benefitAssignments || input.benefit_assignments,
    input.benefitTags || input.benefit_tags
  );
  const tags = normalizeTagAssignments(
    input.tags || input.tagAssignments || input.tagIds || input.tag_ids,
    input.nutritionHighlights || input.nutrition_highlights
  );

  return {
    sale_price_clp: input.salePriceClp === '' || input.salePriceClp == null ? null : Number(input.salePriceClp),
    ...((input.saleCategory !== undefined || input.sale_category !== undefined)
      ? {sale_category: normalizeMealprepSaleCategory(input.saleCategory ?? input.sale_category)}
      : {}),
    available_for_plans: input.availableForPlans === true,
    name: cleanText(input.name),
    tag: nullableText(input.tag),
    description: cleanText(input.description),
    photo_url: nullableText(input.photoUrl || input.photo_url),
    photo_storage_path: nullableText(input.photoStoragePath || input.photo_storage_path),
    secondary_photo_url: nullableText(input.secondaryPhotoUrl || input.secondary_photo_url),
    secondary_photo_storage_path: nullableText(input.secondaryPhotoStoragePath || input.secondary_photo_storage_path),
    benefit_assignments: serializeBenefitAssignments(benefits),
    benefit_tags: benefits.map((benefit) => benefit.name),
    tag_ids: tags.map((tag) => tag.id).filter(Boolean),
    ingredients: normalizeTextList(input.ingredients),
    nutrition_description: nullableText(input.nutritionDescription || input.nutrition_description),
    nutrition_highlights: tags.length
      ? tags.map((tag) => tag.name)
      : normalizeTextList(input.nutritionHighlights || input.nutrition_highlights),
    nutrition_facts: normalizeNutritionFacts(input.nutritionFacts || input.nutrition_facts),
    rethermalization_instructions: cleanText(
      input.rethermalizationInstructions ?? input.rethermalization_instructions
    ),
    allergens: normalizeTextList(input.allergens),
    is_active: Boolean(input.isActive ?? input.is_active)
  };
}

function buildShopSettingsPayload(input) {
  return {
    id: SHOP_SETTINGS_ID,
    hero_eyebrow: nullableText(input.heroEyebrow || input.hero_eyebrow),
    hero_title: nullableText(input.heroTitle || input.hero_title),
    hero_body: nullableText(input.heroBody || input.hero_body),
    hero_image_url: nullableText(input.heroImageUrl || input.hero_image_url),
    hero_image_storage_path: nullableText(input.heroImageStoragePath || input.hero_image_storage_path),
    hero_primary_label: nullableText(input.heroPrimaryLabel || input.hero_primary_label),
    hero_secondary_label: nullableText(input.heroSecondaryLabel || input.hero_secondary_label),
    hero_metrics: normalizeTextList(input.heroMetrics || input.hero_metrics),
    subscription_eyebrow: nullableText(input.subscriptionEyebrow || input.subscription_eyebrow),
    subscription_title: nullableText(input.subscriptionTitle || input.subscription_title),
    subscription_body: nullableText(input.subscriptionBody || input.subscription_body),
    subscription_cta_label: nullableText(input.subscriptionCtaLabel || input.subscription_cta_label),
    subscription_benefits: normalizeTextList(input.subscriptionBenefits || input.subscription_benefits),
    subscription_comparison: normalizeComparisonRows(input.subscriptionComparison || input.subscription_comparison),
    lightbox_enabled: input.lightboxEnabled === undefined && input.lightbox_enabled === undefined
      ? true
      : Boolean(input.lightboxEnabled ?? input.lightbox_enabled),
    lightbox_eyebrow: nullableText(input.lightboxEyebrow || input.lightbox_eyebrow),
    lightbox_title: nullableText(input.lightboxTitle || input.lightbox_title),
    lightbox_body: nullableText(input.lightboxBody || input.lightbox_body),
    lightbox_cta_label: nullableText(input.lightboxCtaLabel || input.lightbox_cta_label),
    lightbox_secondary_cta_label: nullableText(input.lightboxSecondaryCtaLabel || input.lightbox_secondary_cta_label),
    lightbox_success_cta_label: nullableText(input.lightboxSuccessCtaLabel || input.lightbox_success_cta_label),
    lightbox_background_url: nullableText(input.lightboxBackgroundUrl || input.lightbox_background_url),
    lightbox_background_storage_path: nullableText(input.lightboxBackgroundStoragePath || input.lightbox_background_storage_path),
    community_activities: input.communityActivitiesConfigured === true
      ? normalizeCommunityActivities(input.communityActivities || input.community_activities)
      : null
  };
}

function unavailableResult() {
  return { data: null, error: null, configured: false };
}

function imageContentTypeForFile(file) {
  const reportedType = String(file?.type || "").toLowerCase();
  if (IMAGE_CONTENT_TYPES.has(reportedType)) return reportedType;

  const extension = String(file?.name || "").split(".").pop()?.toLowerCase();
  return {
    avif: "image/avif",
    gif: "image/gif",
    jpeg: "image/jpeg",
    jpg: "image/jpeg",
    png: "image/png",
    webp: "image/webp"
  }[extension] || "";
}

function validateImageUpload(file, folder) {
  if (!file || typeof file.arrayBuffer !== "function") {
    return new Error("Selecciona una imagen para continuar.");
  }

  const contentType = imageContentTypeForFile(file);
  if (!contentType) {
    return new Error("Elige una imagen PNG, WebP, JPEG, GIF o AVIF.");
  }

  const isBenefitIcon = String(folder || "").replace(/\/+$/, "") === "images/benefits";
  const maxBytes = isBenefitIcon ? MAX_BENEFIT_ICON_BYTES : DEFAULT_MAX_UPLOAD_BYTES;
  if (Number(file.size || 0) > maxBytes) {
    return new Error(isBenefitIcon
      ? "El ícono debe pesar como máximo 3 MB. Reduce su tamaño e inténtalo nuevamente."
      : "La imagen supera el tamaño máximo permitido. Reduce su peso e inténtalo nuevamente.");
  }

  return null;
}

async function getConfiguredSupabase() {
  if (!isSupabaseConfigured) return null;

  return getSupabaseClient();
}

/**
 * Mutations in the backoffice must not rely on a token that may have expired
 * while the administrator was editing a form. Refresh it shortly before a
 * write, but never sign the user out or discard their draft when it fails.
 */
async function getAuthenticatedSupabase() {
  const supabase = await getConfiguredSupabase();
  if (!supabase) return { supabase: null, session: null };

  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;

  let session = data?.session || null;
  const expiresAt = Number(session?.expires_at || 0) * 1000;
  const shouldRefresh = session && expiresAt && expiresAt - Date.now() < 2 * 60 * 1000;

  if (shouldRefresh) {
    const refreshed = await supabase.auth.refreshSession();
    if (refreshed.error || !refreshed.data?.session) {
      throw refreshed.error || new Error("Tu sesión de administradora venció. Inicia sesión nuevamente; tu trabajo no se perderá.");
    }
    session = refreshed.data.session;
  }

  if (!session?.access_token) {
    throw new Error("Tu sesión de administradora venció. Inicia sesión nuevamente; tu trabajo no se perderá.");
  }

  return { supabase, session };
}

async function fetchCatalogContext(supabase, { includeInactive = false } = {}) {
  let benefitQuery = supabase
    .from("benefit_definitions")
    .select(BENEFIT_DEFINITION_COLUMNS)
    .order("display_order", { ascending: true })
    .order("name", { ascending: true });
  let tagQuery = supabase
    .from("tag_definitions")
    .select(TAG_DEFINITION_COLUMNS)
    .order("display_order", { ascending: true })
    .order("name", { ascending: true });

  if (!includeInactive) {
    benefitQuery = benefitQuery.eq("is_active", true);
    tagQuery = tagQuery.eq("is_active", true);
  }

  let benefitResult;
  let tagResult;

  try {
    [benefitResult, tagResult] = await Promise.all([benefitQuery, tagQuery]);
  } catch (error) {
    return {
      context: createCatalogContext(),
      benefits: benefitPresets,
      tags: tagPresets,
      error
    };
  }
  const benefits = benefitResult.error
    ? benefitPresets
    : (benefitResult.data || []).map(mapBenefitDefinition);
  const tags = tagResult.error
    ? tagPresets
    : (tagResult.data || []).map(mapTagDefinition);

  return {
    context: createCatalogContext(benefits, tags),
    benefits,
    tags,
    error: benefitResult.error || tagResult.error || null
  };
}

async function fetchMealLibraryRows(supabase, { includeInactive = false } = {}) {
  let query = supabase
    .from("meal_library_items")
    .select(MEAL_LIBRARY_COLUMNS)
    .order("name", { ascending: true });

  if (!includeInactive) query = query.eq("is_active", true);

  const { data, error } = await query;
  return { data: data || [], error };
}

function mapTagIdsByPlan(rows, planIdColumn) {
  const tagIdsByPlan = new Map();

  (rows || []).forEach((row) => {
    const planId = cleanText(row?.[planIdColumn]);
    if (!planId) return;
    tagIdsByPlan.set(planId, uniqueValues(normalizeWeeklyPlanIds(row?.tag_ids)));
  });

  return tagIdsByPlan;
}

function mapMonthlyPlanLinks(rows) {
  const linksByMonthlyPlan = new Map();

  (rows || []).forEach((row) => {
    const monthlyPlanId = cleanText(row?.monthly_plan_id);
    const weeklyPlanId = cleanText(row?.weekly_plan_id);
    const weekPosition = Number(row?.week_position);
    if (!monthlyPlanId || !weeklyPlanId || !Number.isInteger(weekPosition)) return;

    const links = linksByMonthlyPlan.get(monthlyPlanId) || [];
    links.push({ weeklyPlanId, weekPosition });
    linksByMonthlyPlan.set(monthlyPlanId, links);
  });

  linksByMonthlyPlan.forEach((links) => {
    links.sort((left, right) => left.weekPosition - right.weekPosition);
  });

  return linksByMonthlyPlan;
}

async function fetchMonthlyPlanComposition(supabase, monthlyPlanIds) {
  const monthlyIds = uniqueValues(normalizeWeeklyPlanIds(monthlyPlanIds));
  if (monthlyIds.length === 0) {
    return {
      linksByMonthlyPlan: new Map(),
      weeklyTagIdsByPlan: new Map(),
      monthlyTagIdsByPlan: new Map(),
      error: null
    };
  }

  const [linksResult, monthlyTagsResult] = await Promise.all([
    supabase
      .from("monthly_plan_weeks")
      .select(MONTHLY_PLAN_WEEK_COLUMNS)
      .in("monthly_plan_id", monthlyIds)
      .order("monthly_plan_id", { ascending: true })
      .order("week_position", { ascending: true }),
    supabase
      .from("monthly_plan_nutrition_tags")
      .select(MONTHLY_NUTRITION_TAG_COLUMNS)
      .in("monthly_plan_id", monthlyIds)
  ]);

  if (linksResult.error || monthlyTagsResult.error) {
    return {
      linksByMonthlyPlan: new Map(),
      weeklyTagIdsByPlan: new Map(),
      monthlyTagIdsByPlan: new Map(),
      error: linksResult.error || monthlyTagsResult.error
    };
  }

  const linksByMonthlyPlan = mapMonthlyPlanLinks(linksResult.data);
  const weeklyPlanIds = uniqueValues(
    [...linksByMonthlyPlan.values()].flatMap((links) => links.map((link) => link.weeklyPlanId))
  );
  const weeklyTagsResult = weeklyPlanIds.length
    ? await supabase
      .from("weekly_plan_nutrition_tags")
      .select(PLAN_NUTRITION_TAG_COLUMNS)
      .in("weekly_plan_id", weeklyPlanIds)
    : { data: [], error: null };

  return {
    linksByMonthlyPlan,
    weeklyTagIdsByPlan: weeklyTagsResult.error
      ? new Map()
      : mapTagIdsByPlan(weeklyTagsResult.data, "weekly_plan_id"),
    monthlyTagIdsByPlan: mapTagIdsByPlan(monthlyTagsResult.data, "monthly_plan_id"),
    error: weeklyTagsResult.error || null
  };
}

function mapMenuItemsWithComposition(rows, context, libraryById, composition) {
  const rawRows = Array.isArray(rows) ? rows : [];
  const mappedById = new Map();

  rawRows.forEach((row) => {
    if (isMonthlyPlan(row)) return;

    const rowId = cleanText(row?.id);
    const derivedTagIds = composition.weeklyTagIdsByPlan.get(rowId);
    mappedById.set(
      rowId,
      mapMenuItem(
        row,
        context,
        libraryById,
        derivedTagIds === undefined ? {} : { derivedTagIds }
      )
    );
  });

  return rawRows.map((row) => {
    if (!isMonthlyPlan(row)) return mappedById.get(cleanText(row?.id));

    const monthlyPlanId = cleanText(row?.id);
    const links = composition.linksByMonthlyPlan.get(monthlyPlanId) || [];
    const weeklyPlans = links
      .map((link) => {
        const weeklyPlan = mappedById.get(link.weeklyPlanId);
        return weeklyPlan ? { ...weeklyPlan, weekPosition: link.weekPosition } : null;
      })
      .filter(Boolean);
    const derivedTagIds = composition.monthlyTagIdsByPlan.get(monthlyPlanId);

    return mapMenuItem(row, context, libraryById, {
      weeklyPlanIds: links.map((link) => link.weeklyPlanId),
      weeklyPlans,
      ...(derivedTagIds === undefined ? {} : { derivedTagIds })
    });
  }).filter(Boolean);
}

export async function listActiveMenuItems() {
  const supabase = await getConfiguredSupabase();
  if (!supabase) {
    return { data: [], error: null, configured: false };
  }

  const [menuResult, parameterResult, libraryResult] = await Promise.all([
    supabase
      .from("menu_items")
      .select(MENU_ITEM_COLUMNS)
      .eq("is_active", true)
      .in("product_type", ["plan", "family"])
      .order("display_order", { ascending: true })
      .order("name", { ascending: true }),
    fetchCatalogContext(supabase),
    fetchMealLibraryRows(supabase)
  ]);
  const { data, error } = menuResult;

  if (error) {
    return { data: [], error, configured: true };
  }

  const libraryItems = libraryResult.error
    ? []
    : libraryResult.data.map((row) => mapMealLibraryItem(row, parameterResult.context));
  const libraryById = new Map(libraryItems.map((item) => [item.id, item]));
  const composition = await fetchMonthlyPlanComposition(
    supabase,
    (data || []).filter(isMonthlyPlan).map((row) => row.id)
  );

  const calendar = await supabase.from("weekly_dispatch_menus").select(CALENDAR_COLUMNS).eq("published", true).order("week_of", {ascending: true});
  if (calendar.error) return {data: [], error: calendar.error, configured: true};
  const mappedItems = applyDispatchCalendar(mapMenuItemsWithComposition(data, parameterResult.context, libraryById, composition), calendar.data || []);
  const projected = await applyPublicCore360Prices(mappedItems);
  return {
    data: projected.data,
    error: composition.error || projected.error,
    configured: true
  };
}

/**
 * Core360's public projection is authoritative only when explicitly enabled.
 * A valid response can deliberately omit an individual item after it is
 * withdrawn or made non-sellable; retain the other quoted products and never
 * fall back to that item's editorial/legacy price. A transport or projection
 * failure is different: it returns an empty catalog with an error so callers
 * cannot accidentally display stale prices.
 */
export async function applyPublicCore360Prices(items, {fetchImpl = fetch} = {}) {
  try {
    const response = await fetchImpl("/api/commerce/catalog-projection", {cache: "no-store"});
    if (response.status === 404) return {data: items, error: null};
    if (!response.ok) {
      return {data: [], error: new Error("No pudimos consultar los precios. Vuelve a intentarlo.")};
    }
    const payload = await response.json();
    if(payload?.data?.authority==='fullness'){
      const prices=new Map((payload.data.products||[]).filter(p=>Number.isSafeInteger(p.priceClp)&&p.priceClp>0).map(p=>[p.id,p.priceClp]));
      return{data:items.filter(i=>prices.has(i.id)).map(i=>({...i,price:prices.get(i.id)})),error:null};
    }
    if (payload?.data?.enabled !== true) return {data: items, error: null};

    const byMenuItemId = new Map((payload?.data?.products || [])
      .filter((product) => (
        cleanText(product?.id)
        && cleanText(product?.commercialVersion)
        && Number.isSafeInteger(Number(product?.priceClp))
        && Number(product.priceClp) > 0
      ))
      .map((product) => [cleanText(product.id), product]));

    return {
      data: items.filter((item) => byMenuItemId.has(cleanText(item?.id))).map((item) => {
        const projection = byMenuItemId.get(cleanText(item.id));
        const editorialImage = cleanText(item.editorialImage || item.image || item.photoUrl);
        const editorialPhotoUrl = cleanText(item.editorialPhotoUrl || item.photoUrl || item.image);
        const coreImageUrl = validatedCore360MenuImageUrl({
          imageUrl: projection.imageUrl,
          imageVersion: projection.imageVersion,
          menuItemId: item.id
        });
        const {core360ImageUrl, core360ImageVersion, ...itemWithoutStaleCoreImage} = item;
        return {
          ...itemWithoutStaleCoreImage,
          core360CommercialVersion: cleanText(projection.commercialVersion),
          ...(coreImageUrl ? {
            core360ImageUrl: coreImageUrl,
            core360ImageVersion: cleanText(projection.imageVersion),
            editorialImage,
            editorialPhotoUrl,
            image: coreImageUrl,
            photoUrl: coreImageUrl
          } : {
            image: editorialImage,
            photoUrl: editorialPhotoUrl
          }),
          price: Number(projection.priceClp)
        };
      }),
      error: null
    };
  } catch {
    // Local Vite sessions may not serve server routes. Production must fail
    // closed so the cart never advertises a price that checkout rejects.
    return import.meta.env.DEV
      ? {data: items, error: null}
      : {data: [], error: new Error("No pudimos consultar los precios. Vuelve a intentarlo.")};
  }
}

function validatedCore360MenuImageUrl({imageUrl, imageVersion, menuItemId}) {
  const id = cleanText(menuItemId);
  const version = cleanText(imageVersion);
  if (!MENU_ITEM_UUID.test(id) || !version) return "";

  const expected = `/api/commerce/menu-image?id=${encodeURIComponent(id)}&v=${encodeURIComponent(version)}`;
  return cleanText(imageUrl) === expected ? expected : "";
}

export async function listAdminMenuItems() {
  const supabase = await getConfiguredSupabase();
  if (!supabase) {
    return { data: [], error: null, configured: false };
  }

  const [menuResult, parameterResult, libraryResult] = await Promise.all([
    supabase
      .from("menu_items")
      .select(MENU_ITEM_COLUMNS)
      .neq("product_type", "menu")
      .order("display_order", { ascending: true })
      .order("name", { ascending: true }),
    fetchCatalogContext(supabase, { includeInactive: true }),
    fetchMealLibraryRows(supabase, { includeInactive: true })
  ]);
  const { data, error } = menuResult;

  if (error) {
    return { data: [], error, configured: true };
  }

  const libraryItems = libraryResult.error
    ? []
    : libraryResult.data.map((row) => mapMealLibraryItem(row, parameterResult.context));
  const libraryById = new Map(libraryItems.map((item) => [item.id, item]));
  const composition = await fetchMonthlyPlanComposition(
    supabase,
    (data || []).filter(isMonthlyPlan).map((row) => row.id)
  );

  return {
    data: mapMenuItemsWithComposition(data, parameterResult.context, libraryById, composition),
    error: composition.error,
    configured: true
  };
}

export async function listMealLibraryItems() {
  const supabase = await getConfiguredSupabase();
  if (!supabase) return { data: [], error: null, configured: false };

  const [libraryResult, parameterResult] = await Promise.all([
    fetchMealLibraryRows(supabase, { includeInactive: true }),
    fetchCatalogContext(supabase, { includeInactive: true })
  ]);
  const { data, error } = libraryResult;

  if (error) return { data: [], error, configured: true };

  return {
    data: (data || []).map((row) => mapMealLibraryItem(row, parameterResult.context)),
    error: null,
    configured: true
  };
}

export async function saveMealLibraryItem(input) {
  try {
    const { supabase } = await getAuthenticatedSupabase();
    if (!supabase) return unavailableResult();

    const payload = buildMealLibraryPayload(input);
    let data;
    let error;
    let replacedMissingReference = false;

    if (input.id) {
      let updateQuery = supabase
        .from("meal_library_items")
        .update(payload)
        .eq("id", input.id);
      if (input.updatedAt) updateQuery = updateQuery.eq("updated_at", input.updatedAt);
      const updateResult = await updateQuery.select(MEAL_LIBRARY_COLUMNS).maybeSingle();

      data = updateResult.data;
      error = updateResult.error;

      // A stale editor must never recreate or silently overwrite an original recipe.
      if (!error && !data) {
        return {data:null,error:{message:"La ficha cambió. Vuelve al listado y ábrela nuevamente; tu borrador sigue guardado."},configured:true};
      }
    } else {
      const insertResult = await supabase
        .from("meal_library_items")
        .insert(payload)
        .select(MEAL_LIBRARY_COLUMNS)
        .single();

      data = insertResult.data;
      error = insertResult.error;
    }

    if (error) return { data: null, error, configured: true };

    const parameterResult = await fetchCatalogContext(supabase, { includeInactive: true });
    return {
      data: mapMealLibraryItem(data, parameterResult.context),
      error: null,
      configured: true,
      replacedMissingReference
    };
  } catch (error) {
    return { data: null, error, configured: true };
  }
}

export async function setMealLibraryAvailability(item, available) {
  try {
    const {supabase} = await getAuthenticatedSupabase();
    if (!supabase) return unavailableResult();
    let query = supabase.from("meal_library_items").update({available_for_plans:available,...(available?{is_active:true}:{})}).eq("id",item.id);
    if(item.updatedAt) query=query.eq("updated_at",item.updatedAt);
    const {data,error}=await query.select("id").maybeSingle();
    return {data,error:error||(!data?{message:"La ficha cambió. Actualiza la lista antes de guardar."}:null),configured:true};
  }catch(error){return {data:null,error,configured:true};}
}

export async function deleteMealLibraryItem(id) {
  try {
    const { supabase } = await getAuthenticatedSupabase();
    if (!supabase) return unavailableResult();

    const { error } = await supabase.from("meal_library_items").delete().eq("id", id);
    return { data: error ? null : id, error, configured: true };
  } catch (error) {
    return { data: null, error, configured: true };
  }
}

export async function listAdminCustomerSubscriptions() {
  const supabase = await getConfiguredSupabase();
  if (!supabase) return { data: [], error: null, configured: false };

  const { data, error } = await supabase
    .from("customer_subscriptions")
    .select(CUSTOMER_SUBSCRIPTION_COLUMNS)
    .order("next_delivery_at", { ascending: true, nullsFirst: false })
    .order("created_at", { ascending: false });

  if (error) return { data: [], error, configured: true };

  return { data: (data || []).map(mapCustomerSubscription), error: null, configured: true };
}

export async function listCatalogParameters({ includeInactive = false } = {}) {
  const supabase = await getConfiguredSupabase();
  if (!supabase) {
    return {
      data: { benefits: benefitPresets, tags: tagPresets },
      error: null,
      configured: false
    };
  }

  const result = await fetchCatalogContext(supabase, { includeInactive });

  return {
    data: {
      benefits: result.benefits,
      tags: result.tags
    },
    error: result.error,
    configured: true
  };
}

export async function saveBenefitDefinition(input) {
  try {
    const { supabase } = await getAuthenticatedSupabase();
    if (!supabase) return unavailableResult();

    const payload = {
      slug: slugifyParameter(input.slug || input.name),
      name: cleanText(input.name),
      icon_url: cleanText(input.iconUrl || input.icon_url),
      icon_storage_path: nullableText(input.iconStoragePath || input.icon_storage_path),
      default_description: cleanText(input.defaultDescription || input.default_description),
      display_order: normalizeDisplayOrder(input.displayOrder ?? input.display_order),
      is_active: Boolean(input.isActive ?? input.is_active)
    };
    const query = input.id
      ? supabase.from("benefit_definitions").update(payload).eq("id", input.id)
      : supabase.from("benefit_definitions").insert(payload);
    const { data, error } = await query.select(BENEFIT_DEFINITION_COLUMNS).single();

    return {
      data: data ? mapBenefitDefinition(data) : null,
      error,
      configured: true
    };
  } catch (error) {
    return { data: null, error, configured: true };
  }
}

export async function deleteBenefitDefinition(id) {
  try {
    const { supabase } = await getAuthenticatedSupabase();
    if (!supabase) return unavailableResult();

    const { error } = await supabase.from("benefit_definitions").delete().eq("id", id);
    return { data: error ? null : id, error, configured: true };
  } catch (error) {
    return { data: null, error, configured: true };
  }
}

export async function saveTagDefinition(input) {
  try {
    const { supabase } = await getAuthenticatedSupabase();
    if (!supabase) return unavailableResult();

    const payload = {
      slug: slugifyParameter(input.slug || input.name),
      name: cleanText(input.name),
      display_order: normalizeDisplayOrder(input.displayOrder ?? input.display_order),
      is_active: Boolean(input.isActive ?? input.is_active)
    };
    const query = input.id
      ? supabase.from("tag_definitions").update(payload).eq("id", input.id)
      : supabase.from("tag_definitions").insert(payload);
    const { data, error } = await query.select(TAG_DEFINITION_COLUMNS).single();

    return {
      data: data ? mapTagDefinition(data) : null,
      error,
      configured: true
    };
  } catch (error) {
    return { data: null, error, configured: true };
  }
}

export async function deleteTagDefinition(id) {
  try {
    const { supabase } = await getAuthenticatedSupabase();
    if (!supabase) return unavailableResult();

    const { error } = await supabase.from("tag_definitions").delete().eq("id", id);
    return { data: error ? null : id, error, configured: true };
  } catch (error) {
    return { data: null, error, configured: true };
  }
}

export async function getShopSettings() {
  const supabase = await getConfiguredSupabase();
  if (!supabase) return unavailableResult();

  const { data, error } = await supabase
    .from("ecommerce_shop_settings")
    .select(SHOP_SETTINGS_COLUMNS)
    .eq("id", SHOP_SETTINGS_ID)
    .maybeSingle();

  if (error) {
    return { data: null, error, configured: true };
  }

  return { data: data ? mapShopSettings(data) : null, error: null, configured: true };
}

export async function listEcommerceContentVersions(scope) {
  if (!CONTENT_VERSION_SCOPES.has(scope)) {
    return { data: [], error: new Error("El contenido solicitado no tiene historial."), configured: true };
  }

  try {
    const { supabase } = await getAuthenticatedSupabase();
    if (!supabase) return unavailableResult();

    const { data, error } = await supabase
      .from("ecommerce_content_versions")
      .select("id, scope, snapshot, created_at, created_by")
      .eq("scope", scope)
      .order("created_at", { ascending: false })
      .limit(12);

    return {
      data: error ? [] : (data || []).map(mapEcommerceContentVersion),
      error,
      configured: true
    };
  } catch (error) {
    return { data: [], error, configured: true };
  }
}

function monthlyPlanWeekIdsFromInput(input) {
  return normalizeWeeklyPlanIds(
    input?.weeklyPlanIds
    ?? input?.weekly_plan_ids
    ?? input?.weeklyPlans
    ?? input?.weekly_plans
  );
}

function validateMonthlyPlanWeekIds(weeklyPlanIds) {
  if (weeklyPlanIds.length !== 4) {
    return new Error("Un plan mensual necesita exactamente cuatro planes semanales antes de guardarse.");
  }

  if (uniqueValues(weeklyPlanIds).length !== 4) {
    return new Error("No puedes repetir un plan semanal dentro del mismo plan mensual.");
  }

  return null;
}

async function replaceMonthlyPlanWeeks(supabase, monthlyPlanId, weeklyPlanIds) {
  const { error } = await supabase.rpc("replace_monthly_plan_weeks", {
    p_monthly_plan_id: monthlyPlanId,
    p_weekly_plan_ids: weeklyPlanIds
  });

  return error;
}

export async function saveMenuItem(input) {
  try {
    const { supabase } = await getAuthenticatedSupabase();
    if (!supabase) return unavailableResult();

    const basePayload = buildMenuItemPayload(input);
    const monthlyPlan = isMonthlyPlan(basePayload) && basePayload.metadata?.dispatch_policy !== "calendar_v1";
    const requestedWeeklyPlanIds = monthlyPlan ? monthlyPlanWeekIdsFromInput(input) : [];
    const monthlyPlanValidationError = monthlyPlan
      ? validateMonthlyPlanWeekIds(requestedWeeklyPlanIds)
      : null;
    if (monthlyPlanValidationError) {
      return { data: null, error: monthlyPlanValidationError, configured: true };
    }

    // Legacy compatibility only: a monthly record must exist before its ordered weeks can be assigned,
    // while an active record is valid only after those four assignments exist.
    // Persist hidden first, replace the relation atomically through the RPC,
    // and publish only after both steps have succeeded.
    const desiredActive = Boolean(basePayload.is_active);
    const payload = monthlyPlan ? { ...basePayload, is_active: false } : basePayload;
    let data;
    let error;
    let slugAdjusted = false;
    let resumedFromDraft = false;
    let existingId = input.id || "";
    let existingSlug = "";

    // A new form receives a stable SKU before its first server backup. If the
    // same draft is later resumed on another device after being published,
    // that SKU identifies the original record instead of creating a duplicate.
    if (!existingId && payload.sku) {
      const existing = await findMenuItemBySku(supabase, payload.sku);
      if (existing.error) {
        return { data: null, error: existing.error, configured: true };
      }

      existingId = existing.data?.id || "";
      existingSlug = existing.data?.slug || "";
      resumedFromDraft = Boolean(existingId);
    }

    if (existingId) {
      slugAdjusted = Boolean(existingSlug && existingSlug !== payload.slug);
      ({ data, error } = await updateMenuItemById(supabase, existingId, {
        ...payload,
        slug: existingSlug || payload.slug
      }));
    } else {
      for (let attempt = 1; attempt <= MAX_MENU_SLUG_ATTEMPTS; attempt += 1) {
        const slug = createUniqueMenuSlugCandidate(payload.slug, attempt);
        const response = await supabase
          .from("menu_items")
          .insert({ ...payload, slug })
          .select(MENU_ITEM_COLUMNS)
          .single();

        data = response.data;
        error = response.error;

        if (isDuplicateMenuSkuError(error)) {
          const existing = await findMenuItemBySku(supabase, payload.sku);
          if (existing.error) {
            error = existing.error;
            break;
          }

          if (existing.data?.id) {
            slugAdjusted = Boolean(existing.data.slug && existing.data.slug !== payload.slug);
            ({ data, error } = await updateMenuItemById(supabase, existing.data.id, {
              ...payload,
              slug: existing.data.slug || payload.slug
            }));
            resumedFromDraft = !error;
            break;
          }
        }

        if (!error || !isDuplicateMenuSlugError(error)) {
          slugAdjusted = slug !== payload.slug && !error;
          break;
        }
      }
    }

    if (error) {
      return { data: null, error, configured: true };
    }

    if (monthlyPlan) {
      const relationError = await replaceMonthlyPlanWeeks(supabase, data.id, requestedWeeklyPlanIds);
      if (relationError) {
        return {
          data: null,
          error: relationError,
          configured: true,
          savedAsHidden: true
        };
      }

      if (desiredActive) {
        const activationResult = await updateMenuItemById(supabase, data.id, { is_active: true });
        data = activationResult.data;
        error = activationResult.error;

        if (error) {
          return {
            data: null,
            error,
            configured: true,
            savedAsHidden: true
          };
        }
      }
    }

    const parameterResult = await fetchCatalogContext(supabase, { includeInactive: true });
    return {
      data: mapMenuItem(data, parameterResult.context, new Map(), monthlyPlan
        ? { weeklyPlanIds: requestedWeeklyPlanIds }
        : {}),
      error: null,
      configured: true,
      slugAdjusted,
      resumedFromDraft
    };
  } catch (error) {
    return { data: null, error, configured: true };
  }
}

export async function saveShopSettings(input) {
  try {
    const { supabase } = await getAuthenticatedSupabase();
    if (!supabase) return unavailableResult();

    const payload = buildShopSettingsPayload(input);
    const { data, error } = await supabase
      .from("ecommerce_shop_settings")
      .upsert(payload, { onConflict: "id" })
      .select(SHOP_SETTINGS_COLUMNS)
      .single();

    if (error) {
      return { data: null, error, configured: true };
    }

    return { data: mapShopSettings(data), error: null, configured: true };
  } catch (error) {
    return { data: null, error, configured: true };
  }
}

export async function deleteMenuItem(id) {
  try {
    const { supabase } = await getAuthenticatedSupabase();
    if (!supabase) return unavailableResult();

    const { error } = await supabase.from("menu_items").delete().eq("id", id);

    return { data: error ? null : id, error, configured: true };
  } catch (error) {
    return { data: null, error, configured: true };
  }
}

export async function updateMenuItemDisplayOrders(items) {
  const entries = Array.isArray(items)
    ? items
      .map((item) => ({
        id: cleanText(item?.id),
        displayOrder: normalizeDisplayOrder(item?.displayOrder ?? item?.display_order)
      }))
      .filter((item) => item.id)
    : [];

  if (entries.length === 0) {
    return { data: [], error: null, configured: true };
  }

  try {
    const { supabase } = await getAuthenticatedSupabase();
    if (!supabase) return unavailableResult();

    const results = await Promise.all(entries.map((item) =>
      supabase
        .from("menu_items")
        .update({ display_order: item.displayOrder })
        .eq("id", item.id)
    ));
    const error = results.find((result) => result.error)?.error || null;

    return { data: error ? null : entries, error, configured: true };
  } catch (error) {
    return { data: null, error, configured: true };
  }
}

export async function uploadMenuPhoto(file, folder = "images/meal-preps") {
  try {
    const validationError = validateImageUpload(file, folder);
    if (validationError) return { data: null, error: validationError, configured: true };

    const { supabase, session } = await getAuthenticatedSupabase();
    if (!supabase) return unavailableResult();

    const base64 = await fileToBase64(file);
    const requestController = typeof AbortController === "undefined" ? null : new AbortController();
    const timeoutId = requestController
      ? setTimeout(() => requestController.abort(), 45000)
      : null;
    let response;

    try {
      response = await fetch("/api/upload-media", {
        method: "POST",
        headers: {
          "authorization": `Bearer ${session.access_token}`,
          "content-type": "application/json"
        },
        body: JSON.stringify({
          contentType: imageContentTypeForFile(file),
          dataBase64: base64,
          fileName: file.name,
          folder
        }),
        signal: requestController?.signal
      });
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
    }

    const rawPayload = await response.text();
    let payload = {};
    try {
      payload = rawPayload ? JSON.parse(rawPayload) : {};
    } catch {
      payload = {};
    }

    if (!response.ok) {
      const tooLarge = response.status === 413;
      return {
        data: null,
        error: new Error(payload.error || (tooLarge
          ? "La imagen supera el tamaño máximo permitido. Reduce su peso e inténtalo nuevamente."
          : "No pudimos subir la imagen a R2.")),
        configured: true
      };
    }

    return {
      data: {
        photoUrl: payload.publicUrl,
        photoStoragePath: payload.key
      },
      error: null,
      configured: true
    };
  } catch (error) {
    const timedOut = error?.name === "AbortError";
    return {
      data: null,
      error: timedOut
        ? new Error("La carga tardó demasiado. Revisa tu conexión e inténtalo nuevamente.")
        : error instanceof Error ? error : new Error("No pudimos preparar la imagen para subirla."),
      configured: true
    };
  }
}

async function fileToBase64(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = "";
  const chunkSize = 0x8000;

  for (let index = 0; index < bytes.length; index += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunkSize));
  }

  return btoa(binary);
}
